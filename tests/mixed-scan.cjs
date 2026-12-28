// Node 24. Run from the repository root. Uses the checked-in PDF.js and English model.
// npm install --no-save --package-lock=false pdf-lib@1.17.1 pdfjs-dist@4.10.38 @napi-rs/canvas@0.1.100 tesseract.js@7.0.0
// pdfjs-dist supplies only standard fonts. UI and storage are isolated in memory.
// node tests/mixed-scan.cjs [index.html]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {PDFDocument,StandardFonts}=require('pdf-lib')
process.env.DISABLE_SYSTEM_FONTS_LOAD='1'
const {GlobalFonts,createCanvas,DOMMatrix,Path2D,ImageData}=require('@napi-rs/canvas')
// Avoid system-dependent Arial substitution changing the OCR fallback path.
const fontPath=process.env.OCR_TEST_FONT||'/usr/share/fonts/opentype/urw-base35/C059-Bold.otf'
assert(GlobalFonts.registerFromPath(path.join(path.dirname(fontPath),'C059-Roman.otf'),'ScanFixture'),'Missing C059-Roman.otf')
assert(GlobalFonts.registerFromPath(fontPath,'ScanFixture'),'Install fonts-urw-base35 or set OCR_TEST_FONT to C059-Bold.otf')
Object.assign(globalThis,{DOMMatrix,Path2D,ImageData})
const tess=require('tesseract.js')
const html=fs.readFileSync(process.argv[2]||'index.html','utf8')
const part=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,a);return html.slice(i,j)}
for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(m[1])
const code=part('async function bookScanImage','async function matchExamQuestion')+
 part('function scanPrintedPage','function qIcon(')+part('function questionDoc(','function qOptions(')+
 part('function guidedQuestions','function joinScanSides')+part('function same(a,b)','let baseDoc=')+
 part('function plainTime','function timeOf')
const make=new Function('Tesseract','document','$','bookState','D','save','scanSummary',`
const location={href:'http://localhost/'},window={Tesseract},bookM=()=>D.m[0]
${code}
return {scanQuestions,savePairs,bookScanImage,bookScanTokens,combineScan}
`)
// t = PDF text, i/R = raster labels in left/right columns, c/b = continuation,
// v = alternate font, q/n = Q and No. prefixes, d = prose, f = footer, g = passage, k = solution header. Empty = blank.
async function fixture(spec,side,trace,opt,api) {
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.HelveticaBold)
 const alt=await pdf.embedFont(StandardFonts.TimesRoman)
 for(const layout of spec.split('/')){
  const pg=pdf.addPage([600,800])
  const canvas=createCanvas(1200,1600),g=canvas.getContext('2d')
  g.scale(2,2)
  if(!opt.overlay){g.fillStyle='white';g.fillRect(0,0,600,800)}
  g.fillStyle='black'
  let raster=false
  for(const item of layout.split(',').filter(Boolean)){
   const k=item[0],[num,pos]=item.slice(1).split('@'),x=k==='R'?335:48,y=Number(pos)||124
   function line(s,x,y,size=14){
    if('icR'.includes(k)){raster=true;g.font='bold '+size+'px ScanFixture';g.fillText(s,x,y)}
    else pg.drawText(s,{x,y:800-y,font:k==='v'?alt:font,size})
   }
   if(k==='f')line(num,280,774,10)
   else if(k==='b'||k==='c')for(let j=0;j<4;j++)line('Continued discussion of the previous exercise.',x,y+j*28)
   else if(k==='d')for(let j=0;j<24;j++)line('This passage explains the history of human civilization.',x,96+j*24)
   else if(k==='g')line('[1~2] Read the passage.',x,y)
   else if(k==='k')line('Solutions',x,y)
   else {line(k==='n'?'No. '+num:k==='q'?'Q'+num:num+'.',x,y,23);line('Choose the correct answer.',x+60,y,12);line('Compare the following values.',x+38,y+43,12)}
  }
  if(raster)pg.drawImage(await pdf.embedPng(canvas.toBuffer('image/png')),{width:600,height:800})
 }
 const lib=await import(path.resolve('pdf.min.js'))
 lib.GlobalWorkerOptions.workerSrc=path.resolve('pdf.worker.min.js')
 const standardFontDataUrl=path.dirname(require.resolve('pdfjs-dist/package.json'))+'/standard_fonts/'
 const doc=await lib.getDocument({data:await pdf.save(),standardFontDataUrl,isEvalSupported:false}).promise
 return {count:doc.numPages,hasImage:n=>api.bookScanImage(doc,n,lib.OPS),tokens:async n=>{const ts=await api.bookScanTokens(doc,n);return opt.tokens?opt.tokens(ts,n):ts},destroy:()=>doc.destroy(),
  async paint(p,c,size){
   trace.current=side+':'+p;trace.paint.push(trace.current)
   const page=await doc.getPage(p),viewport=page.getViewport({scale:size/600})
   c.width=viewport.width;c.height=viewport.height
   await page.render({canvasContext:c.getContext('2d'),viewport}).promise
   if(opt.cancel)opt.cancel()
  }}
}
async function scan(spec,opt={}){
 const trace={paint:[],ocr:[],workers:0,closed:0},m=opt.book||{id:'test',qs:[]},D={m:[m],w:opt.w||[]}
 const b={id:m.id,docs:[],sameBookKey:!!opt.shared},el={qprogress:{isConnected:true},qmin:{value:opt.min||1},qocr:{checked:!opt.off},qwithkey:{checked:!!(opt.answer||opt.shared)}}
 const Tesseract={async createWorker(){
  trace.workers++
  const w=await tess.createWorker('eng',1,{langPath:process.cwd(),cacheMethod:'none'})
  return {setParameters:o=>w.setParameters(o),terminate(){trace.closed++;return w.terminate()},
   recognize(c,...args){trace.ocr.push(trace.current);if(opt.error)throw Error('test');return w.recognize(c.toBuffer('image/png'),...args)}}
 }}
 const api=make(Tesseract,{createElement:()=>createCanvas(1,1)},id=>el[id.slice(1)],b,D,()=>!opt.failSave,()=>{})
 if(opt.cancel)opt.cancel=()=>b.stop=true
 for(const [i,s] of [spec,opt.answer].entries()){
  if(s)b.docs.push(await fixture(s,i,trace,opt,api))
  const d=b.docs[i]||b.docs[0]
  for(const [key,value] of Object.entries({start:opt.starts?.[i]||1,end:opt.ends?.[i]||d.count,mode:opt.mode||'auto',cols:opt.cols||0,first:1}))el['q'+key+i]={value}
 }
 const before=JSON.stringify(m)
 try{await api.scanQuestions()}finally{for(const doc of b.docs)await doc.destroy()}
 assert.equal(JSON.stringify(m),before)
 assert.equal(b.running,false)
 assert.equal(trace.workers,trace.closed)
 const rows=b.pending||[],nums=rows.map(x=>+(x.number||x.n))
 console.log(spec,nums,trace.paint,trace.ocr,b.scanInfo?.notices||el.qprogress.textContent)
 return {rows,nums,trace,save:()=>api.savePairs(m,rows,rows[0].id),m,error:el.qprogress.textContent}
}
let total=0
async function check(spec,nums,ocr,opt={}){
 const r=await scan(spec,opt)
 assert.deepEqual(r.nums,nums,spec)
 if(ocr)assert.deepEqual(r.trace.ocr,ocr,spec)
 assert(r.trace.workers<=1)
 assert.equal(new Set(r.rows.map(v=>v.id)).size,nums.length)
 for(const q of r.rows)for(const [p,x,y,w,h] of [...q.q,...q.a]){
  assert(p>=1&&x>=0&&y>=0&&w>0&&h>0&&x+w<=1.000001&&y+h<=1.000001)
 }
 total++
 return r
}
async function main(){
 const all=[1,2,3],one=['0:2'],spec='t1/i2/t3'
 const fonts=await check('t1/v2/t3/v4/t5',[1,2,3,4,5],[])
 assert.deepEqual(fonts.rows.map(v=>v.q.map(r=>r[0])),[[1],[2],[3],[4],[5]])
 await check('t1,q2@340,t3@555',all,[])
 await check('n1/n2/n3',all,[])
 await check('t1/t2/t3',all,[],{tokens:(ts,n)=>ts.map(t=>t.text===n+'.'?{...t,text:'문항 '+n}:t)})
 await check('t1/t2/t3',all,[],{tokens:(ts,n)=>ts.map(t=>t.text===n+'.'?{...t,text:'문제 · ００'+n}:t),min:3})
 const overlay={overlay:true}
 await check('t1/t2,i3@560',all,null,overlay)
 await check('i1,t2@460/t3',all,null,overlay)
 await check('t1,i2@380',[1,2],[],overlay)
 await check('t1,i2@320,i3@545',all,null,overlay)
 await check('t1,i9@380',[1],[],overlay)
 const right=await check('t1,R2',[1,2],null,overlay)
 assert.equal(right.rows[0].q[0][3],.5)
 assert.equal(right.rows[1].q[0][1],.5)
 const units=await check('t1/t2/i1/i2/t3',[1,2,1,2,3],['0:3','0:4'])
 assert.deepEqual(units.rows.map(v=>v.unit),[1,1,2,2,2])
 const tail=await check('t1/b/t2/b',[1,2],[])
 assert.deepEqual(tail.rows[1].q.map(r=>r[0]),[3,4])
 const last=await check('t1/c,i2@570',[1,2],one)
 assert.equal(last.rows[0].q[1][4],last.rows[1].q[0][2])
 const a=await check(spec,all,one)
 assert.deepEqual(a.trace.paint,one)
 assert.deepEqual(a.rows.map(r=>r.q.map(x=>x[0])),[[1],[2],[3]])
 assert.deepEqual((await check('t1/t2/t3',all,[])).trace.paint,[])
 await check(spec,[1,3],[],{off:true})
 await check('t1/t3',[1,3],[])
 await check('t1/i2/t3/i4/t5/i6/t7',[1,2,3,4,5,6,7],['0:2','0:4','0:6'])
 const blank=await check('t1//i2/f4/t3',all,['0:3'])
 assert.deepEqual(blank.rows.map(r=>r.q.map(x=>x[0])),[[1],[3],[5]])
 await check('/',[],[])
 await check('t1/d/i2/t3',all,['0:3'])
 await check('t1/i2,f2/t3',all,one)
 const dup=await check('t1/i2/t2,t3@400',all,one)
 assert.equal(dup.rows[1].q[0][0],3)
 assert.equal(dup.rows[0].q.length,1)
 const echo=await check('t1,t2@420/i2/t3',all,one)
 assert.equal(echo.rows[1].q.length,1)
 const gap=await check('t1/t2,i3@365,t4@650/t5',[1,2,3,4,5],null)
 for(const i of [1,2]){
  const [,x,y,w,h]=gap.rows[i].q[0]
  assert(Math.abs(y+h-gap.rows[i+1].q[0][2])<.00001)
 }
 assert.deepEqual(gap.trace.paint,one)
 await check('t1/i2,t3@440/t4',[1,2,3,4],null)
 const carry=await check('t1/c/i2/t3',all,['0:2','0:3'])
 assert.deepEqual(carry.rows[0].q.map(r=>r[0]),[1,2])
 const lower=await check('t1/c,i2@555/t3',all,one)
 assert.equal(lower.rows[0].q[1][4],lower.rows[1].q[0][2])
 const back=await check('i1/b/t2',[1,2],['0:1'])
 assert.deepEqual(back.rows[0].q.map(r=>r[0]),[1,2])
 const group=await check('g@50,t1@180/i2/t3',all,one)
 assert.deepEqual(group.rows[0].q[0],group.rows[1].q[0])
 assert.equal(group.rows[1].qGroup.count,1)
 assert(!group.rows[2].qGroup)
 const cols=await check('t1/i2,R3/t4',[1,2,3,4],[])
 assert.equal(cols.rows[1].q[0][3],.5)
 assert.equal(cols.rows[2].q[0][1],.5)
 const unit=await check('t1,t2@400/i1,i2@400',[1,2,1,2],[])
 assert.deepEqual(unit.rows.map(r=>r.unit),[1,1,2,2])
 const same=await check('t1/i2/t3/k@42,t1/i2/t3',all,['0:2','0:5'],{shared:true})
 assert.deepEqual(same.rows.map(r=>[r.q[0][0],r.a[0][0],r.sameBookKey]),[[1,4,true],[2,5,true],[3,6,true]])
 const separate=await check(spec,all,['0:2','1:1','1:3'],{answer:'i1/t2/i3'})
 assert.deepEqual(separate.rows.map(r=>r.a[0][0]),all)
 await check(spec,[],[],{shared:true})
 await check(spec,[2],one,{starts:[2],ends:[2]})
 await check(spec,[],[],{cancel:true})
 await check(spec,[1,3],one,{error:true})
 await check('i1/i2/i3',all,['0:1','0:2','0:3'])
 await check('t1/i2',[1,2],['0:1','0:2'],{mode:'ocr'})
 await check(spec,all,[],{mode:'page'})
 await check('t001/i002/t003',all,one,{min:3})
 const old={id:'stable',n:'2',f:[true,true,false],memo:'keep',correct:3,q:[[2,0,.2,1,.8]],qSource:'auto',a:[[6,.1,.2,.8,.5]],aSource:'manual'}
 const manual={id:'custom',n:'1',q:[[1,.1,.1,.7,.7]],qSource:'manual',a:[],f:[]}
 const extra={id:'other',n:'9',q:[[9,0,0,1,1]],a:[],memo:'outside'}
 const book={id:'test',qs:[manual,old,extra],inks:['test-0-2'],inkMap:{'test-0-2':{pending:'ink-1'}}}
 const w=[{book:'test',question:'stable',reason:'오답'}],original=structuredClone({old,manual,extra,w,book})
 const strokes=[{color:'blue',points:[[.2,.3],[.4,.35]]}]
 const inkStore=new Map([['ink:ink-1',structuredClone(strokes)]])
 // Exercise the actual read path with an in-memory deviceStore.
 const readInk=new Function('D','deviceStore','inkWrites',
  part('async function fileStore(','async function uploadPending(')+';return fileStore'
 )({m:[book]},async key=>inkStore.get(key),new Map())
 for(let i=0;i<2;i++){
  const r=await check(spec,all,one,{book,w,answer:'t1/t2/t3'})
  r.save()
  assert.equal(book.qs.length,4)
  assert.deepEqual(book.qs.map(x=>x.id),['custom','stable','auto-test-3','other'])
  assert.deepEqual(book.qs[0].q,original.manual.q)
  assert.deepEqual(book.qs[3],original.extra)
  for(const k of ['a','aSource','memo','f','correct'])assert.deepEqual(book.qs[1][k],original.old[k])
  assert.deepEqual(book.inks,original.book.inks)
  assert.deepEqual(book.inkMap,original.book.inkMap)
  assert.deepEqual(await readInk(book.id+'-0-'+book.qs[1].q[0][0]),strokes)
  assert.deepEqual(w,original.w)
  assert.equal(w[0].question,book.qs[1].id)
 }
 const saved=structuredClone(book)
 const rollback=await check('t1/t2/t3',all,[],{book,w,failSave:true})
 assert.throws(rollback.save,/저장하지 못해/)
 assert.deepEqual(book,saved)
 console.log('PASS',total)
}
main().catch(e=>{console.error(e);process.exitCode=1})
