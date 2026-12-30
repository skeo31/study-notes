// Run the shared month handlers against three independent in-memory panels.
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
 part('const defaultSubjects=', 'let D={target:'),
 part('const uid=()=>crypto.randomUUID(),join=', 'let menu='),
 part('function countedDurations(', 'function total('),
 part('function logBegin(', 'function logEnd('),
 part('function reportMonthEnd(', 'function changeReportDay('),
 part('function reportRange(', 'function syncReportPicker('),
 part('function studyByDay(', '// Stored timer ID')
].join('\n')
function panel(){
 const nodes={'.studyFold':{scrollIntoView(){}}}
 return {querySelector:k=>nodes[k]??={},contains:()=>false,
  step(n){this.click({step:String(n)})},
  click(dataset){this.onclick({target:{closest:()=>({dataset})}})},
  title:()=>(nodes['.studyMonthReset']||nodes.h3).textContent,
  resetLabel:()=>nodes['.studyMonthReset']?.ariaLabel,
  grip:()=>nodes['.studyFold'],
  fold(){this.grip().onclick({detail:0})},
  key(key){
   let prevented=false
   this.grip().onkeydown({key,preventDefault(){prevented=true}})
   assert.ok(prevented,key+' must not scroll the page')
  },
  days:()=>nodes['.studyDays'].innerHTML,
  total:()=>nodes['.studyMonthTotal'].innerHTML}
}
const dates=p=>[...p.days().matchAll(/data-date="([^"]+)"/g)].map(m=>m[1])
function weeks(p,count,first,last){
 const shown=dates(p)
 assert.deepEqual([shown.length,shown[0],shown.at(-1)],[count*7,first,last])
 assert.equal(new Date(first).getUTCDay(),1)
 assert.equal(new Date(last).getUTCDay(),0)
 for(let i=1;i<shown.length;i++)assert.equal(Date.parse(shown[i])-Date.parse(shown[i-1]),864e5)
}
function fixture(storage=new Map()){
 const panels={home:panel(),timer:panel(),box:panel()}
 return Function('panels','storage',code+`
  day='2026-12-31'
  const safeGet=k=>storage.get(k),localStorage={setItem:(k,v)=>storage.set(k,v)}
  const D={logs:[],goal:360},document={activeElement:null},popup=()=>box.open=true,sectionLabel=s=>s
  let detail,closed=0
  const box={open:false,close(){this.open=false;closed++}}
  const openSubjectReport=(mode,date,back)=>{
   detail=[date,mode,!!back,closed]
   if(back)panels.box.refreshStudyMonth=null
  }
  const $=s=>s==='#box'?box:s.endsWith(' .studyMonth')?panels[s.split(' ')[0].slice(1)]:null
  mountNetWidget('home');mountNetWidget('timer')
  return {D,netWidget,studyCalendar,mountNetWidget,panels,report:()=>detail,rollover:(date='2027-01-01')=>day=date}
 `)(panels,storage)
}
test('the widget header puts the resettable month between the arrows next to the title',()=>{
 const app=fixture(),{home,timer}=app.panels
 const widget=app.netWidget()
 assert.match(widget,/<div class="row"><h2>순공 달력<\/h2><div class="studyMonthNav">.*data-step="-1".*data-step="0".*data-step="1".*<\/div><\/div>/)
 assert.doesNotMatch(widget,/>오늘<|<h3/)
 for(const p of [home,timer]){
  p.step(1)
  assert.equal(p.title(),'2027년 1월')
  assert.equal(p.resetLabel(),'2027년 1월 · 이번 달로 돌아가기')
  p.step(0)
  assert.equal(p.title(),'2026년 12월')
  assert.equal(p.resetLabel(),'2026년 12월 · 이번 달로 돌아가기')
 }
})
test('either widget refreshes the selected detail month and leaves a closed dialog alone',()=>{
 const app=fixture(),{home,timer,box}=app.panels
 app.D.logs.push({d:'2026-12-30',time:'09:00',j:0,t:1800})
 app.studyCalendar()
 assert.match(box.total(),/00:30:00/)
 app.D.logs.push({d:'2026-12-30',time:'10:00',j:1,t:1500})
 app.mountNetWidget('home')
 assert.match(home.total(),/00:55:00/)
 assert.equal(box.total(),home.total())
 assert.equal(box.days(),home.days())
 box.step(-1)
 app.D.logs.push({d:'2026-11-12',time:'09:00',j:1,t:1200})
 app.mountNetWidget('timer')
 assert.equal(timer.title(),'2026년 12월')
 assert.equal(box.title(),'2026년 11월')
 assert.match(box.total(),/00:20:00/)
 box.click({date:'2026-11-12'})
 assert.deepEqual(app.report(),['2026-11-12',0,true,0])
 app.D.logs=[]
 app.mountNetWidget('timer')
 assert.match(box.total(),/00:20:00/)
})
test('home and timer months survive redraw independently of the modal and of rollover',()=>{
 const app=fixture(),{home,timer,box}=app.panels
 assert.match(app.netWidget(),/순공 달력/)
 assert.doesNotMatch(app.netWidget(),/\sid=/)
 assert.equal(home.title(),'2026년 12월')
 assert.equal(timer.title(),'2026년 12월')
 home.step(-1)
 app.studyCalendar('2024-02-09')
 box.step(1)
 assert.equal(box.title(),'2024년 3월')
 app.rollover()
 app.mountNetWidget('home');app.mountNetWidget('timer')
 assert.equal(home.title(),'2026년 11월')
 assert.equal(timer.title(),'2027년 1월')
 timer.step(1);home.step(0)
 assert.equal(home.title(),'2027년 1월')
 assert.equal(timer.title(),'2027년 2월')
 delete app.panels.home
 assert.doesNotThrow(()=>app.mountNetWidget('home'))
})
test('fully refreshed widgets share completed net time, date accessibility and daily report navigation',()=>{
 const app=fixture(),{home,timer}=app.panels
 app.D.logs.push({d:'2026-12-30',j:7,t:3924,time:'02:00'},{d:'2026-12-30',j:6,t:3600,time:'11:00'})
 for(const [key,p] of [['home',home],['timer',timer]]){
  app.mountNetWidget(key)
  assert.match(p.days(),/data-date="2026-12-30"[^>]*순공 01:05:24[^>]*><span>30<\/span><b>1:05<\/b>/)
  assert.match(p.total(),/01:05:24.*1일/)
  p.click({date:'2026-12-30'})
  assert.deepEqual(app.report(),['2026-12-30',0,false,0])
 }
})
test('the weekly total advances at the sum of whole seconds, even when today is below a minute',()=>{
 const nodes={},widget={dataset:{},offsetWidth:300,querySelector:k=>nodes[k]??={}}
 const D={logs:[
  {d:'2026-12-30',time:'09:00',j:0,t:59,timerRun:1},
  {d:'2026-12-30',time:'09:00',j:1,t:29,timerRun:2},
  {d:'2026-12-30',time:'11:00',j:6,t:900},
  {d:'2026-12-27',time:'09:00',j:0,t:600}
 ]}
 const update=Function('D','widget',code+'\n'+part('const goalText=', 'function timerHero(')+
  part('function updateWeekWidget(', 'function reviewWidget(')+
  `const $=()=>widget;return (seconds,d='2026-12-31')=>{day=d;updateWeekWidget(seconds)}`)(D,widget)
 const label=()=>nodes['.weekTotal'].textContent
 update(0);assert.equal(label(),'0분')
 update(1);assert.equal(label(),'1분')
 update(60);assert.equal(label(),'1분')
 assert.match(nodes['.weekBars'].innerHTML,/목요일 0:01/)
 update(61);assert.equal(label(),'2분')
 D.logs.push({d:'2026-12-31',time:'23:59',j:0,t:60})
 update(1,'2027-01-01');assert.equal(label(),'2분')
 D.logs=D.logs.map(x=>x.d==='2026-12-31'?{...x,t:120}:x)
 update(1,'2027-01-01');assert.equal(label(),'3분')
 update(1,'2027-01-04');assert.equal(label(),'0분')
})
test('old layouts get the new card on the right without shifting the old split',()=>{
 const load=Function('localStorage',part('const menuLabels=', 'function showWidget(')+'\nreturn layouts')
 const layouts=load({getItem:()=>null})
 assert.ok(!layouts.menu.order.includes('net'))
 for(const group of [layouts.widget,layouts.timerWidget]){
  assert.ok(group.visible.net)
  assert.equal(group.order.filter(k=>group.visible[k]).at(-1),'net')
  assert.equal(group.labels.net,'순공 달력')
 }
 const home=load({getItem:()=>JSON.stringify({calendar:false,tasks:true,recent:true,memo:true,scores:true})}).widget
 assert.deepEqual(home.order.filter(k=>k==='split'||home.visible[k]),['tasks','recent','split','memo','scores','net'])
 const timer=load({getItem:()=>JSON.stringify({order:['rank','routine','split','subjects','logs'],subjects:false})}).timerWidget
 assert.deepEqual(timer.order,['rank','routine','split','subjects','logs','net'])
 assert.equal(timer.visible.subjects,false)
})

test('weekly rollovers, totals, navigation and view preferences stay independent',()=>{
 const storage=new Map(),app=fixture(storage),{home,timer,box}=app.panels
 app.D.logs.push(
  {d:'2026-12-27',time:'20:00',j:0,t:3600},
  {d:'2026-12-28',time:'08:00',j:0,t:900,timerRun:1},
  {d:'2026-12-28',time:'08:00',j:1,t:600,timerRun:2},
  {d:'2026-12-29',time:'08:00',j:6,t:1800},
  {d:'2026-12-31',time:'23:59',j:1,t:60,manual:true})
 timer.fold()
 assert.equal(timer.grip().ariaExpanded,'false')
 assert.deepEqual(dates(timer),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'])
 assert.match(timer.days(),/2027-01-01[^>]*1월 1일[^>]*disabled/)
 assert.match(timer.total(),/주간 00:16:00.*2일/)
 assert.equal(dates(home).length,31)
 app.studyCalendar()
 assert.equal(dates(box).length,31)
 app.rollover()
 app.D.logs.push({d:'2027-01-01',time:'00:00',j:1,t:120,manual:true})
 app.mountNetWidget('timer')
 assert.match(timer.days(),/2027-01-01[^>]*aria-current="date"/)
 assert.match(timer.total(),/00:18:00.*3일/)
 assert.match(timer.resetLabel(),/2026-12-28.*2027-01-03.*이번 주/)
 timer.step(-1)
 assert.match(timer.total(),/01:00:00.*1일/)
 app.mountNetWidget('timer')
 assert.equal(dates(timer)[0],'2026-12-21')
 timer.click({date:'2026-12-27'})
 assert.deepEqual(app.report(),['2026-12-27',0,false,0])
 timer.step(1);timer.step(1)
 assert.equal(dates(timer)[0],'2027-01-04')
 timer.step(0)
 assert.equal(dates(timer)[0],'2026-12-28')
 app.rollover('2027-01-04')
 app.mountNetWidget('timer')
 assert.equal(dates(timer)[0],'2027-01-04')
 const reopened=fixture(storage).panels
 assert.equal(dates(reopened.timer).length,7)
 assert.equal(dates(reopened.home).length,31)
 timer.fold()
 assert.equal(timer.title(),'2027년 1월')
 assert.equal(dates(timer).length,31)
 assert.equal(box.title(),'2026년 12월')
 assert.equal(dates(fixture(storage).panels.timer).length,31)
})

test('arrow keys resize one week at a time and totals use only the visible dates',()=>{
 const app=fixture(),{home}=app.panels
 app.D.logs.push(
  {d:'2026-12-06',time:'11:00',j:0,t:7200},
  {d:'2026-12-07',time:'11:00',j:0,t:3600},
  {d:'2026-12-14',time:'11:00',j:0,t:1800},
  {d:'2026-12-21',time:'11:00',j:1,t:900},
  {d:'2026-12-27',time:'11:00',j:1,t:60},
  {d:'2026-12-28',time:'11:00',j:1,t:300},
  {d:'2026-12-29',time:'11:00',j:6,t:1800},
  {d:'2026-12-31',time:'11:00',j:0,t:60})
 for(const [n,first,total] of [
  [4,'2026-12-07',/4주 01:52:00.*6일/],
  [3,'2026-12-14',/3주 00:52:00.*5일/],
  [2,'2026-12-21',/2주 00:22:00.*4일/],
  [1,'2026-12-28',/주간 00:06:00.*2일/]
 ]){
  home.key('ArrowUp')
  weeks(home,n,first,'2027-01-03')
  assert.match(home.total(),total)
  assert.match(home.days(),/2026-12-31[^>]*aria-current="date"/)
  assert.match(home.days(),/2027-01-01[^>]*disabled/)
 }
 for(const n of [2,3,4]){home.key('ArrowDown');assert.equal(dates(home).length,n*7)}
 home.key('ArrowDown')
 assert.equal(home.title(),'2026년 12월')
 assert.match(home.total(),/총 03:52:00.*7일/)
 home.step(-1) // November starts on Sunday and uses six rows.
 home.key('ArrowUp')
 weeks(home,4,'2026-10-05','2026-11-01')
 home.key('Home')
 weeks(home,1,'2026-10-26','2026-11-01')
 home.key('End')
 assert.equal(home.title(),'2026년 11월')
 assert.equal(dates(home).length,30)
})

test('multiweek arrows shift by seven days, reset follows today and the modal stays monthly',()=>{
 const app=fixture(),{home,timer,box}=app.panels
 app.studyCalendar()
 timer.key('ArrowUp')
 timer.step(-1)
 weeks(timer,4,'2026-11-30','2026-12-27')
 timer.step(1)
 weeks(timer,4,'2026-12-07','2027-01-03')
 timer.step(-1)
 app.rollover('2027-01-04')
 app.mountNetWidget('timer')
 weeks(timer,4,'2026-11-30','2026-12-27')
 timer.step(0)
 weeks(timer,4,'2026-12-14','2027-01-10')
 assert.equal(timer.title(),'2026.12.14 – 1.10')
 timer.key('ArrowUp')
 app.rollover('2027-01-11')
 app.mountNetWidget('timer')
 weeks(timer,3,'2026-12-28','2027-01-17')
 assert.equal(home.title(),'2026년 12월')
 assert.equal(box.title(),'2026년 12월')
 assert.equal(dates(box).length,31)
 timer.click({date:'2026-12-28'})
 assert.deepEqual(app.report(),['2026-12-28',0,false,0])
})

test('existing week and month settings and new week counts persist separately from navigation',()=>{
 const storage=new Map([['sn:csat28:v1:netView:home','week'],['sn:csat28:v1:netView:timer','month']])
 const {home,timer}=fixture(storage).panels
 weeks(home,1,'2026-12-28','2027-01-03')
 assert.equal(dates(timer).length,31)
 home.key('ArrowDown')
 timer.key('ArrowUp')
 timer.step(-1)
 const reopened=fixture(storage).panels
 weeks(reopened.home,2,'2026-12-21','2027-01-03')
 weeks(reopened.timer,4,'2026-12-07','2027-01-03')
 reopened.timer.key('ArrowUp')
 const again=fixture(storage).panels
 weeks(again.home,2,'2026-12-21','2027-01-03')
 weeks(again.timer,3,'2026-12-14','2027-01-03')
})

test('four-row February shrinks to three weeks and a tap still toggles month and week',()=>{
 const app=fixture(),{home}=app.panels
 app.rollover('2027-02-12')
 app.mountNetWidget('home')
 assert.equal(home.title(),'2027년 2월')
 assert.equal(dates(home).length,28)
 home.key('ArrowUp')
 weeks(home,3,'2027-01-25','2027-02-14')
 home.key('ArrowDown')
 assert.equal(home.title(),'2027년 2월')
 home.fold()
 weeks(home,1,'2027-02-08','2027-02-14')
 home.fold()
 assert.equal(home.grip().ariaExpanded,'true')
 assert.equal(home.title(),'2027년 2월')
})
