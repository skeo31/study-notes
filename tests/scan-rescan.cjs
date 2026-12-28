// Run from the repository root with Playwright and Chromium installed:
// node tests/scan-rescan.cjs [path/to/index.html]
// Set CHROMIUM to use a system browser. No live accounts or network requests.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const html=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
 const errors=[],files=[]
 let sequence=0
 // Keep Drive's multipart requests, file graph and upload code in the test.
 // Only the HTTP endpoints are replaced. All fixture contents are UTF-8.
 async function device(){
  const page=await browser.newPage({viewport:{width:820,height:1100}})
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
  page.on('console',m=>{if(m.type()==='log')console.log(m.text())})
  await page.route('**/*',async r=>{
   const req=r.request(),url=new URL(req.url()),headers={'Access-Control-Allow-Origin':'*'}
   if(req.isNavigationRequest())return r.fulfill({contentType:'text/html',body:html})
   if(url.host!=='www.googleapis.com')return r.abort()
   const reply=json=>r.fulfill({headers,json})
   if(url.pathname.endsWith('/generateIds'))return reply({ids:['chunk'+ ++sequence]})
   if(url.pathname.startsWith('/upload/')){
    const boundary=req.headers()['content-type'].split('boundary=')[1]
    const pieces=req.postDataBuffer().toString().split('--'+boundary)
    const data=part=>part.slice(part.indexOf('\r\n\r\n')+4,-2)
    const meta=JSON.parse(data(pieces[1]))
    meta.id||='snapshot'+ ++sequence
    files.unshift({meta,body:data(pieces[2])})
    return reply({id:meta.id})
   }
   if(url.pathname==='/drive/v3/files'){
    const name=url.searchParams.get('q').split("'")[1]
    return reply({files:files.map(x=>x.meta).filter(x=>x.name===name)})
   }
   const hit=files.find(x=>x.meta.id===url.pathname.split('/').pop())
   if(hit)return r.fulfill({headers,body:hit.body})
   errors.push(url.pathname);return r.abort()
  })
  await page.goto('https://notes.test/#files')
  await page.waitForFunction(()=>typeof booted!=='undefined'&&booted)
  return page
 }
 async function roundTrip(page){
  await page.evaluate(async()=>{
   owner='mock';localStorage.setItem(ownerKey,owner);localStorage.setItem(clientKey,clientId);active=true;token='mock';expires=Date.now()+3600000
   try{
    await sync()
    if(!version||changed||!lastOk||!same(baseDoc,D))throw Error($('#cloud').textContent)
   }finally{active=false;clearTimeout(delay)}
  })
 }
 try{
  const page=await device()
  await page.evaluate(async()=>{
   window.check=(ok,msg)=>{if(!ok)throw Error(msg);console.log('PASS',msg)}
   window.part=(n,unit,number,p=n)=>({n:String(n),unit,number,rects:[[p,.1,.2,.7,.55]]})
   window.legacy=n=>({id:'legacy-'+n,n:String(n),q:part(n).rects,qSource:'manual',a:[],memo:'memo'+n,f:[true,false,n===1]})
   const m={id:'book',n:'교재',u:'',src:'기타',s:0,j:0,local:true,pair:true,qs:[legacy(1),legacy(2)]}
   const doc=(name,labels)=>new File([labels.map(n=>n+'. 다음을 읽고 답하시오.\n보기 내용입니다.\n').join('\n')],name,{type:'text/plain'})
   await deviceStore(m.id,[doc('paper.txt',[1,2,1,2]),doc('answers.txt',[1,2,1])])
   D.m=[m];D.w=[{j:0,n:m.n,q:'1',k:0,due:day,r:8,question:m.qs[0].id,book:m.id}]
   bookState={id:m.id,i:0,docs:[]}
   check(save(),'fixture saved')
  })
  await roundTrip(page)
  const other=await device()
  await roundTrip(other)
  await other.evaluate(()=>{D.m[0].qs[1].memo='other device';save()})
  await page.evaluate(async()=>{
   const m=D.m[0],before=copy(D),review=copy(D.w)
   const q=[part(1,1,1),part(2,1,2),part(3,2,1)],a=[part(1,1,1,11),part(2,2,1,13)]
   const rescan=(paper=q,key=a)=>{
    const rows=combineScan(m,paper,key,false,[])
    savePairs(m,rows,rows[0].id)
   }
   const strokes=[{color:'#123456',weight:.005,pts:[[180,330],[300,450]]}]
   const ink=writeInk(m,'book-0-1',strokes)
   rescan()
   console.log('2 + rescan(3,2) =>',m.qs.length,JSON.stringify(m.qs.map(x=>[x.id,x.unit,x.number])))
   check(m.qs.length===3,'only one new question')
   await ink
   check(m===bookM()&&same(await fileStore('book-0-1'),strokes),'pending ink write survives rescan')
   check(before.m[0].qs.every((x,i)=>['id','n','q','qSource','memo','f'].every(k=>same(x[k],m.qs[i][k])))&&same(review,D.w),'IDs, manual crops, notes, flags and reviews preserved')
   check(same(m.qs.map(x=>[x.unit,x.number,x.a[0]?.[0]||0]),[[1,1,11],[1,2,0],[2,1,13]]),'repeated numbers and missing middle answer')
   const stable=copy(m.qs)
   rescan();rescan(q,[]);rescan([q[2]],[a[1]])
   check(same(stable,m.qs),'repeated scans, question-only and partial scans are idempotent')
   check(retentionCovers(before,D),'Drive retention guard still covers the original questions')
   const later={...legacy(1),q:part(3).rects}
   const scan=(qs,paper,key=[])=>combineScan({id:'test',qs},paper,key,false,[])
   check(scan([later],q,a)[2].id===later.id,'later unit wins by crop instead of first printed number')
   check(scan([legacy(2)],[q[0],part(2,1,3,3)],[part(2,1,2,12)])[1].id==='legacy-2','missing problem retained when only its answer is read')
   check(scan([legacy(2)],[q[0],part(2,1,3,3)]).every(x=>x.id!=='legacy-2'),'skipped number does not transfer a memo to the next question')
   const dup=scan([],q.concat(q[0]),a)
   check(!dup[0].q.length&&dup[0].a.length&&dup[2].q.length,'duplicate within one unit does not suppress other units')
   let blocked=false
   try{scan([legacy(1)],[part(1,1,1,20)])}catch{blocked=true}
   check(blocked,'conflicting annotated crop rejected')
   const full=Array.from({length:6},(_,i)=>part(i+1,1+Math.floor(i/2),1+i%2))
   const old=full.map((_,i)=>legacy(i+1))
   for(let mask=0;mask<64;mask++){
    const answers=full.filter((_,i)=>mask&(1<<i)).map((x,i)=>part(i+1,x.unit,x.number,10+Number(x.n)))
    const result=scan(old,full,answers)
    if(result.length!==6||!result.every((x,i)=>x.id===old[i].id&&
     (mask&(1<<i)?x.a[0]?.[0]===i+11:!x.a.length)))throw Error('answer mask '+mask)
   }
   console.log('PASS 64 answer subsets across three repeated units')
   const shifted=scan([legacy(4)],[q[0],part(2,2,1,3),part(3,2,2,4)])
   check(shifted[2].id==='legacy-4','crop identifies shifted legacy ordinal after a gap')
   const loose=scan([legacy(1),legacy(2)],q,[part(1,0,1,15)])
   const repeat=scan(loose,q,[part(1,0,1,15)])
   check(loose.length===4&&loose[0].id==='legacy-1'&&!loose[3].q.length&&questionLabel(loose[3])==='1'&&same(loose,repeat),'unlabeled answer remains separate and stable pending manual linking')
   const empty=[1,2].map(n=>({id:'blank'+n,n:String(n),q:[],a:[],f:[false,false,false],memo:''}))
   check(scan(empty,q,a).slice(0,2).every((x,i)=>x.id===empty[i].id),'empty exam placeholders reused')
   const multi={...legacy(1),qGroup:{count:1},q:[[8,0,0,1,1],...part(3).rects]}
   const grouped=q.map(v=>({...v,group:{count:1},rects:[[8,0,0,1,1],...v.rects]}))
   check(scan([multi],grouped)[2].id===multi.id,'shared passage does not select the wrong unit')
   const manual={...legacy(2),aSource:'manual',a:part(12).rects}
   check(same(scan([manual],q,a)[1].a,manual.a),'missing answer retains previously saved manual crop')
   let duplicate=false
   try{savePairs(m,[m.qs[0],m.qs[0]],m.qs[0].id)}catch{duplicate=true}
   check(duplicate&&same(stable,m.qs),'reused ID rejected before mutation')
   const realSave=save,original=m.qs
   let sameLabel=false
   try{savePairs(m,[{...m.qs[0],id:'other-id',n:'20'}],m.qs[0].id)}catch{sameLabel=true}
   check(sameLabel&&m.qs===original,'duplicate label with a different ID rejected')
   let overlap=false
   try{checkScanOverlap(combineScan({id:'shared'},q,[part(1,1,1)],true,[]))}catch{overlap=true}
   check(overlap,'overlapping question and solution in one file rejected')
   try{save=()=>false;rescan(q,[...a,part(3,1,2,12)])}catch{}finally{save=realSave}
   check(m.qs===original&&same(m.qs,stable),'failed save rolls back')
   materials()
  })
  await page.locator('.bookMore').click()
  await page.locator('#renameBook').click()
  await page.evaluate(()=>{
   const m=D.m[0],title=m.n,realSave=save,realAlert=alert,messages=[]
   try{
    alert=msg=>messages.push(msg)
    $('#bookTitleEdit').value='  ';$('#box form').requestSubmit()
    save=()=>false
    $('#bookTitleEdit').value='failed';$('#box form').requestSubmit()
    if(m.n!==title||!$('#box').open||messages.length!==2)throw Error('invalid rename')
   }finally{save=realSave;alert=realAlert}
  })
  console.log('PASS whitespace-only rename and failed rename preserve old title')
  const name='지구과학 <01> & "해설"'
  await page.locator('#bookTitleEdit').fill('  '+name+'  ')
  await page.locator('#box form .primary').click()
  assert.equal(await page.locator('.bookTitle').innerText(),name)
  await page.reload()
  await page.waitForFunction(()=>booted)
  assert.equal(await page.locator('.bookTitle').innerText(),name)
  console.log('PASS rename, trimming, escaping and reload')
  await roundTrip(page)
  await roundTrip(other)
  await roundTrip(page)
  const snapshot=async p=>p.evaluate(async()=>{
   // roundTrip pauses sync. Lazy file downloads require the same active mock session.
   active=true
   try{
    const m=D.m[0],pair=await fileStore(m.id),ink=await fileStore('book-0-1')
    return [m.n,m.qs.map(x=>x.id),m.qs[1].memo,D.w[0].question,ink[0].color,...pair.map(x=>x.name)]
   }finally{active=false;clearTimeout(delay)}
  })
  const expected=[name,['legacy-1','legacy-2','auto-book-3'],'other device','legacy-1','#123456','paper.txt','answers.txt']
  assert.deepEqual(await snapshot(other),expected)
  assert.deepEqual(await snapshot(page),expected)
  console.log('PASS two-device Drive sync, concurrent note, rename, review and ink download')
  const count=files.length
  await roundTrip(other)
  assert.equal(files.length,count)
  console.log('PASS no repeat uploads when unchanged')
  await page.evaluate(async()=>{
   const m=D.m[0],pair=await fileStore(m.id)
   const docs=await Promise.all(pair.map(f=>openDoc(f)))
   bookState={id:m.id,i:0,docs,search:'',filter:0}
   $('#reader').showModal()
   qOptions()
   await scanQuestions()
   const rows=bookState.pending
   if(rows?.length!==4||rows.filter(x=>!x.a.length).length!==1||rows[3].unit!==2||rows[3].number!==2)throw Error($('#qprogress').textContent)
  })
  console.log('PASS text file scan through openDoc and scanQuestions, 4 papers and 3 answers')
  await page.locator('#scanMissing').getByText('해설 추가').click()
  await page.waitForSelector('#editPage[data-ready]')
  await page.getByText('이 쪽 전체 연결',{exact:true}).click()
  await page.getByText('결과 저장하고 열기',{exact:true}).click()
  await page.waitForSelector('#piece0 canvas[data-ink]')
  await page.evaluate(async()=>{
   const m=D.m[0]
   if(m.qs.length!==4||m.qs[3].aSource!=='manual'||m.qs[3].a[0][3]!==1)throw Error('manual crop failed')
   const c=$('#piece0 canvas'),g=c.getContext('2d')
   if(g.getImageData(80,90,1,1).data[0]!==0x12)throw Error('ink missing from canvas')
   qOptions()
   await scanQuestions()
   if(bookState.pending[3].aSource!=='manual')throw Error('manual answer overwritten')
  })
  console.log('PASS manual answer crop, rescan and ink rendered on canvas')
  await page.evaluate(()=>{
   // Simulate an answer sheet with no detected reset and a different label.
   const m=D.m[0],b=bookState
   const paper=[{n:'5',unit:3,number:1,rects:[[1,.1,.2,.7,.55]]}]
   const answers=[{n:'9',rects:[[1,.1,.25,.7,.4]]}]
   window.repeatScan=()=>combineScan(m,paper,answers,false,[])
   b.pending=repeatScan()
   scanSummary()
  })
  await page.getByText('인식된 문제와 해설 직접 연결',{exact:true}).click()
  await page.locator('dialog:has(#matchPaper) button.primary').click()
  await page.getByText('결과 저장하고 열기',{exact:true}).click()
  await page.evaluate(()=>{
   const m=D.m[0],again=repeatScan()
   if(m.qs.length!==5||again.length!==1||again[0].id!==m.qs[4].id||again[0].aSource!=='manual'||again[0].a[0][2]!==.25)throw Error('manual link duplicated')
   savePairs(m,again,again[0].id)
   if(m.qs.length!==5)throw Error('duplicate after manual linking')
   $('#reader').close()
  })
  console.log('PASS manual linking of different labels and no orphan on re-analysis')
  await roundTrip(page)
  await roundTrip(other)
  assert.deepEqual(await other.evaluate(()=>D.m[0].qs.map(x=>x.aSource)),['auto','auto','auto','manual','manual'])
  console.log('PASS manual crop and link transferred to second device')
  await page.evaluate(async()=>{
   const m=D.m[0]
   m.qs.push({id:'legacy-6',n:'6',q:[],a:[],f:[true,false,false],memo:'saved'})
   save()
   await questionBook(0)
   qOptions()
   await scanQuestions()
   const realPrompt=prompt
   try{prompt=()=>'1-6';addScanNumber()}finally{prompt=realPrompt}
  })
  await page.waitForSelector('#editPage[data-ready]')
  await page.getByText('이 쪽 전체 연결',{exact:true}).click()
  await page.getByText('결과 저장하고 열기',{exact:true}).click()
  assert.deepEqual(await page.evaluate(()=>D.m[0].qs.filter(x=>x.number===6).map(x=>[x.id,x.memo,x.qSource])),[['legacy-6','saved','manual']])
  console.log('PASS manually adding a missed number reuses the existing ID and memo')
  await page.evaluate(async()=>{
   qOptions()
   await scanQuestions()
   const m=D.m[0],prior=m.qs,realAlert=alert
   let warning=''
   try{
    m.qs[0].memo='newer edit';save()
    alert=s=>{warning=s}
    acceptQ()
    if(!warning.includes('변경')||m.qs!==prior||m.qs[0].memo!=='newer edit')throw Error('stale preview')
   }finally{alert=realAlert}
  })
  console.log('PASS stale preview cannot overwrite a newer memo')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
