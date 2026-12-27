'use strict'
// Synthetic books only. Exercise the file picker, storage fallback and reader routing.
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function part(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const code=[
 part('const asBytes=','// A suspended browser'),
 part('const fileInput=','// Keep the originals'),
 part('async function readBlob(meta,','// Serialize each page'),
 part('async function openDoc(file)','function download(file)'),
 part('function bookNameColor(', 'function bookSubjectLine('),
 part('function readerLoader(',"document.addEventListener('visibilitychange'"),
 part('async function readBook(i,','\n}')+'\n}',
 part('function layout(k)','function pageTools')
].join('\n')
async function run(){
 const source='<html><h1>공부</h1><p>가나다</p></html>'
 const html=new File([source],'book.HTM',{type:'text/plain'})
 const txt=new File(['일반 텍스트'],'note.txt',{type:'text/plain'})
 const utf16=new File([Buffer.from('\ufeff'+source,'utf16le')],'한글.html')
 const legacy=new File([Buffer.from([60,112,62,0xb0,0xa1,60,47,112,62])],'예제.htm')
 const viaType=new File([source],'book',{type:'text/html;charset=UTF-8'})
 const pdf=new File(['pdf'],'book.pdf',{type:'application/pdf'})
 let view=[],bookState,bookIndex,pair,frames=0
 const D={m:[{id:1,local:true,pair:true}]}
 const esc=s=>String(s||''),box={querySelector(){return {}},showModal(){this.open=true}},ink={click(){view.palette.mode=''}},study={}
 const $=sel=>({'#reader':box,'#readWrite':ink,'.sheets':{append(){}}}[sel])
 const document={
  createElement(){return {classList:{add(){}},replaceChildren(frame){this.frame=frame}}},
  querySelectorAll(selector){return selector.includes('goQuestions')?[study]:[]}
 }
 const fileStore=async()=>pair,inkKeys=()=>[],closeIcon=()=>'',finishReaderInk=()=>{}
 function readerTop(){view.active=0;view.palette={mode:''}}
 function studyHTMLFrame(text){frames++;return {text}}
 async function flip(k,page){view[k].page=page}
 const api=async key=>{assert(key.endsWith('.0'));return {status:200,blob:async()=>html}}
 const f=eval(code+'\n;({readBlob,asFiles,asBytes,isBookText,isBookHTML,readBookHTML,verifyBookFile,openDoc,readBook,layout,releaseReader})')
 for(const id of ['paper','answer'])assert(src.includes("fileInput('"+id+"',',.html,.htm,text/html')"))
 for(const file of [html,utf16,legacy,viaType]){
  assert(f.isBookHTML(file)&&!f.isBookText(file))
  assert.equal(await f.verifyBookFile(file),'')
  assert.equal(await f.readBookHTML(file),file===legacy?'<p>가</p>':source)
 }
 assert(!f.isBookHTML(pdf)&&!f.isBookHTML(txt))
 assert.equal(await f.verifyBookFile(txt),'')
 assert(await f.verifyBookFile(new File(['fake'],'wrong.html')))
 assert(await f.verifyBookFile(new File(['<p>\0'],'wrong.htm')))
 assert(await f.verifyBookFile({name:'large.htm',size:16*1024*1024+1}))
 await assert.rejects(f.openDoc(html),/HTML/)
 const cloud=await f.readBlob({id:'12345678-1234-1234-1234-123456789abc',n:1,name:html.name,size:html.size,type:html.type})
 assert(f.isBookHTML(cloud))
 assert.equal(await f.readBookHTML(cloud),source)
 const stored=f.asFiles(await f.asBytes([html,txt]))
 assert.equal(stored[0].name,html.name)
 assert.deepEqual(await stored[0].arrayBuffer(),await html.arrayBuffer())
 // The preview and the operating system must never receive an executable
 // HTML blob URL in place of a download in the app's origin.
 {
  const anchor={click(){}}
  let downloaded
  const URL={createObjectURL(blob){downloaded=blob;return 'blob:download'},revokeObjectURL(){}}
  const document={createElement:()=>anchor},setTimeout=fn=>fn()
  eval(part('const isBookPDF=', 'const isBookText=')+'\n'+part('function download(file)','\n}')+'\n}\ndownload(html)')
  assert.equal(anchor.download,html.name)
  assert.equal(downloaded.type,'application/octet-stream')
  assert.deepEqual(await downloaded.arrayBuffer(),await html.arrayBuffer())
 }
 // Use the real newBook submission to verify metadata and separate original bytes.
 {
  let f=0,query='',ms='',newSource='',assetsBusy=0,submit,meta,saved
  const submitButton={disabled:false}
  const modal={open:true,close(){this.open=false}},els={
   '#box':modal,'#box form':{isConnected:true,elements:[submitButton],querySelector:()=>submitButton},
   '#paper':{files:[html]},'#answer':{files:[utf16]},'#uploadMsg':{scrollIntoView(){}}
  }
  const $=selector=>els[selector],popup=(title,body,callback)=>submit=callback
  const field=(name,body)=>body,subjectOptions=()=>'',sourceOptions=()=>'',sm=s=>s,uid=()=>'id',activeSubjectIds=[0]
  const bookPhotoFields=()=>({prepare:async()=>true})
  const deviceStore=async(id,files)=>{saved=files}
  const commitRecords=data=>{meta=data.m[0];return true},draw=()=>{}
  eval(code+'\n'+part('function newBook(toExam','function materials()')+'\nnewBook()')
  submit({n:'',j:'0',src:'test'})
  await new Promise(ok=>setImmediate(ok))
  assert.equal(modal.open,false)
  assert.equal(assetsBusy,0)
  assert.equal(meta.n,html.name)
  assert(meta.html&&meta.pair)
  assert(!JSON.stringify(meta).includes('<html>'))
  assert.deepEqual(saved,[html,utf16])
 }
 pair=stored
 await f.readBook(0)
 const pane=view[0].el
 assert.equal(pane.frame.text,source)
 assert.equal(view[1].page,1)
 assert(ink.hidden&&study.hidden)
 f.layout(2)
 assert(!ink.hidden&&study.hidden&&!view[1].el.hidden&&!view[0].el.hidden)
 assert.equal(view.active,1)
 view.palette.mode='write'
 f.layout(0)
 assert.equal(view.palette.mode,'')
 pair=[txt,html]
 await f.readBook(0,1)
 assert.equal(pane.frame,undefined)
 assert(ink.hidden&&study.hidden)
 f.layout(0)
 assert(!ink.hidden&&!study.hidden)
 f.layout(2)
 assert(!view[0].el.hidden&&!view[1].el.hidden&&!ink.hidden)
 pair=[html,utf16]
 await f.readBook(0,2)
 assert(ink.hidden&&study.hidden)
 assert.equal(view[0].el.frame.text,source)
 assert.equal(view[1].el.frame.text,source)
 assert.equal(frames,4)
 let resume,entered
 const pending=new Promise(ok=>entered=ok)
 D.m[0].pair=false
 pair=[{name:'slow.html',size:html.size,arrayBuffer(){entered();return new Promise(ok=>resume=ok)}}]
 const open=f.readBook(0)
 await Promise.race([pending,open.then(()=>assert.fail("Reader finished before loading the HTML"))])
 f.releaseReader()
 resume(await html.arrayBuffer())
 await open
 assert.equal(frames,4)
 console.log('PASS HTML selection, decoding, validation, storage, mixed documents and stale reads')
}
run().catch(e=>{console.error(e);process.exitCode=1})
