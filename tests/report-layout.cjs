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
 assert.ok(src.includes("head('과목별 리포트','<div class=\"logActions\">'+studyPeriodButton(true)+picker"))
 assert.match(src,/:is\(#home,#timer\) \.reportPicker\{[^}]*height:34px/)
 assert.match(src,/:is\(#home,#timer\) \.reportPicker input\.reportDay\{[^}]*height:44px/)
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
test('the two-column timer blocks sideways bounce without disabling vertical scrolling or pinch zoom',()=>{
 const layout=src.match(/@media screen and \(min-width:920px\) and \(min-height:420px\)\{\s*body:has\(#timer:target\)\{[\s\S]*?\n\}/)?.[0]
 assert.ok(layout,'independently scrolling timer columns')
 const rule=layout.match(/#timer>\.grid>aside,#timer>\.grid>aside :is\(([^)]+)\)\{([^}]*)\}/)
 assert.ok(rule,'restrict gestures on the outer pane and its nested scroll areas')
 for(const widget of ['.reportBody','.routineBody','.logItems'])assert.ok(rule[1].split(',').includes(widget))
 assert.match(layout,/#timer>\.grid>aside\{[^}]*overflow:auto/)
 assert.match(rule[2],/overflow-x:hidden/)
 assert.match(rule[2],/overscroll-behavior-x:none/)
 assert.match(rule[2],/touch-action:pan-y pinch-zoom/)
})
test('secondary page actions use a contrasting surface without resizing primary buttons',()=>{
 const style=part('main article>.row:first-child button.mini,#timer #timerFocusOpen{','#timerFocusClose{width:')
 assert.match(style,/background:var\(--surface\);box-shadow:inset 0 0 0 1px var\(--border2\)/)
 assert.match(style,/prefers-color-scheme:dark\)\{background:var\(--soft\)/)
 assert.match(style,/:hover:not\(:disabled\)\{background:var\(--accent\)/)
 assert.doesNotMatch(style,/\.primary|(?:padding|border|width|height):/)
})
test('the calendar, log and library actions keep their existing typography and tap targets',()=>{
 const rules=part('/* Keep the existing type sizes', '#home .desk .miniMonth{')
 assert.ok(rules.includes('html body :is(#home,#timer) .logActions button{'))
 assert.ok(rules.includes('#home .calendarBox .toolbar .tools button'))
 assert.ok(rules.includes('#score .card .filters button,'))
 assert.ok(src.includes('#score>.filters+.card{margin-top:0}'))
 assert.ok(src.includes('#score>.filters{margin-bottom:14px}'))
 assert.ok(rules.includes('#files>.row:first-child>.tools button,'))
 assert.ok(rules.includes('#files .book .bookActions button,'))
 assert.match(rules,/height:34px;min-height:34px;padding-block:0/)
 assert.match(rules,/::after\{content:"";position:absolute;inset:-5px 0/)
 assert.doesNotMatch(rules,/font|padding-inline|width:/)
})
test('settings align both target inputs and use separated vertical rows with switches',()=>{
 assert.ok(src.includes('#box .targetFields>label{display:grid;grid-template-rows:auto 46px;gap:6px;align-content:end}'))
 assert.match(src,/#box form \.targetFields>label>input\{[^}]*margin:0;height:46px;min-height:46px/)
 assert.match(src,/#box \.settingsOrder>div\+div\{border-top:1px solid var\(--line\)/)
 assert.match(src,/#box form \.settingsOrder input\[role=switch\]/)
 assert.ok(src.includes('#home .desk .calendarBox>.toolbar{border-top:1px solid var(--line)}'))
})
test('card headings share size, tracking and icon spacing in narrow and wide panels',()=>{
 const styles=part('/* Match headings by level','</style>')
 assert.match(styles,/main article \.card :is\(h2,h3\),[^{}]*#score \.scoreHeading[^{}]*#omr \.examTop[^{}]*#files \.bookGroup[^{}]*#box form[^{}]*\{\s*font-size:18px;font-weight:720;letter-spacing:-\.035em;line-height:1\.4/)
 assert.match(styles,/\.card h2 \.withIcon,[^{]+\{[^}]*gap:6px/)
 assert.doesNotMatch(src,/:is\(#home,#timer\) (?:\.logPanel h2|\.rankTitle)\{[^}]*font-size/)
 assert.match(styles,/:is\(#home,#timer\) :is\(\.logPanel,\.reportHead\)>\.row\{[^}]*justify-content:space-between;[^}]*flex-wrap:nowrap/)
 assert.match(src,/head\('시간대별 기록','<div class="logActions">'\+period\+[^\n]*aria-label="기록 추가"/)
})
test('weekly selector allocates extra width and wraps the pair together when necessary',()=>{
 assert.match(src,/:is\(#home,#timer\) \.reportPicker\[data-weekly="true"\]\{\s*min-width:clamp\(82px,calc\(100cqi - 196px\),114px\);white-space:nowrap/)
 assert.match(src,/:is\(#home,#timer\) \.reportHead>\.row:has\(\.reportPicker\[data-weekly="true"\]\)\{flex-wrap:wrap\}/)
 assert.match(src,/@container\(max-width:310px\)\{\s*:is\(#home,#timer\) \.reportPicker\[data-weekly="true"\]\{min-width:60px\}/)
 assert.match(src,/:is\(#home,#timer\) \.logActions\{flex:none;justify-content:flex-end\}/)
 assert.match(src,/\.ios-duo #home \.desk \.calendarBox \.toolbar\{padding-block:5px\}/)
})
