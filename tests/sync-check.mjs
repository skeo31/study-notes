// Exercise real merge logic with two synthetic device snapshots, without Drive access.
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
const src=readFileSync(new URL('../index.html',import.meta.url),'utf8')
function slice(start,stop){
 const a=src.indexOf(start),b=src.indexOf(stop,a)
 assert(a>=0&&b>a,start)
 return src.slice(a,b)
}
const combine=Function([
 "const key='test',steps=[1,3,7,14,30],uid=()=>crypto.randomUUID(),pad=n=>String(n).padStart(2,'0')",
 slice('const syncKey=','function archiveOwner'),
 slice('function mergeDiary','function badge'),
 slice('function sourceHistory','function manageSources'),
 slice('function questionLabel','function reviewLabel'),
 slice('const timerCursor=', 'function recordTimerThrough'),
 'return combined'
].join('\n'))()
const sample={start:0,track:0,queue:[],m:[{id:'book',n:'책',u:'1',s:0,j:0,inkMap:{'book-0-1':{id:'v1'}},
 qs:[{id:'ref',n:1,q:[[1,0,0,1,1]],a:[[2,0,0,1,1]],f:[false,false,true],memo:'내용'}]}],
 w:[{question:'ref',book:'book',n:'책',q:1,j:0,k:0,due:'2026-12-28'}],
 logs:[],e:[],attempts:[],diary:{},plans:{},goal:360}
const pair=()=>[structuredClone(sample),structuredClone(sample)]
test('rename and edit notes simultaneously while keeping answer, ink and review links',()=>{
 const [a,b]=pair()
 a.m[0].n='새 책'
 b.m[0].qs[0].memo='풀이'
 const merged=combine(sample,a,b),book=merged.m[0]
 assert.equal(book.n,'새 책')
 assert.equal(book.qs[0].memo,'풀이')
 assert.deepEqual(book.qs[0].a,sample.m[0].qs[0].a)
 assert.equal(book.inkMap['book-0-1'].id,'v1')
 assert.equal(merged.w[0].question,book.qs[0].id)
 assert.equal(book.qs[0].f[2],true)
})
test('same field uses latest edit in both directions, retaining displaced value',()=>{
 const [a,b]=pair()
 Object.assign(a.m[0],{n:'prior',_times:{n:500}})
 Object.assign(b.m[0],{n:'later',_times:{n:900}})
 for(const [l,r] of [[a,b],[b,a]]){
  const events=[]
  assert.equal(combine(sample,l,r,events).m[0].n,'later')
  assert(events.some(e=>e.field==='n'&&e.before==='prior'))
 }
})
test('two concurrent ink changes to the same page stop the merge',()=>{
 const [a,b]=pair()
 a.m[0].inkMap['book-0-1'].id='rev-a'
 b.m[0].inkMap['book-0-1'].id='rev-b'
 assert.throws(()=>combine(sample,a,b),/충돌/)
})
test('different notes on one day are retained and merge in either order',()=>{
 const [a,b]=pair(),day='2026-12-28'
 a.diary[day]='A';b.diary[day]='B'
 const note=combine(sample,a,b).diary[day]
 assert(note.includes('A')&&note.includes('B'))
 assert.equal(note,combine(sample,b,a).diary[day])
})
test('two unrelated running timers cannot silently replace each other',()=>{
 const [a,b]=pair()
 a.start=1000;b.start=2000
 assert.throws(()=>combine(sample,a,b),/타이머/)
})
