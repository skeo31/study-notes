// Dispatch pointer events to the same height control used by calendar and timer cards.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
const start=src.indexOf('function mountHeightControl('),end=src.indexOf('\n}',start)
assert(start>=0&&end>start)
const factory=Function('document','window','localStorage','safeGet','planAtOffset',src.slice(start,end+2)+'\nreturn mountHeightControl')

function create({saved,normal=200,min=44,max=430,rows=1,edge,autoScroll=true,cell,kind,planAtOffset,hidden=false}={}){
 const pref='height',storage=new Map(),window=new EventTarget()
 if(saved)storage.set(pref,String(saved))
 const localStorage={setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
 const flags=new Set()
 const grip={focus(){},setAttribute(k,v){this[k]=v},classList:{
  toggle(k,on){on?flags.add(k):flags.delete(k)},remove:k=>flags.delete(k)
 }}
 const bar={firstElementChild:grip},root={scrollTop:0},frames=new Map()
 let time=0,nextFrame=0,outer
 window.requestAnimationFrame=fn=>{frames.set(++nextFrame,fn);return nextFrame}
 window.cancelAnimationFrame=id=>frames.delete(id)
 function advance(n){
  for(let i=0;i<n;i++){
   time+=16
   const batch=[...frames.values()]
   frames.clear()
   for(const fn of batch)fn(time)
  }
 }
 if(edge){
  window.innerHeight=edge.height||800
  window.visualViewport=edge.visual
  window.getComputedStyle=el=>({overflowY:el.overflow||'visible'})
  outer=edge.root?root:{scrollTop:10,parentElement:root,overflow:'auto',getBoundingClientRect:()=>({bottom:edge.bottom||600})}
  bar.parentElement={parentElement:outer}
 }
 window.innerWidth=430
 const board={offsetWidth:hidden?0:300,isConnected:true,scrollTop:14,after(el){assert.equal(el,bar)}}
 const document={createElement:()=>bar,scrollingElement:root}
 if(cell){
  bar.getBoundingClientRect=()=>({top:100})
  board.contains=el=>el===cell
  document.elementsFromPoint=()=>[grip,cell,board]
 }
 const mount=factory(document,window,localStorage,k=>storage.get(k),planAtOffset)
 let size
 const measure=mount(board,{name:kind||(cell?'calResize':'logResize'),label:'기록',pref,step:10,rows,autoScroll,
  bounds:()=>({min,max,normal}),apply:x=>size=x})
 function pointer(type,y=0,id=1,x=100,at=100){
  const e=Object.assign(new Event(type,{cancelable:true}),{clientY:y,clientX:x,pointerId:id,pointerType:'touch',button:0})
  Object.defineProperty(e,'timeStamp',{value:at})
  if(type==='pointerdown')grip.onpointerdown(e)
  else window.dispatchEvent(e)
 }
 return {grip,board,bar,root,outer,advance,frames,window,down:(y=0)=>pointer('pointerdown',y),move:(y,id)=>pointer('pointermove',y,id),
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

for(const selector of ['.calDate','.event','.slots']){
 test('compact grip passes a tap to '+selector+' but keeps drag and cancellation separate',()=>{
  const taps=[]
  const cell={isConnected:true,matches:q=>q.split(',').includes(selector),
   click:()=>taps.push(selector),dataset:{day:'2026-12-31'},getBoundingClientRect:()=>({top:-452})}
  const a=create({cell,saved:150,planAtOffset:(day,y)=>taps.push([day,y])})
  a.down(92);a.up(93)
  assert.deepEqual(taps,selector==='.slots'?[['2026-12-31',544]]:[selector])
  assert.equal(a.size(),150)
  a.down(81);a.move(111);a.up(111)
  assert.equal(a.size(),180)
  a.down(90);a.cancel()
  a.down(112);a.up(112)
  a.down(90);cell.isConnected=false;a.up(90)
  assert.equal(taps.length,1)
 })
}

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
test('first input measures a newly visible panel before the observer runs',()=>{
 for(const action of ['keyboard','pointer']){
  const a=create({saved:130,hidden:true})
  a.key('End');a.down();a.up(100);a.grip.ondblclick({preventDefault(){}})
  assert.equal(a.saved(),'130')
  assert.equal(a.size(),undefined)
  a.board.offsetWidth=300
  if(action==='keyboard')a.key('ArrowDown')
  else{a.down();a.up(10)}
  assert.equal(a.size(),140)
  assert.equal(a.saved(),'140')
  assert.equal(a.grip['aria-valuenow'],140)
 }
})
test('hidden, disconnected or reshaped panels cannot save an interrupted drag',()=>{
 for(const action of ['hide','detach','resize','before-resize','orientationchange','hashchange']){
  const a=create({saved:130,edge:{}})
  a.down(480);a.move(560);a.advance(3)
  assert.ok(a.size()>130)
  if(action==='hide')a.board.offsetWidth=0
  if(action==='detach')a.board.isConnected=false
  if(action==='resize'||action==='before-resize')a.window.innerWidth=951
  if(['resize','hashchange','orientationchange'].includes(action))a.window.dispatchEvent(new Event(action))
  a.up(580)
  assert.equal(a.frames.size,0,action)
  assert.equal(a.saved(),'130',action)
  if(action==='detach')continue
  a.board.offsetWidth=300
  a.resize(140)
  assert.equal(a.size(),130,action)
  a.down(300);a.up(270)
  assert.equal(a.saved(),'100',action)
 }
})
test('mobile toolbar height changes alone keep a drag active',()=>{
 const a=create({saved:130,edge:{}})
 a.down(300);a.move(330)
 a.window.innerHeight-=40
 a.window.dispatchEvent(new Event('resize'))
 a.up(340)
 assert.equal(a.saved(),'170')
 assert.equal(a.size(),170)
})
test('invalid layout bounds cannot be applied or overwrite a saved size',()=>{
 for(const bounds of [{min:0,max:0,normal:0},{max:20},{normal:NaN}]){
  const a=create({saved:130,...bounds})
  a.key('Home');a.down();a.up(10)
  assert.equal(a.size(),undefined)
  assert.equal(a.saved(),'130')
 }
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

test('holding near the bottom expands the list and scrolls only the containing column until release',()=>{
 const a=create({edge:{bottom:600}})
 a.down(510);a.move(570)
 assert.equal(a.size(),260)
 a.advance(12)
 const end=a.size()
 assert(end>260);assert.equal(a.outer.scrollTop,10+end-260)
 assert.equal(a.board.scrollTop,14);assert.equal(a.root.scrollTop,0)
 assert.equal(a.saved(),undefined)
 a.up(570);a.advance(40)
 assert.equal(a.frames.size,0);assert.equal(a.size(),end);assert.equal(a.saved(),String(end))
})
test('mobile page and shorter visual viewport stop at the list limit',()=>{
 for(const edge of [{root:true,height:600},{bottom:800,visual:{height:550,offsetTop:50}}]){
  const a=create({edge,max:340})
  a.down(530);a.move(575);a.advance(120)
  assert.equal(a.size(),340);assert.equal(a.frames.size,0)
  assert.equal(a.outer.scrollTop,(edge.root?0:10)+340-245)
  a.up(575);assert.equal(a.saved(),'340')
 }
})
test('retreat, cancel, blur and removal stop edge scrolling without saving pending changes',()=>{
 for(const action of ['cancel','blur','detach']){
  const a=create({edge:{},saved:130})
  a.down(480);a.move(560);a.advance(10)
  assert(a.outer.scrollTop>10)
  a.move(559);const size=a.size();a.advance(4);assert.equal(a.size(),size)
  a.move(570);a.advance(4)
  if(action==='detach')a.board.isConnected=false
  else a[action]()
  a.advance(10)
  assert.equal(a.frames.size,0);assert.equal(a.saved(),'130')
  if(action!=='detach'){assert.equal(a.size(),130);assert.equal(a.outer.scrollTop,10)}
 }
})
test('a tap, a drag away from the edge and a self-resizing wide timetable do not auto-scroll',()=>{
 for(const [from,to,autoScroll] of [[580,581,true],[300,370,true],[500,580,false]]){
  const a=create({edge:{},autoScroll})
  a.down(from);a.move(to);const size=a.size()
  a.advance(60);assert.equal(a.size(),size);assert.equal(a.outer.scrollTop,10);assert.equal(a.frames.size,0)
  a.up(to)
 }
})
test('edge extension of a month accounts for all rows',()=>{
 const a=create({edge:{},rows:5,normal:72,max:108})
 a.down(520);a.move(570)
 const before=a.size()
 a.advance(10);assert(a.size()>before)
 assert.equal(a.outer.scrollTop,10+(a.size()-before)*5)
 a.up(570)
})

test('routine grip persists independent home and timer heights, clamps to content and resets',()=>{
 const storage=new Map(),window=new EventTarget()
 const document={createElement:()=>({firstElementChild:{setAttribute(k,v){this[k]=v},classList:{toggle(){}}}})}
 const mount=factory(document,window,{setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},k=>storage.get(k))
 const panel=()=>({isConnected:true,offsetWidth:300,firstElementChild:{offsetHeight:640},style:{},after(bar){this.bar=bar}})
 const home=panel(),timer=panel()
 const boards={'#home .routineBody':home,'#timer .routineBody':timer}
 class Observer{observe(){} disconnect(){}}
 const resize=Function('$','ResizeObserver','mountHeightControl','key','innerHeight',
  src.slice(src.indexOf('function mountReportResize('),src.indexOf('function weekCaption('))+';return mountPanelResize')
  (s=>boards[s],Observer,mount,'sn',800)
 const show=scope=>resize(scope,'routine','학습 루틴',54)
 const press=(board,key)=>board.bar.firstElementChild.onkeydown({key,preventDefault(){}})
 show('#home')
 show('#timer')
 assert.match(home.bar.innerHTML,/aria-label="학습 루틴 높이"/)
 assert.equal(home.style.height,'430px')
 press(home,'Home')
 assert.equal(home.style.height,'64px')
 assert.equal(storage.get('sn:home:routineHeight'),'64')
 assert.equal(timer.style.height,'430px')
 press(timer,'End')
 assert.equal(storage.get('sn:routineHeight'),'640')
 timer.firstElementChild.offsetHeight=200
 show('#timer')
 assert.equal(timer.style.height,'200px')
 show('#home')
 assert.equal(home.style.height,'64px')
 press(home,'Enter')
 assert.equal(home.style.height,'430px')
 assert.equal(storage.has('sn:home:routineHeight'),false)
})

for(const kind of ['logResize','routineResize','reportResize']){
 test(kind+' shares drag distance, snap and tap forwarding',()=>{
  let taps=0
  const cell={isConnected:true,matches:q=>q.split(',').includes('button'),click:()=>taps++}
  const a=create({kind,cell,saved:150})
  a.down(90);a.up(91)
  assert.equal(taps,1)
  a.down(90);a.move(120);assert.equal(a.size(),180)
  a.move(133);assert(a.snapped());a.up(140)
  assert.equal(a.saved(),undefined)
  a.down(90);a.cancel()
  assert.equal(taps,1)
 })
}
