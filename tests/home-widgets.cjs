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
test('shared layout and per-screen overrides persist, switch and reset independently',async t=>{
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
 await mode.selectOption('portrait')
 await page.locator('#widget-quote').check()
 await page.locator('#widgetPanel [data-key="quote"] .orderHandle').press('ArrowUp')
 await mode.selectOption('landscape')
 assert.equal(await page.locator('#widget-quote').isChecked(),false)
 await page.locator('#widget-exams').check()
 await mode.selectOption('openLandscape')
 await page.locator('#widget-quote').check()
 await mode.selectOption('foldPortrait')
 await page.locator('#widget-exams').check()
 await page.locator('[data-save-section=widget]').click()
 await page.locator('#timerWidgetEdit').click()
 await page.locator('#timerWidgetScreen').selectOption('landscape')
 await page.locator('#timerWidget-rank').uncheck()
 await page.locator('[data-save-section=timerWidget]').click()
 await page.evaluate(()=>document.querySelector('#box').close())
 assert.deepEqual(await state(),[true,false,true])
 assert.ok(await page.evaluate(()=>layouts.widget.order.indexOf('quote')<layouts.widget.order.indexOf('exams')))
 await screen(1100,820,'landscape')
 assert.deepEqual(await state(),[false,true,false])
 await screen(466,678,'foldPortrait')
 assert.deepEqual(await state(),[true,true,true])
 await screen(678,466,'foldLandscape')
 assert.deepEqual(await state(),[false,true,false])
 await screen(951,669,'openLandscape')
 assert.deepEqual(await state(),[true,true,false])
 await screen(669,951,'openPortrait')
 assert.deepEqual(await state(),[true,false,true])
 await screen(469,669,'openPortrait')
 assert.deepEqual(await state(),[true,false,true])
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
