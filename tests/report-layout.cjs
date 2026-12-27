// Check real timer controls, report labels and the independent measurement targets.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function part(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
test('clock, calendar and trophy label separate panels and the ranking links to the calendar',()=>{
 const labels=Function(part('function sectionLabel(', 'const navItems=')+part('function deskIcon(', 'function relativePeriod(')+'\nreturn sectionLabel')()
 for(const [name,i] of [['시간대별 기록',7],['과목별 리포트',0],['학습 리포트',8]]){
  assert.match(labels(name),new RegExp('sym'+i+'".*<path d="M.*'+name))
 }
 assert.match(src,/head\('과목별 리포트'\)\+filters/)
 assert.match(src,/sectionLabel\('학습 리포트'\)\+chip\('TOP 3'\)/)
 assert.match(src,/btn\('순공 달력 ›','studyCalendar\(\)'/)
 assert.match(src,/\.ios-duo #box \.duoDockSetting\{[^}]*border-top:1px solid var\(--line\)/)
})
test('report height follows content and uses its own preference; the header is outside the scroller',()=>{
 const results={offsetHeight:330},report={style:{},firstElementChild:results}
 const log={style:{}},timer={},handles=[],observers=[]
 let height=800
 class Observer{
  constructor(measure){this.measure=measure;this.nodes=[];observers.push(this)}
  observe(n){this.nodes.push(n)}
  disconnect(){this.nodes=[]}
 }
 const get=s=>({'#timer .reportBody':report,'#timer .logItems':log,'#timer':timer})[s]
 function mount(target,params){
  handles.push(params)
  return ()=>params.apply(params.bounds().normal)
 }
 const setup=Function('$','ResizeObserver','mountHeightControl','key','innerHeight',
  part('function mountReportResize(', 'function weekCaption(')+'\nreturn ()=>{mountReportResize();mountLogResize()}')
 setup(get,Observer,mount,'sn',height)()
 const [r,l]=handles
 assert.equal(r.pref,'sn:reportHeight')
 assert.equal(l.pref,'sn:logHeight')
 assert.equal(r.label,'과목별 리포트')
 assert.deepEqual(observers[0].nodes,[results,timer])
 observers[0].measure()
 assert.equal(report.style.height,'330px')
 results.offsetHeight=620
 observers[0].measure()
 assert.equal(report.style.height,'430px')
 r.apply(105)
 l.apply(220)
 assert.equal(report.style.height,'105px')
 assert.equal(log.style.height,'220px')
 assert.match(src,/class="reportHead".*class="reportSummary".*<\/div><\/div><div class="reportBody"><div class="reportResults">/)
})
test('the calendar, log and library actions keep their existing typography and tap targets',()=>{
 const rules=part('/* Keep the existing type sizes', '@media(max-width:540px)')
 assert.match(rules,/\.calendarBox \.toolbar \.tools button\.primary,\s*html body #timer \.logPanel \.logActions button\{/)
 assert.ok(rules.includes('#score .card .filters button,'))
 assert.ok(src.includes('#score>.filters+select+.card{margin-top:0}'))
 assert.ok(src.includes('#score>.filters+select{display:block;margin:0 0 16px}'))
 assert.ok(rules.includes('#files>.row:first-child>.tools button,'))
 assert.ok(rules.includes('#files .book .bookActions button,'))
 assert.match(rules,/height:34px;min-height:34px;padding-block:0/)
 assert.match(rules,/::after\{content:"";position:absolute;inset:-5px 0/)
 assert.doesNotMatch(rules,/font|padding-inline|width:/)
})
test('settings align both target inputs and use only the grid gap between widgets',()=>{
 assert.ok(src.includes('#box .targetFields>label{display:grid;grid-template-rows:auto 46px;gap:6px;align-content:end}'))
 assert.match(src,/#box form \.targetFields>label>input\{[^}]*margin:0;height:46px;min-height:46px/)
 assert.match(src,/#box :is\(\.menuChoices,\.widgetChoices\)\{[^}]*gap:6px/)
 assert.match(src,/#box \.widgetChoices label\{margin:0;/)
 assert.ok(src.includes('#home .desk .dateHead+.calendarBox>.toolbar{border-top:1px solid var(--line)}'))
})
