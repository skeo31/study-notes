// Offline synthetic exams. No scans or student identifiers are stored.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {createCanvas}=require('@napi-rs/canvas')
const src=fs.readFileSync(process.argv[2]||'index.html','utf8')
function part(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const api=Function([
 part('const nums=s=>','async function recognize('),
 part('function pageMarkers(','// On legible PDF pages'),
 part('function textSegments(','function questionRaster('),
 'const esc=String,join=a=>a.join("")',
 part('function bubbles(','function paperOMR('),
 part('const coords=(i,col)=>','function printForm('),
 part('function squareCorners(img)','async function photoLoad('),
 part('function bubbleCenters(','const shortAnswerOK='),
 'return {squareCorners,textSegments,bubbles,generalMarks,detect,segmentPages,parseAnswer,bubbleCenters,markFromRow}'
].join('\n'))()
const range=n=>Array.from({length:n},(_,i)=>i)
function random(seed){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
function paper(w,h){
 const g=createCanvas(w,h).getContext('2d')
 const light=g.createLinearGradient(0,0,w,h)
 light.addColorStop(0,'#fff');light.addColorStop(1,'#ddd')
 g.fillStyle=light;g.fillRect(0,0,w,h)
 return g
}
function oval(g,x,y,rx,ry,amount,color){
 g.beginPath();g.ellipse(x,y,rx,ry,0,0,2*Math.PI)
 g.strokeStyle=color;g.lineWidth=1.7;g.stroke()
 if(amount){
  g.beginPath();g.ellipse(x,y,rx*amount,ry*amount,0,0,2*Math.PI)
  g.fillStyle='#171717';g.fill()
 }
}
const pixels=g=>g.getImageData(0,0,g.canvas.width,g.canvas.height)
// Fit a single split on the second-darkest bubble. Only stricter review is allowed.
function calibrate(){
 const rng=random(20261101),samples=[]
 for(const secondary of [false,true]){
  const g=paper(600,600)
  for(let i=0;i<400;i++){
   const r=8+rng()*2
   oval(g,15+30*(i%20)+rng(),15+30*Math.floor(i/20)+rng(),r,r+1,
    secondary?.37+rng()*.16:rng()*.22,'#bd5272')
  }
  const cells=api.bubbleCenters(pixels(g)).filter(c=>c.w>=16)
  assert.equal(cells.length,400)
  for(const c of cells)samples.push([c.d,secondary])
 }
 const splits=range(40).map(i=>(i+1)/100)
 const errors=t=>samples.filter(([d,y])=>(d>=t)!==y).length
 const best=Math.min(...splits.map(errors)),ties=splits.filter(t=>errors(t)===best)
 const threshold=ties[Math.floor(ties.length/2)]
 console.log('CALIBRATION',samples.length,'threshold',threshold,'errors',best)
 return threshold
}
const limit=calibrate()
assert.equal(limit,.19)
for(const [d,expected] of [[limit-.01,'1'],[limit,'']]){
 const line=[1,d,0,0,0].map((d,x)=>({x,y:0,w:16,h:16,d}))
 assert.equal(api.markFromRow({line},0).v,expected)
}
const profiles=[
 ['수능 국어',[20,14,11]],['수능 영어',[20,20,5]],['수능 한국사',[20]],
 ['수능 사회탐구',[10,10]],['수능 과학탐구',[11,9]],['수능 직업탐구',[20]],
 ['수능 제2외국어·한문',[15,15]],['수능 선택 수학',[15,6],'split'],
 ['교육청 국어',[15,15,15]],['교육청 영어',[23,22]],['교육청 한국사',[10,10]],
 ['교육청 탐구',[20]],['고2 통합사회',[13,12]],['고2 통합과학',[10,10,5]],
 ['고2 국어',[20,20,5]],['고2 영어',[15,15,15]],['고2 한국사',[20]],
 ['고2 수학',[7,7,7],'tail'],['통합사회',[25]],['통합과학',[15,10]],
 ['사설 국어',[16,16,13]],['사설 영어',[25,20]],['사설 탐구',[12,8]],
 ['사설 수학',[11,10],'tail'],['사설 단원평가',[8,8,8]],['문항 OMR',[12]]
]
const counts={forms:0,choices:0,digits:0,review:0,keys:0,segments:0,pages:0}
const failures=[]
function check(label,fn){
 try{fn()}catch(e){failures.push(label);if(failures.length<=5)console.error(label,e.stack.slice(0,550))}
}
function form([label,blocks,math],seed){
 const rng=random(seed),vertical=seed%2===0
 const W=blocks.length*204+60,H=Math.max(...blocks)*34+80
 const g=paper(vertical?H:W,vertical?W:H),expected=[]
 g.translate(g.canvas.width/2,g.canvas.height/2)
 g.rotate((rng()-.5)*.085)
 g.translate(-g.canvas.width/2,-g.canvas.height/2)
 for(const [b,len] of blocks.entries())for(const j of range(len)){
  const i=expected.length,key=Math.floor(rng()*5),kind=i===1?'blank':i===5?'double':i===9?'smudge':'single'
  expected.push(kind==='single'?String(key+1):'')
  for(const k of range(5)){
   const x=56+b*204+k*29,y=42+j*34
   const amount=k===key&&kind!=='blank'?.91:k===(key+1)%5?(kind==='double'?.88:kind==='smudge'?.39:0):0
   oval(g,vertical?y:x,vertical?x:y,9,10,amount,['#a34558','#3763b2','#555'][seed%3])
  }
 }
 const rows=api.generalMarks(pixels(g),expected.length)
 assert.equal(rows.length,expected.length)
 for(const [i,v] of expected.entries()){
  assert.equal(rows[i].v,v,label+' #'+(i+1)+' got '+rows[i].v+' expected '+v)
  if(!v)counts.review++
 }
 counts.forms++;counts.choices+=rows.length
 if(!math)return
 // Custom sheets use the original question numbers, never append 16–22 at 22–28.
 const ids=math==='split'?[16,17,18,19,20,21,22,29,30]:range(9).map(i=>22+i)
 const full=Array(30),digits=paper(440,370)
 for(const [i,n] of ids.entries()){
  const value=['0','7','30','105','999','008','403','','double'][i]
  const x=20 // independently cropped manual digit grid
  digits.fillStyle='#fff';digits.fillRect(0,0,440,370)
  for(const k of range(3))for(const d of range(10)){
   const chosen=value==='double'?d<2:String(d)===value.padStart(3,' ')[k]
   oval(digits,x+k*36,24+d*34,11,11,chosen?.95:0,'#b34359')
  }
  const [q]=api.detect(pixels(digits),[[x,24],[x+72,24],[x+72,330],[x,330]],n-1,n-1,false,true)
  assert.equal(q.i,n-1);assert.equal(q.v,i<7?String(+value):'')
  full[q.i]=q.v;counts.digits++
 }
 let cursor=0
 for(const i of range(30))if(!ids.includes(i+1))full[i]=rows[cursor++].v
 assert.equal(cursor,21);assert.equal(full[ids[0]-1],'0')
}
for(const [i,p] of profiles.entries())for(const seed of [7051,8130,9507,10112])
 check(p[0]+' '+seed,()=>form(p,seed+i*100))
const wide=s=>s.replace(/\d/g,c=>String.fromCharCode(+c+65296))
function exam([label,blocks,math],seed){
 const n=math?30:blocks.reduce((a,b)=>a+b),rng=random(seed),short={}
 if(math)for(const k of math==='split'?[16,17,18,19,20,21,22,29,30]:range(9).map(i=>i+22))short[k-1]=true
 const a=range(n).map(i=>String(short[i]?Math.floor(rng()*1000):1+Math.floor(rng()*5)))
 const sheet={short,a,standard:math!=='split'}
 const rows=range(n).map(i=>api.bubbles(sheet,i))
 for(const [i,row] of rows.entries()){
  assert(row.includes('id="q'+i+'"'))
  if(short[i])assert(row.includes('aria-label="'+(i+1)+'번 단답"')&&row.includes('value="'+a[i]+'"'))
  else{
   assert.equal(row.match(/aria-pressed="true"/g)?.length,1)
   assert(row.includes((i+1)+'번 '+a[i]+' 선택" aria-pressed="true"'))
  }
 }
 const keys=a.map((v,i)=>short[i]?v:'①②③④⑤'[v-1])
 const table=range(Math.ceil(n/5)).map(j=>keys.slice(j*5,j*5+5).map((v,k)=>(j*5+k+1)+' '+v).join(' ')).join('\n')
 const forms=[a.map((v,i)=>[i+1,v].join(',')).reverse().join('\n'),
  '정답: '+keys.join(' '),table,wide(table),a.join(' ')]
 for(const f of forms){
  assert.deepEqual(api.parseAnswer(f,n,{ocr:true})[0],a,label+' '+forms.indexOf(f))
  counts.keys++
 }
 for(const bad of [table.replace(/^1 /,'2 '),table.split('\n').slice(0,-1).join('\n')]){
  assert.deepEqual(api.parseAnswer(bad,n,{ocr:true})[0],[])
 }
}
for(const [i,p] of profiles.entries())check('keys '+p[0],()=>exam(p,67283+i))
const formats=[n=>n+'.',n=>wide(n+'．'),n=>'문항 '+n+'번',n=>'Q'+n,n=>'No. '+n,n=>'제 '+n+'번',n=>'해설 '+n,n=>n+')']
function split(format,cols,n,seed){
 const pages=[],rng=random(seed),per=cols*3
 for(const i of range(n)){
  const p=Math.floor(i/per)+1,c=Math.floor(i%per/3),x=(.09+c)/cols+rng()*.001,y=.13+(i%3)*.265
  if(i%per===0)pages.push({p,tokens:[{x:.11,y:.01,h:.01,w:.1,text:'2026학년도 학력평가'}]})
  const add=(text,xx,yy,h=.013)=>pages.at(-1).tokens.push({text,x:xx,y:yy,h,w:.034,font:'F'})
  add(format(String(i+1)),x,y,.021)
  add('다음 자료를 읽고 물음에 답하시오.',x+.055,y+.003)
  add('① ② ③ ④ ⑤',x,y+.15)
 }
 for(const fn of [api.textSegments,api.segmentPages]){
  const result=fn(pages,0,1)
  assert.deepEqual(result.map(q=>+q.n),range(n).map(i=>i+1),fn.name)
  for(const [i,q] of result.entries()){
   const p=Math.floor(i/per)+1,c=Math.floor(i%per/3)
   assert(q.rects.some(([page,x,y,w,h])=>page===p&&x<=(c+.095)/cols&&x+w>(c+.095)/cols&&y<=.13+(i%3)*.265&&y+h>.26+(i%3)*.265))
  }
 }
 counts.segments+=n;counts.pages+=pages.length
}
for(const [k,format] of formats.entries())for(const cols of [1,2,3])for(const n of [20,25,30,45])
 check('split '+k+'/'+cols+'/'+n,()=>split(format,cols,n,6037+k*100+n+cols))
console.log(counts,failures.length)
assert.deepEqual(failures,[])
// Render the actual printable SVG, mark it, then recover the corners from pixels.
async function printed(){
 const {loadImage}=require('@napi-rs/canvas')
 const holder={}
 const render=Function('draft','$','window','esc',part('const coords=(i,col)=>','let stagedMarks=')+';return printForm')
 const rng=random(190773)
 for(const n of [20,25,30,45]){
  const short={},sheet={n:'Practice',a:Array(n).fill(''),short,standard:true}
  if(n===30)for(let i=21;i<30;i++)short[i]=true
  render(()=>sheet,()=>holder,{print(){}},String)()
  const svg=holder.innerHTML.replace('width="100%"','width="1000" height="1400"')
  const img=await loadImage(Buffer.from(svg))
  for(const scale of [.71,1]){
   const g=paper(1100,1480),expect=[]
   g.translate(566-500*scale,726-700*scale);g.transform(scale,.023,-.019,scale,0,0)
   g.drawImage(img,0,0,1000,1400)
   function fill(x,y,r){
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle='#101010';g.fill()
   }
   for(const i of range(n)){
    if(short[i]){
     const value=String(Math.floor(rng()*1000))
     expect.push(value)
     for(const [col,d] of [...value.padStart(3,'0')].entries())
      fill(434+185*(i%3)+43*col,292+365*Math.floor((i-21)/3)+29*Number(d),10)
    }else{
     const key=Math.floor(rng()*5)
     expect.push(i===2||i===8?'':String(key+1))
     const mark=k=>fill(135+320*Math.floor(i/20)+47*k,160+61*(i%20),15)
     if(i!==2)mark(key)
     if(i===8)mark((key+1)%5)
    }
   }
   const data=pixels(g),corners=api.squareCorners(data)
   assert.equal(corners.length,4)
   const rows=api.detect(data,corners,0,n===30?20:n-1,true)
   if(n===30)rows.push(...api.detect(data,corners,21,29,true,true))
   assert.deepEqual(rows.map(r=>r.v),expect)
   console.log('PRINT PASS',n,scale)
  }
 }
}
printed().catch(e=>{console.error(e);process.exitCode=1})
