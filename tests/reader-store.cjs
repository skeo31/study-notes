'use strict'
// Exercise the actual book store with a deterministic clock and in-memory IDB events.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const source=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
const start=source.indexOf('let db,view=[],bookIndex'),end=source.indexOf('const fileInput=',start)
assert(start>0&&end>start)
const build=Function('indexedDB','Date','setTimeout','clearTimeout','File',
 source.slice(start,end)+'\nreturn {deviceStore,current:()=>db}')
const flush=()=>new Promise(resolve=>setImmediate(resolve))
function store(FileClass=File){
 let now=0
 const timers=new Set(),requests=[],transactions=[]
 const schedule=(fn,delay)=>{const t={at:now+delay,fn};timers.add(t);return t}
 async function tick(delta){
  now+=delta
  for(const t of timers)if(t.at<=now){timers.delete(t);t.fn()}
  await flush()
 }
 const indexedDB={open(name,version){
  assert.equal(name,'notes2028')
  assert.equal(version,1)
  const request={}
  requests.push(request)
  return request
 }}
 async function connect(request=requests.at(-1),stale=false){
  const conn={closed:false,close(){this.closed=true},transaction(name,mode){
   assert.equal(name,'books')
   if(stale||this.closed)throw new DOMException('stale','InvalidStateError')
   const req={}
   const tx={req,mode,aborted:false,
    objectStore(){return {
     get(key){assert.equal(mode,'readonly');tx.key=key;return req},
     put(value,key){assert.equal(mode,'readwrite');Object.assign(tx,{value,key});return req},
     delete(key){assert.equal(mode,'readwrite');Object.assign(tx,{value:null,key});return req}
    }},
    abort(){this.aborted=true;this.onabort()},
    complete(value){if(arguments.length)req.result=value;this.oncomplete()}
   }
   transactions.push(tx)
   return tx
  }}
  request.result=conn
  request.onsuccess()
  await flush()
  return conn
 }
 return {...build(indexedDB,{now:()=>now},schedule,t=>timers.delete(t),FileClass),
  requests,transactions,timers,tick,connect}
}
test('stalled shared open is bounded and late success cannot replace the new connection',async()=>{
 const a=store()
 const p=assert.rejects(a.deviceStore('paper'),{name:'TimeoutError'})
 const q=assert.rejects(a.deviceStore('notes'),{name:'TimeoutError'})
 assert.equal(a.requests.length,1)
 await a.tick(12000)
 await Promise.all([p,q])
 const next=a.deviceStore('new')
 const active=await a.connect()
 const late=await a.connect(a.requests[0])
 assert(late.closed)
 assert.equal(a.current(),active)
 assert.equal(a.transactions.length,1)
 a.transactions[0].complete('ok')
 assert.equal(await next,'ok')
 assert.equal(a.timers.size,0)
})
test('blocked opens fail before work begins and close if unblocked later',async()=>{
 const a=store()
 const first=assert.rejects(a.deviceStore('paper','fixture'),/다른 탭/)
 a.requests[0].onblocked()
 await first
 assert((await a.connect()).closed)
 assert.equal(a.transactions.length,0)
 assert.equal(a.timers.size,0)
})
test('the 12-second limit includes opening and aborts only the stalled read',async()=>{
 const a=store()
 const read=assert.rejects(a.deviceStore('read'),{name:'TimeoutError'})
 await a.tick(4000)
 const conn=await a.connect()
 const write=a.deviceStore('write','fixture')
 const [reading,writing]=a.transactions
 await a.tick(7999)
 assert(!reading.aborted)
 await a.tick(1)
 await read
 assert(reading.aborted&&conn.closed)
 assert(!writing.aborted)
 await a.tick(90000)
 writing.complete()
 assert.equal(await write,'write')
 const next=a.deviceStore('fresh')
 const current=await a.connect()
 reading.complete('late')
 a.transactions[2].complete('success')
 assert.equal(await next,'success')
 assert.equal(a.current(),current)
 assert.equal(a.timers.size,0)
})
test('request getters and file conversion errors reject instead of leaving pending reads',async()=>{
 class BadFile{constructor(){throw Error('decode failed')}}
 const a=store(BadFile)
 const read=assert.rejects(a.deviceStore('pair'),/decode failed/)
 await a.connect()
 a.transactions[0].complete([{fileBytes:new ArrayBuffer(4),name:'test.htm'}])
 await read
 const other=assert.rejects(a.deviceStore('broken'),/result failed/)
 Object.defineProperty(a.transactions[1].req,'result',{get(){throw Error('result failed')}})
 a.transactions[1].complete()
 await other
 assert.equal(a.timers.size,0)
})
test('a stale transaction start is retried once, a committed file write is never replayed',async()=>{
 const a=store(),pair=[new File(['<p>test</p>'],'test.htm')]
 const write=a.deviceStore('paper',pair)
 await a.connect(undefined,true)
 assert.equal(a.requests.length,2)
 await a.connect()
 assert.equal(a.transactions.length,1)
 Object.defineProperty(a.transactions[0].req,'result',{get(){throw new DOMException('late','UnknownError')}})
 a.transactions[0].complete()
 assert.equal(await write,'paper')
 assert.equal(a.transactions.length,1)
 const remove=a.deviceStore('paper',null)
 a.transactions[1].complete()
 assert.equal(await remove,undefined)
 assert.equal(a.timers.size,0)
})
test('a failed Blob clone still falls back to raw bytes after abort and restores the file',async()=>{
 const a=store(),pair=[new File(['<p>test</p>'],'test.htm',{type:'text/html'})]
 const write=a.deviceStore('paper',pair)
 await a.connect()
 const first=a.transactions[0]
 first.error=new DOMException('unsupported','DataCloneError')
 first.abort()
 await flush()
 const fallback=a.transactions[1]
 assert(fallback.value[0].fileBytes instanceof ArrayBuffer)
 fallback.complete()
 await write
 const read=a.deviceStore('paper')
 a.transactions[2].complete(fallback.value)
 const [file]=await read
 assert.equal(file.name,'test.htm')
 assert.equal(file.type,'text/html')
 assert.equal(await file.text(),'<p>test</p>')
 assert.equal(a.timers.size,0)
})
