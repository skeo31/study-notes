// Exercise the real picker, report and manual-entry handlers with a fixed local clock.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function part(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const code=[
 part('const defaultSubjects=', 'let D={target:'),
 part('const uid=()=>crypto.randomUUID(),join=', 'let menu='),
 part('function realDate(value)', 'const wallTime='),
 part('function relativePeriod(', 'function calendarToolbar('),
 part('const logView=', 'function total('),
 part('function updateTimerDay()', 'function recordTimerThrough('),
 part('function openTodayReport()', 'function studyByDay('),
 part('function addStudyLog(', '// Fullscreen is a view'),
 part('function subjectReportCard(', '// A compound IndexedDB key')
].join('\n')
function app(logs=[],supportsMonth=true){
 let now=Date.parse('2026-12-31T23:59:30')
 class Clock extends Date{
  constructor(...args){super(...(args.length?args:[now]))}
  static now(){return now}
 }
 const document={createElement:()=>supportsMonth?{}:{get type(){return 'text'},set type(v){}}}
 return Function('D','document','Date','advance',code+`
  let focusDate=day,statsIx=0,markup,submit,failed=false
  const sectionLabel=String,timerOptions=()=>'',logSubject=String,subjectRows=[],timerSubjects={},timerColors={},timerOrder=[0,1,6,7]
  const prompts=[],confirm=msg=>{prompts.push(msg);return !failed}
  const FormData=class{constructor(form){return Object.entries(form.values)}}
  const edit={elements:{label:{}},append(){},values:{j:0,begin:'10:30',beginSec:'0',end:'11:30',sec:'0',label:''}}
  const mountLogResize=()=>{},commitRecords=v=>!failed&&Object.assign(D,v)
  const button=()=>({classList:{toggle(){}},setAttribute(k,v){this[k]=v},focus(){this.focused=true}})
  const tabs=[button(),button(),button()],moves=[button(),button(),button()]
  const fieldInput=()=>({...button(),previousElementSibling:{},form:{}})
  const input=fieldInput(),hint={},reportInput={...fieldInput(),parentElement:{dataset:{}}},reportButton={...button(),firstElementChild:{}},compact={}
  const panel={querySelector:s=>s==='input'?input:hint,querySelectorAll:s=>s==='[data-mode]'?tabs:moves}
  const box={close(){this.open=false}},list={},results={parentElement:{}},periodButton=button()
  const elements={'#box':box,'#box .logPeriod':panel,'#timer .logPanel':list,'#timer .logItems':{},
   '#timer .logPeriodButton':periodButton,'#timer':{style:{setProperty(){}}},'#timer .reportDay':reportInput,
   '#timer .reportPeriodButton':reportButton,'#timer .reportShort':compact,
   '#timer .reportResults':results,'#timer .reportSummary':{},'#logWarning':{},'#box form':edit,'#newDuration':{}}
  const $=s=>elements[s],popup=(_,html,fn)=>{box.open=true;markup=html;submit=fn}
  return {D,elements,openTodayReport,openSubjectReport,studyPeriod,chooseLogPeriod,logPanel,logView,box,input,hint,list,results,periodButton,
   reportInput,reportButton,compact,subjectReportCard,briefLog,prompts,
   changeLog:(i,fields)=>{editLogEnd(i);return submit({...edit.values,...fields})},
   changeReportDay,statsMode,report:()=>[statsIx,reportDay],addStudyLog,markup:()=>markup,submit:v=>submit(v),
   fail:v=>failed=v,midnight:()=>{advance();updateTimerDay()},
   label:()=>moves[1].textContent,tab:i=>tabs[i].onclick(),step:n=>moves[n+1].onclick(),set:v=>{input.value=v;input.onchange()},
   apply:()=>input.form.onsubmit({preventDefault(){}})}
 `)({logs},document,Clock,()=>now+=60000)
}
test('daily shortcut tracks the draft date and returns to today without applying it',()=>{
 for(const report of [false,true]){
  const a=app()
  a.chooseLogPeriod(report)
  assert.equal(a.label(),'오늘')
  a.step(-1);assert.equal(a.label(),'1일 전')
  a.step(-1);assert.equal(a.label(),'2일 전')
  a.set('2027-01-01');assert.equal(a.label(),'1일 후')
  a.step(0);assert.equal(a.input.value,'2026-12-31')
  assert.equal(a.label(),'오늘')
  a.set('2026-12-01');a.apply();a.chooseLogPeriod(report)
  assert.equal(a.label(),'30일 전')
  a.tab(1);assert.equal(a.label(),'이번 주')
  a.tab(2);assert.equal(a.label(),'이번 달')
  a.tab(0);assert.equal(a.label(),'30일 전')
  a.step(0)
  assert.ok(a.box.open)
  assert.equal(report?a.report()[1]:a.logView.anchor,'2026-12-01')
  a.apply()
  assert.equal(report?a.report()[1]:a.logView.anchor,'2026-12-31')
 }
})
test('input and midnight refresh the daily label without moving the selected date',()=>{
 const a=app()
 a.chooseLogPeriod()
 a.input.value='2026-12-30';a.input.oninput()
 assert.equal(a.label(),'1일 전')
 a.input.onchange();a.midnight();a.input.oninput()
 assert.equal(a.input.value,'2026-12-30')
 assert.equal(a.label(),'2일 전')
 a.step(0)
 assert.equal(a.input.value,'2027-01-01')
 assert.equal(a.label(),'오늘')
})
test('week crosses years, leap and ordinary months, date picker fallback',()=>{
 const a=app([],false)
 assert.deepEqual(a.studyPeriod(1,'2027-01-03').slice(0,2),['2026-12-28','2027-01-03'])
 assert.equal(a.studyPeriod(2,'2024-02-01')[1],'2024-02-29')
 assert.equal(a.studyPeriod(2,'2100-02-01')[1],'2100-02-28')
 a.chooseLogPeriod();a.tab(2);a.set('2024-01-31');a.step(1)
 assert.equal(a.input.type,'date');assert.equal(a.input.value,'2024-02-29')
 a.step(0);assert.equal(a.input.value,'2026-12-31')
 a.step(1);a.apply()
 assert.deepEqual(a.logView,{mode:2,anchor:'2027-01-31'})
})
test('invalid entry and cancellation leave the active period unchanged',()=>{
 const a=app()
 a.chooseLogPeriod();a.tab(1);a.step(-1);a.set('2025-02-29');a.apply()
 assert.ok(a.input.focused&&a.box.open)
 a.set('2024-03-01');a.box.close()
 assert.deepEqual(a.logView,{mode:0,anchor:'2026-12-31'})
 a.chooseLogPeriod();a.tab(2);a.set('2024-02');a.apply()
 assert.deepEqual(a.logView,{mode:2,anchor:'2024-02-29'})
 assert.ok(!a.box.open&&a.periodButton.focused)
})
test('applying the picker filters records without moving the report and vice versa',()=>{
 const logs=['2026-12-27','2026-12-28','2027-01-03','2027-01-04'].map((d,j)=>({d,j,t:60,time:'12:00',label:'row'+j}))
 const a=app(logs)
 assert.match(a.logPanel(),/onclick="chooseLogPeriod\(\)"/)
 a.chooseLogPeriod();a.tab(1);a.step(1);a.step(-1);a.set('2027-01-03')
 assert.match(a.hint.textContent,/2026-12-28 ~ 2027-01-03/)
 a.apply()
 assert.match(a.list.outerHTML,/2건.*editLogEnd\(2\).*editLogEnd\(1\)/)
 assert.doesNotMatch(a.list.outerHTML,/row0|row3/)
 assert.deepEqual(a.report(),[0,'2026-12-31'])
 a.statsMode(2);a.changeReportDay({type:'month',value:'2024-02'})
 assert.deepEqual(a.report(),[2,'2024-02-29'])
 assert.match(a.results.innerHTML,/2024\.2\.1 – 2\.29 ·/)
 assert.deepEqual(a.logView,{mode:1,anchor:'2027-01-03'})
 assert.equal(a.logPanel(),a.list.outerHTML)
})
test('timer shortcut opens today, log shortcut uses the selected day, and both preserve a live timer',()=>{
 const a=app(),today='2026-12-31'
 a.chooseLogPeriod();a.set('2026-12-24');a.apply()
 Object.assign(a.D,{start:Date.parse(today+'T23:45'),track:3,limit:30,nextRoutine:2,label:'복습'})
 const before=structuredClone(a.D)
 a.addStudyLog(today)
 assert.match(a.markup(),/name=d [^>]*value="2026-12-31"/)
 a.box.close()
 assert.deepEqual(a.logView,{mode:0,anchor:'2026-12-24'})
 a.addStudyLog()
 assert.match(a.markup(),/name=d [^>]*value="2026-12-24"/)
 a.box.close()
 assert.deepEqual(a.D,before)
 a.addStudyLog(today)
 a.submit({d:today,time:'20:30',j:'3',minutes:'25',seconds:'0',label:'기출'})
 assert.deepEqual(a.D.logs.map(x=>[x.d,x.time,x.j,x.t,x.label,x.manual]),[[today,'20:30',3,1500,'기출',true]])
 assert.equal(a.logView.anchor,today)
 assert.deepEqual({...a.D,logs:[]},before)
})
test('manual entry uses the selected day, writes both dates together, and keeps the report',()=>{
 const a=app()
 a.chooseLogPeriod();a.set('2024-02-28');a.apply();a.addStudyLog()
 assert.match(a.markup(),/name=d [^>]*value="2024-02-28"/)
 const v={d:'2024-02-29',time:'23:55',j:'0',minutes:'10',seconds:'0',label:'복습'}
 a.fail(true);assert.equal(a.submit(v),false)
 assert.equal(a.logView.anchor,'2024-02-28');assert.equal(a.D.logs.length,0)
 a.fail(false);a.submit(v)
 assert.deepEqual(a.D.logs.map(x=>[x.d,x.time,x.t]),[['2024-02-29','23:55',300],['2024-03-01','00:00',300]])
 assert.match(a.logPanel(),/2024-02-29 · 1건.*23:55 – 24:00/)
 a.midnight()
 assert.equal(a.logView.anchor,'2024-02-29');assert.deepEqual(a.report(),[0,'2027-01-01'])
 const b=app()
 b.changeReportDay({type:'date',value:'2024-01-01'});b.midnight()
 assert.equal(b.logView.anchor,'2027-01-01');assert.deepEqual(b.report(),[0,'2024-01-01'])
})

test('extending an automatic record does not restore a previously excluded overlap',()=>{
 const d='2026-12-30'
 const first={d,j:0,time:'10:00',t:3600,timerRun:1},second={d,j:1,time:'10:30',t:3600,timerRun:2}
 const next={d,j:1,time:'11:30',t:600,manual:true}
 for(const last of [next,{...next,manual:false,timerRun:3}]){
  const a=app([first,second,last])
  a.changeLog(1,{j:1,end:'11:35'})
  assert.equal(a.prompts.length,1)
  assert.equal(a.D.logs[1].t,3900)
  a.changeReportDay({type:'date',value:d})
  assert.match(a.elements['#timer .reportSummary'].innerHTML,last.manual?/01:45:00/:/01:40:00/)
 }
 const b=app([first,{...second,time:'11:00',t:1800}])
 b.changeLog(1,{begin:'10:50',j:1})
 assert.equal(b.D.logs[1].allowOverlap,true)
 assert.equal(b.prompts.length,1)
})
test('automatic records shortened by the user are protected from bulk cleanup',()=>{
 const row={d:'2026-12-30',j:0,time:'10:30',t:600,timerRun:1}
 const a=app([row])
 a.changeLog(0,{end:'10:30',sec:'4'})
 assert.equal(a.D.logs[0].t,4)
 assert.equal(a.briefLog(a.D.logs[0]),false)
 assert.equal(a.briefLog({...row,t:4}),true)
 assert.equal(a.briefLog({...row,t:4,split:true}),false)
 assert.equal(a.briefLog({...row,t:4,manual:true}),false)
})
test('subject report title, dropdown and direct date picker stay together and independent of recorded logs',()=>{
 const a=app()
 const card=a.subjectReportCard('summary','rows')
 assert.match(card,/<h2>과목별 리포트<\/h2><div class="logActions"><button[^>]*onclick="chooseLogPeriod\(true\)".*?<\/button><span class="reportPicker">.*?<input class="reportDay"/)
 assert.doesNotMatch(card,/class="filters"/)
 a.chooseLogPeriod(true);a.tab(1);a.set('2027-01-03');a.apply()
 assert.deepEqual(a.report(),[1,'2027-01-03'])
 assert.ok(a.reportButton.focused)
 assert.equal(a.reportButton.firstElementChild.textContent,'주간')
 assert.equal(a.compact.textContent,'12월 다섯째 주')
 assert.equal(a.reportInput.parentElement.dataset.compact,'12월 5주')
 assert.match(a.reportInput['aria-label'],/2026\.12\.28.*2027\.01\.03/)
 assert.match(a.results.innerHTML,/>12\.28 – 1\.3 ·/)
 assert.equal(a.reportInput.type,'date')
 a.chooseLogPeriod(true);a.tab(2);a.set('2024-02');a.box.close()
 assert.deepEqual(a.report(),[1,'2027-01-03'])
 a.chooseLogPeriod(true);a.tab(2);a.set('2024-02');a.apply()
 assert.equal(a.reportInput.type,'month')
 assert.equal(a.reportInput.value,'2024-02')
 assert.equal(a.reportButton.firstElementChild.textContent,'월간')
 assert.equal(a.compact.textContent,'2024년 2월')
 a.changeReportDay({type:'month',value:'2024-03'})
 assert.match(a.results.innerHTML,/2024\.3\.1 – 3\.31 ·/)
 assert.deepEqual(a.logView,{mode:0,anchor:'2026-12-31'})
 assert.equal(a.list.outerHTML,undefined)
})

test('weekly labels use the Thursday of the same week and shorten on narrow cards, leaving the picker and report range intact',()=>{
 const a=app()
 a.statsMode(1)
 for(const [value,label,brief] of [
  ['2026-12-14','12월 셋째 주','12월 3주'],['2026-12-20','12월 셋째 주','12월 3주'],
  ['2026-12-28','12월 다섯째 주','12월 5주'],['2027-01-03','12월 다섯째 주','12월 5주'],
  ['2024-12-30','1월 첫째 주','1월 1주'],['2024-02-29','2월 다섯째 주','2월 5주'],
  ['2024-03-03','2월 다섯째 주','2월 5주'],['2024-03-04','3월 첫째 주','3월 1주']
 ]){
  a.changeReportDay({type:'date',value})
  assert.equal(a.reportInput.value,value)
  assert.equal(a.reportInput.previousElementSibling.textContent,label)
  assert.equal(a.reportInput.parentElement.dataset.weekly,'true')
  assert.equal(a.reportInput.parentElement.dataset.compact,brief)
  assert.equal(a.compact.textContent,label)
 }
 assert.match(a.results.innerHTML,/2024\.3\.4 – 3\.10 ·/)
 a.statsMode(0)
 assert.equal(a.reportInput.parentElement.dataset.weekly,'false')
 assert.equal(a.compact.textContent,'2024.03.04')
 assert.equal(a.reportInput.parentElement.dataset.compact,'03.04')
})

test('home report and log controls work with the timer copies shown or hidden',()=>{
 for(const hideTimer of [false,true]){
  const a=app([{d:'2026-12-24',j:1,time:'12:00',t:1220,label:'연습'}])
  const nodes=a.elements,results={parentElement:{scrollTop:91}},input={previousElementSibling:{},parentElement:{dataset:{}},setAttribute(){}}
  const control=()=>({offsetWidth:40,firstElementChild:{},setAttribute(){},focus(){this.focused=true}})
  const report=control(),logs=control()
  Object.assign(nodes,{'#home .logPanel':{},'#home .logItems':{},'#home .logPeriodButton':logs,
   '#home .reportResults':results,'#home .reportSummary':{},'#home .reportDay':input,
   '#home .reportShort':{},'#home .reportPeriodButton':report})
  if(hideTimer)for(const key of Object.keys(nodes))if(key.startsWith('#timer .'))delete nodes[key]
  a.chooseLogPeriod(true);a.tab(1);a.set('2026-12-24');a.apply()
  assert.equal(input.value,'2026-12-24')
  assert.equal(report.firstElementChild.textContent,'주간')
  assert.match(results.innerHTML,/>12\.21 – 12\.27 ·/)
  assert.match(nodes['#home .reportSummary'].innerHTML,/00:20:20/)
  assert.ok(report.focused&&!a.reportButton.focused)
  assert.equal(results.parentElement.scrollTop,0)
  if(!hideTimer)assert.equal(a.results.innerHTML,results.innerHTML)
  const previous=results.innerHTML
  a.chooseLogPeriod();a.tab(0);a.set('2026-12-24');a.apply()
  assert.ok(logs.focused&&!a.periodButton.focused)
  assert.match(nodes['#home .logPanel'].outerHTML,/연습/)
  if(!hideTimer)assert.equal(nodes['#home .logPanel'].outerHTML,a.list.outerHTML)
  assert.equal(results.innerHTML,previous)
 }
})
test('today and week open independent reports without changing the widget period',()=>{
 const a=app([{d:'2026-12-31',time:'09:10',j:0,t:120}])
 a.changeReportDay({type:'date',value:'2026-12-02'})
 a.statsMode(1)
 const prior=a.elements['#timer .reportSummary'].innerHTML
 const tabs=[0,1,2].map(()=>({classList:{toggle(){}},setAttribute(k,v){this[k]=v}}))
 const input={setAttribute(k,v){this[k]=v}},summary={},results={}
 a.elements['#box .reportDetail']={
  querySelector:s=>({'input':input,'.reportSummary':summary,'.reportResults':results})[s],
  querySelectorAll:()=>tabs
 }
 a.openTodayReport()
 assert.equal(input.value,'2026-12-31')
 assert.match(summary.innerHTML,/00:02:00/)
 tabs[2].onclick()
 assert.equal(input.type,'month')
 input.value='2024-02';input.onchange()
 assert.match(results.innerHTML,/2024.2.1 – 2.29/)
 tabs[0].onclick()
 assert.equal(input.value,'2024-02-29')
 assert.match(summary.innerHTML,/00:00:00/)
 a.openSubjectReport(1,'2026-12-31')
 assert.match(results.innerHTML,/12.28 – 1.3/)
 assert.deepEqual(a.report(),[1,'2026-12-02'])
 assert.equal(a.elements['#timer .reportSummary'].innerHTML,prior)
 assert.match(part('function weekWidget()', 'function updateWeekWidget('),/openSubjectReport\(1,day\)/)
})
