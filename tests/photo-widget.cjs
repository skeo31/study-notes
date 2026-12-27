// Exercise photo lifecycle and IndexedDB revision checks without a user photo.
const assert=require('node:assert/strict')
const {getEventListeners}=require('node:events')
const viewport=new EventTarget()
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
const start=src.indexOf('const homePhotoKey='),end=src.indexOf('let db,view=[],bookIndex',start)
assert(start>=0&&end>start)
let stored,root,revision=0,paused,proceed,refuse=false,confirmed=false,box
function canvas(){
 return {clientWidth:320,isConnected:true,style:{setProperty(){}},setPointerCapture(){},
  getBoundingClientRect(){return {width:320,height:320*this.height/this.width}},
  getContext(){return {drawImage:(_,x,y,w,h)=>{this.rect=[x,y,w,h]}}}}
}
// Like an HTML range input, clamp assignments even when the user has not dragged it.
function slider(min=0,max=100){
 return {min,max,nextElementSibling:{},get value(){return String(this.number)},
  set value(v){this.number=Math.min(this.max,Math.max(this.min,Math.round(v)))}}
}
function popup(title,html){
 assert.equal(title,'사진 편집')
 const controls={canvas:canvas(),'.photoHeight':slider(),'.photoZoom':slider(100,400),
  '.photoReset':{},'.photoRemove':{}}
 const form={querySelector:s=>controls[s]}
 box=Object.assign(new EventTarget(),{html,open:true,close(){this.open=false;this.dispatchEvent(new Event('close'))},
  querySelector:s=>s==='form'?form:controls[s],submit(){form.onsubmit({preventDefault(){}});assert(!this.open)}})
 return controls
}
const urls=new Set(),blobs=new Map(),urlAPI={
 createObjectURL(blob){const url=URL.createObjectURL(blob);urls.add(url);blobs.set(url,blob);return url},
 revokeObjectURL(url){URL.revokeObjectURL(url);urls.delete(url);blobs.delete(url)}
}
const env={
 window:viewport,requestAnimationFrame:fn=>fn(),
 URL:urlAPI,key:'qa',uid:()=>String(++revision),confirm:()=>confirmed,popup,$:s=>s==='#box'?box:root,
 getComputedStyle:img=>({maxHeight:img.maxHeight+'px',paddingInlineStart:'12px',paddingInlineEnd:'12px'}),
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
async function mount(width=320,maxHeight=360){
 if(root)root.isConnected=false
 const controls={'.photoView':{style:{setProperty(k,v){this[k]=v}},setAttribute(k,v){this[k]=v}},
  '.photoPanel':{hidden:true},input:{click(){this.picked=true}},small:{},'.photoAdd':{},'.photoTools':{},'.photoChange':{},'.photoEdit':{},canvas:canvas(),img:{
  naturalWidth:960,naturalHeight:720,clientWidth:width,maxHeight,
  async decode(){this.content=await blobs.get(this.src).text()},removeAttribute(){this.src=''}
 }}
 root={isConnected:true,clientWidth:width,querySelector:s=>controls[s],querySelectorAll:()=>['.photoView','.photoAdd','.photoChange','.photoEdit'].map(s=>controls[s])}
 const owner=root
 controls.img.closest=selector=>{assert.equal(selector,'#homePhotoWidget');return owner}
 controls.img.parentElement=controls.canvas.parentElement=controls['.photoView']
 await app.mountPhotoWidget()
 return controls
}
async function settle(){await new Promise(ok=>setImmediate(ok));assert.equal(urls.size,0)}
function edit(c){
 c['.photoEdit'].onclick()
 assert.ok(box.open)
 assert.match(box.html,/사진 삭제/)
 return {preview:box.querySelector('canvas'),zoom:box.querySelector('.photoZoom'),height:box.querySelector('.photoHeight'),
  reset:box.querySelector('.photoReset'),remove:box.querySelector('.photoRemove')}
}
function checkPhoto(c){
 const view=c['.photoView'],panel=c['.photoPanel']
 assert.equal(view.hidden,false)
 assert.equal(view.disabled,false)
 assert.ok(c['.photoAdd'].hidden)
 assert.equal(view['aria-expanded'],'false')
 assert.ok(panel.hidden)
 view.onclick()
 assert.equal(view['aria-expanded'],'true')
 assert.ok(!panel.hidden&&!c['.photoTools'].hidden)
 assert.match(c.small.textContent,/이 기기의 브라우저/)
 view.onclick()
 assert.ok(panel.hidden)
 view.onclick();view.onkeydown({key:'Escape'})
 assert.ok(panel.hidden)
 view.onclick()
}
async function cropChecks(c){
 const before=structuredClone(stored)
 assert.equal(c.img.hidden,false)
 assert.ok(c.canvas.hidden)
 const {height,preview,zoom}=edit(c)
 assert.deepEqual(preview.rect,[0,0,960,720])
 assert.equal(height.nextElementSibling.textContent,'240px')
 height.value=120; height.oninput()
 assert.deepEqual(preview.rect,[0,180,960,360])
 const point=(pointerId,clientX,clientY=0)=>({pointerId,button:0,clientX,clientY})
 preview.onpointerdown(point(1,0))
 preview.onpointerdown(point(2,50))
 preview.onpointermove(point(2,100))
 assert.equal(zoom.nextElementSibling.textContent,'200%')
 assert.deepEqual(preview.rect,[240,270,480,180])
 preview.onpointerup(point(2,100))
 preview.onpointermove(point(1,80,30))
 preview.onpointercancel(point(1,80,30))
 preview.onpointermove(point(1,240))
 assert.deepEqual(preview.rect,[120,225,480,180])
 assert.deepEqual(stored,before)
 box.submit(); await settle()
 assert.notEqual(stored.revision,before.revision)
 assert.deepEqual(stored.bytes,before.bytes)
 assert.ok(c.img.hidden&&!c.canvas.hidden)
 checkPhoto(c)
 assert.deepEqual(c.canvas.rect,preview.rect)
 const cropped=structuredClone(stored)
 c=await mount(); await settle()
 assert.deepEqual(c.canvas.rect,preview.rect)
 checkPhoto(c)
 const again=edit(c)
 assert.deepEqual(again.preview.rect,preview.rect)
 again.reset.onclick()
 assert.deepEqual(again.preview.rect,[0,0,960,720])
 box.close()
 assert.deepEqual(stored,cropped)
 edit(c).reset.onclick()
 box.submit(); await settle()
 assert.ok(!stored.crop&&!c.img.hidden&&c.canvas.hidden)
 assert.deepEqual(stored.bytes,before.bytes)
 // A newer tab wins even if this tab already has a crop dialog open.
 const next=edit(c)
 next.zoom.value=150; next.zoom.oninput()
 const other={bytes:before.bytes,revision:'other'}
 assert.ok(await app.replaceHomePhoto(stored.revision,other))
 box.submit(); await settle()
 assert.match(c.small.textContent,/다른 탭/)
 assert.deepEqual(stored,other)
 return c
}
async function responsiveCropChecks(){
 const bytes=structuredClone(stored.bytes)
 let c=await mount(300),editor=edit(c)
 editor.height.value=200;editor.height.oninput()
 box.submit();await settle()
 assert.equal(stored.crop.ratio,1.5)
 c=await mount(600)
 editor=edit(c)
 assert.equal(editor.height.nextElementSibling.textContent,'360px')
 editor.zoom.value=125;editor.zoom.oninput()
 assert.deepEqual(editor.preview.rect,[96,104,768,512])
 box.submit();await settle()
 assert.equal(stored.crop.ratio,1.5)
 editor=edit(c)
 const point=(pointerId,clientX)=>({pointerId,button:0,clientX,clientY:0})
 editor.preview.onpointerdown(point(1,0))
 editor.preview.onpointerdown(point(2,100))
 editor.preview.onpointermove(point(2,160))
 editor.preview.onpointerup(point(2,160))
 editor.preview.onpointerup(point(1,0))
 assert.deepEqual(editor.preview.rect,[240,200,480,320])
 box.submit();await settle()
 assert.equal(stored.crop.ratio,1.5)
 assert.equal(stored.crop.zoom,2)

 // A rotation rebuilds the widget with new bounds while the same editor stays open.
 editor=edit(c)
 c=await mount(301,240)
 viewport.dispatchEvent(new Event('resize'))
 assert.equal(editor.height.nextElementSibling.textContent,'201px')
 assert.equal(Number(editor.height.max),240)
 editor.zoom.value=125;editor.zoom.oninput()
 assert.deepEqual(editor.preview.rect,[96,104,768,512])
 editor.height.value=150;editor.height.oninput()
 box.submit();await settle()
 assert.equal(stored.crop.ratio,301/150)
 assert.equal(stored.crop.zoom,1.25)
 assert.equal(getEventListeners(viewport,'resize').length,0)

 // With no crop, the original ratio survives both the height cap and panning.
 c=await mount(600,300)
 editor=edit(c)
 editor.reset.onclick()
 editor.preview.onkeydown({key:'ArrowRight',preventDefault(){}})
 assert.deepEqual(editor.preview.rect,[0,0,960,720])
 editor.zoom.value=125;editor.zoom.oninput()
 assert.deepEqual(editor.preview.rect,[96,72,768,576])
 editor.reset.onclick()
 box.submit();await settle()
 assert.equal(stored.crop,null)
 assert.deepEqual(stored.bytes,bytes)
 return mount()
}
async function run(){
 assert.match(app.photoWidget(),/이 기기의 브라우저/)
 assert.match(app.photoWidget(),/사진 변경.*사진 편집/)
 assert.doesNotMatch(app.photoWidget(),/photoRemove|사진 삭제/)
 for(const bad of [new File(['<svg/>'],'test.svg',{type:'image/svg+xml'}),new File(['oops'],'test.jpg',{type:'image/jpeg'}),{size:33*1024*1024}])
  await assert.rejects(app.homePhotoBytes(bad))
 const load=(c,name)=>{c.input.files=[file(name)];c.input.onchange()}
 let c=await mount()
 assert.ok(c['.photoView'].hidden&&!c['.photoPanel'].hidden&&!c['.photoAdd'].hidden)
 assert.match(app.photoWidget(),/class="photoView"[^>]*aria-expanded="false"[^>]*hidden>[\s\S]*?<canvas[^>]*><\/canvas>\s*<\/button>\s*<div class="photoPanel" id="photoPanel" hidden>/)
 // The expanded card owns the outline and both the original and crop meet the panel flush.
 assert.match(src,/#homePhotoWidget\.card:has\(>\.photoPanel:not\(\[hidden\]\)\)\{background:var\(--surface\)/)
 assert.match(src,/#homePhotoWidget \.photoView\[aria-expanded=true\]\{border-bottom-left-radius:0;border-bottom-right-radius:0\}/)
 assert.match(src,/#homePhotoWidget \.photoView :is\(img,canvas\)\{border-radius:inherit\}/)
 assert.doesNotMatch(src,/\.photoPanel\{[^}]*(?:margin|border-radius|background):|\.photoView[^{]*\+\.photoPanel\{[^}]*margin-top:/)
 load(c,'old');await settle()
 assert.equal(c.img.content,'old')
 checkPhoto(c)
 const prior=structuredClone(stored)
 assert(prior.bytes instanceof ArrayBuffer)
 c['.photoChange'].onclick()
 assert.ok(c.input.picked)
 paused=new Promise(ok=>proceed=ok)
 load(c,'new')
 for(let i=0;i<10;i++)c=await mount()
 assert(c['.photoAdd'].disabled)
 proceed();await settle()
 assert.equal(c.img.content,'new')
 assert.equal(await app.replaceHomePhoto(prior.revision,null),false)
 c=await mount();await settle()
 assert.equal(c.img.content,'new')
 c=await cropChecks(c)
 c=await responsiveCropChecks()
 refuse=true
 load(c,'failed');await settle()
 assert.equal(c.img.content,'new')
 assert.match(c.small.textContent,/저장 공간/)
 assert.ok(!c['.photoPanel'].hidden)
 refuse=false
 const {remove}=edit(c)
 remove.onclick();await settle()
 assert.ok(box.open&&stored)
 confirmed=true
 remove.onclick();await settle()
 assert.ok(!box.open)
 assert.equal(stored,undefined)
 assert(!c['.photoAdd'].hidden)
 assert.ok(!c['.photoPanel'].hidden&&c['.photoView'].hidden)
 stored={revision:'broken',bytes:new ArrayBuffer(0)}
 c=await mount()
 assert.ok(c['.photoView'].hidden&&!c['.photoPanel'].hidden&&!c['.photoTools'].hidden)
 assert.match(c.small.textContent,/열 수 없어요/)
 console.log('PASS image types, change, height, pinch, drag, crop, reset, rotation, zoom across widget sizes, redraw, stale revision, write failure, removal and URL cleanup')
}
run().catch(e=>{console.error(e);process.exitCode=1})
