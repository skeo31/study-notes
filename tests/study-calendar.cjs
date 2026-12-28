// Use the app's aggregation, formatting and calendar handlers with an in-memory dialog.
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
 part('const uid=()=>crypto.randomUUID(),join=', 'let menu='),
 part('function countedDurations(', 'function total('),
 part('function hero(){', 'function tick(){'),
 part('function reportMonthEnd(', 'function changeReportDay('),
 part('function studyByDay(', '// Stored timer ID'),
 part('function logBegin(', 'function logEnd(')
].join('\n')
const app=new Function('D',implementation+`
 day='2026-12-28'
 const elements={},panel={querySelector:k=>elements[k]??={}},box={close(){this.closed=true}}
 const $=k=>k==='#box'?box:k==='#box .studyMonth'?panel:k==='#timer .reportHead'?{scrollIntoView(){}}:null
 let reportDay,route,mode
 const popup=()=>{},go=v=>route=v,statsMode=v=>mode=v,requestAnimationFrame=f=>f()
 const sectionLabel=t=>t,logSubject=()=>''
 const pick=dataset=>panel.onclick({target:{closest:()=>({dataset})}})
 return {studyByDay,selfRank,hero,studyCalendar,pick,step:n=>pick({step:String(n)}),
  days:()=>elements['.studyDays'].innerHTML,total:()=>elements['.studyMonthTotal'].innerHTML,
  title:()=>elements.h3.textContent,report:()=>[reportDay,route,mode,box.closed]}
`)
const logs=[
 {d:'2026-12-01',j:0,t:3600,time:'12:00',_sid:'timer:a'},
 {d:'2026-12-01',j:7,t:3600,time:'12:30',_sid:'timer:b'},
 {d:'2026-12-01',j:7,t:1800,time:'12:30',manual:true},
 {d:'2026-12-01',j:6,t:3600,time:'12:30',_sid:'timer:c'},
 {d:'2026-12-02',j:9,t:42873,time:'00:00',manual:true},
 {d:'2026-12-03',j:6,t:86400,time:'00:00',manual:true},
 {d:'2026-12-04',j:1,t:59,time:'23:59:01',split:true},
 {d:'2026-12-05',j:1,t:1200,time:'00:00',split:true},
 {d:'2026-11-30',j:2,t:9000,time:'20:00',manual:true}
]
test('completed study excludes rest, deduplicates automatic overlaps and keeps manual entries',()=>{
 const a=app({logs,start:1,track:7,goal:360})
 const sums=a.studyByDay(logs)
 assert.equal(sums.get('2026-12-01'),7200)
 assert.equal(sums.has('2026-12-03'),false)
 assert.equal(sums.has('2026-12-28'),false)
 const rank=a.selfRank()
 assert.match(rank,/학습 리포트.*TOP 3/)
 assert.match(rank,/순공 달력 ›/)
 assert.doesNotMatch(rank,/내 순공 기록|상세 ›/)
 assert.equal((rank.match(/class="line"/g)||[]).length,3)
 assert.match(rank,/2026-12-02.*11:54:33.*2026-11-30.*02:30:00.*2026-12-01.*02:00:00/)
 assert.match(rank,/onclick="studyCalendar\(\)"/)
 assert.match(a.hero(),/onclick="studyCalendar\(focusDate\)"/)
})
test('monthly study respects midnight splits and opens the selected daily report',()=>{
 const before=structuredClone(logs),a=app({logs,goal:0})
 a.studyCalendar()
 assert.match(a.total(),/총 14:15:32.*4일/)
 assert.doesNotMatch(a.days(),/NaN|Infinity/)
 assert.match(a.days(),/2026-12-01[^>]*순공 02:00:00[^>]*><span>1<\/span><b>2:00/)
 assert.match(a.days(),/2026-12-04[^>]*><span>4<\/span><b>59초/)
 a.step(-1)
 assert.match(a.total(),/총 02:30:00.*1일/)
 a.pick({date:'2026-11-30'})
 assert.deepEqual(a.report(),['2026-11-30','timer',0,true])
 assert.deepEqual(logs,before)
})
test('empty month, weekday alignment, year navigation, today and leap days',()=>{
 const a=app({logs:[],goal:360}),count=()=>a.days().match(/data-date=/g).length
 a.studyCalendar()
 assert.match(a.total(),/총 00:00:00.*0일/)
 assert.equal(count(),31)
 assert.match(a.days(),/2026-12-01[^>]*grid-column:2/)
 assert.match(a.days(),/2026-12-28[^>]*aria-current="date"/)
 assert.match(a.days(),/2026-12-29[^>]*disabled/)
 a.step(1)
 assert.equal(a.title(),'2027년 1월')
 a.step(-1)
 assert.equal(a.title(),'2026년 12월')
 a.studyCalendar('2024-02-29')
 assert.equal(count(),29)
 a.studyCalendar('2025-02-01')
 assert.equal(count(),28)
 a.step(0)
 assert.equal(a.title(),'2026년 12월')
})
