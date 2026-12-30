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
  const problem=await page.evaluate(()=>{
   const el=document.querySelector('#timerFocus')
   if(!el?.isConnected||el.hidden)return 'overlay missing'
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
async function checkStudyMonth(page,owner,viewport){
 const selector='#'+owner+' .studyMonth'
 // Crossing the two-column breakpoint can replace the entire home tree. Keep
 // the old node only for diagnostics. Resolve and measure the live node in
 // one synchronous task on each frame, without retrying a bad measurement.
 const previous=await page.locator(selector).elementHandle()
 try{
  if(viewport)await page.setViewportSize(viewport)
  const frames=await page.evaluate(async({selector,previous})=>{
   function measure(){
    const panels=document.querySelectorAll(selector),el=panels[0]
    const info={width:innerWidth,height:innerHeight,panels:panels.length,
     replaced:previous!==el,previousConnected:previous.isConnected,previousHeight:previous.getBoundingClientRect().height,
     connected:!!el?.isConnected}
    if(!info.connected)return info
    const rect=node=>node.getBoundingClientRect()
    const card=rect(el.parentElement),row=rect(el.querySelector('.row'))
    const total=rect(el.querySelector('.studyMonthTotal')),days=rect(el.querySelector('.studyDays'))
    const grip=rect(el.querySelector('.studyFold')),bar=rect(el.querySelector('.heightControl'))
    const gaps=[row.top-card.top,total.top-row.bottom,days.top-total.bottom,bar.top-days.bottom,card.bottom-bar.bottom]
    const nav=[...el.querySelectorAll('.studyMonthNav button')],dates=[...el.querySelectorAll('[data-date]')]
    const minHeight=nodes=>Math.min(...nodes.map(node=>rect(node).height))
    const visible=node=>node.checkVisibility({visibilityProperty:true,opacityProperty:true})&&rect(node).width>0&&rect(node).height>0
    return {...info,gaps,grip:grip.height,bar:bar.height,nav:minHeight(nav),date:minHeight(dates),
     cardHeight:card.height,buttons:nav.length,dates:dates.length,
     visible:[el,...nav,...dates,el.querySelector('.studyFold')].every(visible)}
   }
   const sample=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(measure())))
   return [await sample(),await sample()]
  },{selector,previous})
  const {width,height}=page.viewportSize()
  console.log('Study month',owner,width,JSON.stringify(frames))
  for(const [frame,sizes] of frames.entries()){
   const label=owner+' '+width+'x'+height+' frame '+frame+' '+JSON.stringify(sizes)
   assert.equal(sizes.width,width,label)
   assert.equal(sizes.height,height,label)
   assert.equal(sizes.panels,1,label)
   assert.ok(sizes.connected&&sizes.visible&&sizes.cardHeight>0,label)
   assert.equal(sizes.buttons,3,label)
   assert.ok(sizes.dates>=28&&sizes.dates<=31,label)
   // Include the card border in the outer gaps. Rows must never overlap.
   for(const [i,limit] of [8,4,8,1,2].entries())assert.ok(sizes.gaps[i]>=0 && sizes.gaps[i]<=limit,label+' gap '+i)
   assert.equal(sizes.bar,24,label)
   assert.equal(sizes.grip,44,label)
   assert.ok(Number.isFinite(sizes.nav)&&sizes.nav>=44&&Number.isFinite(sizes.date)&&sizes.date>=46,label)
  }
 }finally{await previous.dispose()}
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
 const position=()=>page.evaluate(()=>{
  const el=document.querySelector('body>nav')
  const {left,bottom,width,height}=el.getBoundingClientRect()
  return {left,bottom,width,height,padding:getComputedStyle(document.querySelector('#home .desk')).paddingBottom}
 })
 const checkControls=async()=>{
  assert.equal(await mini.locator('.quickTimes').isVisible(),false)
  assert.equal(await mini.locator('.railTimes').isVisible(),true)
  assert.ok(await page.evaluate(()=>{
   const el=document.querySelector('body>nav #quickStudy')
   if(!el?.isConnected)return false
   const box=el.getBoundingClientRect()
   if(!box.width||!box.height)return false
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
 const phone={width:430,height:932},duo={width:951,height:669}
 await checkStudyMonth(page,'home')
 for(const viewport of [duo,phone,duo])await checkStudyMonth(page,'home',viewport)
 await trigger.click()
 await page.waitForURL('**/#timer')
 await checkStudyMonth(page,'timer')
 for(const viewport of [phone,duo,phone])await checkStudyMonth(page,'timer',viewport)
 assert.deepEqual(errors,[])
 await page.close()
 console.log('PASS Duo rail sides, timer, close/reopen and return to horizontal layout')
}
async function checkTimerEntryAndWeek(browser){
 const page=await browser.newPage({timezoneId:'Asia/Seoul',hasTouch:true,viewport:{width:469,height:669},reducedMotion:'reduce'})
 page.setDefaultTimeout(5000)
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 await page.route('**/*',r=>r.request().resourceType()==='document'
  ?r.fulfill({contentType:'text/html',body:html}):r.abort())
 await page.addInitScript(()=>localStorage.setItem('studyNotes:guideHidden','1'))
 await page.clock.setFixedTime(new Date('2026-12-30T23:59:59+09:00'))
 await page.goto('https://study.example/')
 await page.locator('nav .timerTrigger').click()
 await page.waitForURL('**/#timer')
 const top=page.locator('#timer .timerEdit'),lower=page.locator('#timer .addLog')
 await top.waitFor()
 assert.equal(await top.textContent(),'기록 편집')
 assert.equal(await lower.textContent(),'+')
 assert.equal(await lower.getAttribute('aria-label'),'기록 추가')
 const picker=page.locator('#timer .logPeriodButton'),dialog=page.locator('#box .logPeriod')
 const moves=dialog.locator('.logMove button'),reset=moves.nth(1),dayInput=dialog.locator('input')
 await picker.tap()
 assert.equal(await reset.textContent(),'오늘')
 // The open picker keeps its draft while the rest of the timer advances overnight.
 await page.clock.setFixedTime(new Date('2026-12-31T00:00:01+09:00'))
 await page.evaluate(()=>tick())
 assert.equal(await dayInput.inputValue(),'2026-12-30')
 assert.equal(await reset.textContent(),'1일 전')
 await reset.tap()
 assert.equal(await dayInput.inputValue(),'2026-12-31')
 await page.clock.setFixedTime(new Date('2026-12-31T16:00:00+09:00'))
 for(const label of ['1일 전','2일 전']){
  await moves.first().tap()
  assert.equal(await reset.textContent(),label)
 }
 assert.equal(await dayInput.inputValue(),'2026-12-29')
 await dialog.locator('.primary').tap()
 await picker.tap()
 assert.equal(await reset.textContent(),'2일 전')
 await dayInput.fill('2027-01-01')
 assert.equal(await reset.textContent(),'1일 후')
 assert.ok(await reset.evaluate(b=>b.scrollWidth<=b.clientWidth+1&&b.getBoundingClientRect().height>=44))
 await reset.tap()
 assert.equal(await reset.textContent(),'오늘')
 assert.equal(await dayInput.inputValue(),'2026-12-31')
 await dialog.locator('.primary').tap()
 assert.equal(await page.evaluate(()=>logView.anchor),'2026-12-31')
 const state=()=>page.evaluate(()=>[D.start,D.track,D.label,D.limit,D.nextRoutine])
 await page.evaluate(()=>{
  document.documentElement.classList.add('ios-duo')
  saveDockSide('right')
  logView.anchor='2026-12-23'
  begin(3,'긴 학습 기록을 표시하는 동안에도 버튼이 겹치지 않도록 확인',50)
 })
 const active=await state()
 const header=await top.elementHandle()
 for(const [width,height,duo] of [[469,669,true],[951,669,true],[320,568,false],[430,932,false]]){
  await page.setViewportSize({width,height})
  await page.evaluate(duo=>document.documentElement.classList.toggle('ios-duo',duo),duo)
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  assert.ok(await header.evaluate(el=>el.isConnected),'shared timer layout must not remount on rotation')
  const fits=await top.evaluate(add=>{
   const row=add.parentElement,a=add.getBoundingClientRect(),detail=add.nextElementSibling.getBoundingClientRect()
   const status=row.querySelector('.runningInfo').getBoundingClientRect()
   return a.height>=44&&a.width>=44&&a.right<=detail.left&&Math.abs(a.top-detail.top)<1&&
    (status.top>=a.bottom||status.right<=a.left)&&row.scrollWidth<=row.clientWidth+1
  })
  if(!fits)console.error('timer geometry',await top.evaluate(el=>({
   cells:Array.from(el.parentElement.children,x=>[x.className,x.getBoundingClientRect().toJSON()]),
   scroll:el.parentElement.scrollWidth,client:el.parentElement.clientWidth
  })))
  assert.ok(fits,'timer header at '+width)
 }
 await lower.tap()
 assert.equal(await page.locator('#box [name=d]').inputValue(),'2026-12-23')
 await page.locator('#box .closeIcon').click()
 const reportBefore=await page.evaluate(()=>[location.hash,reportDay,statsIx,logView.anchor])
 await page.locator("#timer .timerTop button:last-child").tap()
 assert.equal(await page.locator("#box .reportDetail input").inputValue(),"2026-12-31")
 await page.locator('#box .reportDetail [data-mode="1"]').tap()
 await page.locator("#box .closeIcon").tap()
 assert.deepEqual(await page.evaluate(()=>[location.hash,reportDay,statsIx,logView.anchor]),reportBefore)
 assert.deepEqual(await state(),active)
 const editorDate=page.getByLabel('기록 날짜',{exact:true}),add=page.locator('#box .logEditorBar button')
 const entries=page.locator('#box .logChoices .logItem')
 await top.tap()
 assert.equal(await page.locator('#popupTitle').textContent(),'기록 편집')
 assert.equal(await editorDate.inputValue(),'2026-12-31')
 assert.equal(await entries.count(),0,'a running timer is not an editable record')
 assert.equal(await add.textContent(),'+ 기록 추가')
 await editorDate.fill('2027-01-01')
 assert.ok(await add.isDisabled())
 await editorDate.fill('2026-12-23')
 await add.tap()
 assert.equal(await page.locator('#box [name=d]').inputValue(),'2026-12-23')
 await page.getByRole('button',{name:'뒤로 가기'}).tap()
 assert.equal(await editorDate.inputValue(),'2026-12-23')
 await editorDate.fill('2026-12-31')
 await add.tap()
 assert.equal(await page.locator('#box [name=d]').inputValue(),'2026-12-31')
 assert.equal(await page.locator('#box select[name=j]').inputValue(),'3')
 await page.locator('#box [name=time]').fill('09:00')
 await page.locator('#box form button.primary').click()
 await page.locator('#box').waitFor({state:'hidden'})
 assert.deepEqual(await state(),active)
 // Selecting by date works independently of the visible log widget and its period.
 const id=await page.evaluate(()=>{
  logView.anchor='2026-12-23'
  layouts.timerWidget.visible.logs=false
  timerPage()
  return D.logs[0]._sid
 })
 assert.equal(await lower.count(),0)
 await top.tap()
 assert.equal(await editorDate.inputValue(),'2026-12-31')
 assert.equal(await entries.count(),1)
 await editorDate.fill('2026-12-23')
 assert.equal(await entries.count(),0)
 await editorDate.fill('2026-12-31')
 await entries.first().tap()
 const field=name=>page.locator('#box [name='+name+']')
 assert.equal(await field('begin').inputValue(),'09:00')
 await field('label').fill('취소할 수정')
 await page.keyboard.press('Escape')
 assert.equal(await entries.count(),1)
 assert.equal(await page.evaluate(()=>D.logs[0].label),'')
 await entries.first().tap()
 await field('label').fill('국어 독서')
 await field('j').selectOption('0')
 await field('begin').fill('09:05')
 await field('beginSec').fill('15')
 await field('end').fill('09:35')
 await field('sec').fill('15')
 await page.locator('#box form button.primary').tap()
 await page.locator('#box').waitFor({state:'hidden'})
 assert.deepEqual(await page.evaluate(()=>D.logs.map(x=>[x._sid,x.j,x.label,x.time,x.t])),[[id,0,'국어 독서','09:05:15',1800]])
 assert.equal(await page.evaluate(()=>logView.anchor),'2026-12-23')
 assert.deepEqual(await state(),active)
 await page.evaluate(()=>{layouts.timerWidget.visible.logs=true;timerPage();tick()})
 assert.equal(await page.locator('#timer .clock').textContent(),'00:30:00')
 const panel=page.locator('#timer .studyMonth'),grip=panel.locator('.studyFold')
 const count=()=>panel.locator('[data-date]').count()
 assert.equal(await count(),31)
 // At each stop, verify that a partial drag changes the height before release.
 const height=()=>panel.locator('.studyDays').evaluate(g=>g.getBoundingClientRect().height)
 async function drag(rows,expected,cancel=false){
  await grip.evaluate(g=>g.scrollIntoView({block:'center'}))
  const box=await grip.boundingBox(),x=box.x+box.width/2,y=box.y+box.height-12
  const pitch=await panel.locator('.studyDays').evaluate(g=>
   g.querySelector('button').getBoundingClientRect().height+parseFloat(getComputedStyle(g).rowGap))
  const before=await height()
  await page.mouse.move(x,y)
  await page.mouse.down()
  const dy=rows*pitch
  await page.mouse.move(x,y+dy*.4,{steps:3})
  assert.ok(Math.abs(await height()-before-dy*.4)<2,'the grid follows the pointer between weeks')
  await page.mouse.move(x,y+dy,{steps:4})
  if(cancel)await grip.dispatchEvent('pointercancel',{pointerId:1,pointerType:'mouse'})
  await page.mouse.up()
  await panel.locator('.studyClip').waitFor({state:'detached'})
  assert.equal(await count(),expected)
  if(cancel)assert.ok(Math.abs(await height()-before)<1)
  assert.equal(await page.locator('#home .studyDays [data-date]').count(),31)
 }
 await drag(-1,31,true)
 for(const n of [4,3,2,1]){
  await drag(-.92,n*7)
  assert.equal(await panel.locator('[data-date]').last().getAttribute('data-date'),'2027-01-03')
 }
 for(const n of [2,3,4])await drag(.93,n*7)
 await drag(1,31)
 await page.emulateMedia({reducedMotion:'no-preference'})
 await drag(-1.75,21)
 await grip.tap()
 await panel.locator('.studyClip').waitFor({state:'detached'})
 assert.equal(await count(),31)
 await page.emulateMedia({reducedMotion:'reduce'})
 await grip.tap()
 assert.equal(await count(),7)
 assert.match(await panel.locator('.studyMonthTotal').textContent(),/주간 00:30:00/)
 assert.equal(await page.locator('#home .studyDays [data-date]').count(),31)
 await panel.locator('[data-step="-1"]').click()
 assert.equal(await panel.locator('[data-date]').first().getAttribute('data-date'),'2026-12-21')
 await panel.locator('.studyMonthReset').click()
 assert.equal(await panel.locator('[data-date]').last().getAttribute('data-date'),'2027-01-03')
 await grip.tap()
 assert.equal(await count(),31)
 await grip.press('ArrowUp')
 assert.equal(await count(),28)
 await grip.press('ArrowUp')
 assert.equal(await count(),21)
 await page.reload()
 await grip.waitFor()
 assert.deepEqual(await page.evaluate(()=>D.logs.map(x=>[x._sid,x.label,x.time,x.t])),[[id,'국어 독서','09:05:15',1800]])
 assert.equal(await count(),21)
 await grip.press('Home')
 assert.equal(await count(),7)
 assert.deepEqual(errors,[])
 await page.close()
 console.log('PASS timer entry, selected day, live timer and calendar resize, cancellation, tap, keys and reload')
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
 try{
  await checkTimerEntryAndWeek(browser)
  await checkRail(browser)
  for(const mode of ['unavailable','blocked'])await check(browser,mode)
 }
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
