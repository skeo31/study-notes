// Exercise timer transitions with an already-open net calendar and fixed local time.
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
 part('const uid=()=>crypto.randomUUID(),join=', 'function init(){'),
 part('let timerNoticePending=false','function refreshClock('),
 part('function tick(){\n const dateChanged','// The live timer reads'),
 part('function reportMonthEnd(', 'function studyPeriod('),
 part('function studyByDay(', '// Stored timer ID'),
 part('function logBegin(', 'function logEnd(')
].join('\n')
function app(at){
 let now=Date.parse(at)
 class Clock extends Date{
  constructor(...args){super(...(args.length?args:[now]))}
  static now(){return now}
 }
 return Function('Date','move',code+`
  const D={day,logs:[],queue:[[0,'독서',1],[6,'휴식',1]],auto:true,goal:360}
  let focusDate=day,reportDay=day
  const noop=()=>{},save=noop,reconcileSubject=noop,retryLocal=noop,timerPage=noop,errors=noop,home=noop,
   refreshLogPanel=noop,syncRunBand=noop,updateNetCaption=noop,updateWeekWidget=noop,timerFocus={hidden:true}
  const document={hidden:true,querySelectorAll:()=>[]},nodes={},box={open:false}
  const focused={dataset:{date:day}}
  document.activeElement=focused
  const panel={querySelector:k=>nodes[k]??={},contains:node=>node===focused}
  nodes['.studyDays']={set innerHTML(value){this.value=value;document.activeElement=null},get innerHTML(){return this.value}}
  nodes['[data-date="'+day+'"]']={focus(){document.activeElement=focused}}
  const $=s=>s==='#box'?box:s==='#box .studyMonth'?panel:null
  const popup=()=>{box.open=true}
  studyCalendar()
  document.activeElement=focused
  setTimerStage(D,...D.queue[0],0,Date.now())
  return {D,focused:()=>document.activeElement?.dataset.date,step:n=>panel.onclick({target:{closest:()=>({dataset:{step:String(n)}})}}),
   advance:ms=>{move(ms);tick()},title:()=>nodes.h3.textContent,
   total:()=>nodes['.studyMonthTotal'].innerHTML,days:()=>nodes['.studyDays'].innerHTML}
 `)(Clock,ms=>now+=ms)
}
test('an open calendar counts completed stages immediately and excludes rest',()=>{
 const a=app('2026-12-28T11:00:00')
 a.advance(59000)
 assert.match(a.total(),/00:00:00.*0일/)
 a.advance(1000)
 assert.equal(a.D.track,6)
 assert.match(a.total(),/00:01:00.*1일/)
 assert.match(a.days(),/2026-12-28[^>]*순공 00:01:00/)
 assert.equal(a.focused(),'2026-12-28')
 a.advance(60000)
 assert.match(a.total(),/00:01:00.*1일/)
})
test('midnight enables today without resetting an explicitly browsed month',()=>{
 const a=app('2026-12-31T23:59:30')
 a.step(1)
 assert.match(a.days(),/2027-01-01[^>]*disabled/)
 a.advance(30000)
 assert.equal(a.title(),'2027년 1월')
 assert.match(a.days(),/2027-01-01[^>]*aria-current="date"/)
 assert.doesNotMatch(a.days(),/2027-01-01[^>]*disabled/)
 a.advance(30000)
 assert.match(a.total(),/00:00:30.*1일/)
 a.step(-1)
 assert.match(a.total(),/00:00:30.*1일/)
})
