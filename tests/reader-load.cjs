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
 'const inkWrites=new Map(),esc=s=>String(s).replaceAll("<","&lt;"),closeIcon=()=>"",owner="fixture"',
 section('function readerLoader(', 'function releaseReader('),
 section('async function driveList(', 'const headName='),
 section('async function api(path,', '\n}')+'\n}',
 section('async function readBlob(', '// Serialize each page'),
 section('async function fileStore(', 'async function uploadPending('),
 'return {readerLoader,readerWait,readBlob,fileStore}'
].join('\n'))
const flush=()=>new Promise(resolve=>setImmediate(resolve))
function metadata(n,side=0){
 return {id:(side?'aaaaaaaa':'bbbbbbbb')+'-0000-0000-0000-000000000000',n,size:n,
  name:side?'key.html':'paper.pdf',type:side?'text/html':'application/pdf'}
}
function fixture(n=1,key=0){
 const book={id:'id',local:true,n:'<study>',pair:!!key,cloudFiles:[metadata(n)]}
 if(key)book.cloudFiles.push(metadata(key,1))
 const D={m:[book]},requests=[],writes=[],reopened=[],timers=new Set()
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
   const query=new URLSearchParams(route.split('?')[1]).get('q')
   const id=query.match(/name='([^']+)'/)[1]
   return {json:async()=>({files:[{id}]})}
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
 return {D,requests,cache,writes,book,load,open,backup,tick,timers,box,status,skip,retry,reopened,...api}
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
test('skip solution only returns the local paper, never caching or backing up half a pair',async()=>{
 const a=fixture(1,2),paper=new File(['P'],'paper.pdf')
 a.cache.read=async()=>[paper]
 const pending=a.open()
 await flush()
 assert.equal(a.requests.length,2)
 assert.equal(a.skip.hidden,false)
 a.skip.onclick()
 assert.deepEqual(await pending,[paper])
 assert(a.skip.hidden&&!a.skip.onclick)
 assert(a.requests.every(r=>r.signal.aborted))
 const backup=assert.rejects(a.backup(),/unavailable/)
 await flush()
 assert.equal(a.requests.length,3)
 a.requests[2].fail(Error('unavailable'))
 await backup
 assert.deepEqual(a.writes,[])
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
