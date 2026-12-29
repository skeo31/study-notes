// Exercise the real mini timer with a fixed clock and isolated DOM controls.
const assert=require('node:assert/strict')
const {test}=require('node:test')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function part(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const code=[
 part('const defaultSubjects=', 'let D={target:'),
 part('const uid=()=>crypto.randomUUID(),join=', 'function init(){'),
 part('function openDockTimer()', '// Plans stay on their individual dates.'),
 part('function chooseTimerSubject(', 'const calendarWide='),
 part('let timerNoticePending=false','function setAutoAdvance('),
 part('function tick(){\n const dateChanged','// The live timer reads'),
 part('let timerSubjects={}', 'function addStudyLog('),
 part('function logBegin(', 'function logEnd(')
].join('\n')
function app(at='2026-12-28T11:00:00'){
 let now=Date.parse(at)
 class Clock extends Date{
  constructor(...args){super(...(args.length?args:[now]))}
  static now(){return now}
 }
 let bar,focused,dialog=false,key
 const noop=()=>{},focus=function(){focused=this},trigger={focus}
 const dock={colors:[],style:{setProperty:(k,v)=>dock.colors.push(v)},toggleAttribute:(k,v)=>dock.running=v,querySelector:()=>trigger,append:node=>bar=node}
 const panel={querySelector:()=>({}),querySelectorAll:()=>[]}
 const $=s=>({'nav':dock,'nav .timerTrigger':trigger,'#quickStudy':bar,'dialog[open]':dialog,'#timer .instantKeys':{},'#timer .hero':panel})[s]
 const document={hidden:true,querySelectorAll:()=>[],addEventListener:(name,fn)=>{if(name==='keydown')key=fn},
  createElement(){
   const on={}
   // innerHTML writes read back as text, as they do in a browser.
   const text=()=>({textContent:'',set innerHTML(v){this.textContent=v.replace(/<[^>]*>/g,'')}})
   const fields={select:{selectedOptions:[]},'.subjectDot':{style:{setProperty:noop}},'.dockFold':{focus},
    '.primary':text(),'label span':{},'.netTime':text(),'.sessionTime':{},'.railSession':text(),'.railNet':{}}
   return {setAttribute:noop,contains:()=>true,addEventListener:(type,fn)=>{on[type]=fn},send:type=>on[type](),querySelector:s=>fields[s],remove(){bar=null}}
  }}
 const pending=new Set()
 const later=(fn,ms)=>{const id={fn,due:now+ms};pending.add(id);return id},cancel=id=>pending.delete(id)
 const api=Function('setTimeout','clearTimeout','Date','move','document','$','noop',`
  const timerFocus={hidden:true},subjects={0:'국어',1:'수학'}
  const save=noop,reconcileSubject=noop,timerPage=noop,retryLocal=noop,errors=noop,mountNetWidget=noop
  const refreshLogPanel=noop,updateNetCaption=noop,updateWeekWidget=noop,updateStatsWidgets=noop
  const home=()=>{throw Error('unnecessary home redraw')}
  ${code}
  let reportDay=day,focusDate=day
  const D={day,track:0,goal:360,logs:[],start:0,queue:[[0,'독서',1],[6,'휴식',1]],auto:true}
  timerOrder=[0,1,6];timerSubjects={...subjects,6:'휴식'};timerColors={...defaultColors,6:'#bdc9d5'}
  return {D,openDockTimer,closeDockTimer,chooseTimerSubject,toggle,
   advance:n=>{move(n);tick()},routine:()=>{setTimerStage(D,...D.queue[0],0,Date.now());tick()}}
 `)(later,cancel,Clock,ms=>now+=ms,document,$,noop)
 return {...api,dock,trigger,get bar(){return bar},get focused(){return focused},field:s=>bar.querySelector(s),
  wait(ms){now+=ms;for(const id of pending)if(now>=id.due){pending.delete(id);id.fn()}},
  escape(open=false){dialog=open;key({key:'Escape',preventDefault:noop})}}
}
test('no permanent bar, one instance on demand, Escape respects open dialogs and restores focus',()=>{
 const a=app()
 assert.ok(!a.bar)
 a.openDockTimer()
 const bar=a.bar
 assert.equal(bar.id,'quickStudy')
 assert.equal(a.focused,a.field('.dockFold'))
 a.openDockTimer();a.escape(true)
 assert.equal(a.bar,bar)
 a.escape()
 assert.ok(!a.bar)
 assert.equal(a.focused,a.trigger)
})
test('hidden menu and inert dock cannot open the timer',()=>{
 const a=app()
 a.dock.inert=true;a.openDockTimer();assert.ok(!a.bar)
 a.dock.inert=false;a.dock.querySelector=()=>null;a.openDockTimer();assert.ok(!a.bar)
})
test('session continues when folded and reopens on the same subject, stop logs only once',()=>{
 const a=app()
 a.openDockTimer();a.chooseTimerSubject('1')
 assert.equal(a.field('label span').textContent,'수학')
 const picker=a.field('select')
 a.toggle();a.advance(9000)
 assert.equal(a.field('select'),picker)
 assert.ok(picker.disabled)
 assert.equal(a.field('.primary').textContent,'정지')
 a.chooseTimerSubject(0)
 assert.equal(a.D.track,1)
 a.closeDockTimer();a.advance(6000)
 assert.equal(a.D.logs.length,0)
 a.openDockTimer()
 assert.equal(a.field('.sessionTime').textContent,'00:00:15')
 assert.equal(a.field('.railSession').textContent,'00시\n00분\n15초')
 assert.equal(a.field('.railNet').textContent,'누적\n0:00')
 assert.equal(a.field('.netTime').textContent,'누적 00:00:15')
 a.toggle();a.advance(2000)
 assert.equal(a.field('.sessionTime').textContent,'')
 assert.equal(a.field('.railSession').textContent,'00시\n00분\n15초')
 assert.equal(a.field('.railNet').textContent,'누적')
 assert.equal(a.field('.netTime').textContent,'누적 00:00:15')
 assert.equal(a.field('.primary').textContent,'시작')
 assert.ok(!a.field('select').disabled)
 assert.deepEqual(a.D.logs.map(x=>[x.j,x.t]),[[1,15]])
})
test('routine transitions update the same controls and exclude rest from net time',()=>{
 const a=app()
 a.openDockTimer();a.routine()
 const bar=a.bar
 a.advance(63000)
 assert.equal(a.field('label span').textContent,'휴식')
 assert.equal(a.field('.sessionTime').textContent,'00:00:03')
 assert.equal(a.field('.railSession').textContent,'00시\n00분\n03초')
 assert.equal(a.field('.railNet').textContent,'누적\n0:01')
 assert.equal(a.field('.netTime').textContent,'누적 00:01:00')
 a.advance(57000)
 assert.equal(a.bar,bar)
 assert.equal(a.field('.primary').textContent,'시작')
 assert.equal(a.field('.netTime').textContent,'누적 00:01:00')
 assert.deepEqual(a.D.logs.map(x=>[x.j,x.t]),[[0,60],[6,60]])
})
test('vertical and horizontal clocks remain in sync across hour boundaries',()=>{
 const a=app()
 a.openDockTimer()
 assert.equal(a.field('.railSession').textContent,'00시\n00분\n00초')
 assert.equal(a.field('.railNet').textContent,'누적')
 a.toggle()
 a.advance(3723000)
 assert.equal(a.field('.railSession').textContent,'01시\n02분\n03초')
 assert.equal(a.field('.sessionTime').textContent,'01:02:03')
 assert.equal(a.field('.railNet').textContent,'누적\n1:02')
 assert.equal(a.field('.netTime').textContent,'누적 01:02:03')
})
test('the vertical clock reserves two lines for the total even when stopped',()=>{
 const css=part('@container duo-rail', '#studyGuide[open]')
 const rule=css.match(/#quickStudy \.railNet\{([^}]+)\}/)[1]
 const px=key=>Number(rule.match(new RegExp(key+':([0-9.]+)px'))?.[1])
 assert.equal(px('min-height'),2*px('line-height'))
})
test('the mini timer folds after 2.5 seconds unless used',()=>{
 const a=app()
 a.openDockTimer();a.wait(2499)
 assert.ok(a.bar)
 a.wait(1)
 assert.ok(!a.bar)
 assert.equal(a.focused,a.trigger)
 for(const type of ['pointerdown','keydown','click','change']){
  a.openDockTimer();a.wait(2400);a.bar.send(type);a.wait(3000)
  assert.ok(a.bar,type)
  a.closeDockTimer()
 }
 a.openDockTimer();a.wait(2000);a.closeDockTimer();a.openDockTimer()
 const bar=a.bar
 a.wait(500)
 assert.equal(a.bar,bar)
 a.wait(2000)
 assert.ok(bar&&!a.bar)
})
test('the running dock and mini timer share a 1.5px band with and without glass',()=>{
 const css=src.slice(0,src.indexOf('</head>'))
 assert.match(css,/body nav\{[^{}]*border:1px solid var\(--line\)/)
 assert.match(css,/body>nav\[data-running\]\{[^{}]*--glass-edge:var\(--band\);--glass-rim:inset 0 0 0 0?\.5px var\(--band\)/)
 assert.match(css,/body>nav\[data-running\]\{outline:1\.5px solid var\(--band\);outline-offset:-1\.5px\}/)
})
test('a stale timeout cannot fold a new mini timer after the navigation bar was rebuilt',()=>{
 for(const used of [false,true]){
  const a=app()
  a.openDockTimer()
  a.wait(1800)
  a.bar.remove() // nav() replaces all its children on page changes.
  a.openDockTimer()
  const current=a.bar
  if(used)current.send('pointerdown')
  a.wait(700)
  assert.equal(a.bar,current)
  a.wait(1800)
  assert.equal(a.bar,used?current:null)
 }
})
test('the subject band follows start, routine rest, folding and stop',()=>{
 const a=app()
 a.openDockTimer();a.advance(1000)
 assert.ok(!a.dock.running)
 a.toggle()
 assert.ok(a.dock.running)
 assert.equal(a.dock.colors.at(-1),'#f7cf40')
 a.closeDockTimer();a.advance(1000)
 assert.ok(a.dock.running)
 a.toggle()
 assert.ok(!a.dock.running)
 a.routine()
 assert.equal(a.dock.colors.at(-1),'#f7cf40')
 a.advance(63000)
 assert.equal(a.dock.colors.at(-1),'#bdc9d5')
 a.advance(57000)
 assert.ok(!a.dock.running)
})
