// Drive the shared handle events and the actual two-column layout functions.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function fn(name){
 const start=src.indexOf('function '+name+'('),end=src.indexOf('\n}',start)
 assert(start>=0&&end>start,name)
 return src.slice(start,end+2)
}
const bind=Function('window','document','getComputedStyle','innerHeight','requestAnimationFrame','cancelAnimationFrame',
 fn('bindOrderList')+'\nreturn bindOrderList')
function fire(node,type,target,props={}){
 const event=Object.assign(new Event(type,{cancelable:true}),props)
 Object.defineProperty(event,'target',{value:target})
 node.dispatchEvent(event)
 return event.defaultPrevented
}
function fixture(heights=[48,48,48],bottom=400){
 const window=new EventTarget(),document={scrollingElement:{scrollTop:0}}
 const frames=new Map(),moves=[],revealed=[]
 let next=0
 function frame(){
  const pending=[...frames.values()]
  frames.clear()
  pending.forEach(f=>f())
 }
 const flags=()=>({set:new Set(),add(k){this.set.add(k)},remove(k){this.set.delete(k)}})
 const pane={scrollHeight:800,clientHeight:bottom,scrollTop:0,getBoundingClientRect:()=>({top:0,bottom})}
 const list=Object.assign(new EventTarget(),{classList:flags(),parentElement:pane,isConnected:true})
 const rows=list.children=heights.map((height,i)=>{
  const top=60+heights.slice(0,i).reduce((a,b)=>a+b,0)
  const h=Object.assign(new EventTarget(),{
   closest:s=>s==='.orderHandle'?h:null,
   setPointerCapture(id){this.id=id},hasPointerCapture(id){return this.id===id},
   releasePointerCapture(){delete this.id},scrollIntoView(){revealed.push(i)}
  })
  return {handle:h,center:top+height/2,classList:flags(),style:{},contains:el=>el===h,
   getBoundingClientRect:()=>({top:top-pane.scrollTop,bottom:top+height-pane.scrollTop,height}),
   querySelector:s=>s==='.orderHandle'?h:null}
 })
 bind(window,document,()=>({overflowY:'auto'}),500,f=>{frames.set(++next,f);return next},id=>frames.delete(id))(
  list,(from,to)=>{moves.push([from,to])})
 const other={closest:()=>null}
 const down=(i,button=0,target=rows[i].handle)=>fire(list,'pointerdown',target,{
  button,pointerId:1,isPrimary:true,clientY:rows[i].center-pane.scrollTop})
 const pointer=(i,type,y,id=1)=>fire(rows[i].handle,type,rows[i].handle,{pointerId:id,clientY:y})
 function clean(){
  assert.equal(frames.size,0)
  assert.equal(list.classList.set.size,0)
  for(const row of rows){
   assert.equal(row.classList.set.size,0)
   assert.equal(row.handle.id,undefined)
   assert.ok(!row.style.transform)
  }
 }
 return {window,list,pane,rows,moves,other,revealed,down,frame,clean,
  key:(i,key)=>fire(list,'keydown',rows[i]?.handle||other,{key}),
  move:(i,y,id)=>pointer(i,'pointermove',y,id),
  up:(i,y,id)=>pointer(i,'pointerup',y,id),
  cancel:(i,type)=>pointer(i,type,0)}
}
test('pointer drag previews then commits once at either end, even with only two rows',()=>{
 for(const sizes of [[48,48],[48,48,48],[44,68,90],[90,68,44]]){
  for(const [from,to] of [[0,sizes.length-1],[sizes.length-1,0]]){
   const a=fixture(sizes),y=a.rows[to].center
   assert.ok(a.down(from))
   a.move(from,y,2);a.up(from,y,2)
   assert.equal(a.rows[from].handle.id,1)
   assert.ok(!a.rows[from].style.transform)
   a.move(from,y)
   assert.ok(a.rows[from].style.transform)
   assert.deepEqual(a.moves,[])
   a.up(from,y);a.up(from,y)
   assert.deepEqual(a.moves,[[from,to]],JSON.stringify({sizes,from,to}))
   a.clean()
  }
 }
})
test('non-handle taps, secondary buttons and clicks without movement leave order unchanged',()=>{
 const a=fixture()
 assert.ok(!a.down(0,0,a.other))
 assert.ok(!a.down(0,2))
 a.down(1);a.up(1,a.rows[1].center)
 assert.deepEqual(a.moves,[])
 a.clean()
 assert.ok(!fixture([48]).down(0))
})
test('arrows move exactly one row, stop at boundaries and are ignored mid-drag',()=>{
 const a=fixture()
 assert.ok(!a.key(-1,'ArrowDown'))
 assert.ok(!a.key(1,'Tab'))
 a.key(0,'ArrowUp');a.key(2,'ArrowDown')
 assert.ok(a.key(1,'ArrowDown'))
 assert.ok(a.key(1,'ArrowUp'))
 a.down(0);a.key(0,'ArrowDown');a.up(0,a.rows[0].center)
 assert.deepEqual(a.moves,[[1,2],[1,0]])
 assert.deepEqual(a.revealed,[2,0])
 a.clean()
})
test('pointer cancellation, lost capture, blur, Escape and unmount discard the preview',()=>{
 for(const reason of ['pointercancel','lostpointercapture','blur','Escape','detach']){
  const a=fixture()
  a.down(1);a.move(1,40)
  if(reason==='blur')a.window.dispatchEvent(new Event('blur'))
  else if(reason==='Escape')fire(a.window,'keydown',a.window,{key:'Escape'})
  else if(reason==='detach'){a.list.isConnected=false;a.frame()}
  else a.cancel(1,reason)
  a.up(1,40)
  a.clean()
  assert.deepEqual(a.moves,[],reason)
 }
})
test('edge drag scrolls its own pane and includes the distance scrolled in the drop',()=>{
 const a=fixture([48,48,48,48,48],180)
 a.down(0);a.move(0,172)
 for(let i=0;i<12;i++)a.frame()
 assert.ok(a.pane.scrollTop>0)
 a.up(0,172)
 assert.deepEqual(a.moves,[[0,4]])
 a.clean()
})
function columns(order,hidden=[],reveal=false){
 const visible=Object.fromEntries(order.map(k=>[k,!hidden.includes(k)]))
 const layout={order,visible}
 return Function('layouts','showWidget','revealSubjectReport',fn('homeColumns')+'\n'+fn('timerColumns')+
  '\nreturn {homeColumns,timerColumns}')({widget:layout,timerWidget:layout},k=>visible[k],reveal)
}
test('the divider stays put when changing the date mode or hiding widgets',()=>{
 const cards={calendar:'C',tasks:'T',memo:'M',photo:'P',scores:'',trend:'G'}
 const order=['photo','memo','scores','calendar','tasks','split','trend']
 const {homeColumns}=columns(order,['memo'])
 for(const mode of [0,1,2]){
  assert.deepEqual(homeColumns(cards,mode),{first:'PCT',second:'G',nested:mode===1})
  assert.deepEqual(columns(['calendar','tasks','split','memo'],['calendar']).homeColumns(cards,mode),
   {first:'T',second:'M',nested:false})
  assert.deepEqual(columns(['calendar','split','tasks'],['tasks','calendar']).homeColumns(cards,mode),
   {first:'',second:'',nested:false})
 }
})
test('a weekly calendar shares the left pane with visible cards above or below it',()=>{
 const cards={calendar:'C',tasks:'T',memo:'M',scores:''}
 assert.deepEqual(columns(['calendar','tasks','split','memo']).homeColumns(cards,1),{first:'CT',second:'M',nested:true})
 assert.deepEqual(columns(['tasks','calendar','memo','split']).homeColumns(cards,1),{first:'TCM',second:'',nested:true})
 assert.deepEqual(columns(['calendar','scores','split','tasks']).homeColumns(cards,1),{first:'C',second:'T',nested:false})
 assert.deepEqual(columns(['calendar','split','memo'],['calendar']).homeColumns(cards,1),{first:'',second:'M',nested:false})
})
test('timer cards do not change columns when a hidden report is temporarily revealed',()=>{
 const order=['routine','logs','split','subjects','rank'],called=[]
 const render=Object.fromEntries(order.filter(k=>k!=='split').map(k=>[k,()=>{called.push(k);return k[0].toUpperCase()}]))
 assert.deepEqual(columns(order,['logs']).timerColumns(render),['R','SR'])
 assert.deepEqual(called,['routine','subjects','rank'])
 called.length=0
 assert.deepEqual(columns(order,order).timerColumns(render),['',''])
 assert.deepEqual(called,[])
 assert.deepEqual(columns(order,order,true).timerColumns(render),['','S'])
 assert.deepEqual(called,['subjects'])
 assert.deepEqual(columns(['split','logs','rank']).timerColumns(render),['','LR'])
 assert.deepEqual(columns(['logs','subjects','split']).timerColumns(render),['LS',''])
})
test('mini timer follows the dock without repositioning the Duo rail or shifting the page',()=>{
 assert.doesNotMatch(src,/#home #quickStudy|--timer-room|quickCompact/)
 assert.match(src,/body>nav:has\(>#quickStudy\)>:not\(#quickStudy\)\{display:none/)
 assert.doesNotMatch(src,/--bar-width|body:has\(>nav>#quickStudy\)|\.ios-duo body>nav:has\(>#quickStudy\)/)
 assert.match(src,/\.ios-duo body nav\{[^}]*container-name:duo-rail;[^}]*flex-direction:column;[^}]*width:52px/)
 const rail=src.slice(src.indexOf('@container duo-rail'),src.indexOf('#studyGuide[open]'))
 assert.match(rail,/#quickStudy\{[^}]*grid-template-columns:minmax\(0,1fr\);[^}]*height:332px/)
 assert.match(rail,/\.quickTimes\{display:none\}/)
 assert.match(rail,/\.railTimes\{\s*display:grid;/)
 assert.match(rail,/\.primary\{[^}]*width:44px;/)
})

test('light canvas and opaque calendar retain the scrolling surface',()=>{
 assert.match(src,/@media screen and \(prefers-color-scheme:light\)\{\s*:root\{--canvas:#eceef2;--surface:#fff/)
 assert.match(src,/\.calendarBox:has\(\.week\)\{\s*background:var\(--surface\);[^}]*overflow:clip/)
 assert.match(src,/\.calendarBox>\.toolbar,#home \.calendarBox \.calResize\{background:var\(--surface\)/)
})
test('dock, timer, popovers and tools share accessible glass without filtering content cards',()=>{
 const css=src.slice(src.indexOf('/* One material per floating'),src.indexOf(' #quickStudy .quickTimes{flex-direction'))
 const group=css.match(/:is\(body>nav,([^)]*)\)\{/)[1].split(',')
 assert.doesNotMatch(group.join(','),/#quickStudy/,'avoid filtering the dock twice')
 for(const key of ['dialog#bookMenu','#reader .inkDock','#reader .deskMenu','#reader .readMenu','#omr .omrJump','#box .glassSample'])assert.ok(group.includes(key))
 assert.doesNotMatch(css,/\.card|opacity:/)
 assert.match(css,/-webkit-backdrop-filter:var\(--glass-filter\);backdrop-filter:var\(--glass-filter\)/)
 assert.match(css,/--clear-step:clamp\(0,var\(--glass-level,13\) - 20,10\)/)
 assert.match(css,/--glass-filter:blur\(calc\(18px - 1.2px \* var\(--clear-step\)/)
 assert.match(css,/--transmission:calc\(var\(--glass-level,13\) - var\(--clear-step\) \* \.55 - var\(--extra-clear\) \* \.8\)/)
 assert.match(css,/prefers-reduced-transparency:reduce[^{}]*prefers-contrast:more[^{}]*forced-colors:active[^{}]*\{[^}]*background:var\(--surface\)[^}]*-webkit-backdrop-filter:none;backdrop-filter:none/)
 assert.match(css,/--veil:calc\(1 - var\(--transmission\) \* var\(--glass-unit\)/)
 const units=Array.from(css.matchAll(/--glass-unit:([.0-9]+)/g),m=>+m[1])
 assert.deepEqual(units,[.034,.024])
 for(const u of units){
  assert.ok(20*u<24.5*u&&24.5*u<1)
  let previous=0
  for(let level=1;level<=50;level++){
   const transmission=(level-Math.max(0,Math.min(10,level-20))*.55-Math.max(0,level-30)*.8)*u
   assert.ok(transmission>previous&&transmission<1)
   previous=transmission
  }
  assert.ok(Math.abs((13*u)/(10*u)-1.3)<1e-6)
 }
})
