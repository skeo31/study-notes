// Offline pointer gestures on the real timer button handler, with a deterministic clock.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const html=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
const start=html.indexOf('function bindTimerHold('),end=html.indexOf('function openDockTimer(',start)
assert(start>=0&&end>start,'timer hold handler')
const factory=Function('setTimeout','clearTimeout','performance','Date',html.slice(start,end)+'\nreturn bindTimerHold')

function fixture(){
 const pending=new Map(),button=new EventTarget()
 const doc=new EventTarget(),win=new EventTarget(),other=new EventTarget()
 // Element blur reaches the window in capture only. Node has no DOM ancestry.
 const add=win.addEventListener.bind(win)
 win.addEventListener=(type,fn,opts)=>{
  add(type,fn,opts)
  if(type==='blur'&&opts?.capture)doc.addEventListener('element-blur',fn,opts)
 }
 doc.defaultView=win
 doc.hidden=false
 button.ownerDocument=other.ownerDocument=doc
 let time=10000,serial=0,opens=0
 const now=()=>time
 function later(fn,ms){
  pending.set(++serial,{at:time+ms,fn})
  return serial
 }
 function advance(ms){
  const until=time+ms
  for(;;){
   const next=[...pending].sort((a,b)=>a[1].at-b[1].at)[0]
   if(!next||next[1].at>until)break
   const [id,{at,fn}]=next
   pending.delete(id)
   time=at
   fn()
  }
  time=until
 }
 button.isConnected=true
 button.setPointerCapture=button.releasePointerCapture=()=>{}
 const bind=factory(later,id=>pending.delete(id),{now},{now})
 bind(button,()=>opens++)
 function send(type,options={},target=button){
  const e=Object.assign(new Event(type,{cancelable:true}),{
   pointerId:1,isPrimary:true,pointerType:'touch',button:0,clientX:50,clientY:80,detail:type==='click'?1:0,...options
  })
  Object.defineProperty(e,'timeStamp',{value:time})
  // Node's EventTarget has no DOM ancestry. Run document capture before the
  // target, including when the newly opened timer has moved under the finger.
  let stopped=false
  e.stopImmediatePropagation=()=>{
   stopped=true
   Event.prototype.stopImmediatePropagation.call(e)
  }
  if(target.ownerDocument)target.ownerDocument.dispatchEvent(e)
  if(!stopped)target.dispatchEvent(e)
  return e
 }
 function tap(target=button){
  send('pointerdown',{},target)
  advance(50)
  send('pointerup',{},target)
  return send('click',{},target)
 }
 return {send,advance,tap,doc,win,other,button,get opens(){return opens}}
}

test('focus moving to the trigger and then the fold button preserves the hold and release guard',()=>{
 const a=fixture()
 a.send('pointerdown')
 a.send('element-blur',{},a.doc)
 a.advance(500)
 assert.equal(a.opens,1)
 a.send('element-blur',{},a.doc)
 a.send('pointerup')
 assert.ok(a.send('click').defaultPrevented)
 assert.ok(!a.tap().defaultPrevented)
})
test('a delayed activation of the hidden trigger cannot navigate away from the mini timer',()=>{
 const action=html.match(/<button type="button" class="timerTrigger[^>]*?onclick="([^"]+)"/)[1]
 const location={hash:'#home'},click=Function('document','location',action)
 click({getElementById:id=>id==='quickStudy'?{}:null},location)
 assert.equal(location.hash,'#home')
 click({getElementById:()=>null},location)
 assert.equal(location.hash,'timer')
})
test('a short tap leaves the timer button’s ordinary navigation intact',()=>{
 const a=fixture()
 a.send('pointerdown')
 a.advance(120)
 a.send('pointerup')
 assert.equal(a.send('click').defaultPrevented,false)
 a.advance(1000)
 assert.equal(a.opens,0)
})
test('500 ms opens once, consumes the release click and permits the next tap',()=>{
 const a=fixture()
 a.send('pointerdown')
 a.advance(499)
 assert.equal(a.opens,0)
 a.advance(1)
 assert.equal(a.opens,1)
 a.advance(1000)
 assert.equal(a.opens,1)
 a.send('pointerup')
 assert.ok(a.send('click').defaultPrevented)
 a.send('pointerdown')
 a.advance(60)
 a.send('pointerup')
 assert.equal(a.send('click').defaultPrevented,false)
 assert.equal(a.opens,1)
})
test('a fresh press restores navigation even when the browser skipped the release click',()=>{
 const a=fixture()
 a.send('pointerdown')
 a.advance(500)
 a.send('pointerup')
 a.send('pointerdown')
 a.advance(50)
 a.send('pointerup')
 assert.equal(a.send('click').defaultPrevented,false)
 assert.equal(a.opens,1)
})
test('movement over 10 px, pointer cancellation or lost capture cancels without swallowing the next tap',()=>{
 for(const [type,options] of [['pointermove',{clientX:61}],['pointermove',{clientY:69}],['pointermove',{clientX:58,clientY:88}],['pointercancel',{}],['lostpointercapture',{}]]){
  const a=fixture()
  a.send('pointerdown')
  a.advance(400)
  a.send(type,options)
  a.advance(200)
  assert.equal(a.opens,0,type)
  if(type==='pointermove'){
   a.send('pointerup')
   assert.ok(a.send('click').defaultPrevented)
  }
  assert.equal(a.tap().defaultPrevented,false)
  a.advance(1000)
  assert.equal(a.opens,0,type)
 }
})
test('right-clicking does not open the timer',()=>{
 const a=fixture(),right={pointerType:'mouse',button:2}
 a.send('pointerdown',right)
 a.advance(800)
 a.send('pointerup',right)
 assert.equal(a.opens,0)
})
test('a small drift inside the hold tolerance still allows the timer to open',()=>{
 const a=fixture()
 a.send('pointerdown')
 a.advance(200)
 a.send('pointermove',{clientX:56,clientY:88})
 a.advance(300)
 assert.equal(a.opens,1)
})
test('window blur and document visibility changes cancel even after a quick return',()=>{
 for(const type of ['blur','visibilitychange']){
  const a=fixture()
  a.send('pointerdown')
  a.advance(400)
  if(type==='blur')a.send(type,{},a.win)
  else{
   a.doc.hidden=true
   a.send(type,{},a.doc)
   a.doc.hidden=false
   a.send(type,{},a.doc)
  }
  a.advance(200)
  assert.equal(a.opens,0,type)
  assert.equal(a.tap().defaultPrevented,false)
 }
})
test('a second finger anywhere in the document cancels the hold and cannot start its own',()=>{
 for(const place of ['other','button']){
  const a=fixture()
  a.send('pointerdown')
  a.advance(300)
  a.send('pointerdown',{pointerId:2,isPrimary:false},a[place])
  a.advance(600)
  assert.equal(a.opens,0)
  a.send('pointerup',{pointerId:2,isPrimary:false},a[place])
  a.send('pointerup')
  assert.equal(a.send('click').defaultPrevented,true)
  assert.equal(a.tap().defaultPrevented,false)
 }
})
test('a mobile release retargeted to a newly displayed control cannot trigger that control',()=>{
 const a=fixture()
 let clicks=0
 a.other.addEventListener('click',()=>clicks++)
 a.send('pointerdown')
 a.advance(500)
 assert.equal(a.opens,1)
 a.send('pointerup',{},a.other)
 a.advance(200)
 assert.ok(a.send('click',{pointerType:''},a.other).defaultPrevented)
 assert.equal(clicks,0)
 assert.equal(a.tap(a.other).defaultPrevented,false)
 assert.equal(clicks,1)
})
test('Shift+Enter opens once without repeating or hijacking ordinary Enter',()=>{
 const a=fixture()
 assert.equal(a.send('keydown',{key:'Enter'}).defaultPrevented,false)
 assert.equal(a.opens,0)
 a.send('pointerdown')
 a.advance(200)
 for(const repeat of [false,true]){
  assert.ok(a.send('keydown',{key:'Enter',shiftKey:true,repeat}).defaultPrevented)
  assert.equal(a.opens,1)
 }
 a.advance(500)
 assert.equal(a.opens,1)
})
test('a keyboard click after a hold is never mistaken for a touch release',()=>{
 const a=fixture()
 a.send('pointerdown')
 a.advance(500)
 a.send('pointerup')
 assert.equal(a.send('click',{pointerType:'',detail:0},a.other).defaultPrevented,false)
})
