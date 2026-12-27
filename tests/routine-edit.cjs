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
function app(){
 const queue=[[1,'기출',50],[6,'휴식',10],[2,'독해',40]]
 const D={queue,activeRoutine:'am',routines:[{id:'am',name:'오전',auto:false,deleted:false,queue:structuredClone(queue)}]}
 const viewport=Object.assign(new EventTarget(),{height:800})
 const window=Object.assign(new EventTarget(),{visualViewport:viewport})
 const page={scrollTop:100},pane={scrollTop:500,parentElement:page},form={},del={},frames=[]
 const card={isConnected:true,parentElement:pane,offsetWidth:310}
 const list={isConnected:true,contains:()=>false}
 const box=Object.assign(new EventTarget(),{
  showModal(){this.open=true},close(){this.open=false;this.dispatchEvent(new Event('close'))},
  querySelector:s=>s==='form'?form:null
 })
 const $=s=>({'#box':box,'#timer .routineCard':card,'#timer .routineStages':list,'#box .removePreset':del})[s]
 const api=Function('D','$','window','requestAnimationFrame','setTimeout',code+`
  const document={},tick=()=>{},alert=()=>{},closeIcon=()=>'',row=(a,b)=>a+b
  const timerOrder=[0,1,2,3,4,5,6,7],timerColors={},timerSubjects={},timerOptions=()=>'',subjectDot=()=>''
  const field=row,head=row,btn=String,esc=String,join=a=>a.join(''),sm=String
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),copy=structuredClone
  const orderHandle=()=>'<button class="orderHandle">=</button>'
  const bindOrderList=(list,fn)=>{list.move=fn}
  const validTimerMinutes=m=>Number.isInteger(m)&&m>0
  const draw=()=>{throw Error('must not redraw all widgets')}
  let fail=false,yes=false
  const save=()=>!fail,confirm=()=>yes
  class FormData{constructor(values){return Object.entries(values)}}
  refreshRoutineCard()
  return {selectedRoutine,queueAdd,removeRoutine,setAutoAdvance,editRoutineName,
   fail:v=>fail=v,confirm:v=>yes=v}
 `)(D,$,window,fn=>frames.push(fn),()=>{})
 return {...api,page,pane,window,viewport,card,list,box,del,D,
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
 assert.match(a.card.innerHTML,/루틴 편집/)
 assert.doesNotMatch(a.card.innerHTML,/이름 변경|루틴 삭제/)
 assert.match(a.card.innerHTML,/화면 잠금 중 지난 순서/)
 assert.doesNotMatch(a.card.innerHTML,/이름을 눌러/)
 a.editRoutineName(true)
 assert.match(a.box.innerHTML,/루틴 이름.*루틴 삭제/)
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
 assert.match(a.card.innerHTML,/루틴 추가/)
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
