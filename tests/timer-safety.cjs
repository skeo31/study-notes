// Offline tests for real timer, planner, subject and routine handlers.
// Use synthetic records, a fixed local clock, and in-memory validated saves.
const {readFileSync}=require('node:fs')
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=readFileSync(process.argv[2]||'index.html','utf8')
function part(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const implementation=[
 part('const defaultSubjects=', 'let D={target:'),
 part('let subjects={...defaultSubjects}', 'function subjectFilters('),
 part('function commitRecords(', 'async function clearDemo('),
 part('const uid=()=>crypto.randomUUID(),join=', 'let menu='),
 part('function chooseTimerSubject(', 'function quickStudyBar('),
 part('let timerNoticePending=false','function refreshClock('),
 part('function toggle(){\n const wasRunning','function subjectShortcuts('),
 part('const goalText=', 'function timerHero('),
 part('function tick(){\n const dateChanged','function routineCard('),
 part('let timerSubjects={}', 'function addStudyLog('),
 part('function logBegin(', 'function logEnd('),
 part('function realDate(value)', 'let photo,points='),
 part('const syncKey=', 'function archiveOwner'),
 part('function validateData(', 'function historyStore(')
].join('\n')
const custom={id:12345,name:'과학',color:'#443322',deleted:false}
function app(initial={},at='2026-12-31T23:59:30.750'){
 let now=Date.parse(at)
 class Time extends Date{
  constructor(...a){super(...(a.length?a:[now]))}
  static now(){return now}
 }
 const D={version:2,t:0,start:0,track:0,queue:[],logs:[],plans:{},subjects:[{...custom}],
  e:[],w:[],m:[],attempts:[],target:'2027-11-18',...initial}
 return Function('D','Date','move',implementation+`
  let focusDate=day,reportDay=day,j=0,f=0,r=0,snapshot,submit
  const goal={style:{}},noop=()=>{},document={hidden:true,querySelectorAll:s=>s==='.goalPct'||s==='.fill'?[goal]:[]},timerFocus={hidden:true}
  const $=()=>null,alert=noop,go=noop,list=()=>[],colorOK=c=>/^#[0-9a-f]{6}$/i.test(c)
  const mountNetWidget=noop,refreshLogPanel=noop,timerPage=noop,retryLocal=noop,errors=noop,home=noop,syncRunBand=noop,updateNetCaption=noop,updateWeekWidget=noop,updateStatsWidgets=noop
  const popup=(_,html,handler)=>submit=handler
  function save(){
   stampChanges(D,snapshot)
   snapshot=structuredClone(validateData(D))
   return true
  }
  function draw(){init();save();tick()}
  function refreshClock(){reconcileSubject();save();tick()}
  draw()
  return {D,goal,goalText,toggle,begin,play,startTask,init,tick,total,elapsed,chooseTimerSubject,commitSubject,
   timerOptions,logSubject,removeRoutine,setAutoAdvance,queueAdd,submit:v=>submit(v),
   advance:ms=>{move(ms);tick()},move,dates:()=>[D.day,focusDate,reportDay],
   order:()=>timerOrder,saved:()=>snapshot}
 `)(D,Time,ms=>now+=ms)
}
test('a planner duration stored as text starts, persists, and finishes as timed study',()=>{
 const a=app({plans:{'2026-12-31':[['23:59','복습','2',false,true,6]]}})
 a.startTask(0)
 assert.equal(a.saved().limit,2)
 assert.equal(a.D.track,7)
 a.advance(120000)
 assert.equal(a.D.start,0)
 assert.equal(a.D.logs.reduce((sum,row)=>sum+row.t,0),120)
 assert.equal(a.total(),90)
})
test('a malformed legacy stage cannot interrupt a running session or alter its sequence',()=>{
 for(const stage of [[1,'빈 시간',0],[1,'오류',1,0],[1,'짧음',0.00001],[1,'김',1441]]){
  const a=app({queue:[[0,'첫 단계',1],stage],auto:true})
  a.begin(2);a.advance(6000)
  const before=structuredClone(a.D)
  a.play(1)
  assert.deepEqual(a.D,before)
 }
})
test('invalid planner minutes leave a running timer intact',()=>{
 for(const mins of [0,0.00001,1441]){
  const a=app({plans:{'2026-12-31':[['23:59','복습',mins,false,true,6]]}})
  a.begin(0);a.advance(6000)
  const before=structuredClone(a.D)
  a.startTask(0)
  assert.deepEqual(a.D,before)
 }
})
test('subsecond midnight split survives reload, sleep, automatic break, and repeated ticks',()=>{
 const a=app({auto:true,queue:[[custom.id,'기출',1],[6,'휴식',1],[7,'독서',2]]})
 a.play(0)
 a.advance(31000)
 assert.equal(a.elapsed(),31)
 assert.equal(a.total(),1)
 assert.deepEqual(a.dates(),Array(3).fill('2027-01-01'))
 const b=app(a.saved(),'2027-01-01T00:01:58.750')
 assert.equal(b.D.track,7)
 assert.equal(b.elapsed(),28)
 assert.equal(b.total(),58)
 b.advance(92000);b.tick();b.init();b.tick()
 assert.equal(b.total(),150)
 assert.deepEqual(b.D.logs.map(x=>[x.j,x.t]),[[custom.id,30],[custom.id,30],[6,60],[7,120]])
})
test('editing a live subject preserves its ID, deletion is locked until stop, restoration retains history',()=>{
 const a=app(),renamed={...custom,name:'물리'},deleted={...renamed,deleted:true}
 a.chooseTimerSubject(custom.id);a.toggle();a.advance(9000)
 assert(a.commitSubject(renamed))
 assert.equal(a.logSubject(custom.id),'물리')
 assert(!a.commitSubject(deleted))
 a.toggle()
 assert(a.commitSubject(deleted))
 assert(!a.order().includes(custom.id))
 assert.equal(a.D.track,0)
 assert.match(a.timerOptions(custom.id),/물리 \(삭제됨\)/)
 assert(a.commitSubject(renamed))
 assert(a.order().includes(custom.id))
 assert.equal(a.saved().logs[0].j,custom.id)
 assert.equal(a.total(),9)
})
test('cancel before five seconds and stop exactly at five seconds straddling midnight',()=>{
 for(const ms of [4999,5000]){
  const a=app({},'2026-12-31T23:59:58.100')
  a.toggle();a.advance(ms);a.toggle();a.tick()
  assert.deepEqual(a.saved().logs.map(row=>row.t),ms<5000?[]:[2,3])
  assert.equal(a.total(),ms<5000?0:3)
 }
})
test('removing the current stage and disabling automatic advance after suspension retain elapsed time',()=>{
 const a=app({auto:true,queue:[[0,'국어',1],[1,'수학',1],[6,'휴식',1]]})
 a.play(0);a.advance(5000);a.removeRoutine(0)
 assert.equal(a.D.nextRoutine,0)
 a.move(60000);a.setAutoAdvance(false)
 assert.equal(a.D.track,1)
 a.advance(60000)
 assert.equal(a.D.start,0)
 assert.deepEqual(a.D.logs.map(x=>x.t),[30,30,60])
})
test('an imported zero goal renders finite progress before and after measuring study',()=>{
 const a=app({goal:0})
 assert.equal(a.goal.textContent,'0%')
 assert.equal(a.goalText(a.D.goal),'0분')
 a.toggle();a.advance(10000)
 assert.equal(a.goal.style.width,'0%')
 assert.equal(a.goal.textContent,'0%')
 assert.equal(a.total(),10)
})
test('a damaged timer root cannot break storage when stopping a short session',()=>{
 const start=Date.parse('2026-12-31T23:59:30.000')
 for(const timerRoot of [start+86400000,-1,'old']){
  const a=app({start,timerRoot})
  a.toggle()
  assert.equal(a.saved().start,0)
  assert.equal(a.saved().timerCancels[start],start+750)
 }
})
test('invalid stages stay editable without blocking unrelated manual steps',()=>{
 const a=app({auto:false,queue:[[0,'정상',1],[1,'잘못된 시간',0]]})
 a.play(0)
 assert(a.D.start)
 a.queueAdd(1)
 for(const m of [0,1.5,1441])assert.equal(a.submit({j:1,n:'수정',m}),false)
 assert(a.submit({j:1,n:'수정',m:2}))
 a.setAutoAdvance(true)
 a.advance(61000)
 assert.equal(a.D.track,1)
 assert.equal(a.D.limit,2)
})
test('a suspended routine never proceeds into an invalid legacy stage',()=>{
 const a=app({auto:false,queue:[[0,'정상',1],[1,'무효',1.5]]})
 a.play(0)
 a.setAutoAdvance(true)
 a.advance(61000)
 assert.equal(a.D.start,0)
 assert.equal(a.saved().logs.reduce((s,x)=>s+x.t,0),60)
})
test('legacy fractional stage deadlines still produce an integer next-stage timestamp',()=>{
 const start=Date.parse('2026-12-31T23:59:30.000')
 const a=app({start,limit:0.000012,auto:true,nextRoutine:1,queue:[[0,'기존',0.000012],[1,'정상',2]]})
 assert.equal(a.D.track,1)
 assert.equal(a.saved().start,start+1)
})

test('fullscreen uses Korean local time and keeps study durations and machine-readable time separate',()=>{
 let hour=4,minute=17
 class LocalDate extends Date{constructor(){super(2026,11,28,hour,minute)}}
 const nodes={},document={getElementById:id=>nodes[id]??={style:{},toggleAttribute(){}}}
 const render=Function('document','Date',`
  const D={start:1,track:0,goal:360},timerColors=['#abc'],timerFocus={style:{setProperty(){}}}
  const $=s=>document.getElementById(s.slice(1)),logSubject=()=>'국어',elapsed=()=>32,goalText=String,pad=n=>String(n).padStart(2,'0')
  const clock=n=>[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(pad).join(':')
  ${part('function renderTimerFocus(net)', '// Storage alerts')}
  return renderTimerFocus
 `)(document,LocalDate)
 for(const [h,m,label,stamp] of [[4,17,'4시 17분','04:17'],[4,18,'4시 18분','04:18'],[16,3,'16시 3분','16:03'],[0,0,'0시 0분','00:00']]){
  hour=h;minute=m;render(3675)
  assert.equal(nodes.focusNow.textContent,label)
  assert.equal(nodes.focusNow.dateTime,stamp)
  assert.equal(nodes.focusNet.textContent,'01:01:15')
  assert.equal(nodes.focusSession.textContent,'00:00:32')
 }
})
