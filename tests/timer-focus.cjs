// Optional offline browser check. Run with Node 24 and Playwright Chromium.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {chromium}=require('playwright')
const html=readFileSync(process.argv[2]||join(__dirname,'../index.html'),'utf8')

async function check(browser,mode){
 const page=await browser.newPage({timezoneId:'Asia/Seoul',viewport:{width:320,height:568}})
 page.setDefaultTimeout(5000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.request().resourceType()==='document'
  ?r.fulfill({contentType:'text/html',body:html}):r.abort())
 await page.addInitScript(mode=>{
  for(const name of ['requestFullscreen','webkitRequestFullscreen','webkitRequestFullScreen']){
   Element.prototype[name]=mode==='unavailable'?undefined:()=>Promise.reject(new TypeError('Denied'))
  }
 },mode)
 const start=Date.parse('2026-12-27T23:58:30+09:00')
 const at=seconds=>page.clock.setFixedTime(new Date(start+seconds*1000))
 await at(0)
 await page.goto('https://study.example/')
 await page.waitForSelector('#quickStudy')
 await page.evaluate(()=>go('timer'))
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
 await open()
 await expectTime(0,'00:00:00','23:58')
 await close(true)
 await page.evaluate(()=>{
  D.auto=true
  D.queue=[[0,'국어',2],[6,'휴식',1],[1,'수학',10]]
  play(0)
 })
 await open()
 await expectTime(18,'00:00:18','23:58')
 await expectTime(102,'00:00:12','00:00')
 await expectTime(150,'00:00:30','00:01')
 await expectTime(222,'00:01:12','00:02')
 assert.deepEqual(await page.evaluate(()=>D.logs.map(x=>[x.d,x.j,x.t])),[
  ['2026-12-27',0,90],['2026-12-28',0,30],['2026-12-28',6,60]
 ])
 for(const [width,height] of [[320,568],[430,932],[568,320],[820,1180],[1366,768]]){
  await page.setViewportSize({width,height})
  const ok=await overlay.evaluate(el=>{
   const bounds=el.getBoundingClientRect()
   if(Math.abs(bounds.width-innerWidth)>1||Math.abs(bounds.height-innerHeight)>1)return false
   return ['focusNet','focusNow','timerFocusClose'].every(id=>{
    const node=document.getElementById(id),r=node.getBoundingClientRect()
    return r.width>0&&r.height>0&&r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
     node.scrollWidth<=node.clientWidth+1&&(id!=='timerFocusClose'||node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
   })
  })
  assert(ok,mode+' viewport '+width+'x'+height)
 }
 await close(false)
 await open()
 await expectTime(225,'00:01:15','00:02')
 await close(true)
 assert.deepEqual(errors,[])
 await page.close()
 console.log('PASS fullscreen '+mode+', close/reopen, midnight, automatic breaks, responsive layout')
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
 try{for(const mode of ['unavailable','blocked'])await check(browser,mode)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
