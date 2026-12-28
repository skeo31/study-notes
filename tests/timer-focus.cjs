// Optional offline browser check. Run with Node 24 and Playwright Chromium.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {chromium}=require('playwright')
const html=readFileSync(process.argv[2]||join(__dirname,'../index.html'),'utf8')

async function check(browser,mode){
 const page=await browser.newPage({timezoneId:'Asia/Seoul',viewport:{width:320,height:568},reducedMotion:'reduce'})
 page.setDefaultTimeout(5000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 // Reproduce the portrait top inset lingering after the phone rotates.
 const body=html.replace(/env\(safe-area-inset-(\w+)(?:,[^)]*)?\)/g,'var(--test-$1,0px)')
  .replace('</head>',`<style>
   @media (width:430px) and (height:932px){:root{--test-top:59px;--test-bottom:20px}}
   @media (orientation:landscape) and (max-height:430px){
    :root{--test-top:${mode==='blocked'?59:0}px;--test-bottom:20px;--test-left:59px;--test-right:59px}
   }
  </style></head>`)
 await page.route('**/*',r=>r.request().resourceType()==='document'
  ?r.fulfill({contentType:'text/html',body}):r.abort())
 await page.addInitScript(mode=>{
  localStorage.setItem('studyNotes:guideHidden','1')
  for(const name of ['requestFullscreen','webkitRequestFullscreen','webkitRequestFullScreen']){
   Element.prototype[name]=mode==='unavailable'?undefined:()=>Promise.reject(new TypeError('Denied'))
  }
 },mode)
 const start=Date.parse('2026-12-27T23:58:30+09:00')
 const at=seconds=>page.clock.setFixedTime(new Date(start+seconds*1000))
 await at(0)
 await page.goto('https://study.example/')
 const trigger=page.locator('nav .timerTrigger')
 await trigger.waitFor()
 const mini=page.locator('nav #quickStudy')
 assert.equal(await page.locator('#quickStudy').count(),0)
 await trigger.click({delay:650})
 await mini.waitFor()
 assert.equal(new URL(page.url()).hash,'')
 assert.equal(await mini.locator('.primary').textContent(),'시작')
 assert.ok(await mini.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 await mini.locator('.dockFold').click()
 assert.equal(await mini.count(),0)
 await trigger.click()
 await page.waitForURL('**/#timer')
 const overlay=page.locator('#timerFocus')
 const state=()=>page.evaluate(()=>[D.start,D.track,D.limit,D.nextRoutine,D.logs])
 async function open(){
  const before=await state()
  await page.locator('#timerFocusOpen').click()
  await overlay.waitFor({state:'visible'})
  assert.deepEqual(await state(),before)
 }
 async function close(escape){
  const before=await state()
  if(escape)await page.keyboard.press('Escape')
  else await page.locator('#timerFocusClose').click()
  await overlay.waitFor({state:'hidden'})
  assert.deepEqual(await state(),before)
 }
 async function expectTime(seconds,net,now){
  await at(seconds)
  await page.evaluate(()=>tick())
  assert(await overlay.isVisible())
  assert.deepEqual(await page.evaluate(()=>[$('#focusNet').textContent.trim(),$('#focusNow').textContent.trim(),$('#timer .clock').textContent]),[net,now,net])
 }
 async function timerLayout(width,phase){
  const problem=await page.evaluate(()=>{
   const nav=$('nav'),open=$('#timerFocusOpen'),hero=$('#timer .hero')
   const n=nav.getBoundingClientRect(),b=open.getBoundingClientRect(),h=hero.getBoundingClientRect()
   if(!n.height||n.top<0||n.top>=30||n.bottom+4>h.top||b.bottom+4>h.top||
      (n.right+4>b.left&&n.bottom+4>b.top))return 'nav/button/hero spacing'
   if(!open.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))||h.top>=innerHeight)return 'controls obscured'
   let pane=hero.parentElement
   while(pane&&!(/auto|scroll/.test(getComputedStyle(pane).overflowY)&&pane.scrollHeight>pane.clientHeight))pane=pane.parentElement
   pane??=document.scrollingElement
   pane.scrollTop=h.top
   // Hit testing accounts for clipping within a panel and navs scrolling offscreen.
   const bar=nav.getBoundingClientRect(),card=hero.getBoundingClientRect()
   const x=Math.max(0,bar.left,card.left),y=Math.max(0,bar.top,card.top)
   const right=Math.min(innerWidth,bar.right,card.right),bottom=Math.min(innerHeight,bar.bottom,card.bottom)
   const covered=pane.scrollTop>0&&right>x&&bottom>y&&document.elementsFromPoint((x+right)/2,(y+bottom)/2).includes(hero)
   pane.scrollTop=0
   return covered?'nav covers scrolled timer':''
  })
  assert(!problem,mode+' '+width+' '+phase+' '+problem)
 }
 for(const [width,height] of [[932,430],[844,390]]){
  await page.setViewportSize({width:430,height:932})
  await page.setViewportSize({width,height})
  await timerLayout(width,'entry')
  await open()
  await close(false)
  await timerLayout(width,'close')
 }
 await page.setViewportSize({width:320,height:568})
 await open()
 await expectTime(0,'00:00:00','23시 58분')
 await close(true)
 await page.evaluate(()=>{
  D.auto=true
  D.queue=[[0,'국어',2],[6,'휴식',1],[1,'수학',10]]
  play(0)
 })
 await open()
 await expectTime(18,'00:00:18','23시 58분')
 await expectTime(102,'00:00:12','0시 0분')
 await expectTime(150,'00:00:30','0시 1분')
 await expectTime(222,'00:01:12','0시 2분')
 assert.deepEqual(await page.evaluate(()=>D.logs.map(x=>[x.d,x.j,x.t])),[
  ['2026-12-27',0,90],['2026-12-28',0,30],['2026-12-28',6,60]
 ])
 for(const [width,height] of [[320,568],[430,932],[932,430],[430,932],[568,320],[667,375],[844,390],[820,1180],[1366,768]]){
  await page.setViewportSize({width,height})
  const problem=await overlay.evaluate(el=>{
   const bounds=el.getBoundingClientRect()
   if(Math.abs(bounds.width-innerWidth)>1||Math.abs(bounds.height-innerHeight)>1)return 'viewport size'
   if(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)return 'scroll overflow'
   const top=el.querySelector('.focusTop').getBoundingClientRect().top
   if(innerWidth===430&&innerHeight===932&&top<58)return 'portrait inset lost'
   if(innerWidth===932&&innerHeight===430){
    if(top>=30)return 'landscape top gap '+top
    const size=parseFloat(getComputedStyle(el.querySelector('#focusNet')).fontSize)
    if(size<=135)return 'landscape digits too small '+size
   }
   const side=innerHeight<=430?59:0,bottom=side?20:0
   for(const sel of ['#focusNet','#focusNow','#timerFocusClose','.focusControls','#focusSession','#focusToggle']){
    const node=el.querySelector(sel),r=node.getBoundingClientRect()
    if(!r.width||!r.height||r.left<side-1||r.top< -1||r.right>innerWidth-side+1||r.bottom>innerHeight-bottom+1||
       node.scrollWidth>node.clientWidth+1)return sel+' clipped'
    if(node.matches('button')&&!node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return sel+' blocked'
   }
   return ''
  })
  assert(!problem,mode+' viewport '+width+'x'+height+' '+problem)
 }
 await close(false)
 await open()
 await expectTime(225,'00:01:15','0시 2분')
 await close(true)
 // A storage warning in inert main used to be invisible while timing.
 await page.setViewportSize({width:932,height:430})
 for(const id of ['local','tab','broken']){
  await open()
  const before=await state()
  await page.evaluate(id=>notice(id,'저장 확인 필요'),id)
  await overlay.waitFor({state:'hidden'})
  assert(await page.evaluate(()=>!$('main').inert&&!$('nav').inert&&document.activeElement.matches('#safety button')))
  await page.locator('#timerFocusOpen').click()
  assert(await overlay.isHidden())
  assert.deepEqual(await state(),before)
  await page.evaluate(id=>notice(id,''),id)
 }
 await open()
 await close(false)
 assert.deepEqual(errors,[])
 await page.close()
 console.log('PASS fullscreen '+mode+', close/reopen, midnight, automatic breaks, rotation, storage warnings')
}
function assertPixel(actual,expected,label){
 const delta=Math.abs(actual-expected)
 // Account only for floating-point error at the boundary (e.g. 418.1 - 418).
 const roundoff=Number.EPSILON*Math.max(Math.abs(actual),Math.abs(expected))
 assert.ok(Number.isFinite(delta)&&delta<=0.1+roundoff,
  `${label}: expected ${expected}px ±0.1px, got ${actual}px (Δ ${delta}px)`)
}
function assertDockPosition(actual,expected){
 for(const key of ['left','bottom','width','height'])assertPixel(actual[key],expected[key],'dock '+key)
 assert.equal(actual.padding,expected.padding,'home bottom padding')
}
function assertClockPositions(actual,expected){
 assert.equal(actual.length,expected.length,'rail clock count')
 for(const [i,[x,top]] of expected.entries()){
  assert.equal(actual[i].length,expected[i].length,`clock ${i} coordinate count`)
  assertPixel(actual[i][0],x,`clock ${i} centerX`)
  assertPixel(actual[i][1],top,`clock ${i} top`)
 }
}
async function checkStudyMonth(page,owner){
 const panel=page.locator('#'+owner+' .studyMonth')
 await panel.locator('[data-date]').first().waitFor()
 const sizes=await panel.evaluate(el=>{
  const rect=node=>node.getBoundingClientRect()
  const card=rect(el.parentElement),row=rect(el.querySelector('.row'))
  const total=rect(el.querySelector('.studyMonthTotal')),days=rect(el.querySelector('.studyDays'))
  const gaps=[row.top-card.top,total.top-row.bottom,days.top-total.bottom,card.bottom-days.bottom]
  const minHeight=selector=>Math.min(...Array.from(el.querySelectorAll(selector),b=>rect(b).height))
  return {gaps,nav:minHeight('.studyMonthNav button'),date:minHeight('[data-date]'),height:card.height}
 })
 console.log('Study month',owner,page.viewportSize().width,sizes)
 // Include the card border in the outer gaps. Rows must never overlap.
 for(const [i,limit] of [8,4,8,16].entries())assert.ok(sizes.gaps[i]>=0 && sizes.gaps[i]<=limit,owner+' gap '+i)
 assert.ok(Number.isFinite(sizes.nav) && sizes.nav>=44 && sizes.date>=46)
}
async function checkRail(browser){
 const page=await browser.newPage({timezoneId:'Asia/Seoul',viewport:{width:466,height:678},reducedMotion:'reduce'})
 page.setDefaultTimeout(5000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.request().resourceType()==='document'
  ?r.fulfill({contentType:'text/html',body:html}):r.abort())
 await page.addInitScript(()=>localStorage.setItem('studyNotes:guideHidden','1'))
 await page.goto('https://study.example/')
 const dock=page.locator('body>nav'),trigger=dock.locator('.timerTrigger'),mini=dock.locator('#quickStudy')
 await trigger.waitFor()
 const position=()=>dock.evaluate(el=>{
  const {left,bottom,width,height}=el.getBoundingClientRect()
  return {left,bottom,width,height,padding:getComputedStyle(document.querySelector('#home .desk')).paddingBottom}
 })
 const checkControls=async()=>{
  assert.equal(await mini.locator('.quickTimes').isVisible(),false)
  assert.equal(await mini.locator('.railTimes').isVisible(),true)
  assert.ok(await mini.evaluate(el=>{
   const box=el.getBoundingClientRect()
   let y=box.top
   for(const child of el.children){
    const r=child.getBoundingClientRect()
    if(!r.width)continue
    if(r.left<box.left-.5||r.right>box.right+.5||r.top<y-.5||r.bottom>box.bottom+.5)return false
    y=r.bottom
   }
   return el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1
  }))
 }
 const clockPositions=()=>mini.locator('.railSession,.railNet').evaluateAll(nodes=>nodes.map(node=>{
  const {left,top,width}=node.getBoundingClientRect()
  return [left+width/2,top]
 }))
 for(const [width,height,side] of [[466,678,'right'],[469,669,'left'],[469,669,'right'],[951,669,'right']]){
  await page.setViewportSize({width,height})
  await page.evaluate(side=>{
   document.documentElement.classList.add('ios-duo')
   saveDockSide(side)
  },side)
  const before=await position()
  assert.equal(before.width,52)
  assert.equal(before.left<width/2,side==='left')
  await trigger.click({delay:650})
  await mini.waitFor()
  assertDockPosition(await position(),before)
  await checkControls()
  const stopped=await clockPositions()
  assert.equal(stopped.length,2,'session and cumulative clocks')
  await mini.locator('.primary').click()
  await mini.locator('.railSession').waitFor()
  assertDockPosition(await position(),before)
  assertClockPositions(await clockPositions(),stopped)
  await checkControls()
  await mini.locator('.dockFold').click()
  assertDockPosition(await position(),before)
  await trigger.press('Shift+Enter')
  assert.equal(await mini.locator('select').isDisabled(),true)
  await mini.locator('.primary').click()
  assertClockPositions(await clockPositions(),stopped)
  await page.keyboard.press('Escape')
  assert.equal(await mini.count(),0)
  assert.equal(new URL(page.url()).hash,'')
 }
 await trigger.press('Shift+Enter')
 await page.setViewportSize({width:430,height:932})
 await mini.locator('.quickTimes').waitFor()
 assert.equal(await mini.locator('.railTimes').isVisible(),false)
 await page.keyboard.press('Escape')
 await checkStudyMonth(page,'home')
 await page.setViewportSize({width:951,height:669})
 await checkStudyMonth(page,'home')
 await trigger.click()
 await checkStudyMonth(page,'timer')
 await page.setViewportSize({width:430,height:932})
 await checkStudyMonth(page,'timer')
 assert.deepEqual(errors,[])
 await page.close()
 console.log('PASS Duo rail sides, timer, close/reopen and return to horizontal layout')
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
 try{
  await checkRail(browser)
  for(const mode of ['unavailable','blocked'])await check(browser,mode)
 }
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
