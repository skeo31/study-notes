// Dispatch pointer events to the same height control used by calendar and timer cards.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
const start=src.indexOf('function mountHeightControl('),end=src.indexOf('\n}',start)
assert(start>=0&&end>start)
const factory=Function('document','window','localStorage','safeGet',src.slice(start,end+2)+'\nreturn mountHeightControl')

function create({saved,normal=200,min=44,max=430,rows=1}={}){
 const pref='height',storage=new Map(),window=new EventTarget()
 if(saved)storage.set(pref,String(saved))
 const localStorage={setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
 const flags=new Set()
 const grip={focus(){},setAttribute(k,v){this[k]=v},classList:{
  toggle(k,on){on?flags.add(k):flags.delete(k)},remove:k=>flags.delete(k)
 }}
 const bar={firstElementChild:grip}
 const board={offsetWidth:300,isConnected:true,after(el){assert.equal(el,bar)}}
 const mount=factory({createElement:()=>bar},window,localStorage,k=>storage.get(k))
 let size
 const measure=mount(board,{name:'logResize',label:'기록',pref,step:10,rows,
  bounds:()=>({min,max,normal}),apply:x=>size=x})
 function pointer(type,y=0,id=1,x=100,at=100){
  const e=Object.assign(new Event(type,{cancelable:true}),{clientY:y,clientX:x,pointerId:id,pointerType:'touch',button:0})
  Object.defineProperty(e,'timeStamp',{value:at})
  if(type==='pointerdown')grip.onpointerdown(e)
  else window.dispatchEvent(e)
 }
 return {grip,board,bar,down:()=>pointer('pointerdown'),move:(y,id)=>pointer('pointermove',y,id),
  up:y=>pointer('pointerup',y),cancel:()=>pointer('pointercancel'),blur:()=>pointer('blur'),
  tap:(at,x=100)=>{pointer('pointerdown',0,1,x,at);pointer('pointerup',0,1,x,at+25)},
  key:key=>grip.onkeydown({key,preventDefault(){}}),resize:n=>{normal=n;measure()},
  saved:()=>storage.get(pref),size:()=>size,snapped:()=>flags.has('atDefault')}
}

test('single 44px target with slider semantics and no separate buttons',()=>{
 const a=create()
 assert.match(a.bar.innerHTML,/role="slider".*tabindex="0".*aria-orientation="vertical"/)
 assert.doesNotMatch(a.bar.innerHTML,/<button/)
 assert.match(src,/\.heightControl \[role=slider\]\{[^}]*height:44px;[^}]*touch-action:none/)
 assert.match(a.grip['aria-valuetext'],/기본 높이/)
})

for(const rows of [1,4,5,6]){
 test('snap in screen pixels, hysteresis and auto height on resize, rows='+rows,()=>{
  const a=create({rows,normal:80,max:108,saved:60}),delta=20*rows
  a.down()
  a.move(delta-11);assert(a.size()<80&&!a.snapped())
  a.move(delta-9);assert.equal(a.size(),80);assert(a.snapped())
  a.move(delta+18);assert.equal(a.size(),80);assert(a.snapped())
  a.move(delta+19);assert(a.size()>80&&!a.snapped())
  a.move(delta+14);assert(a.size()>80&&!a.snapped())
  a.move(delta+8);a.up(delta+9)
  assert.equal(a.size(),80);assert(!a.snapped());assert.equal(a.saved(),undefined)
  a.resize(72);assert.equal(a.size(),72)
 })
}
test('fast crossing can catch the release band or move through in a single event',()=>{
 const a=create({saved:140})
 a.down();a.up(75);assert.equal(a.size(),200);assert.equal(a.saved(),undefined)
 a.down();a.move(40);a.up(-55);assert.equal(a.size(),145);assert.equal(a.saved(),'145')
 a.resize(210);assert.equal(a.size(),145)
})
test('default at either limit and minimum near the default remain reachable',()=>{
 for(const normal of [44,430]){
  const a=create({normal,saved:210}),sign=normal===44?1:-1
  a.down();a.up(normal-210-sign*60);assert.equal(a.size(),normal);assert.equal(a.saved(),undefined)
  a.down();a.move(16*sign);assert.equal(a.size(),normal)
  a.up(22*sign);assert.equal(a.size(),normal+22*sign)
 }
 const a=create({normal:50});a.down();a.up(-40);assert.equal(a.size(),44)
})
test('cancel, blur, unrelated pointer and detached controls never commit',()=>{
 const a=create({saved:140})
 a.down();a.move(60,2);assert.equal(a.size(),140)
 a.move(60);assert(a.snapped());a.cancel();assert.equal(a.size(),140);assert(!a.snapped())
 a.down();a.move(80);a.blur();assert.equal(a.size(),140)
 a.down();a.move(60);a.board.isConnected=false;a.up(60)
 assert.equal(a.saved(),'140')
})
test('keyboard, double click and local double tap restore automatic height',()=>{
 const a=create({saved:130})
 a.key('ArrowUp');assert.equal(a.size(),120)
 a.key('ArrowDown');assert.equal(a.size(),130)
 a.key('Home');assert.equal(a.size(),44)
 a.key('End');assert.equal(a.size(),430)
 a.key('Enter');assert.equal(a.size(),200);assert.equal(a.saved(),undefined)
 a.key('End');a.grip.ondblclick({preventDefault(){}});assert.equal(a.saved(),undefined)
 a.key('End');a.tap(10);a.tap(500);a.tap(680,150);assert.equal(a.saved(),'430')
 a.tap(870,148);assert.equal(a.saved(),undefined);assert.equal(a.size(),200)
})
