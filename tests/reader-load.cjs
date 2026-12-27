'use strict'
// Exercise the actual reader pipeline with synthetic files, a deterministic clock,
// a fake IndexedDB adapter and manually completed Drive responses. No network.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function section(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const build=Function('D','deviceStore','googleFetch','setTimeout','clearTimeout',[
 'const inkWrites=new Map(),esc=s=>String(s).replaceAll("<","&lt;"),closeIcon=()=>"";let owner="fixture"',
 section('function bookNameColor(', 'function bookSubjectLine('),
 section('function readerLoader(', 'function releaseReader('),
 section('async function driveList(', 'const headName='),
 section('async function api(path,', '\n}')+'\n}',
 section('async function readBlob(', '// Serialize each page'),
 section('async function fileStore(', 'async function uploadPending('),
 'return {readerLoader,readerWait,readBlob,fileStore,changeOwner:()=>owner="other"}'
].join('\n'))
const flush=()=>new Promise(resolve=>setImmediate(resolve))
function metadata(n,side=0){
 return {id:(side?'aaaaaaaa':'bbbbbbbb')+'-0000-0000-0000-000000000000',n,size:n,
  name:side?'key.html':'paper.pdf',type:side?'text/html':'application/pdf'}
}
function fixture(n=1,key=0){
 const book={id:'id',local:true,n:'<study>',pair:!!key,cloudFiles:[metadata(n)]}
 if(key)book.cloudFiles.push(metadata(key,1))
 const D={m:[book]},requests=[],lists=[],writes=[],reopened=[],timers=new Set()
 let now=0
 const schedule=(fn,delay)=>{const t={fn,at:now+delay};timers.add(t);return t}
 async function tick(ms){
  now+=ms
  for(const t of timers)if(t.at<=now){timers.delete(t);t.fn()}
  await flush()
 }
 const cache={read:async()=>undefined,write:async()=>true}
 function store(id,files){
  assert.equal(id,book.id)
  if(files===undefined)return cache.read()
  writes.push(files)
  return cache.write(files)
 }
 async function googleFetch(route,{signal}){
  if(route.startsWith('drive/v3/files?')){
   const params=new URLSearchParams(route.split('?')[1]),query=params.get('q')
   const names=Array.from(query.matchAll(/name='([^']+)'/g),m=>m[1])
   lists.push({names,params,signal,route})
   return {json:async()=>cache.list?cache.list(names,params):{files:names.map(name=>({id:name,name})).reverse()}}
  }
  const path=route.match(/^drive\/v3\/files\/([^?]+)\?alt=media$/)[1]
  const job=Promise.withResolvers()
  const abort=()=>job.reject(signal.reason)
  if(signal?.aborted)abort()
  else signal?.addEventListener('abort',abort,{once:true})
  requests.push({path,signal,fail:job.reject,respond:job.resolve,send:(s,status=200)=>job.resolve({status,blob:async()=>new Blob([s])})})
  try{return await job.promise}finally{signal?.removeEventListener('abort',abort)}
 }
 const api=build(D,store,googleFetch,schedule,t=>timers.delete(t))
 const status={},skip={hidden:true},retry={}
 const box={open:true,close(){this.open=false},querySelector(s){
  if(s.includes('skipAnswer'))return skip
  if(s.includes('retryBook'))return retry
  if(s.includes('status'))return status
  assert.fail(s)
 }}
 const load=api.readerLoader(box,book,()=>box.open,i=>reopened.push(i))
 const open=()=>api.fileStore(book.id,undefined,book,true,load)
 const backup=()=>api.fileStore(book.id,undefined,book)
 return {D,requests,lists,cache,writes,book,load,open,backup,tick,timers,box,status,skip,retry,reopened,...api}
}
test('reader fetches up to three parts, advances the idle deadline, and assembles bytes in file order',async()=>{
 const a=fixture(5)
 const pending=a.open()
 await flush()
 assert.equal(a.requests.length,3)
 assert.match(a.status.textContent,/0%/)
 await a.tick(29000)
 a.requests[2].send('C')
 await flush()
 assert.equal(a.requests.length,4)
 assert.match(a.status.textContent,/20%/)
 await a.tick(29000)
 assert(!a.requests[0].signal.aborted)
 a.requests[0].send('A')
 await flush()
 assert.deepEqual(a.requests.map(r=>r.path),[0,1,2,3,4].map(i=>a.book.cloudFiles[0].id+'.'+i))
 for(const i of [4,3,1])a.requests[i].send('ABCDE'[i])
 const pair=await pending
 assert.equal(await pair[0].text(),'ABCDE')
 assert.equal(pair[0].name,'paper.pdf')
 assert.deepEqual(a.writes,[pair])
 assert.equal(a.timers.size,0)
})
test('closing cancels outstanding requests and stale errors and retries cannot replace the next book',async()=>{
 const a=fixture(6)
 const pending=assert.rejects(a.open(),{name:'AbortError'})
 await flush()
 a.box.close()
 a.load.cancel()
 a.box.innerHTML='next'
 await pending
 assert(a.requests.every(r=>r.signal.aborted))
 assert.equal(a.requests.length,3)
 a.load.fail(Error())
 a.load.retry()
 assert.equal(a.box.innerHTML,'next')
 assert.deepEqual(a.reopened,[])
 assert.deepEqual(a.writes,[])
 assert.equal(a.timers.size,0)
})
test('stalled downloads time out and retry resolves the current index from the original ID',async()=>{
 const a=fixture(4)
 const pending=assert.rejects(a.open(),e=>{
  assert.equal(e.name,'TimeoutError')
  a.load.fail(e)
  return true
 })
 await flush()
 await a.tick(30000)
 await pending
 assert.match(a.box.innerHTML,/Drive/)
 assert.match(a.box.innerHTML,/다시 시도/)
 assert(!a.box.innerHTML.includes('<study>'))
 assert(a.requests.every(r=>r.signal.aborted))
 a.D.m.unshift({id:'other',local:true})
 a.retry.onclick()
 assert.deepEqual(a.reopened,[1])
 a.D.m.pop()
 a.retry.onclick()
 assert(!a.box.open)
 assert.equal(a.writes.length,0)
})
// Run the real question route, reader and Drive adapter. Model the desk
// separately so a full redraw (which would drop ink/selection) is detectable.
function questions(a,openDoc=async file=>({name:file.name})){
 const draws=[],updates=[]
 const start=Function('api','prev','openDoc','draws','updates',[
  'const {D,readerLoader,fileStore,readerWait}=api,$=()=>prev,view=[],releaseReader=()=>{},isBookHTML=f=>f?.name.endsWith(".html")',
  'let bookState,bookIndex;const qList=()=>[{id:"one"},{id:"two"}],questionAtPage=()=>0',
  'function showQuestion(){const b=bookState;draws.push(b);if(b.keyPending)b.keyChanged=()=>updates.push([b.i,b.docs[1]?.name,b.keyUnavailable,b.htmlAnswer])}',
  section('async function questionBook(', 'function qHead()'),
  'return ()=>questionBook(0)'
 ].join('\n'))(a,a.box,openDoc,draws,updates)
 a.book.cloudFiles[1].name='key.pdf'
 a.book.cloudFiles[1].type='application/pdf'
 const pending=start()
 return {draws,updates,pending}
}
test('opening the paper early keeps the key in flight and updates only the current question',async()=>{
 for(const local of [false,true]){
  const a=fixture(1,2),paper=new File(['P'],'paper.pdf')
  if(local)a.cache.read=async()=>[paper]
  const {draws,updates,pending}=questions(a)
  await flush()
  assert.equal(a.skip.hidden,false)
  a.skip.onclick()
  assert(a.skip.hidden&&!a.skip.onclick)
  if(!local){
   assert.equal(draws.length,0)
   a.requests[0].send('P')
   await flush()
  }
  assert.equal(draws.length,1)
  assert(draws[0].keyPending)
  draws[0].i=1
  assert.equal(a.writes.length,0)
  const parts=a.requests.filter(r=>r.path.startsWith(a.book.cloudFiles[1].id))
  assert(parts.every(r=>!r.signal.aborted))
  parts[0].send('K')
  await flush()
  const last=a.requests.at(-1)
  assert(!last.signal.aborted)
  last.send('2')
  await pending
  assert.deepEqual(updates,[[1,'key.pdf',undefined,undefined]])
  assert.equal(draws.length,1)
  assert.equal(draws[0].keyPending,false)
  assert.equal(a.writes.length,1)
  assert.deepEqual(await Promise.all(a.writes[0].map(f=>f.text())),['P','K2'])
 }
})
test('a late solution failure leaves the paper open, backup never accepts an incomplete pair',async()=>{
 const a=fixture(1,1)
 a.cache.read=async()=>[new File(['P'],'paper.pdf')]
 const {draws,updates,pending}=questions(a)
 await flush()
 a.skip.onclick()
 a.requests[0].fail(Error('unavailable'))
 await pending
 assert.equal(draws.length,1)
 assert.deepEqual(updates,[[0,undefined,true,undefined]])
 assert.equal(draws[0].docs[0].name,'paper.pdf')
 const backup=assert.rejects(a.backup(),/unavailable/)
 await flush()
 a.requests[1].fail(Error('unavailable'))
 await backup
 assert.deepEqual(a.writes,[])
})
test('a late solution decoder after close is destroyed without refreshing the next book',async()=>{
 const a=fixture(1,1),late=Promise.withResolvers()
 const {draws,updates,pending}=questions(a,async f=>f.name==='paper.pdf'?{}:late.promise)
 await flush()
 a.skip.onclick()
 a.requests[0].send('P')
 a.requests[1].send('K')
 await flush()
 assert.equal(draws.length,1)
 a.box.close()
 let destroyed=0
 late.resolve({destroy(){destroyed++}})
 await pending
 assert.equal(destroyed,1)
 assert.deepEqual(updates,[])
})
test('waiting for both sides displays the question only once with the solution attached',async()=>{
 const a=fixture(1,1)
 const {draws,updates,pending}=questions(a)
 await flush()
 a.requests[0].send('P')
 await flush()
 assert.equal(draws.length,0)
 a.requests[1].send('K')
 await pending
 assert.equal(draws.length,1)
 assert.equal(draws[0].docs[1].name,'key.pdf')
 assert.deepEqual(updates,[])
})
test('missing or corrupt required parts are rejected and sibling requests are cancelled',async()=>{
 const a=fixture(4)
 const pending=assert.rejects(a.open(),/크기/)
 await flush()
 a.requests[1].send('oversized')
 await pending
 assert(a.requests.every(r=>r.signal.aborted))
 assert.equal(a.writes.length,0)
 const b=fixture(2)
 const short=assert.rejects(b.readBlob(b.book.cloudFiles[0]),/크기/)
 await flush()
 b.requests[0].send('A')
 await flush()
 b.requests[1].send('')
 await short
})
test('a local read failure permits Drive viewing without overwriting unreadable data, backup fails closed',async()=>{
 const a=fixture()
 a.cache.read=async()=>{throw Error('read failure')}
 const pending=a.open()
 await flush()
 a.requests[0].send('P')
 const [file]=await pending
 assert.equal(await file.text(),'P')
 assert(a.load.cacheIssue)
 assert.deepEqual(a.writes,[])
 await assert.rejects(a.backup(),/read failure/)
 a.book.cloudFiles=[]
 await assert.rejects(a.open(),/read failure/)
 assert.equal(a.requests.length,1)
})
test('a failed cache write is visible to the reader and fatal for strict callers',async()=>{
 const a=fixture()
 a.cache.write=async()=>{throw Error('quota')}
 const pending=a.open()
 await flush()
 a.requests[0].send('P')
 assert.equal(await (await pending)[0].text(),'P')
 assert(a.load.cacheIssue)
 const backup=assert.rejects(a.backup(),/quota/)
 await flush()
 a.requests[1].send('P')
 await backup
 assert.equal(a.writes.length,2)
})
test('a slow cache write does not hold the reader open, abort or replay the write',async()=>{
 const a=fixture(1,1),job=Promise.withResolvers()
 a.cache.write=()=>job.promise
 const pending=a.open()
 await flush()
 a.requests[0].send('P')
 await flush()
 a.requests[1].send('K')
 await flush()
 await a.tick(12000)
 const pair=await pending
 assert.deepEqual(await Promise.all(pair.map(file=>file.text())),['P','K'])
 assert(a.load.cacheIssue)
 job.resolve()
 await flush()
 assert.deepEqual(a.writes,[pair])
 assert.equal(a.timers.size,0)
})
test('late decoder results are disposed once, successful results remain usable',async()=>{
 const a=fixture(),job=Promise.withResolvers()
 let disposed=0
 const doc={destroy(){disposed++}}
 const failed=assert.rejects(a.readerWait(job.promise),{name:'TimeoutError'})
 await a.tick(30000)
 await failed
 job.resolve(doc)
 await flush()
 assert.equal(disposed,1)
 assert.equal(await a.readerWait(Promise.resolve(doc)),doc)
 await a.tick(31000)
 assert.equal(disposed,1)
 assert.equal(a.timers.size,0)
})
test('idle deadline releases the reader even when a response body ignores abort',async()=>{
 const a=fixture(),body=Promise.withResolvers()
 let reading=false,outcome='pending'
 const pending=a.open().then(()=>outcome='opened',error=>outcome=error.name)
 await flush()
 const request=a.requests[0]
 request.respond({status:200,blob(){reading=true;return body.promise}})
 await flush()
 assert(reading)
 await a.tick(30000)
 assert(request.signal.aborted)
 assert.equal(outcome,'TimeoutError')
 await pending
 const message=a.status.textContent
 body.resolve(new Blob(['P']))
 await flush()
 assert.equal(a.status.textContent,message)
 assert.deepEqual(a.writes,[])
 assert.equal(a.timers.size,0)
})
// Model one byte per chunk and release each wave in reverse order.
async function finishParts(a,count,limit){
 let sent=0
 while(sent<count){
  await flush()
  const wave=a.requests.slice(sent)
  assert(wave.length>0&&wave.length<=limit)
  for(const r of wave.reverse())r.send(String.fromCharCode(32+(+r.path.split('.').at(-1)%90)))
  sent+=wave.length
 }
}
test('100 chunks use five reader list calls, strict backup still uses 100',async()=>{
 const a=fixture(100),pending=a.open()
 await finishParts(a,100,3)
 const [file]=await pending
 assert.equal(await file.text(),Array.from({length:100},(_,i)=>String.fromCharCode(32+i%90)).join(''))
 assert.equal(a.lists.length,5)
 for(const {params,names,route} of a.lists){
  assert.equal(params.get('spaces'),'appDataFolder')
  assert.equal(params.get('orderBy'),'createdTime desc')
  assert.equal(params.get('q'),"trashed=false and ("+names.map(n=>"name='"+n+"'").join(' or ')+")")
  assert.equal(names.length,20)
  assert(route.length<1800)
 }
 const b=fixture(100),backup=b.backup()
 await finishParts(b,100,1)
 assert.equal(await (await backup)[0].text(),await file.text())
 assert.equal(b.lists.length,100)
 assert(b.lists.every(({names})=>names.length===1))
})
test('multiple pages keep the newest duplicate, missing names get a single lookup',async()=>{
 const a=fixture(8)
 a.cache.list=(names,params)=>{
  const files=names.map(name=>({id:name,name}))
  if(names.length===1)return {files}
  if(!params.has('pageToken'))return {files:files.slice(0,2),nextPageToken:'page2'}
  return {files:[{name:names[0],id:'old'},...files.slice(3)]}
 }
 const pending=a.open()
 await finishParts(a,8,3)
 await pending
 assert.equal(a.lists.length,3)
 assert.deepEqual(a.lists[2].names,[a.book.cloudFiles[0].id+'.2'])
 assert(a.requests.every(r=>r.path!=='old'))
})
test('an incomplete batch is discarded and a genuinely missing part fails without caching',async()=>{
 const a=fixture(8)
 a.cache.list=names=>names.length>1?{incompleteSearch:true,files:[{name:names[0],id:'stale'}]}:
  {files:names[0].endsWith('.1')?[]:[{name:names[0],id:names[0]}]}
 await assert.rejects(a.open(),/다운로드 대기/)
 assert.equal(a.lists.length,4)
 assert(a.requests.every(r=>r.path!=='stale'&&r.signal.aborted))
 assert.deepEqual(a.writes,[])
})
test('cancel or account change during metadata lookup prevents media reads and caching',async()=>{
 for(const cancel of [true,false]){
  const a=fixture(20),job=Promise.withResolvers()
  a.cache.list=()=>job.promise
  const pending=assert.rejects(a.open(),cancel?{name:'AbortError'}:/Drive 재연결 필요/)
  await flush()
  assert.equal(a.lists.length,1)
  if(cancel)a.load.cancel()
  else a.changeOwner()
  job.resolve({files:[],nextPageToken:'late'})
  await pending
  await flush()
  assert.equal(a.lists.length,1)
  assert.deepEqual(a.requests,[])
  assert.deepEqual(a.writes,[])
 }
})
test('a stale grouped media ID is looked up again once, honoring the reader parallel limit',async()=>{
 const a=fixture(8),controller=new AbortController()
 const job=a.readBlob(a.book.cloudFiles[0],{signal:controller.signal,progress(){},parallel:2})
 await flush()
 assert.equal(a.requests.length,2)
 a.requests.shift().fail(Error('Drive 원본 누락'))
 await finishParts(a,8,2)
 assert.equal(await (await job).text(),' !"#$%&\'')
 assert.equal(a.lists.length,2)
 assert.deepEqual(a.lists[1].names,[a.book.cloudFiles[0].id+'.0'])
})
test('a changed owner during a media request prevents assembling bytes across accounts',async()=>{
 const a=fixture(8),pending=assert.rejects(a.open(),/Drive 재연결 필요/)
 await flush()
 a.changeOwner()
 a.requests[0].send('A')
 await pending
 assert(a.requests.every(r=>r.signal.aborted))
 assert.deepEqual(a.writes,[])
})
test('both downloads start together, either may render before its partner and the cache write',async()=>{
 for(const first of [0,1]){
  const a=fixture(1,1),rendered=[],write=Promise.withResolvers()
  a.cache.write=()=>write.promise
  a.load.available=(file,i,n)=>rendered.push([file.name,i,n])
  const pending=a.open()
  await flush()
  assert.deepEqual(a.requests.map(r=>r.path),a.book.cloudFiles.map(m=>m.id+'.0'))
  const names=['paper.pdf','key.html']
  a.requests[first].send('PK'[first])
  await flush()
  assert.deepEqual(rendered,[[names[first],first,2]])
  assert.equal(a.writes.length,0)
  a.requests[1-first].send('PK'[1-first])
  await flush()
  assert.equal(rendered.length,2)
  assert.equal(a.writes.length,1)
  write.resolve()
  const pair=await pending
  assert.deepEqual(await Promise.all(pair.map(f=>f.text())),['P','K'])
  assert.equal(a.timers.size,0)
 }
})
test('one pair shares three slots and cancels all media on close or a failed paper',async()=>{
 for(const closing of [true,false]){
  const a=fixture(8,8),pending=assert.rejects(a.open(),closing?{name:'AbortError'}:/offline/)
  await flush()
  assert.equal(a.requests.length,3)
  assert.equal(a.requests.filter(r=>r.path.startsWith(a.book.cloudFiles[1].id)).length,1)
  if(closing){a.box.close();a.load.cancel()}
  else a.requests[0].fail(Error('offline'))
  await pending
  await flush()
  assert(a.requests.every(r=>r.signal.aborted))
  assert.equal(a.writes.length,0)
  assert.equal(a.timers.size,0)
 }
})
test('a failed solution keeps the paper usable without storing a partial pair',async()=>{
 const a=fixture(1,1),rendered=[]
 a.load.available=(_,i)=>rendered.push(i)
 const pending=a.open()
 await flush()
 a.requests[1].fail(Error('offline'))
 a.requests[0].send('P')
 const pair=await pending
 assert.equal(pair.length,1)
 assert.equal(await pair[0].text(),'P')
 assert.deepEqual(rendered,[0])
 assert.equal(a.writes.length,0)
})
