// Exercise photo lifecycle and IndexedDB revision checks without a user photo.
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
const start=src.indexOf('const homePhotoKey='),end=src.indexOf('let db,view=[],bookIndex',start)
assert(start>=0&&end>start)
let stored,root,revision=0,paused,proceed,refuse=false
const urls=new Set(),blobs=new Map(),urlAPI={
 createObjectURL(blob){const url=URL.createObjectURL(blob);urls.add(url);blobs.set(url,blob);return url},
 revokeObjectURL(url){URL.revokeObjectURL(url);urls.delete(url);blobs.delete(url)}
}
const env={
 URL:urlAPI,key:'qa',uid:()=>String(++revision),confirm:()=>true,$:()=>root,
 bookPhotoRaster:async({file,turn},size)=>{
  assert.equal(turn,0);assert.equal(size,1280)
  if(paused)await paused
  return {toBlob(ok,type){assert.equal(type,'image/jpeg');ok(new Blob([file.name],{type}))}}
 },
 deviceStore:async k=>{assert.deepEqual(k,['homePhoto','qa']);return structuredClone(stored)},
 withBooks(mode,work){
  assert.equal(mode,'readwrite')
  const tx={objectStore(name){
   assert.equal(name,'books')
   return {
    get(k){
     assert.deepEqual(k,['homePhoto','qa'])
     const req={result:structuredClone(stored)}
     queueMicrotask(()=>{
      if(refuse){tx.error=new DOMException('full','QuotaExceededError');tx.onabort();return}
      req.onsuccess();tx.oncomplete()
     })
     return req
    },
    put(v,k){assert.deepEqual(k,['homePhoto','qa']);stored=structuredClone(v)},
    delete(k){assert.deepEqual(k,['homePhoto','qa']);stored=undefined}
   }
  }}
  return work(tx)
 }
}
const app=Function(...Object.keys(env),src.slice(start,end)+';return {photoWidget,mountPhotoWidget,homePhotoBytes,replaceHomePhoto}')(...Object.values(env))
const file=name=>new File([new Uint8Array([255,216,255,224])],name,{type:'image/jpeg'})
async function mount(){
 if(root)root.isConnected=false
 const controls={'input':{},'small':{},'.photoAdd':{},'.photoTools':{},'.photoChange':{},'.photoRemove':{},img:{
  async decode(){this.content=await blobs.get(this.src).text()},removeAttribute(){this.src=''}
 }}
 root={isConnected:true,querySelector:s=>controls[s],querySelectorAll:()=>['.photoAdd','.photoChange','.photoRemove'].map(s=>controls[s])}
 await app.mountPhotoWidget()
 return controls
}
async function settle(){await new Promise(ok=>setImmediate(ok));assert.equal(urls.size,0)}
async function run(){
 assert.match(app.photoWidget(),/이 기기의 브라우저/)
 for(const bad of [new File(['<svg/>'],'test.svg',{type:'image/svg+xml'}),new File(['oops'],'test.jpg',{type:'image/jpeg'}),{size:33*1024*1024}])
  await assert.rejects(app.homePhotoBytes(bad))
 const load=(c,name)=>{c.input.files=[file(name)];c.input.onchange()}
 let c=await mount()
 load(c,'old');await settle()
 assert.equal(c.img.content,'old')
 const prior=structuredClone(stored)
 assert(prior.bytes instanceof ArrayBuffer)
 paused=new Promise(ok=>proceed=ok)
 load(c,'new')
 for(let i=0;i<10;i++)c=await mount()
 assert(c['.photoAdd'].disabled)
 proceed();await settle()
 assert.equal(c.img.content,'new')
 assert.equal(await app.replaceHomePhoto(prior.revision,null),false)
 c=await mount();await settle()
 assert.equal(c.img.content,'new')
 refuse=true
 load(c,'failed');await settle()
 assert.equal(c.img.content,'new')
 assert.match(c.small.textContent,/저장 공간/)
 refuse=false
 c['.photoRemove'].onclick();await settle()
 assert.equal(stored,undefined)
 assert(!c['.photoAdd'].hidden)
 console.log('PASS image types, local storage, redraw, stale revision, write failure, removal and URL cleanup')
}
run().catch(e=>{console.error(e);process.exitCode=1})
