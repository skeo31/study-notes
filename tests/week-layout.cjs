// Run the calendar's actual date arithmetic, geometry and preview markup offline.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function part(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const today='2026-12-28',yesterday='2026-12-27'
class Clock extends Date{
 constructor(...args){super(...(args.length?args:[2026,11,28,10,15]))}
}
const build=Function('D','Date','safeGet','selected',[
 part('const defaultSubjects=', 'let D={target:'),
 part('const uid=()=>crypto.randomUUID(),join=', 'function init()'),
 'const focusDate=selected||day,colors=defaultColors,cell={},edits=[],plan=(...p)=>edits.push(p)',
 'const subjects=defaultSubjects,sectionLabel=s=>s,timers=[],begin=(...args)=>timers.push(args),go=()=>{},draw=()=>{},home=()=>{},alert=()=>{}',
 'const commitRecords=changes=>!D.rejectSave&&Object.assign(D,changes)',
 part('const weekScaleKey=', 'function deskIcon('),
 part('function miniMonth(', 'function moveMiniMonth('),
 part('const validTimerMinutes=', 'const validTimerStage='),
 part('function startTask(', 'function subjectShortcuts('),
 part('function relativePeriod(', 'function updateNetCaption('),
 'let periodIx=1',
 `const stored={},localStorage={setItem:(k,v)=>stored[k]=v}
 return {bar(mode){periodIx=mode;return calendarToolbar()},hourHeight,nowLineY,weekEvents,timetable,monthBoard,calendarTasks,paintCalendarDots,edits,stored,colors,bindWeekZoom,
  D,timers,dayPlanCard,planSegments,actOnPlan,dayStrip,miniMonth,firstWeekHour,
  tap(y,child=false){slot({target:child?{}:cell,currentTarget:cell,offsetY:y},day)}}`
].join('\n'))
const app=(scale,plans={},selected)=>build({plans,m:[]},Clock,()=>String(scale),selected)
const task=(time,name,minutes,done=false,subject=0)=>[time,name,minutes,done,'',subject]
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`)
const scales=[20,21.5,25,30,33.3,33.4,39.9,40,50,60,74.3,75,85,100,125,135.8,150]
test('week zoom defaults to the original spacing and an empty week has no events',()=>{
 for(const value of ['',0,-1,19.9,150.1,999,'invalid']){
  const a=app(value)
  assert.equal(a.hourHeight(),54)
  assert.deepEqual(a.weekEvents(today),[])
  assert.doesNotMatch(a.timetable(),/class="event"/)
 }
})
test('dense labels skip odd hours while the current time and all 48 half-hour tap targets stay aligned at every zoom',()=>{
 assert.match(src,/#home \.week \.time span\{transform:translateY\(-50%\)\}/)
 assert.match(src,/\.week\[data-density=compact\] \.time span:nth-child\(odd\)[^{]*\{display:none\}/)
 for(const value of scales){
  const a=app(value),hour=54*value/100
  assert.ok(a.timetable().includes('data-density="'+(hour<18?'compact':'normal')+'"'))
  near(a.hourHeight(),hour)
  near(a.nowLineY(),10.25*hour)
  const labels=[...a.timetable().matchAll(/<span style="top:([\d.]+)px">(\d\d):00<\/span>/g)]
  assert.equal(labels.length,23)
  labels.forEach(([,y,h],i)=>{assert.equal(+h,i+1);near(+y,(i+1)*hour)})
  for(let i=0;i<48;i++){
   for(const offset of [0,.5,.99]){
    a.tap((i+offset)*hour/2)
    assert.deepEqual(a.edits.at(-1),[-1,today,String(Math.floor(i/2)).padStart(2,'0')+(i%2?':30':':00')])
   }
  }
  a.tap(hour,true)
  assert.equal(a.edits.length,144,'tapping an event must not create a new plan')
  a.tap(-1)
  a.tap(hour*24)
  assert.deepEqual(a.edits.slice(-2).map(x=>x[2]),['00:00','23:30'])
 }
})
// Use event targets for the split-screen scroller and the wide scrolling column.
// The start of the time grid is below its headings and its position moves as we scroll.
function surface(wide=false){
 const a=app(100,{[today]:[task('08:00','one',30),task('08:30','two',60)]})
 const inner=new EventTarget(),pane=wide?{}:inner,header=wide?178:54
 const now={style:{}},buttons=[{style:{}},{style:{}}],labels=Array.from({length:23},()=>({style:{}}))
 Object.assign(pane,{scrollTop:330,clientHeight:420,getBoundingClientRect:()=>({top:60})})
 const time={children:labels,getBoundingClientRect:()=>({top:60+header-pane.scrollTop})}
 const week={dataset:{},style:{setProperty(k,v){this[k]=v}},querySelector:s=>s==='.time'?time:now,
  querySelectorAll:()=>[{dataset:{day:today},querySelectorAll:()=>buttons}]}
 inner.querySelector=()=>week
 inner.contains=t=>t===inner||t===buttons[0]
 a.bindWeekZoom(inner,pane)
 function send(type,data={}){
  const event=Object.assign(new Event(type,{cancelable:true}),data)
  inner.dispatchEvent(event)
  return event.defaultPrevented
 }
 const finger=(y,target=inner)=>({clientX:0,clientY:y,target})
 const touch=(name,top,bottom)=>send('touch'+name,{touches:[finger(top),finger(bottom,buttons[0])]})
 const hourAt=y=>(y-time.getBoundingClientRect().top)/a.hourHeight()
 return {...a,inner,pane,send,finger,touch,hourAt,week,now,labels,buttons}
}
test('pinch holds the midpoint time in both layouts and updates labels, hour lines, events and the current time in place',()=>{
 for(const wide of [true,false]){
  const a=surface(wide),start=a.hourAt(285)
  assert.ok(a.touch('start',185,385))
  assert.ok(a.touch('move',235,335))
  near(a.hourAt(285),start)
  near(a.hourHeight(),27)
  assert.equal(a.week.style['--hour'],'27px')
  a.labels.forEach((label,i)=>assert.equal(label.style.top,(i+1)*27+'px'))
  assert.equal(a.now.style.top,10.25*27+'px')
  assert.match(a.buttons[0].style.cssText,/top:216px;.*width:calc\(50%/)
  assert.ok(a.touch('move',155,405))
  near(a.hourAt(280),start)
  near(a.hourHeight(),67.5)
  assert.match(a.buttons[0].style.cssText,/top:540px;.*width:calc\(100%/)
  assert.deepEqual(a.stored,{})
  a.send('touchend')
  assert.deepEqual(Object.values(a.stored),['125'])
  assert.equal(a.edits.length,0)
 }
})
test('pinch respects both limits, ignores one finger and skips unrelated touches',()=>{
 const a=surface(),f=a.finger
 assert.equal(a.send('touchstart',{touches:[f(10)]}),false)
 assert.equal(a.send('touchmove',{touches:[f(30)]}),false)
 assert.equal(a.send('touchstart',{touches:[f(10),f(50,{})]}),false)
 assert.equal(a.touch('move',30,70),false)
 a.touch('start',100,200)
 a.touch('move',130,170)
 near(a.hourHeight(),21.6)
 a.touch('move',145,155)
 near(a.hourHeight(),10.8)
 assert.equal(a.week.dataset.density,'compact')
 a.touch('move',60,240)
 near(a.hourHeight(),81)
 assert.equal(a.week.dataset.density,'normal')
 a.send('touchcancel')
 assert.equal(a.touch('move',100,200),false)
 near(a.hourHeight(),81)
 assert.doesNotMatch(src,/weekZoomPicker|class="weekZoom"/)
 assert.ok(src.includes('bindWeekZoom(el)'))
})
test('20% fits all 24 hours in a short pane, persists, and can zoom back out of compact mode',()=>{
 const a=surface()
 let y=a.pane.scrollTop
 Object.defineProperty(a.pane,'scrollTop',{get:()=>y,set:v=>{y=Math.max(0,Math.min(v,54+24*a.hourHeight()-a.pane.clientHeight))}})
 a.touch('start',180,380)
 a.touch('move',270,290)
 a.send('touchend')
 near(a.hourHeight(),10.8)
 assert.equal(y,0)
 assert.deepEqual(Object.values(a.stored),['20'])
 assert.ok(app(Object.values(a.stored)[0]).timetable().includes('data-density="compact"'))
 a.touch('start',120,180)
 a.touch('move',90,210)
 a.send('touchend')
 near(a.hourHeight(),21.6)
 assert.equal(a.week.dataset.density,'normal')
 assert.deepEqual(Object.values(a.stored),['40'])
})
test('Ctrl+wheel and Safari gestures zoom locally, and keyboard reset restores the original spacing',()=>{
 const a=surface(),start=a.hourAt(280)
 assert.equal(a.send('wheel',{clientY:280,deltaY:-20}),false)
 assert.ok(a.send('wheel',{ctrlKey:true,clientY:280,deltaY:-20}))
 assert.ok(a.hourHeight()>54)
 near(a.hourAt(280),start)
 assert.equal(a.send('keydown',{ctrlKey:true,key:'0'}),false)
 assert.ok(a.send('keydown',{key:'0'}))
 near(a.hourHeight(),54)
 assert.ok(a.send('gesturestart',{clientY:270}))
 assert.ok(a.send('gesturechange',{scale:.8}))
 a.send('gestureend')
 near(a.hourHeight(),43.2)
 assert.deepEqual(Object.values(a.stored),['80'])
})
test('date arrows have 34px faces, extended tap areas and a divider flanking the calendar grip',()=>{
 assert.match(src,/\.toolbar \.tools:first-child button:is\(:first-child,:nth-child\(3\)\)\{width:34px;min-width:34px;margin-inline:5px/)
 assert.match(src,/\.toolbar \.tools button:not\(\.primary\)::after\{[^}]*inset:-5px/)
 assert.match(src,/#home \.calResize::before\{[^}]*height:1px;[^}]*var\(--line\)/)
})
test('calendar and report grips fill 24px with a 44px touch target and no extra bottom inset',()=>{
 const css=src.slice(0,src.indexOf('</head>'))
 assert.match(css,/\.heightControl:is\(\.calResize,\.reportResize\)\{height:24px;grid-template-rows:100%/)
 assert.match(css,/:is\(\.calResize,\.reportResize\) \[role=slider\]\{[^}]*align-self:end;padding-top:20px/)
 assert.match(css,/\.card:has\(>\.reportResize\)\{padding-bottom:0\}/)
 assert.match(css,/\.heightControl \[role=slider\]\{[^}]*height:44px;[^}]*touch-action:none/)
 assert.doesNotMatch(css,/\.calResize[^{]*\{[^}]*safe-area-inset-bottom/)
 const month={children:Array(42),firstElementChild:{offsetHeight:42},getBoundingClientRect:()=>({top:127})}
 const pane={scrollTop:0,getBoundingClientRect:()=>({top:0})}
 const nodes={'#home':{clientHeight:669},'#home .datesGrid':month,'#home .desk>section':pane}
 const mount=Function('$','mountHeightControl',`
  const key='test',calendarWide={matches:true},innerHeight=700,innerWidth=951,getComputedStyle=el=>el
  ${part('function mountCalendarResize(', 'function mountReportResize(')}
  return mountCalendarResize
 `)(s=>nodes[s],(_,control)=>()=>control.bounds({offsetHeight:24}).normal)
 const measure=mount(null)
 for(const inset of [0,34]){
  pane.scrollPaddingBottom=inset+'px'
  assert.equal(measure(),Math.floor((669-127-inset-24-6-42)/5))
 }
})
test('standalone wide week fills the available pane including its 24px grip',()=>{
 const style=src.match(/section\s*:not\(\.nestedWeek\):has\(\.calendarBox\s+\.week\)\s*\{[^}]*padding-bottom:\s*0\b/)
 assert.ok(style,'only the standalone week should lose its bottom padding')
 const media=src.slice(src.lastIndexOf('@media',style.index),style.index).split('{')[0]
 assert.match(media,/min-width:\s*920px/)
 assert.match(media,/min-height:\s*420px/)
 const viewport={clientHeight:669},toolbar={offsetHeight:63},grip={offsetHeight:24}
 const pane={style:{},scrollTop:52,getBoundingClientRect:()=>({top:14})}
 const week={style:{},previousElementSibling:toolbar,getBoundingClientRect:()=>({top:14+85+toolbar.offsetHeight-pane.scrollTop})}
 const nodes={'#home':viewport,'#home .desk':{},'#home .desk>section':pane}
 const mount=Function('$','mountHeightControl',`
  const key='test',calendarWide={matches:true},innerHeight=700,getComputedStyle=()=>({})
  ${part('function mountCalendarResize(', 'function mountReportResize(')}
  return mountCalendarResize
 `)(s=>nodes[s],(_,control)=>height=>control.apply(height??control.bounds(grip).normal))
 const measure=mount(week)
 for(const inset of [0,34]){
  viewport.clientHeight=669-inset
  measure()
  assert.equal(pane.style.maxHeight,viewport.clientHeight+'px')
  for(const height of [viewport.clientHeight,520]){
   measure(height)
   assert.equal(parseFloat(week.style.maxHeight)+toolbar.offsetHeight+grip.offsetHeight,height)
  }
 }
})
test('a cross-midnight event is clipped to each day and keeps its original edit index',()=>{
 const plans={[yesterday]:[task('19:00','first',60),task('23:15','night',120)]}
 for(const value of scales){
  const a=app(value,plans),hour=a.hourHeight()
  const start=a.weekEvents(yesterday)[1],[end]=a.weekEvents(today)
  near(start.y,23.25*hour)
  near(start.y+start.h,24*hour)
  near(end.y,0)
  near(end.h,1.25*hour)
  assert.deepEqual([end.origin,end.i],[yesterday,1])
  assert.match(a.timetable(),/data-origin="2026-12-27" data-index="1" data-plan-day="2026-12-28" onclick="actOnPlan\(this,'edit'\)"/)
  assert.equal(a.firstWeekHour(today),0)
 }
})
test('the new year continuation is one occurrence in every view and contributes only its own minutes',()=>{
 const dec='2026-12-31',jan='2027-01-01'
 const plans={[dec]:[['23:30','야간','60',false,true,1,'book','night','weekly']]}
 const before=structuredClone(plans),first=app(100,plans,dec),second=app(100,plans,jan)
 for(const a of [first,second]){
  assert.match(a.dayPlanCard('할 일',true),/0 \/ 1 완료.*계획 30분.*야간.*30분.*반복/)
  assert.equal(a.planSegments()[0].x,plans[dec][0])
  assert.equal(a.planSegments()[0].minutes,30)
 }
 assert.match(first.dayPlanCard('할 일',true),/다음 날 계속/)
 assert.match(second.dayPlanCard('할 일',true),/전날 23:30부터/)
 assert.match(second.dayStrip(),/dayPick\('2027-01-01'\).*?금<b>1<\/b><i style="opacity:1"/)
 assert.match(second.miniMonth(),/1월 1일 · 일정 1개/)
 assert.match(second.monthBoard(),/aria-label="1일 · 1개 일정"[^>]*>.*?야간/)
 assert.equal(second.weekEvents(jan)[0].minutes,30)
 const el={dataset:{date:jan},closest:()=>null,style:{setProperty(){}}}
 second.paintCalendarDots(el,48)
 assert.equal(el.innerHTML,'<i style="--tint:'+second.colors[1]+'"></i>')
 assert.deepEqual(plans,before)
})
test('a midnight ending does not add a task, while a full day starting at 23:59 contributes one and 1439 minutes',()=>{
 const plans={[yesterday]:[task('23:30','끝','30'),task('00:00','종일',1440)]}
 const a=app(100,plans)
 assert.deepEqual(a.planSegments(),[])
 assert.deepEqual(a.weekEvents(today),[])
 assert.deepEqual(a.calendarTasks(today),[])
 assert.match(a.dayPlanCard('할 일',true),/예정된 일정이 없어요/)
 assert.match(a.miniMonth(),/12월 28일 · 일정 0개/)
 plans[yesterday].push(task('23:59','하루',1440))
 assert.equal(a.planSegments(yesterday).at(-1).minutes,1)
 assert.equal(a.planSegments().length,1)
 assert.equal(a.planSegments()[0].minutes,1439)
})
test('edit, completion and timer target the original occurrence across reordering without changing a repeat',()=>{
 const prev=['23:15','야간',120,false,true,1,'','first','group']
 const next=[...prev];next[7]='second'
 const plans={[yesterday]:[prev],[today]:[next,task('01:00','다른 일정',15,true)]}
 const a=app(100,plans)
 assert.deepEqual(a.planSegments().map(e=>[e.x[1],e.minutes]),[['야간',75],['다른 일정',15],['야간',45]])
 assert.match(a.dayPlanCard('할 일',true),/1 \/ 3 완료.*계획 135분/)
 const click={checked:true,dataset:{planId:'first',origin:yesterday,index:'0',planDay:today},closest(){return this}}
 plans[yesterday].unshift(task('12:00','신규',20))
 a.actOnPlan(click,'edit')
 assert.deepEqual(a.edits,[[1,yesterday,undefined,today]])
 a.actOnPlan(click,'start')
 assert.deepEqual(a.timers,[[1,'야간',75]])
 a.actOnPlan(click,'complete')
 assert.equal(a.D.plans[yesterday][1][3],true)
 assert.equal(a.D.plans[yesterday][1][2],120)
 assert.equal(a.D.plans[yesterday][0][3],false)
 assert.equal(a.D.plans[today][0][3],false)
 assert.equal(a.D.plans[today].length,2)
 assert.match(a.dayPlanCard('할 일',true),/2 \/ 3 완료/)
 a.D.rejectSave=true
 click.checked=false
 a.actOnPlan(click,'complete')
 assert.equal(click.checked,true)
 assert.equal(a.D.plans[yesterday][1][3],true)
 click.dataset.planDay=yesterday
 a.actOnPlan(click,'start')
 assert.deepEqual(a.timers.at(-1),[1,'야간',120])
 a.D.plans[yesterday].splice(1,1)
 a.actOnPlan(click,'start')
 a.actOnPlan(click,'edit')
 assert.equal(a.timers.length,2)
 assert.equal(a.edits.length,1)
})
test('overlapping events share the column and a later event gets the full width',()=>{
 const plans={[today]:[task('08:15','alpha',90),task('09:00','beta',120),task('13:00','gamma',60)]}
 for(const value of scales){
  const a=app(value,plans),hour=a.hourHeight(),events=a.weekEvents(today)
  near(events[0].y,8.25*hour)
  near(events[0].h,1.5*hour)
  const widths=[...a.timetable().matchAll(/class="event"[^>]*width:calc\((\d+)%/g)]
  assert.deepEqual(widths.map(x=>+x[1]),[50,50,100])
 }
})
test('fractional hour heights never split back-to-back events across two lanes',()=>{
 const plans={[today]:[task('07:30','one',120),task('09:30','two',90),task('11:00','three',60),task('12:00','four',60)]}
 for(const value of scales){
  const html=app(value,plans).timetable()
  const widths=[...html.matchAll(/class="event"[^>]*width:calc\((\d+)%/g)]
  assert.deepEqual(widths.map(x=>+x[1]),[100,100,100,100],value+'%')
 }
})
test('month previews prioritize unfinished tasks without changing the editable plan order',()=>{
 const list=[task('08:00','early',60,true),task('09:00','next',60,false,1),
  task('10:00','done',60,true,2),task('11:00','later',60,false,3)]
 const before=structuredClone(list),a=app(100,{[today]:list})
 assert.deepEqual(a.calendarTasks(today).map(x=>x[1]),['next','later','early','done'])
 const labels=()=>[...a.monthBoard().matchAll(/class="calTask[^"]*"[^>]*>([^<]*)</g)].map(m=>m[1])
 assert.deepEqual(labels(),['next','later'])
 const dots={dataset:{date:today},closest:()=>null,style:{setProperty(){}}}
 a.paintCalendarDots(dots,20)
 assert.ok(dots.innerHTML.includes("--tint:"+a.colors[1]))
 assert.match(dots.innerHTML,/\+3/)
 assert.deepEqual(list,before)
 list[1][3]=true
 assert.deepEqual(labels(),['later','early'])
 list[3][3]=true
 assert.deepEqual(labels(),['early','next'])
})

test('navigation, period tabs and add button share a single responsive row in logical order',()=>{
 const a=app(100)
 for(const [mode,label] of ['이번 달','이번 주','오늘'].entries()){
  const html=a.bar(mode)
  assert.match(html,new RegExp('moveCal\\(-1\\).*'+label+'.*moveCal\\(1\\).*일간.*주간.*월간.*일정 추가'))
  assert.match(html,/aria-label="일정 추가"[^>]*><svg aria-hidden="true" width="10"[^>]*>.*?<\/svg><span>일정 추가<\/span>/)
  assert.match(src,/button\.primary\{padding-inline:6px 7px;gap:4px\}/)
  assert.equal(html.match(/<button/g).length,7)
 }
 assert.match(src,/#home \.desk \.calendarBox>\.toolbar\{\s*display:grid;grid-template-columns:1fr auto 1fr;/)
 assert.match(src,/@container calendar-bar \(width<322px\)\{\s*[^}]*\.primary span\{display:none\}/)
 assert.match(src,/#home \.desk \.calendarBox>\.toolbar\{border-top:1px solid var\(--line\)/)
})
