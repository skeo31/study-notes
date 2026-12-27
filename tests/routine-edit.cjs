// Real routine DOM handlers with a transient keyboard, scroll panes and synthetic records.
const {readFileSync}=require('node:fs')
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=readFileSync(process.argv[2]||'index.html','utf8')
function part(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const code=[
 part('function popup(', '// Only a Settings child'),
 part('function commitRecords(', 'async function clearDemo('),
 part('function setAutoAdvance(auto)','function play(i)'),
 part('function selectedRoutine()','function routineContent()'),
 part('function routineContent()', '\n}')+'\n}'
].join('\n')
function app({empty=false,withHome=false}={}){
 const queue=[[1,'기출',50],[6,'휴식',10],[2,'독해',40]]
 const D=empty?{queue:[],activeRoutine:'',routines:[]}:
  {queue,activeRoutine:'am',routines:[{id:'am',name:'오전',auto:false,deleted:false,queue:structuredClone(queue)}]}
 const viewport=Object.assign(new EventTarget(),{height:800})
 const window=Object.assign(new EventTarget(),{visualViewport:viewport})
 const page={scrollTop:100},pane={scrollTop:500,parentElement:page},form={},add={},del={},frames=[],timeouts=[]
 const name={select(){this.selected=true}}
 const card={isConnected:true,parentElement:pane,offsetWidth:310}
 const list={isConnected:true,contains:()=>false}
 const homePane={scrollTop:610},homeCard=withHome?{isConnected:true,parentElement:homePane,offsetWidth:320}:null
 const homeList=withHome?{isConnected:true,contains:()=>false}:null
 const auto={},homeAuto={}
 const body={dataset:{},scrollTop:0},homeBody=withHome?{dataset:{},scrollTop:0}:null
 const box=Object.assign(new EventTarget(),{
  showModal(){this.open=true},close(){this.open=false;this.dispatchEvent(new Event('close'))},
  querySelector:s=>s==='form'?form:null
 })
 const $=s=>({'#timer .routineBody':body,'#home .routineBody':homeBody,'#box':box,'#home .routineCard':homeCard,'#home .routineStages':homeList,
  '#home .routineCard input[type=checkbox]':homeAuto,'#timer .routineCard input[type=checkbox]':auto,'#timer .routineCard':card,'#timer .routineStages':list,
  '#box .addPreset':add,'#box .removePreset':del,'#box [name=routineName]':name})[s]
 const api=Function('D','$','window','requestAnimationFrame','setTimeout',code+`
  const document={},tick=()=>{},alert=()=>{},closeIcon=()=>'',row=(a,b)=>a+b
  const timerOrder=[0,1,2,3,4,5,6,7],timerColors={},timerSubjects={},timerOptions=()=>'',subjectDot=()=>''
  const field=row,head=row,btn=(label,action)=>'<button onclick="'+action+'">'+label+'</button>',esc=String,join=a=>a.join(''),sm=String
  let id=0
  const uid=()=>'new'+(++id)
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),copy=structuredClone
  const orderHandle=()=>'<button class="orderHandle">=</button>'
  const mountPanelResize=(scope,kind)=>$(scope+' .'+kind+'Body'),bindWeekScroll=()=>{}
  const bindOrderList=(list,fn)=>{list.move=fn}
  const validTimerMinutes=m=>Number.isInteger(m)&&m>0
  const draw=()=>{throw Error('must not redraw all widgets')}
  let fail=false,yes=false
  const save=()=>!fail,confirm=()=>yes
  class FormData{constructor(values){return Object.entries(values)}}
  refreshRoutineCard()
  return {selectedRoutine,queueAdd,removeRoutine,setAutoAdvance,editRoutineName,
   fail:v=>fail=v,confirm:v=>yes=v}
 `)(D,$,window,fn=>frames.push(fn),fn=>timeouts.push(fn))
 return {...api,body,homeBody,homePane,homeCard,homeList,auto,homeAuto,page,pane,window,viewport,card,list,box,add,del,name,timeouts,D,
  submit:target=>form.onsubmit({preventDefault(){},target}),
  flush:()=>frames.splice(0).forEach(fn=>fn())}
}
test('adding a stage keeps timers mounted and restores the outer and inner scroll after keyboard dismissal',()=>{
 const a=app()
 a.queueAdd()
 a.pane.scrollTop=a.page.scrollTop=0
 a.viewport.height=430
 a.submit({j:2,n:'마무리',m:20})
 assert.equal(a.box.open,false)
 assert.match(a.card.innerHTML,/마무리/)
 assert.equal(a.pane.scrollTop,500)
 assert.equal(a.page.scrollTop,100)
 a.flush()
 a.page.scrollTop=0
 a.viewport.height=800
 a.viewport.dispatchEvent(new Event('resize'))
 a.flush()
 assert.equal(a.page.scrollTop,100)
 a.window.dispatchEvent(new Event('pointerdown'))
 a.page.scrollTop=23
 a.viewport.dispatchEvent(new Event('resize'))
 a.flush()
 assert.equal(a.page.scrollTop,23)
})
test('edit combines rename and deletion, including cancellation and failed writes',()=>{
 const a=app()
 assert.match(a.card.innerHTML,/onclick="editRoutineName\(true\)">루틴 편집/)
 assert.doesNotMatch(a.card.innerHTML,/루틴 추가|이름 변경|루틴 삭제|화면 잠금 중 지난 순서|이름을 눌러/)
 assert.match(a.card.innerHTML,/다음 순서 자동 시작/)
 a.editRoutineName(true)
 assert.match(a.box.innerHTML,/루틴 편집.*루틴 이름.*루틴 추가.*루틴 삭제/)
 a.submit({routineName:'아침'})
 assert.equal(a.selectedRoutine().name,'아침')
 a.editRoutineName(true)
 a.del.onclick()
 assert.ok(a.box.open)
 a.confirm(true);a.fail(true)
 a.del.onclick()
 assert.ok(a.box.open)
 assert.equal(a.selectedRoutine().name,'아침')
 a.fail(false);a.del.onclick()
 assert.equal(a.box.open,false)
 assert.ok(a.D.routines[0].deleted)
 assert.deepEqual(a.D.queue,[])
 assert.match(a.card.innerHTML,/루틴 편집/)
 assert.doesNotMatch(a.card.innerHTML,/루틴 추가|routinePicker/)
})
test('editing an empty list opens the first routine form directly',()=>{
 const a=app({empty:true})
 assert.match(a.card.innerHTML,/onclick="editRoutineName\(true\)">루틴 편집/)
 a.editRoutineName(true)
 assert.match(a.box.innerHTML,/루틴 추가.*value="루틴 1"/)
 assert.doesNotMatch(a.box.innerHTML,/addPreset|removePreset|duplicate/)
 assert.ok(a.name.selected)
 a.submit({routineName:' 첫 공부 '})
 assert.equal(a.box.open,false)
 assert.equal(a.selectedRoutine().name,'첫 공부')
 assert.deepEqual(a.D.queue,[])
 assert.match(a.card.innerHTML,/첫 공부.*순서 추가/)
})
test('adding from edit keeps the source and copies stages only when requested',()=>{
 for(const duplicate of [false,true]){
  const a=app(),original=structuredClone(a.selectedRoutine())
  a.editRoutineName(true)
  assert.match(a.box.innerHTML,/<button type="button" class="addPreset">/)
  a.add.onclick()
  assert.match(a.box.innerHTML,/루틴 추가.*name="duplicate" type="checkbox"/)
  assert.doesNotMatch(a.box.innerHTML,/removePreset|addPreset/)
  a.submit({routineName:original.name})
  assert.ok(a.box.open)
  assert.equal(a.D.routines.length,1)
  a.submit(duplicate?{routineName:'오후',duplicate:'on'}:{routineName:'오후'})
  assert.equal(a.box.open,false)
  assert.equal(a.D.routines.length,2)
  assert.deepEqual(a.D.routines[0],original)
  assert.equal(a.selectedRoutine().name,'오후')
  assert.deepEqual(a.D.queue,duplicate?original.queue:[])
  if(duplicate){
   assert.notEqual(a.D.queue[0],a.selectedRoutine().queue[0])
   assert.notEqual(a.selectedRoutine().queue[0],a.D.routines[0].queue[0])
  }
 }
})
test('edit to add reuses one scroll restoration and retires it after keyboard dismissal',()=>{
 const a=app()
 a.editRoutineName(true)
 a.pane.scrollTop=190
 a.page.scrollTop=40
 a.add.onclick()
 a.viewport.height=390
 a.submit({routineName:'오후'})
 assert.equal(a.timeouts.length,1)
 a.flush()
 assert.equal(a.pane.scrollTop,500)
 assert.equal(a.page.scrollTop,100)
 a.timeouts[0]()
 a.page.scrollTop=32
 a.viewport.dispatchEvent(new Event('resize'))
 a.flush()
 assert.equal(a.page.scrollTop,32)
})
test('stale edit and add dialogs cannot modify a routine after a remote change',()=>{
 for(const action of ['openAdd','saveAdd','rename','delete']){
  const a=app()
  a.editRoutineName(true)
  if(action==='saveAdd')a.add.onclick()
  a.D.routines[0].name='동기화한 이름'
  const synced=structuredClone(a.D)
  if(action==='openAdd'){
   a.add.onclick()
   assert.match(a.box.innerHTML,/루틴 편집/)
  }else if(action==='delete'){
   a.confirm(true)
   a.del.onclick()
  }else a.submit({routineName:'이전 이름',duplicate:'on'})
  assert.ok(a.box.open,action)
  assert.deepEqual(a.D,synced,action)
 }
})
test('moving a stage updates the preset and active queue together, including after a toggle',()=>{
 const a=app(),before=structuredClone(a.D.queue)
 assert.match(a.card.innerHTML,/play\(0\).*<svg[^]*?removeRoutine\(0\).*<svg[^]*?class="orderHandle"/)
 a.setAutoAdvance(true)
 const stale=a.list.move
 assert.ok(a.list.move(0,2))
 assert.deepEqual(a.D.queue,[before[1],before[2],before[0]])
 assert.deepEqual(a.selectedRoutine().queue,a.D.queue)
 assert.equal(stale(1,2),false)
 assert.ok(a.list.move(2,0))
 assert.deepEqual(a.D.queue,before)
 a.fail(true)
 assert.equal(a.list.move(0,1),false)
 assert.deepEqual(a.D.queue,before)
 assert.deepEqual(a.selectedRoutine().queue,before)
})
test('a running preset rejects reordering, removal and unsaved edits from a stale dialog',()=>{
 const a=app(),before=structuredClone(a.D.queue)
 a.queueAdd(1)
 a.D.start=1000;a.D.nextRoutine=1
 a.submit({j:1,n:'잘못된 입력',m:15})
 assert.ok(a.box.open)
 a.box.close()
 a.removeRoutine(0)
 assert.equal(a.list.move(0,2),false)
 assert.deepEqual(a.D.queue,before)
 assert.equal(a.D.nextRoutine,1)
 assert.deepEqual(a.selectedRoutine().queue,before)
})

test('home routine edits keep both queues and switches in sync and restore the visible pane',()=>{
 const a=app({withHome:true})
 assert.equal(a.homeCard.innerHTML,a.card.innerHTML)
 assert.ok(a.homeList.move(2,0))
 assert.deepEqual(a.D.queue.map(s=>s[1]),['독해','기출','휴식'])
 assert.equal(a.homeCard.innerHTML,a.card.innerHTML)
 assert.ok(a.setAutoAdvance(true))
 assert.ok(a.homeAuto.checked&&a.auto.checked)
 a.editRoutineName(true)
 a.homePane.scrollTop=0
 a.pane.scrollTop=120
 a.submit({routineName:'저녁 공부'});a.flush()
 assert.equal(a.homePane.scrollTop,610)
 assert.equal(a.pane.scrollTop,120)
 assert.match(a.card.innerHTML,/저녁 공부/)
 assert.equal(a.homeCard.innerHTML,a.card.innerHTML)
})

test('each routine keeps its scroll position across edits and starts at the top upon switching',()=>{
 const a=app({withHome:true})
 assert.match(a.card.innerHTML,/루틴 편집.*class="routineBody".*class="routinePicker"/)
 a.body.scrollTop=119
 a.homeBody.scrollTop=54
 assert.ok(a.homeList.move(0,2))
 assert.equal(a.body.scrollTop,119)
 assert.equal(a.homeBody.scrollTop,54)
 a.editRoutineName()
 a.submit({routineName:'다음'})
 assert.equal(a.body.scrollTop,0)
 assert.equal(a.homeBody.scrollTop,0)
})
