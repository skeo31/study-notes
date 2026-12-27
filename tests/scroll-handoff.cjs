// Exercise touch and trackpad handoff without relying on OS scroll chaining.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
const start=src.indexOf('function bindWeekScroll(')
assert.ok(start>0)
const bind=Function('document','getComputedStyle','requestAnimationFrame',src.slice(start,src.indexOf('\n}',start)+2)+'\nreturn bindWeekScroll')
function surface(y,outer,host='desk'){
 const node=(scrollTop=0)=>Object.assign(new EventTarget(),{scrollTop,scrollHeight:1100,clientHeight:400,overflowY:'auto',isConnected:true})
 const inner=node(y),document=node(),desk=node(),main=node(),frames=[]
 document.scrollingElement=node()
 const parent={desk,main,page:document.scrollingElement}[host]
 parent.scrollTop=outer
 inner.closest=s=>s==='.desk'?desk:main
 bind(document,el=>el,fn=>frames.push(fn))(inner)
 function emit(type,values={},cancelable=true){
  const e=Object.assign(new Event(type,{cancelable}),values)
  inner.dispatchEvent(e)
  return e.defaultPrevented
 }
 const touch=(type,y,x=10,cancelable=true)=>emit(type,{touches:[{clientY:y,clientX:x,identifier:2}]},cancelable)
 return {inner,parent,document,emit,touch,frames,begin:()=>touch('touchstart',10),move:(...args)=>touch('touchmove',...args),pos:()=>[inner.scrollTop,parent.scrollTop]}
}
test('at midnight a pull scrolls the outer pane for narrow, short and document layouts',()=>{
 for(const host of ['desk','main','page']){
  const a=surface(0,120,host)
  a.begin()
  assert(a.move(45))
  assert.deepEqual(a.pos(),[0,85])
  a.move(185)
  assert.deepEqual(a.pos(),[0,0])
 }
 const bounce=surface(-3,10)
 bounce.begin()
 bounce.move(40)
 assert.deepEqual(bounce.pos(),[0,0])
})
test('one continuous gesture uses only the remainder after reaching the top',()=>{
 const a=surface(20,100)
 a.begin()
 a.move(22)
 assert.deepEqual(a.pos(),[8,100])
 a.move(60)
 assert.deepEqual(a.pos(),[0,70])
 a.move(50)
 assert.deepEqual(a.pos(),[10,70])
 a.emit('touchcancel')
 assert(!a.move(80))
 assert.deepEqual(a.pos(),[10,70])
})
test('native scrolling, taps, pinch, horizontal pans and noncancelable events are left alone',()=>{
 const top=surface(60,0)
 top.begin()
 assert(!top.move(50))
 for(const action of [a=>a.move(5),a=>a.move(13,55),a=>a.move(20,10,false),a=>a.emit('touchmove',{touches:[{},{}]}),a=>a.emit('touchend')]){
  const a=surface(10,100)
  assert(!a.begin())
  assert(!action(a))
  assert(!a.move(70))
  assert.deepEqual(a.pos(),[10,100])
 }
})
test('trackpad passes residual motion up once, and respects zoom gestures',()=>{
 const a=surface(30,100)
 assert(!a.emit('wheel',{deltaY:-45,ctrlKey:true}))
 assert(!a.emit('wheel',{deltaY:-25}))
 assert(a.emit('wheel',{deltaY:-45}))
 assert.deepEqual(a.pos(),[0,85])
 assert(a.emit('wheel',{deltaY:-1,deltaMode:1}))
 assert.deepEqual(a.pos(),[0,69])
 assert(!a.emit('wheel',{deltaY:-50},false))
 assert(!a.emit('wheel',{deltaY:-10,deltaX:30}))
})
test('touching outside the timetable interrupts momentum, and no listener is bound in wide mode',()=>{
 const a=surface(0,200)
 a.begin()
 a.move(46)
 a.emit('touchend')
 assert.equal(a.frames.length,1)
 a.document.dispatchEvent(new Event('touchstart'))
 a.frames.shift()(performance.now()+20)
 assert.deepEqual(a.pos(),[0,164])
 assert.match(src,/if\(calendarWide.matches&&calendar\)[^]*?\}else if\(el\)\{\s*bindWeekScroll\(el\)/)
})
