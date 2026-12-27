'use strict'
// Synthetic Blob ranges and a PDF.js loading task. Never access real PDFs or the network.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const source=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function section(a,b){
 const start=source.indexOf(a),end=source.indexOf(b,start)
 assert(start>=0&&end>start,a)
 return source.slice(start,end)
}
const build=Function('setTimeout','clearTimeout',[
 section('function readerWait(', 'function releaseReader('),
 section('async function startPDF(', 'async function openDoc('),
 'return startPDF'
].join('\n'))
const flush=()=>new Promise(resolve=>setImmediate(resolve))
const threshold=8*1024*1024,chunk=64*1024
const options={isEvalSupported:false,useSystemFonts:true,cMapUrl:'./cmaps/',cMapPacked:true}
function fixture(size=threshold+17){
 const task=Promise.withResolvers(),timers=new Set()
 const startPDF=build((fn,ms)=>{const t={fn,ms};timers.add(t);return t},t=>timers.delete(t))
 const state={reads:[],sent:[],destroyed:0,whole:0,active:0,peak:0,timers,task}
 const file={
  size,
  async arrayBuffer(){state.whole++;return new Uint8Array([1,2,3]).buffer},
  slice(begin,end){
   return {arrayBuffer(){
    const job=Promise.withResolvers()
    state.active++
    state.peak=Math.max(state.peak,state.active)
    state.reads.push({begin,end,fail:job.reject,
     finish(length=end-begin){job.resolve(new Uint8Array(length).fill(begin/chunk).buffer)}
    })
    return job.promise.finally(()=>state.active--)
   }}
  }
 }
 const pdf={
  PDFDataRangeTransport:class{
   constructor(length,initialData,progressiveDone){Object.assign(this,{length,initialData,progressiveDone})}
   onDataRange(begin,data){state.sent.push({begin,data})}
  },
  getDocument(params){
   state.params=params
   state.range=params.range
   return {promise:task.promise,async destroy(){state.destroyed++;params.range?.abort()}}
  }
 }
 state.pending=startPDF(file,pdf,options)
 state.request=i=>state.range.requestDataRange(i*chunk,Math.min(size,(i+1)*chunk))
 return state
}
async function begin(size){
 const a=fixture(size)
 await flush()
 a.reads[0].finish()
 await flush()
 assert(a.range)
 return a
}
test('small PDFs use one buffer, preserve options and release a rejected load',async()=>{
 const a=fixture(3)
 await flush()
 assert.equal(a.whole,1)
 assert.deepEqual(a.reads,[])
 assert.deepEqual(a.params,{...options,data:new Uint8Array([1,2,3]).buffer})
 const doc={numPages:1}
 a.task.resolve(doc)
 assert.equal(await a.pending,doc)
 assert.equal(a.destroyed,0)
 const b=fixture(3)
 await flush()
 const error=new Error('password')
 b.task.reject(error)
 await assert.rejects(b.pending,e=>e===error)
 assert.equal(b.destroyed,1)
})
test('the 8 MiB boundary uses only an initial 64 KiB slice and disables speculative fetch',async()=>{
 const a=await begin(threshold)
 assert.equal(a.whole,0)
 assert.deepEqual(a.reads.map(r=>[r.begin,r.end]),[[0,chunk]])
 assert.equal(a.range.length,threshold)
 assert(a.range.initialData instanceof Uint8Array)
 assert.equal(a.range.initialData.byteLength,chunk)
 assert.equal(a.range.progressiveDone,true)
 assert.deepEqual(a.params,{...options,range:a.range,rangeChunkSize:chunk,disableStream:true,disableAutoFetch:true})
 const doc={numPages:100}
 a.task.resolve(doc)
 assert.equal(await a.pending,doc)
 assert.equal(a.destroyed,0)
 assert.equal(a.timers.size,0)
})
test('at most four simultaneous reads, out-of-order completion and an unaligned final slice',async()=>{
 const a=await begin()
 const indices=[1,7,3,10,128,9,20,11]
 for(const i of indices)a.request(i)
 await flush()
 assert.equal(a.active,4)
 assert.equal(a.reads.length,5)
 a.reads[3].finish()
 await flush()
 assert.equal(a.reads.length,6)
 assert.equal(a.active,4)
 assert.equal(a.sent[0].begin,a.reads[3].begin)
 for(const k of [1,2,4,5,6,7,8]){
  a.reads[k].finish()
  await flush()
 }
 assert.equal(a.active,0)
 assert.equal(a.peak,4)
 assert.equal(a.whole,0)
 assert.deepEqual(a.sent.map(r=>r.begin/chunk).sort((x,y)=>x-y),indices.slice().sort((x,y)=>x-y))
 for(const {begin,data} of a.sent){
  assert(data instanceof Uint8Array)
  assert.equal(data.length,begin===threshold?17:chunk)
  assert.equal(data[0],begin/chunk)
 }
 a.task.resolve({numPages:100})
 await a.pending
 assert.equal(a.timers.size,0)
})
test('aborting a loaded document drops the queue and ignores later range replies and failures',async()=>{
 const a=await begin()
 a.task.resolve({numPages:100})
 await a.pending
 for(let i=1;i<=9;i++)a.request(i)
 await flush()
 a.range.abort()
 a.request(10)
 a.reads[1].fail(Error('late'))
 for(const r of a.reads.slice(2))r.finish()
 await flush()
 assert.equal(a.reads.length,5)
 assert.deepEqual(a.sent,[])
 assert.equal(a.timers.size,0)
})
test('short initial bytes reject before PDF.js starts',async()=>{
 const a=fixture()
 await flush()
 a.reads[0].finish(5)
 await assert.rejects(a.pending)
 assert.equal(a.params,undefined)
 assert.equal(a.whole,0)
 assert.equal(a.timers.size,0)
})
test('a failed range rejects the loader once and discards queued and in-flight results',async()=>{
 for(const failure of ['read','short','timeout']){
  const a=await begin()
  for(let i=1;i<=8;i++)a.request(i)
  await flush()
  const expected=assert.rejects(a.pending,e=>failure==='timeout'?e.name==='TimeoutError':failure==='read'?e.message==='broken':!!e)
  if(failure==='read')a.reads[1].fail(Error('broken'))
  if(failure==='short')a.reads[1].finish(3)
  if(failure==='timeout')for(const t of [...a.timers]){a.timers.delete(t);t.fn()}
  await expected
  for(const r of a.reads.slice(1))r.finish()
  await flush()
  assert.equal(a.destroyed,1)
  assert.deepEqual(a.sent,[])
  assert.equal(a.reads.length,5)
  assert.equal(a.timers.size,0)
 }
})
test('a PDF.js parsing failure is preserved and the range transport is closed',async()=>{
 const a=await begin()
 const error=new Error('corrupt')
 a.task.reject(error)
 await assert.rejects(a.pending,e=>e===error)
 assert.equal(a.destroyed,1)
 a.request(1)
 await flush()
 assert.equal(a.reads.length,1)
})
