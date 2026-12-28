const assert=require('node:assert/strict')
const {test}=require('node:test')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
const part=(a,b)=>{
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const parse=Function(part('const nums=s=>','async function recognize(')+'return parseAnswer')()
const seq=n=>Array.from({length:n},(_,i)=>i+1)
for(const n of [20,25,30,45]){
 test(n+' answers cannot hide missing or reordered indices',()=>{
  const ids=seq(n),answers=ids.map(i=>String((i*3)%5+1)),marks=answers.map(a=>'①②③④⑤'[a-1])
  const pairs=a=>a.map((v,i)=>v+' '+marks[i]).join(' ')
  const labelled=a=>a.join(' ')+'\n정답 '+marks.join(' ')
  for(const render of [pairs,labelled]){
   assert.deepEqual(parse(render(ids),n)[0],answers)
   for(const i of [0,Math.floor(n/2),n-1])for(const value of ['',i===0?2:i,'X']){
    const indices=ids.slice();indices[i]=value
    const scan={}
    assert.deepEqual(parse(render(indices),n,scan),[[],[]],render(indices))
    assert(scan.partial)
   }
  }
  assert.deepEqual(parse(marks.join(''),n)[0],answers)
  const csv=ids.map((i,k)=>i+','+marks[k]+',2')
  assert.deepEqual(parse(csv.slice().reverse().join('\n'),n)[0],answers)
  const invalid={};csv[0]=csv[1]
  assert.deepEqual(parse(csv.join('\n'),n,invalid),[[],[]]);assert(invalid.partial)
 })
}
const extract=part('function pageMarkers(','// On legible PDF pages')
const cut=Function(extract+'return segmentPages')()
const page=(p,group=true)=>({p,tokens:[...(group?['[1~2]','공통 자료']:[]),'1.','문제 내용','2.','두 번째 문제'].map((text,i)=>({text,x:.06,y:.09+i*.115,h:.018,w:.045}))})
test('passages belong to the immediately following run, even when numbering restarts',()=>{
 for(const second of [true,false]){
  const result=cut([page(1),page(2,second)],1,1)
  assert.deepEqual(result.map(r=>r.n),['1','2','1','2'])
  for(const [i,r] of result.entries()){
   assert.equal(!!r.group,i<2||second)
   assert(r.rects.every(x=>x[0]===(i<2?1:2)))
  }
 }
})
function pending(){
 const m={id:'demo',qs:[{id:'old',n:'1',q:[],a:[],memo:'original',f:[true,false,false]}]}
 const b={docs:[]}
 const match=Function('bookM','qList','bookState','save','showQuestion',extract+
  part('const itemCache=', '// In-memory navigation only.')+
  'const sameContent=()=>false,scanKey=o=>o.n;return matchExamQuestion')(()=>m,()=>m.qs,b,()=>true,()=>{})
 let resolve
 b.docs=[{count:1,tokens:()=>new Promise(r=>resolve=r)}]
 const job=match(b,1,2)
 return {m,b,job,complete:()=>resolve(page(1).tokens)}
}
test('pending extraction cannot replace a newer manual edit',async()=>{
 const {m,job,complete}=pending()
 m.qs=[{...m.qs[0],memo:'new',q:[[1,.1,.2,.7,.4]],qSource:'manual'}]
 const before=structuredClone(m)
 complete()
 await assert.rejects(job,/변경/)
 assert.deepEqual(m,before)
})
test('a cancelled scan never populates the next reader cache',async()=>{
 const {m,b,job,complete}=pending()
 b.stop=true;complete();await job
 assert.equal(m.qs.length,1);assert.deepEqual(m.qs[0].q,[])
})

test('ambiguous square grids cannot use the first bubble to break a tie',()=>{
 const {createCanvas}=require('@napi-rs/canvas')
 const marks=Function(part('function bubbleCenters(','const shortAnswerOK=')+'return generalMarks')()
 const g=createCanvas(220,220).getContext('2d')
 g.fillStyle='white';g.fillRect(0,0,220,220)
 for(const i of seq(5))for(const k of seq(5)){
  g.beginPath();g.arc(i*36,k*36,11,0,Math.PI*2)
  g.strokeStyle='#bb3456';g.lineWidth=2;g.stroke()
  if(i===[1,3,4,2,5][k-1]){g.fillStyle='black';g.fill()}
 }
 assert.deepEqual(marks(g.getImageData(0,0,220,220),5),[])
})
test('a malformed numbered key does not commit or invoke a looser OCR mode',async()=>{
 const e={keys:'4 3 2 1',points:'2 2 3 3',short:{},a:Array(4).fill('')},before=structuredClone(e)
 const fields={'#keyfile':{files:[{}],isConnected:true},'#verified':{checked:true},'#scan':{},'#answerPage':{value:'1'},'#extracted':{}}
 let destroyed=false
 const doc={text:async()=>'1 ① 2 ② ④ 4 ⑤',count:1,destroy(){destroyed=true}}
 const read=Function('$','draft','openDoc',[
  'const D={m:[]},isBookText=()=>false;let scanBusy=false',
  part('const nums=s=>','function updateSheet('),'return recognize'
 ].join('\n'))(k=>fields[k],()=>e,async()=>doc)
 await read()
 assert.deepEqual(e,before)
 assert.match(fields['#scan'].textContent,/기존 정답과 배점/)
 assert.equal(fields['#verified'].checked,false)
 assert.equal(fields['#verified'].disabled,false)
 assert(destroyed)
})
