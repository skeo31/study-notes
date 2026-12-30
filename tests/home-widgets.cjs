// Offline browser tests using the actual single-file app and isolated device storage.
const {chromium}=require('playwright')
const {readFileSync}=require('node:fs')
const assert=require('node:assert/strict')
const {test,before,after}=require('node:test')
const html=readFileSync(process.argv[2]||'index.html','utf8')
let browser
before(async()=>{browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.CHROMIUM_PATH})})
after(async()=>{await browser?.close()})
async function device(t,enabled=true){
 const page=await browser.newPage({viewport:{width:820,height:1100},timezoneId:'Asia/Seoul',reducedMotion:'reduce'})
 const errors=[]
 page.setDefaultTimeout(5500)
 page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
 page.on('dialog',async d=>{if(d.type()!=='confirm')errors.push(d.message());await d.accept()})
 t.after(async()=>{await page.close();assert.deepEqual(errors,[])})
 await page.route('**/*',r=>r.request().resourceType()==='document'?r.fulfill({contentType:'text/html',body:html}):r.abort())
 await page.addInitScript(()=>localStorage.setItem('studyNotes:guideHidden','1'))
 await page.goto('https://study.test/#home')
 await page.waitForFunction(()=>typeof booted!=='undefined'&&booted)
 assert.equal(await page.locator('#home .extraCard').count(),0)
 if(enabled){
  await page.evaluate(()=>{
   settings()
   document.getElementById('widgetEdit').click()
   document.getElementById('widgetBulk').click()
   document.querySelector('[data-save-section=widget]').click()
   document.getElementById('box').close()
  })
  assert.equal(await page.locator('#home .extraCard').count(),17)
 }
 return page
}
test('home and timer use only common, portrait and landscape settings on every display',async t=>{
 const page=await device(t,false)
 const screen=async(w,h,mode)=>{
  await page.setViewportSize({width:w,height:h})
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))))
  assert.equal(await page.evaluate(()=>widgetScreen()),mode)
 }
 const state=()=>page.evaluate(()=>[showWidget('quote'),showWidget('exams'),layouts.timerWidget.visible.rank])
 await page.evaluate(()=>settings())
 const mode=page.locator('#widgetScreen')
 await page.locator('#widgetEdit').click()
 for(const selector of ['#widgetBulk','#widgetScreen']){
  assert.ok((await page.locator(selector).boundingBox()).height>=44,selector)
 }
 const labels=['공통','세로','가로']
 assert.deepEqual(await mode.locator('option').allTextContents(),labels)
 await mode.selectOption('portrait')
 await page.locator('#widget-quote').check()
 await page.locator('#widgetPanel [data-key="quote"] .orderHandle').press('ArrowUp')
 await mode.selectOption('landscape')
 assert.equal(await page.locator('#widget-quote').isChecked(),false)
 await page.locator('#widget-exams').check()
 assert.match(await page.locator('#widgetScreenHint').textContent(),/모든 가로 화면/)
 await page.locator('[data-save-section=widget]').click()
 await page.locator('#timerWidgetEdit').click()
 assert.deepEqual(await page.locator('#timerWidgetScreen option').allTextContents(),labels)
 await page.locator('#timerWidgetScreen').selectOption('landscape')
 await page.locator('#timerWidget-rank').uncheck()
 await page.locator('[data-save-section=timerWidget]').click()
 await page.evaluate(()=>document.querySelector('#box').close())
 assert.deepEqual(await state(),[true,false,true])
 assert.ok(await page.evaluate(()=>layouts.widget.order.indexOf('quote')<layouts.widget.order.indexOf('exams')))
 for(const [w,h] of [[1100,820],[466,678],[669,951],[469,669],[678,466],[951,669],[390,844],[844,390]]){
  const portrait=w<h
  await screen(w,h,portrait?'portrait':'landscape')
  assert.deepEqual(await state(),[portrait,!portrait,portrait])
  assert.equal(await page.evaluate(()=>layouts.widget.order.indexOf('quote')<layouts.widget.order.indexOf('exams')),portrait)
  assert.equal(await page.locator('#home [data-extra=quote]').count(),+portrait)
  assert.equal(await page.locator('#home [data-extra=exams]').count(),+!portrait)
 }
 await screen(820,1100,'portrait')
 await page.reload()
 await page.waitForFunction(()=>typeof booted!=='undefined'&&booted)
 assert.deepEqual(await state(),[true,false,true])
 await page.evaluate(()=>settings())
 await page.locator('#widgetEdit').click()
 await page.locator('#widgetInherit').click()
 await page.locator('[data-save-section=widget]').click()
 assert.deepEqual(await state(),[false,false,true])
 const glass=await page.evaluate(()=>{
  const slider=document.querySelector('#glassSlider')
  const values=[30,40,50].map(v=>{
   slider.value=v
   slider.dispatchEvent(new Event('input',{bubbles:true}))
   return getComputedStyle(document.querySelector('#glassSample')).backgroundColor
  })
  document.querySelector('[data-save-section=glass]').click()
  return [values,glassLevel,slider.max]
 })
 assert.equal(new Set(glass[0]).size,3)
 assert.deepEqual(glass.slice(1),[50,'50'])
 await page.evaluate(()=>document.querySelector('#box').close())
 await page.evaluate(()=>{location.hash='#timer';begin(1,'회전 중 학습',50)})
 const start=await page.evaluate(()=>D.start)
 await screen(1100,820,'landscape')
 assert.deepEqual(await state(),[false,true,false])
 assert.ok(start)
 assert.equal(await page.evaluate(()=>D.start),start)
 assert.match(await page.locator('#timer .hero .clock').textContent(),/\d+:\d\d:\d\d/)
 assert.match(await page.locator('#timer .hero .live').textContent(),/50분/)
})
test('legacy Duo choices migrate once by orientation, including order and divider, and stay reset',async t=>{
 const page=await device(t,false)
 await page.evaluate(()=>{
  const order=layouts.widget.order
  const custom=['calendar','quote','split',...order.filter(k=>!['calendar','split','quote'].includes(k))]
  const original={order,quote:false,exams:false},alternate={order:custom,quote:true,exams:false}
  localStorage.setItem(widgetPrefKey,JSON.stringify({order,screens:{
   portrait:alternate,openPortrait:original,foldPortrait:original,
   openLandscape:{...original,exams:true},foldLandscape:alternate
  }}))
  const timerOrder=layouts.timerWidget.order
  localStorage.setItem(timerWidgetPrefKey,JSON.stringify({order:timerOrder,screens:{
   foldPortrait:{order:timerOrder,rank:false},foldLandscape:{order:timerOrder,net:false}
  }}))
 })
 async function check(width,height){
  await page.setViewportSize({width,height})
  await page.reload()
  await page.waitForFunction(()=>typeof booted!=='undefined'&&booted)
  const portrait=width<height
  assert.deepEqual(await page.evaluate(()=>[showWidget('quote'),showWidget('exams'),
   layouts.widget.order.indexOf('quote')<layouts.widget.order.indexOf('split'),
   layouts.timerWidget.visible.rank,layouts.timerWidget.visible.net]),[portrait,!portrait,portrait,!portrait,portrait])
 }
 for(const [w,h] of [[466,678],[669,951],[678,466],[951,669],[390,844]])await check(w,h)
 await page.evaluate(()=>settings())
 for(const section of ['widget','timerWidget']){
  await page.locator('#'+section+'Edit').click()
  assert.equal(await page.locator('#'+section+'Screen').inputValue(),'portrait')
  await page.locator('#'+section+'Inherit').click()
  await page.locator('[data-save-section='+section+']').click()
  assert.deepEqual(await page.evaluate(section=>Object.keys(JSON.parse(localStorage.getItem(layouts[section].key)).screens),section),['landscape'])
 }
 await page.setViewportSize({width:669,height:951})
 await page.reload()
 await page.waitForFunction(()=>typeof booted!=='undefined'&&booted)
 assert.deepEqual(await page.evaluate(()=>[showWidget('quote'),showWidget('exams'),layouts.timerWidget.visible.rank]),[false,false,true])
 await check(678,466)
})
test('17 cards fit in light and dark, shared exam dates, daily phrases and reload',async t=>{
 const page=await device(t)
 const save=()=>page.locator('#box form > button.primary').click()
 await page.locator('[data-extra=exams] button[aria-label="시험 일정 추가"]').click()
 await page.locator('#box input[name=title]').fill('6월 <모의고사>')
 await page.locator('#box input[name=time]').fill('08:40')
 await save()
 for(const key of ['exams','countdown']){
  const row=page.locator('[data-extra='+key+'] .milestoneRow').filter({hasText:'6월 <모의고사>'})
  assert.match(await row.textContent(),/08:40.*D-DAY/)
 }
 assert.match(await page.locator('[data-extra=exams] .milestoneRow>span small').textContent(),/요일 · 08:40$/)
 await page.locator('[data-extra=quote] button').click()
 await page.locator('#box textarea').fill('하루에 한 문제\n한 걸음 더')
 await save()
 const quote=await page.locator('.extraQuote').textContent()
 assert.ok(['하루에 한 문제','한 걸음 더'].includes(quote))
 await page.reload()
 await page.locator('.extraQuote').waitFor()
 assert.equal(await page.locator('.extraQuote').textContent(),quote)
 assert.equal(await page.locator('#home .extraCard').count(),17)
 for(const colorScheme of ['dark','light']){
  await page.emulateMedia({colorScheme})
  for(const [width,height] of [[320,568],[390,844],[844,390],[466,678],[678,466],[669,951],[951,669],[1024,1366],[1366,1024]]){
   await page.setViewportSize({width,height})
   const audit=await page.evaluate(async()=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    const cards=[...document.querySelectorAll('#home .extraCard')],issues=[]
    for(const card of cards){
     const key=card.dataset.extra,header=card.firstElementChild
     const heading=header.querySelector('h2'),icon=heading.querySelector('.sym')
     if(!card.clientWidth||card.scrollWidth>card.clientWidth+1)issues.push(key+' overflow')
     if(getComputedStyle(heading).fontSize!=='18px'||icon.offsetWidth!==20||getComputedStyle(icon.parentElement).gap!=='6px')issues.push(key+' heading')
     for(const btn of header.querySelectorAll('button')){
      const rect=btn.getBoundingClientRect()
      if(rect.width<44||rect.height<44)issues.push(key+' '+rect.width+'x'+rect.height)
     }
     const tools=header.querySelector('.tools')
     if(tools&&getComputedStyle(tools).marginTop!=='0px')issues.push(key+' margin')
    }
    return [cards.length,...issues]
   })
   assert.deepEqual(audit,[17],colorScheme+' '+width+' '+audit)
  }
 }
 await page.locator('[data-extra=exams] .milestoneRow').first().click()
 await page.locator('#box .milestoneDelete').click()
 assert.equal(await page.locator('[data-extra=exams] .milestoneRow').count(),0)
 assert.equal(await page.locator('[data-extra=countdown] .milestoneRow').count(),1)
})
test('independent document changes merge by subject, material and milestone ID',async t=>{
 const page=await device(t,false)
 assert.equal(await page.evaluate(()=>{
  const entry=(value,at)=>({value,at})
  const a={weeklyGoal:entry({0:120,1:240},2),milestones:entry({items:[{id:'a'}]},2)}
  const b={weeklyGoal:entry({0:90,2:60},3),milestones:entry({items:[{id:'b'}]},3)}
  const expected={weeklyGoal:entry({0:90,1:240,2:60},3),milestones:entry({items:[{id:'b'},{id:'a'}]},3)}
  return [mergeWidgetState({},a,b),mergeWidgetState({},b,a)].every(x=>same(x,expected))
 }),true)
})
test('weekly targets, rest, streaks, overlap, midnight, best and prior week',async t=>testStats(await device(t)))
test('resume, pin, progress and separate reading rounds preserve questions',async t=>testBooks(await device(t)))
test('dated answers, repeated mistakes, random practice and last position',async t=>testReviews(await device(t)))
async function testStats(page){
 const snapshot=await page.evaluate(()=>structuredClone(D))
 const results=await page.evaluate(()=>{
  const first=shift(day,-weekday(day)),previous=shift(day,-7)
  const log=(d,j,time,t,id)=>({d,j,time,t,label:'',...(id?{timerRun:id,_sid:'timer:'+id}:{manual:true})})
  D.goal=60
  D.logs=[
   log(day,0,'00:00',1800,1),log(day,0,'00:15',900,2),
   log(day,6,'00:30',300),log(day,1,'00:35',900),
   log(shift(day,-1),0,'09:00',3600),log(previous,0,'11:45',3600)
  ]
  // The partial Sunday/Monday plan is shown once in the week's denominator.
  const task=(time,done)=>[time,'과제',45,done,true,0,'',uid()]
  D.plans={[shift(first,-1)]:[task('23:45',true)],[first]:[task('23:45',false)],[shift(first,3)]:[task('14:00',true)]}
  home()
  const text=key=>document.querySelector('[data-study-stat="'+key+'"]').textContent
  const clockAt=(h,m)=>new Date(day+'T'+h+':'+m+':00')
  const cache=studyStatsHistory(new Set(['compare']))
  const atNoon=studyCompare(cache,total(),clockAt('12','00'))
  const atNight=studyEta(total(),clockAt('23','55'))
  const atDay=studyEta(total(),clockAt('10','15'))
  const focus=text('focusStats'),streak=text('streak'),best=text('best')
  const plans=studyPlansProgress()
  D.goal=45
  tick()
  const eta=text('eta')
  editWeekTargets()
  return {atNoon,atNight,atDay,focus,streak,best,plans,eta}
 })
 assert.match(results.atNoon,/지난주<\/small><strong>00:15:00/)
 assert.match(results.atNight,/00:10:00 부족/)
 assert.match(results.atDay,/10:30:00/)
 assert.match(results.focus,/평균 집중00:22:30최장 집중00:30:00/)
 assert.match(results.streak,/현재 연속2일/)
 assert.match(results.best,/하루 순공[\d.]+01:00:00/)
 assert.match(results.plans,/2 \/ 3개 완료/)
 assert.match(results.eta,/오늘 목표 달성/)
 const editor=page.locator('#box')
 await editor.locator('[name=h0]').fill('168')
 await editor.locator('[name=m0]').fill('1')
 await editor.locator('form > button.primary').click()
 assert.match(await editor.locator('#weekTargetError').textContent(),/168시간/)
 await editor.locator('[name=h0]').fill('2')
 await editor.locator('[name=m0]').fill('0')
 await editor.locator('form > button.primary').click()
 assert.equal(await page.evaluate(()=>widgetData('weeklyGoal')[0]),120)
 assert.match(await page.locator('[data-study-stat=weeklyGoal]').textContent(),/30분 \/ 2시간/)
 await page.evaluate(data=>{
  D=data
  draw()
 },snapshot)
}
async function testBooks(page){
 const snapshot=await page.evaluate(()=>structuredClone(D))
 const state=await page.evaluate(async()=>{
  const m={id:uid(),n:'긴 제목 <교재> '.repeat(6),u:'자료',src:'기타',s:0,j:0,local:true,
   qs:[1,2,3,4,5,6].map(n=>({id:uid(),n:String(n),unit:1,number:n,q:[[1,0,0,.2,.3]],a:[],f:[false,false,false],correct:n===1,memo:'메모'}))}
  await deviceStore(m.id,[new File(['문항 테스트'],'book.txt',{type:'text/plain'})])
  D.m=[m]
  if(!save())throw Error('교재 검사 자료 저장 실패')
  rememberQuestion(m,m.qs[2])
  home()
  return {id:m.id,goal:shift(day,1),questions:JSON.stringify(m.qs)}
 })
 const row=k=>page.locator('#home [data-book-widget='+k+']').first()
 const editor=page.locator('#box')
 const save=()=>editor.locator('form > button.primary').click()
 assert.match(await row('resume').textContent(),/1단원 03번/)
 await row('resume').locator('.hwStar').click()
 assert.match(await row('favorites').textContent(),/1단원 03번/)
 await row('favorites').locator('.hwMain').click()
 await page.waitForFunction(()=>document.querySelector('#reader .studyDesk')&&bookState.i===2)
 await page.evaluate(()=>$('#reader').close())
 await page.waitForFunction(()=>!bookState)
 await page.evaluate(async()=>{await readBook(0);$('#reader').close()})
 await page.waitForFunction(()=>!view.length)
 assert.match(await row('resume').textContent(),/1쪽/)
 assert.match(await row('progress').textContent(),/1\/6문항/)
 await row('progress').locator('.hwMain').click()
 await editor.locator('input[name=target]').fill(state.goal)
 await save()
 assert.match(await row('progress').textContent(),/하루 3문항/)
 await row('rounds').locator('.hwMain').click()
 await editor.locator('.hwFinish').click()
 await save()
 assert.match(await row('rounds').textContent(),/1 \/ 3회/)
 assert.equal(await page.evaluate(()=>JSON.stringify(D.m[0].qs)),state.questions)
 await page.evaluate(async({snapshot,id})=>{
  for(const k of ['favorites','progress','rounds']){
   widgetData(k).items=[]
   saveWidgetData(k)
  }
  localStorage.removeItem(questionPositionKey(D.m[0]))
  localStorage.removeItem(key+':bookVisits:v1:'+owner)
  await deviceStore(id,null)
  D=snapshot
  draw()
 },{snapshot,id:state.id})
}
async function testReviews(page){
 const first=await page.evaluate(async()=>{
  window.beforeReviewTest={m:D.m,w:D.w,e:D.e,attempts:D.attempts}
  const m={id:'practice-text',local:true,j:0,n:'문항 <strong> 확인 '.repeat(12),u:'텍스트',s:0,page:[1],qs:[1,2].map(n=>({
   id:'q'+n,n:String(n),q:[[1,0,0,1,.2]],a:[],f:[false,false,false]
  }))}
  const exam={id:'r1',d:day,n:'수학',a:['1','','0'],correct:['2','3','0'],j:1,src:'EBS',page:1,keys:'2 3 0',short:{2:true},c:[],full:3,v:1,hits:1,weights:[1,1,1]}
  D.m=[m];D.e=[];D.attempts=[exam]
  D.w=[1,2].map(q=>({j:1,q,n:exam.n,k:0,due:day,r:8,id:exam.id}))
  await fileStore(m.id,[new File(['1. 문제 2. 문제'],'review.txt',{type:'text/plain'})])
  draw()
  await questionBook(0)
  flagQ(2);flagQ(3);flagQ(2);flagQ(0)
  changeQ(1)
  $('#reader').close()
  return [solvedByDay().get(day),repeatedPractice().length,previousQuestionId(m)]
 })
 assert.deepEqual(first,[{total:3,correct:1,wrong:2},0,'q2'])
 await page.waitForFunction(()=>!bookState)
 const outcomes=await page.evaluate(()=>{
  solve(1,false) // A blank OMR response plus one miss is not a repeated mistake.
  solve(2,false)
  const orig=D.w[0]
  const completed={...orig}
  finishReview(completed);restartReview(completed)
  D.w[0]=completed
  home()
  return [solvedByDay().get(day),repeatedPractice().map(x=>[x.w.question,x.misses]),validateData(JSON.parse(lastRaw)[0]).w.length]
 })
 assert.deepEqual(outcomes,[{total:5,correct:1,wrong:4},[['q1',2]],3])
 assert.deepEqual(await page.locator('#home .solveCounts strong').allTextContents(),['5','1','4','20%'])
 await page.setViewportSize({width:320,height:568})
 const repeat=page.locator('#home .repeatPick')
 assert.ok(await repeat.evaluate(btn=>{
  const name=btn.querySelector('.repeatName'),num=btn.querySelector('.repeatNumber')
  return name.scrollWidth>name.clientWidth&&num.textContent.includes('1번')&&num.clientWidth>=num.scrollWidth&&btn.clientWidth>=btn.scrollWidth
 }))
 await page.setViewportSize({width:820,height:1100})
 await repeat.click()
 assert.equal(await page.locator('#box .reviewQuiz h3 strong').count(),0)
 await page.locator('.quizRead').click()
 await page.waitForSelector('#piece0 canvas')
 assert.deepEqual(await page.evaluate(()=>[qList()[bookState.i].id,previousQuestionId(D.m[0]),!!bookState.review]),['q1','q2',true])
 await page.evaluate(()=>$('#reader').close())
 await page.waitForFunction(()=>!bookState)
 await page.locator('.quizRight').click()
 assert.deepEqual(await page.evaluate(()=>[D.w[2].k,solvedByDay().get(day).correct]),[0,2])
 await page.locator('#box .closeIcon').click()
 const retakes=await page.evaluate(()=>{
  const exam={...D.attempts[0],id:'r2',retryRoot:'r1',_sid:'r2'}
  D.attempts.unshift(exam)
  D.w.push({...D.w[0],id:'r2',_sid:uid()})
  for(let q=1;q<=5;q++)D.w.push({id:'manual',j:1,q,n:'별도 시험',r:8,k:0,due:day})
  draw()
  return [practicePool().length,repeatedPractice().length]
 })
 assert.deepEqual(retakes,[8,2])
 await page.locator('#home button[onclick="practiceShuffle()"]').click()
 const seen=new Set()
 for(let i=0;i<5;i++){
  seen.add(await page.locator('.reviewQuiz h3').textContent())
  await page.locator(['.quizWrong','.quizSkip','.quizRight','.quizSkip','.quizSkip'][i]).click()
 }
 assert.equal(seen.size,5)
 assert.match(await page.locator('#box form').textContent(),/정답 1개 · 오답 1개 · 건너뜀 3개/)
 await page.locator('#box .closeIcon').click()
 await page.evaluate(async()=>{
  localStorage.removeItem(questionPositionKey(D.m[0]))
  await fileStore(D.m[0].id,null)
  Object.assign(D,window.beforeReviewTest)
  delete window.beforeReviewTest
  draw()
 })
}

test('question memo stays in place at zoom and remembers visibility independently of its text',async t=>testMemo(await device(t,false)))
async function testMemo(page){
 await page.setViewportSize({width:358,height:780})
 await page.evaluate(async()=>{
  const m={id:uid(),n:'문항과 해설이 있는 긴 교재 이름 '.repeat(4),local:true,pair:true,j:0,u:'자료',src:'기타',s:0,
   qs:[1,2].map(n=>({id:uid(),n:String(n),q:[[1,0,0,1,.25]],a:[[1,0,0,1,.25]],f:[false,false,false],memo:n+'번 메모'}))}
  await deviceStore(m.id,['문제','해설'].map(s=>new File([s],s+'.txt',{type:'text/plain'})))
  D.m=[m]
  if(!save())throw Error('Could not save the memo fixture')
  await questionBook(0)
 })
 const toggle=page.locator('#deskMemoToggle'),memo=page.locator('textarea#deskMemo')
 await memo.waitFor()
 assert.equal(await memo.inputValue(),'1번 메모')
 assert.equal(await page.locator('.deskTop > #deskMemoToggle + .deskTabs').count(),1)
 const fit=await toggle.evaluate(button=>{
  const header=button.closest('.deskTop'),bounds=header.getBoundingClientRect()
  const {width,height}=button.getBoundingClientRect()
  const contained=[...header.querySelectorAll('button')].every(b=>{
   const r=b.getBoundingClientRect()
   return r.left>=bounds.left-1&&r.right<=bounds.right+1
  })
  return {width,height,contained,overflow:header.scrollWidth-header.clientWidth}
 })
 assert.ok(fit.width>=44&&fit.height>=44&&fit.contained&&fit.overflow<=1,JSON.stringify(fit))
 const text='첫 문항 <풀이>\n두 번째 줄'
 await memo.fill(text)
 await page.locator('.deskKey').click()
 await page.locator('#piece1 canvas').waitFor()
 for(const beside of [false,true]){
  if(!beside)await page.setViewportSize({width:466,height:678})
  if(beside){
   await page.setViewportSize({width:1024,height:768})
   await page.locator('.sheetSwitch').click()
  }
  assert.equal(await page.locator('.deskBody').evaluate(el=>el.classList.contains('beside')),beside)
  // Exercise the zoom handler used by both pinch and Ctrl+wheel.
  // A new canvas on toggle would reset the learner's position and pen state.
  const piece=await page.locator('#piece0').elementHandle()
  const start=await piece.evaluate(async el=>{
   const pane=el.closest('.deskScroll'),memo=document.querySelector('#deskMemo')
   const rect=el.getBoundingClientRect()
   el.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,ctrlKey:true,deltaY:-100*Math.log(1.47),
    clientX:rect.left+40,clientY:rect.top+20}))
   pane.scrollLeft=0
   const x=memo.getBoundingClientRect().left,origin=el.getBoundingClientRect().left
   pane.scrollLeft=84
   await new Promise(requestAnimationFrame)
   return {x,left:pane.scrollLeft,pan:origin-el.getBoundingClientRect().left,shift:memo.getBoundingClientRect().left-x}
  })
  assert.ok(start.left>0&&start.pan>0&&Math.abs(start.shift)<1,JSON.stringify(start))
  for(const visible of [false,true]){
   await toggle.click()
   await memo.waitFor({state:visible?'visible':'hidden'})
   assert.equal(await toggle.getAttribute('aria-expanded'),String(visible))
   assert.equal(await toggle.getAttribute('aria-label'),visible?'풀이 메모 숨기기':'풀이 메모 보기')
   assert.equal(await piece.evaluate(el=>el===document.querySelector('#piece0')&&el.closest('.deskScroll').scrollLeft),start.left)
  }
  const reset=page.locator('.deskBody>.deskViewport .deskReset')
  assert.equal(await reset.textContent(),'147%')
  if(!beside){
   await page.locator('.sheetTop [role=slider]').evaluate(el=>{
    for(let i=0;i<10;i++)el.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp'}))
   })
   const [chip,note,solution]=await Promise.all([reset.boundingBox(),memo.boundingBox(),page.locator('.answerSheet').boundingBox()])
   assert.ok(chip.y+chip.height<=note.y&&note.y+note.height<=solution.y)
  }
  await reset.click()
  await piece.dispose()
  assert.equal(await memo.inputValue(),text)
  assert.ok(Math.abs((await memo.boundingBox()).x-start.x)<1)
 }
 await toggle.click()
 await page.evaluate(()=>changeQ(1))
 await page.locator('#piece0 canvas').waitFor()
 assert.equal(await memo.isVisible(),false)
 await page.evaluate(()=>document.querySelector('#reader').close())
 await page.waitForFunction(()=>!bookState)
 await page.reload()
 await page.waitForFunction(()=>typeof booted!=='undefined'&&booted)
 await page.evaluate(()=>questionBook(0))
 await page.locator('#piece0 canvas').waitFor()
 assert.equal(await memo.isVisible(),false)
 await toggle.click()
 assert.equal(await memo.inputValue(),'2번 메모')
 await page.evaluate(()=>changeQ(0))
 await memo.waitFor()
 assert.equal(await memo.inputValue(),text)
}
test('live home and timer cards survive repeated folds, rotations, breakpoints and tab returns',async t=>{
 const page=await device(t,false)
 await page.evaluate(()=>{
  const all=Object.fromEntries(Object.keys(widgetLabels).map(k=>[k,true]))
  localStorage.setItem(widgetPrefKey,JSON.stringify(all))
 })
 await page.reload()
 await page.waitForFunction(()=>typeof booted!=='undefined'&&booted)
 const sizes=[[430,932],[951,669],[669,951],[469,669],[466,678],[678,466],[919,669],[920,669],[932,419],[932,420],[1366,1024],[320,568]]
 await page.evaluate(()=>{
  D.m=[{id:uid(),n:'회전 검사',j:0,u:'자료',src:'기타',s:0,local:true,qs:[]}]
  D.e=[{j:0,d:day,v:90,n:'연습',src:'기타',c:[93,85,75]}]
  // The compact empty-state routine has no grip until its first stage.
  D.queue=[[0,'독서',30],[6,'휴식',5]]
  home()
  timerPage()
 })
 for(const owner of ['home','timer']){
  await page.evaluate(owner=>go(owner),owner)
  await page.locator('#'+owner+' .studyMonth').waitFor()
  if(owner==='home'){
   await page.locator('#home .desk textarea').fill('회전 중 메모')
   await page.locator('#home .desk textarea').evaluate(el=>el.setSelectionRange(2,4))
  }
  // No profile change is requested here. The original calendar, its focus
  // and the height controls on unrelated cards should remain mounted.
  const old=await page.locator('#'+owner+' .studyMonth').elementHandle()
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height})
   const result=await page.evaluate(async({owner,old})=>{
    const sample=()=>new Promise(resolve=>requestAnimationFrame(()=>{
     const root=document.getElementById(owner),panel=root.querySelector('.studyMonth')
     const bad=[],visible=el=>el?.isConnected&&el.offsetWidth>0&&el.offsetHeight>0&&el.checkVisibility({visibilityProperty:true,opacityProperty:true})
     const required=['.studyMonth','.studyFold','.studyDays [data-date]','.reportBody','.logItems','.routineBody','.rankTitle']
     if(owner==='home')required.push('.calendarBox','.miniMonth','.dayTasks','.weekWidget','.desk textarea','#homePhotoWidget')
     for(const sel of required)if(!visible(root.querySelector(sel)))bad.push(sel)
     for(const card of root.querySelectorAll('.card'))if(!visible(card))bad.push('card '+card.className)
     for(const kind of ['log','report','routine']){
      const grips=root.querySelectorAll('.'+kind+'Resize [role=slider]')
      if(grips.length!==1||!visible(grips[0])||grips[0].offsetHeight!==44)bad.push(kind+' grip')
     }
     if(panel!==old||root.querySelectorAll('.studyMonth').length!==1)bad.push('replaced calendar')
     if(owner==='home'){
      const memo=root.querySelector('.desk textarea')
      if(document.activeElement!==memo||memo.value!=='회전 중 메모'||memo.selectionStart!==2||memo.selectionEnd!==4)bad.push('lost memo focus or text')
      if(root.querySelectorAll('.extraCard').length!==17)bad.push('extra cards')
     }
     resolve(bad)
    }))
    return [await sample(),await sample()]
   },{owner,old})
   assert.deepEqual(result,[[],[]],owner+' '+width+'x'+height+' '+JSON.stringify(result))
  }
  await old.dispose()
 }
 await page.evaluate(()=>go('home'))
 for(const mode of [1,0]){
  await page.evaluate(m=>calMode(m),mode)
  for(const [width,height] of [[951,669],[466,678],[1024,768],[430,932]]){
   await page.setViewportSize({width,height})
   const result=await page.evaluate(async mode=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    const board=document.querySelector(mode===1?'#home .calendarBox .scroll':'#home .datesGrid')
    const grip=document.querySelector('#home .calendarBox .calResize [role=slider]')
    return [document.querySelectorAll('#home .calResize').length,board.offsetWidth>0,board.offsetHeight>0,
     grip.offsetHeight,Number(grip.getAttribute('aria-valuenow'))>0,home.wide===calendarWide.matches]
   },mode)
   assert.deepEqual(result,[1,true,true,44,true,true],mode+' '+width+' '+result)
  }
 }
})
test('interrupted study-calendar drag restores the last saved week count',async t=>{
 const page=await device(t,false)
 await page.setViewportSize({width:430,height:932})
 const grip=page.locator('#home .studyFold')
 await grip.press('Home')
 assert.equal(await page.locator('#home .studyDays [data-date]').count(),7)
 await grip.scrollIntoViewIfNeeded()
 const b=await grip.boundingBox(),x=b.x+b.width/2,y=b.y+b.height-10
 await page.mouse.move(x,y)
 await page.mouse.down()
 await page.mouse.move(x,y+80,{steps:4})
 assert.equal(await page.locator('#home .studyClip').count(),1)
 await page.setViewportSize({width:951,height:669})
 await page.mouse.up()
 await page.waitForFunction(()=>!document.querySelector('#home .studyClip')&&home.wide)
 assert.equal(await page.locator('#home .studyDays [data-date]').count(),7)
 await page.reload()
 await grip.waitFor()
 assert.equal(await page.locator('#home .studyDays [data-date]').count(),7)
})

test('an open review menu stays reachable across folds and returns to its anchor',async t=>{
 const page=await device(t,false)
 await page.setViewportSize({width:1024,height:768})
 await page.evaluate(()=>{
  D.w=[{j:0,n:'복습',q:1,k:0,r:0,due:day}]
  errors()
  go('errors')
 })
 await page.locator('#errors .reviewMore').click()
 const dialog=page.locator('dialog.reviewOptions[open]')
 await dialog.waitFor()
 for(const [width,height] of [[1024,768],[390,844],[844,390],[320,568],[1024,768]]){
  await page.setViewportSize({width,height})
  const bounds=await page.evaluate(async()=>{
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
   const dlg=document.querySelector('dialog.reviewOptions[open]')
   const {left,top,right,bottom,width,height}=dlg.getBoundingClientRect()
   const anchor=document.querySelector('#errors .reviewMore').getBoundingClientRect()
   return {left,top,right,bottom,width,height,anchor:anchor.left}
  })
  assert.ok(bounds.width>0&&bounds.height>0&&bounds.left>=0&&bounds.top>=0&&bounds.right<=width+1&&bounds.bottom<=height+1,JSON.stringify(bounds))
  if(width===1024)assert.ok(Math.abs(bounds.right+8-bounds.anchor)<1,JSON.stringify(bounds))
 }
 await dialog.locator('button[aria-label="닫기"]').click()
 await dialog.waitFor({state:'hidden'})
})

test('reader restores the chosen solution split after a narrow screen or hidden layout',async t=>{
 const page=await device(t,false)
 await page.evaluate(async()=>{
  const m={id:uid(),local:true,pair:true,j:0,n:'해설 배치',u:'자료',src:'기타',s:0,
   qs:[{id:uid(),n:'1',q:[[1,0,0,1,.25]],a:[[1,0,0,1,.25]],f:[false,false,false]}]}
  await deviceStore(m.id,['문제','해설'].map(s=>new File([s],s+'.txt',{type:'text/plain'})))
  D.m=[m]
  await questionBook(0)
 })
 await page.locator('.deskKey').click()
 await page.locator('#piece1 canvas').waitFor()
 await page.locator('.sheetSwitch').click()
 const slider=page.locator('.sheetTop [role=slider]')
 for(let i=0;i<4;i++)await slider.press('ArrowLeft')
 assert.equal(await slider.getAttribute('aria-valuenow'),'70')
 for(const width of [320,951,320,820]){
  await page.setViewportSize({width,height:700})
  const result=await page.evaluate(async()=>{
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
   const body=document.querySelector('.deskBody')
   const value=+body.querySelector('[role=slider]').getAttribute('aria-valuenow')
   const left=body.firstElementChild.getBoundingClientRect().width,right=body.querySelector('.answerSheet').getBoundingClientRect().width
   return {left,right,value,preferred:bookState.sheetWidth,width:body.clientWidth}
  })
  assert.equal(result.preferred,70)
  assert.equal(result.value,width===320?100-Math.ceil(10000/result.width):70)
  assert.ok(Math.abs(result.right-result.width*result.value/100)<1&&result.left>=99&&result.right>=99,JSON.stringify(result))
 }
 const restored=await page.evaluate(async()=>{
  const body=document.querySelector('.deskBody')
  const layout=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  body.style.display='none'
  await layout()
  const hidden=body.clientWidth
  body.style.display=''
  await layout()
  return [hidden,bookState.sheetWidth,body.querySelector('[role=slider]').getAttribute('aria-valuenow')]
 })
 assert.deepEqual(restored,[0,70,'70'])
})

test('a calendar report stays in its own dialog across profile changes, even with the report widget hidden',async t=>{
 const page=await device(t,false)
 await page.evaluate(()=>{
  const order=[...layouts.timerWidget.order]
  localStorage.setItem(timerWidgetPrefKey,JSON.stringify({subjects:false,order,screens:{openLandscape:{subjects:false,rank:false,order}}}))
 })
 await page.reload()
 await page.waitForFunction(()=>typeof booted!=='undefined'&&booted)
 const link=page.locator('#home .studyMonth [data-date]:enabled').first()
 const selected=await link.getAttribute('data-date')
 const state=()=>page.evaluate(()=>[location.hash,reportDay,statsIx,logView.anchor])
 const before=await state()
 await link.click()
 const detail=page.locator('#box .reportDetail')
 await detail.waitFor()
 assert.equal(await detail.locator('input').inputValue(),selected)
 await page.setViewportSize({width:951,height:669})
 await page.waitForFunction(()=>!layouts.timerWidget.visible.rank)
 assert.equal(await detail.locator('input').inputValue(),selected)
 await detail.locator('[data-mode="2"]').click()
 assert.equal(await detail.locator('input').inputValue(),selected.slice(0,7))
 await page.keyboard.press('Escape')
 await page.locator('#box').waitFor({state:'hidden'})
 assert.deepEqual(await state(),before)
 assert.equal(await page.locator('#timer .reportHead').count(),0)
 assert.ok(await page.locator('#home .studyMonth').isVisible())
 // A day selected inside the calendar dialog has a way back to the same month.
 await page.evaluate(()=>studyCalendar('2024-02-01'))
 await page.locator('#box [data-date="2024-02-29"]').click()
 assert.equal(await detail.locator('input').inputValue(),'2024-02-29')
 await page.getByRole('button',{name:'뒤로 가기'}).click()
 assert.equal(await page.locator('#box .studyMonth h3').textContent(),'2024년 2월')
 await page.keyboard.press('Escape')
 await page.locator('#box').waitFor({state:'hidden'})
 assert.deepEqual(await state(),before)
})
