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
const build=Function('D','Date','safeGet',[
 part('const defaultSubjects=', 'let D={target:'),
 part('const uid=()=>crypto.randomUUID(),join=', 'function init()'),
 'const focusDate=day,colors=defaultColors,cell={},edits=[],plan=(...p)=>edits.push(p)',
 part('const weekScales=', 'function completePlan('),
 part('function calendarTasks(', 'function deskIcon('),
 `const periodIx=1,calendarWide={matches:false},calendarScroll={lift:64},pane={scrollTop:0}
 const stored={},localStorage={setItem:(k,v)=>stored[k]=v},home=()=>{}
 const $=s=>s===(calendarWide.matches?'#home .desk>section':'#home .scroll')?pane:null
 return {hourHeight,nowLineY,weekEvents,timetable,monthBoard,calendarTasks,paintCalendarDots,edits,stored,colors,
  zoom(n,wide,y){calendarWide.matches=wide;pane.scrollTop=y;setWeekScale(n);return calendarScroll.weekY},
  tap(y,child=false){slot({target:child?{}:cell,currentTarget:cell,offsetY:y},day)}}`
].join('\n'))
const app=(scale,plans={})=>build({plans},Clock,()=>String(scale))
const task=(time,name,minutes,done=false,subject=0)=>[time,name,minutes,done,'',subject]
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`)
const scales=[40,50,60,75,85,100,125,150]
test('week zoom defaults to the original spacing and an empty week has no events',()=>{
 for(const value of ['',0,-1,999,'invalid']){
  const a=app(value)
  assert.equal(a.hourHeight(),54)
  assert.deepEqual(a.weekEvents(today),[])
  assert.doesNotMatch(a.timetable(),/class="event"/)
 }
})
test('hour labels, the current time and all 48 half-hour tap targets stay aligned at every zoom',()=>{
 for(const value of scales){
  const a=app(value),hour=54*value/100
  near(a.hourHeight(),hour)
  near(a.nowLineY(),10.25*hour)
  const labels=[...a.timetable().matchAll(/<span style="top:([\d.]+)px">(\d\d):00<\/span>/g)]
  assert.equal(labels.length,24)
  labels.forEach(([,y,h],i)=>{assert.equal(+h,i);near(+y,i*hour)})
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
test('changing zoom preserves the visible hour in both columns and stores a device preference',()=>{
 for(const wide of [true,false]){
  const a=app(100),offset=wide?64:0
  near(a.zoom(50,wide,offset+540),270)
  assert.deepEqual(Object.values(a.stored),['50'])
  near(a.zoom(125,wide,offset+270),675)
  assert.deepEqual(Object.values(a.stored),['125'])
  near(a.zoom(0,wide,offset+675),675)
  assert.deepEqual(Object.values(a.stored),['125'])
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
  assert.match(a.timetable(),/onclick="plan\(1,'2026-12-27'\)"/)
 }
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
 const plans={[today]:[task('07:30','one',120),task('09:30','two',90),task('11:00','three',60)]}
 for(const value of scales){
  const html=app(value,plans).timetable()
  const widths=[...html.matchAll(/class="event"[^>]*width:calc\((\d+)%/g)]
  assert.deepEqual(widths.map(x=>+x[1]),[100,100,100],value+'%')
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
