// Offline device checks and a portrait regression test in Playwright Chromium.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
const start=src.indexOf('function isBarPhone('),end=src.indexOf('const splitDockKey=',start)
assert(start>=0&&end>start)
const code=src.slice(start,end)
function device(width,height,options={}){
 const events={},classes=new Set()
 const context={
  screen:{width,height},innerWidth:options.w??width,innerHeight:options.h??height,
  navigator:{userAgent:'iPhone',platform:'iPhone',maxTouchPoints:5,...options.navigator},
  matchMedia:query=>({matches:query==='(pointer:coarse)'&&(options.touch??true)}),
  window:{addEventListener:(name,fn)=>events[name]=fn},
  document:{documentElement:{classList:{toggle(name,enabled){
   if(enabled)classes.add(name);else classes.delete(name)
  }}}}
 }
 runInNewContext(code,context)
 return {
  phone:()=>classes.has('bar-phone'),
  resize(w,h,event='resize'){
   Object.assign(context,{innerWidth:w,innerHeight:h})
   events[event]()
  }
 }
}
test('iOS and Android retain phone classification on rotation and resume',()=>{
 for(const [w,h,navigator] of [
  [320,568,{userAgent:'iPhone'}],[390,844,{userAgent:'iPhone',standalone:true}],
  [430,932,{userAgent:'iPhone'}],[360,800,{userAgent:'Android Mobile',platform:'Linux'}],
  [412,915,{userAgent:'Android',platform:'Linux',userAgentData:{mobile:true}}]
 ]){
  const d=device(w,h,{navigator})
  assert.ok(d.phone())
  d.resize(h,w);assert.ok(d.phone())
  d.resize(w,h,'pageshow');assert.ok(d.phone())
  assert.ok(device(h,w,{navigator}).phone())
 }
})
test('narrow iPad and desktop windows stay out of the phone layout',()=>{
 for(const [w,h,navigator] of [
  [390,844,{userAgent:'iPad',platform:'iPad'}],
  [390,844,{userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:5}],
  [820,1180,{userAgent:'Macintosh',platform:'MacIntel'}],
  [768,1024,{userAgent:'iPhone'}],
  [600,960,{userAgent:'Android Mobile'}]
 ])assert.equal(device(w,h,{w:375,h:700,navigator}).phone(),false)
 const desktop={w:390,h:844,navigator:{userAgent:'Desktop',platform:'Win32',maxTouchPoints:0},touch:false}
 assert.equal(device(1440,900,desktop).phone(),false)
 assert.equal(device(390,844,desktop).phone(),false)
})
test('Duo cover, split panes and open display stay excluded in Safari and standalone',()=>{
 for(const standalone of [true,false]){
  const navigator={userAgent:'iPhone',standalone}
  for(const [w,h] of [[466,678],[468,668],[469,669],[470,670],[951,669]]){
   assert.equal(device(w,h,{navigator}).phone(),false)
   assert.equal(device(h,w,{navigator}).phone(),false)
  }
  assert.equal(device(466,678,{w:466,h:590,navigator}).phone(),false)
  assert.equal(device(951,669,{w:469,h:669,navigator}).phone(),false)
  const d=device(390,844,{navigator})
  d.resize(469,669);assert.equal(d.phone(),false)
  d.resize(390,844,'pageshow');assert.ok(d.phone())
 }
})
test('portrait overlays the scroll area and landscape keeps navigation above content',()=>{
 const css=src.slice(0,src.indexOf('</head>')).replace(/\s+/g,'')
 const portrait=css.indexOf('@mediascreenand(orientation:portrait)and(width<600px){')
 assert.ok(portrait>0)
 const rules=css.slice(portrait,css.indexOf('</style>',portrait))
 assert.match(rules,/html\.bar-phone:not\(\.ios-duo\)body>main[^{}]*\{[^}]*grid-area:1\/1/)
 assert.match(rules,/html\.bar-phone:not\(\.ios-duo\)body>nav\{[^}]*grid-area:1\/1;position:static;place-self:endcenter/)
 assert.match(rules,/safe-area-inset-bottom/)
 assert.match(rules,/\.omrDesk\{--jumpTop:0px/)
 assert.match(css,/@mediascreenand\(orientation:landscape\)[^{]*\{[^]*?html:not\(\.ios-duo\)body>nav\{grid-area:1\/1;position:static/)
})
test('phone widgets pass under the glass and scroll clear of the dock at the end',async t=>{
 const {chromium}=require('playwright')
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.CHROMIUM_PATH})
 t.after(()=>browser.close())
 for(const [width,height,top,bottom,colorScheme,level] of [[430,932,59,34,'light',13],[320,568,0,0,'dark',50]]){
  const viewport={width,height}
  const page=await browser.newPage({viewport,screen:viewport,hasTouch:true,isMobile:true,colorScheme,reducedMotion:'reduce'})
  page.setDefaultTimeout(6000)
  const body=src.replace(/env\(safe-area-inset-(\w+)(?:,[^)]*)?\)/g,(_,edge)=>(({top,bottom})[edge]||0)+'px')
  await page.route('**/*',r=>r.request().resourceType()==='document'?r.fulfill({contentType:'text/html',body}):r.abort())
  await page.addInitScript(level=>{
   localStorage.setItem('studyNotes:guideHidden','1')
   localStorage.setItem('studyNotes:glassLevel:v1',String(level))
   localStorage.setItem('studyNotes:homeWidgets:v1',JSON.stringify({subjects:true,logs:true}))
  },level)
  await page.goto('https://study.test/#home')
  await page.waitForFunction(()=>typeof booted!=='undefined'&&booted)
  for(const id of ['home','timer']){
   if(id==='timer')await page.locator('nav .timerTrigger').tap()
   await page.locator('#'+id+':target .card').first().waitFor()
   const result=await page.evaluate(id=>{
    const pane=document.querySelector(id==='home'?'#home .desk':'main')
    const nav=document.querySelector('body>nav'),bar=nav.getBoundingClientRect()
    const cards=[...document.querySelectorAll('#'+id+' .card')].filter(c=>c.offsetHeight)
    const end=()=>Math.max(...cards.map(c=>c.getBoundingClientRect().bottom))
    pane.scrollTop=pane.scrollHeight
    const gap=bar.top-end(),x=bar.left+bar.width/2,y=bar.top+bar.height/2
    // Move the last card back down to the center of the dock.
    pane.scrollTop-=y-end()+18
    const stack=document.elementsFromPoint(x,y)
    return {gap,under:stack.some(el=>cards.includes(el)),onTop:nav.contains(stack[0]),
     bottom:innerHeight-nav.getBoundingClientRect().bottom,filter:getComputedStyle(nav).backdropFilter}
   },id)
   const label=width+' '+id+' '+JSON.stringify(result)
   assert.ok(result.gap>=7&&result.under&&result.onTop,label)
   assert.equal(result.bottom,Math.max(8,bottom),label)
   assert.match(result.filter,/blur\(/,label)
  }
  await page.close()
 }
})
test('only a full-screen unfolded Duo uses the right rail without a second top inset',()=>{
 const css=src.slice(0,src.indexOf('</head>')).replace(/\s+/g,'')
 const full=/@media\((\d+)px<=width<=(\d+)px\)and\((\d+)px<=height<=(\d+)px\)\{html\.ios-web-app\.ios-duo\{--duo-inset:0px\}\}/.exec(css)
 assert.ok(full)
 const [,w0,w1,h0,h1]=full.map(Number)
 const applies=(w,h)=>w>=w0&&w<=w1&&h>=h0&&h<=h1
 for(const [w,h] of [[950,668],[951,669],[952,670]])assert.ok(applies(w,h))
 for(const [w,h] of [[469,669],[466,678],[669,951],[951,610],[844,390]])assert.ok(!applies(w,h))
 assert.match(css,/--duo-inset:env\(safe-area-inset-top,0px\)/)
 assert.match(css,/padding-top:calc\(6px\+var\(--duo-top\)\);padding-right:max\(var\(--duo-rail\),env\(safe-area-inset-right,0px\)\)/)
})
