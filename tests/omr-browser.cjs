// Exercise actual form rendering, image decoding, preview, save and reload offline.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const html=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.CHROMIUM_PATH})
 try{
  const page=await browser.newPage({viewport:{width:820,height:1100}})
  page.setDefaultTimeout(15000)
  const errors=[],alerts=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',async d=>{if(d.type()==='beforeunload')return d.accept();alerts.push(d.message());await d.dismiss()})
  await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({body:html,contentType:'text/html'}):r.abort())
  // Every request is intercepted, including the first navigation after reload.
  await page.goto('https://notes.test/#omr')
  const ready=()=>page.waitForFunction(()=>typeof booted!=='undefined'&&booted)
  await ready()
  const setup=async (count,prior=false)=>{
   await page.evaluate(({count,prior})=>{
    if($('#box').open)$('#box').close()
    const j=({20:5,25:3,30:1,45:0})[count]
    D.sheet={id:uid(),page:1,book:'',n:'Synthetic',d:day,j,a:Array(count).fill(''),cuts:'',keys:'',src:'기타'}
    setPaper(D.sheet)
    if(prior)D.sheet.a[2]='4'
    sheet();validateData(D);if(!save())throw Error('setup not saved')
   },{count,prior})
   await page.evaluate(()=>photoStart())
  }
  async function scan(n,mode='clear',jpeg=false){
   return page.evaluate(async({n,mode,jpeg})=>{
    const current=D.sheet
    const key=Array.from({length:n},(_,i)=>n===30&&i>=21?String([0,7,10,101,230,402,555,890,999][i-21]):String(1+(i*3+2)%5))
    D.sheet={...current,a:Array(n).fill(''),short:{},standard:n===30}
    if(n===30)for(let i=21;i<30;i++)D.sheet.short[i]=true
    const oldPrint=window.print
    try{window.print=()=>{};printForm()}finally{window.print=oldPrint;D.sheet=current}
    const svg=$('#printout svg')
    svg.setAttribute('width','1000');svg.setAttribute('height','1400')
    const image=new Image()
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.outerHTML)
    await image.decode()
    const canvas=document.createElement('canvas'),ratio=jpeg?.78:1
    canvas.width=1100*ratio;canvas.height=1500*ratio
    const g=canvas.getContext('2d')
    g.fillStyle='white';g.fillRect(0,0,canvas.width,canvas.height)
    g.scale(ratio,ratio);g.translate(60,30);g.rotate(jpeg?.023:0)
    g.drawImage(image,0,0,1000,1400)
    function fill([x,y],r){g.fillStyle='#161616';g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill()}
    key.forEach((v,i)=>{
     if(mode==='blank'||mode==='review'&&i===2)return
     if(n===30&&i>=21){
      for(const [k,d] of [...v.padStart(3,'0')].entries())fill(digitPos(i,k,+d),10)
     }else{
      fill(coords(i,+v-1),15)
      if(mode==='review'&&i===4)fill(coords(i,+v%5),15)
     }
    })
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,jpeg?'image/jpeg':'image/png',.76))
    const transfer=new DataTransfer()
    transfer.items.add(new File([blob],jpeg?'form.jpg':'form.png',{type:blob.type}))
    const decode=window.createImageBitmap
    if(mode==='reopen'){
     // The shared dialog queues its close event. Deliver it during the next
     // scan, before the real bitmap resolves, regardless of decoder speed.
     const box=$('#box')
     const closed=new Promise(resolve=>box.addEventListener('close',resolve,{once:true}))
     box.close()
     photoStart()
     window.createImageBitmap=async(...args)=>{
      const bitmap=await decode(...args)
      await closed
      return bitmap
     }
    }
    const el=$('#box input[type=file]')
    el.files=transfer.files
    try{await photoLoad(el)}finally{window.createImageBitmap=decode}
    return {key,status:$('#statusScan').textContent,values:$('#ans0')?photoValues():[],preview:!!$('#ans0')}
   },{n,mode,jpeg})
  }
  await setup(20)
  const reopened=await scan(25,'reopen')
  assert.equal(reopened.preview,false)
  assert.match(reopened.status,/문항이 맞지/)
  assert(!await page.evaluate(()=>draft().a.some(Boolean)))
  const cleanup=await page.evaluate(async()=>{
   const box=$('#box'),loaded=!!photo
   const closed=new Promise(resolve=>box.addEventListener('close',resolve,{once:true}))
   box.close()
   await closed
   return {loaded,cleared:photo===null}
  })
  assert.deepEqual(cleanup,{loaded:true,cleared:true})
  console.log('PASS rapid reopen keeps the new scan and releases it on close')
  for(const n of [20,25,30,45])for(const jpeg of [false,true]){
   await setup(n)
   const {key,values,status}=await scan(n,'clear',jpeg)
   assert.deepEqual(values,key,status)
   await page.evaluate(()=>finishAuto(false))
   assert.deepEqual(alerts,[]);assert.deepEqual(errors,[]);await page.reload({waitUntil:'domcontentloaded'});await ready()
   assert.deepEqual(await page.evaluate(()=>draft().a),key)
   console.log('PASS save/reload',n,jpeg?'JPEG':'PNG')
  }
  await setup(25,true)
  const partial=await scan(25,'review',true)
  partial.key[2]='4';partial.key[4]=''
  assert.deepEqual(partial.values,partial.key)
  await page.evaluate(()=>finishAuto(false))
  assert.deepEqual(await page.evaluate(()=>draft().a),partial.key)
  console.log('PASS prior answer survives blank, double mark unresolved')
  for(const count of [20,25,30,45]){
   await setup(count)
   for(const printed of [20,25,30,45])if(count!==printed){
    const wrong=await scan(printed,'clear',printed<count)
    assert.equal(wrong.preview,false,printed+'-question print accepted as '+count)
    assert.match(wrong.status,/문항이 맞지/)
    assert(!await page.evaluate(()=>draft().a.some(Boolean)))
   }
  }
  console.log('PASS 12 mismatched form pairs')
  for(const change of ['keys','a','points','short']){
   await setup(20)
   await scan(20)
   const outcome=await page.evaluate(field=>{
    const e=draft()
    if(field==='a')e.a[7]='5'
    else if(field==='short')e.short[2]=true
    else e[field]='1 2'
    const before=JSON.stringify(e)
    finishAuto(false)
    return JSON.stringify(draft())===before
   },change)
   assert(outcome,change)
   assert.match(alerts.pop()||'',/변경/)
  }
  assert.deepEqual(alerts,[]);assert.deepEqual(errors,[])
  console.log('PASS stale preview blocked')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
