// Trigger the real Home scroll and orientation handlers against independent scroll panes.
const assert=require('node:assert/strict')
const {test}=require('node:test')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
const start=src.indexOf('const phoneTimerPortrait='),end=src.indexOf('function quickStudy(){',start)
assert(start>=0&&end>start)
function app({phone=true,duo=false,portrait=true}={}){
 const media=Object.assign(new EventTarget(),{matches:portrait}),classes=new Set()
 const root={classList:{contains:k=>k==='bar-phone'?phone:k==='ios-duo'&&duo}}
 function panel(y){
  const node=Object.assign(new EventTarget(),{scrollTop:y,clientHeight:400,scrollHeight:1400})
  node.scrollTo=v=>{node.scrollTop=v;node.dispatchEvent(new Event('scroll'))}
  return node
 }
 const desk=panel(0),week=panel(360)
 const home={querySelectorAll:()=>[desk,week],classList:{
  remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle(k,on){if(on)classes.add(k);else classes.delete(k)}
 }}
 const mount=Function('matchMedia','document','$',src.slice(start,end)+'\nreturn mountPhoneTimerMotion')(
  ()=>media,{documentElement:root},()=>home)
 mount(true)
 return {desk,week,mount,compact:()=>classes.has('quickCompact'),
  rotate:v=>{media.matches=v;media.dispatchEvent(new Event('change'))}}
}
test('scroll down shrinks, scroll up expands, slight motion and elastic edges are ignored',()=>{
 const a=app()
 for(const y of [-40,0,12,20,28])a.desk.scrollTo(y)
 assert.ok(!a.compact())
 a.desk.scrollTo(35);assert.ok(a.compact())
 a.desk.scrollTo(1100);a.desk.scrollTo(1000);a.desk.scrollTo(990)
 assert.ok(a.compact())
 a.desk.scrollTo(963);assert.ok(!a.compact())
 a.desk.scrollTo(1000);assert.ok(a.compact())
 a.desk.scrollTo(0);assert.ok(!a.compact())
})
test('restored timetable, independent panes, redraw and period switch',()=>{
 const a=app()
 a.week.scrollTo(360);assert.ok(!a.compact())
 a.week.scrollTo(420);assert.ok(a.compact())
 a.mount(false);assert.ok(a.compact())
 a.week.scrollTo(380);assert.ok(!a.compact())
 a.desk.scrollTo(60);assert.ok(a.compact())
 a.mount(true);assert.ok(!a.compact())
})
test('tablet, Duo and landscape stay expanded, rotation restores full size',()=>{
 for(const options of [{phone:false},{duo:true},{portrait:false}]){
  const a=app(options)
  a.desk.scrollTo(100);a.week.scrollTo(500);assert.ok(!a.compact())
 }
 const a=app()
 a.desk.scrollTo(120);assert.ok(a.compact())
 a.rotate(false);a.desk.scrollTo(250);assert.ok(!a.compact())
 a.rotate(true);a.desk.scrollTo(300);assert.ok(a.compact())
})
test('motion is opt-in, timer fields and touch targets remain mounted',()=>{
 assert.match(src,/mountPhoneTimerMotion\(changed\)/)
 const css=src.slice(src.indexOf('@media screen and (orientation:portrait) and (width<600px)'),src.indexOf('</head>'))
 assert.match(css,/html\.bar-phone:not\(\.ios-duo\) #home\.quickCompact #quickStudy\{[^}]*height:48px/)
 assert.match(css,/prefers-reduced-motion:no-preference[^]*?#quickStudy\{transition:width/)
 assert.doesNotMatch(css,/quickCompact[^{}]*\{[^}]*(display:none|visibility:hidden)/)
 assert.match(src,/#quickStudy \.quickTimes,#quickStudy label span,#quickStudy button\{[^}]*height:44px/)
})
