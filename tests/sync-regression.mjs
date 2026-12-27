// Pause each async storage or Drive operation. All requests use local fixtures.
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
const src=readFileSync(process.argv[2]||new URL('../index.html',import.meta.url),'utf8')
function section(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const fixture=Function([
 `const owner='fixture',token='offline',syncKey='cache',archiveOwner=()=>true
 let lastRaw='original',storage=lastRaw,stored=true,blocked=false,active=true,delay,restoring=false
 const localStorage={getItem:()=>storage},notice=()=>{},badge=()=>{}
 let D={memo:'original'},booted=true,typing=false
 const editing=()=>typing,inkDrafts=new Map(),assetsBusy=0
 const copy=structuredClone,hasOldScores=()=>true,migrateScores=d=>d.converted=true
 const announceOverwrites=()=>{},drawIncoming=()=>{}
 let release,entered
 const waiting=new Promise(resolve=>release=resolve),paused=new Promise(resolve=>entered=resolve)
 const pause=async()=>{entered();await waiting}
 const storeOverwrites=pause,heads=async()=>{await pause();return ['base']}
 const driveHistory={parents:new Map([['base',[]]]),files:[{id:'base'}]}
 const versionOrder=()=>0,driveRevision='1',headName='record',writes=[]
 const driveCreate=async(name,body,props,id)=>{
  writes.push([name,body])
  if(id)await pause()
  return id||'next'
 }
 const chunk=2,ticket={id:'aaaaaaaa-0000-0000-0000-000000000000',revision:'',size:4,ids:['a','b']}
 const deviceStore=async()=>ticket`,
 section('function currentTab()', 'function revisionReason('),
 section('async function migrateLocal()', 'function drawIncoming('),
 section('async function api(path,','async function launch('),
 section('const uploadKey=', 'async function readBlob('),
 `return {writes,release,paused,post:()=>api('notes',lastRaw,'base'),migrateLocal,
  file:()=>uploadBlob(new Blob(['data']),'ticket'),takeover:()=>storage='other tab',
  edit:()=>storage=lastRaw='new memo',typing:()=>typing=true,
  fail:()=>{D.memo='unsaved';stored=false},read:()=>D}`
].join('\n'))
test('another tab saving during the final Drive listing prevents a stale commit',async()=>{
 const f=fixture(),post=f.post()
 await f.paused
 f.takeover()
 f.release()
 await assert.rejects(post)
 assert.deepEqual(f.writes,[])
})
test('a new local edit during the listing requeues and publishes only the latest body',async()=>{
 const f=fixture(),post=f.post()
 await f.paused
 f.edit()
 f.release()
 assert.equal((await post).status,409)
 assert.deepEqual(f.writes,[])
 assert.equal((await f.post()).headers.get('x-version'),'next')
 assert.deepEqual(f.writes,[['record','new memo']])
})
test('a local save failure during score migration preserves the in-memory edit',async()=>{
 const f=fixture(),migrating=f.migrateLocal()
 await f.paused
 f.fail()
 f.release()
 await assert.rejects(migrating)
 assert.deepEqual(f.read(),{memo:'unsaved'})
})
test('defer a migration redraw if the user started typing while waiting',async()=>{
 const f=fixture(),migrating=f.migrateLocal()
 await f.paused
 f.typing()
 f.release()
 await assert.rejects(migrating)
 assert.deepEqual(f.read(),{memo:'original'})
})
test('another tab saving mid-file stops the next upload chunk',async()=>{
 const f=fixture(),file=f.file()
 await f.paused
 f.takeover()
 f.release()
 await assert.rejects(file)
 assert.equal(f.writes.length,1)
})
test('unchanged local data allows migration and all chunks to finish',async()=>{
 const f=fixture()
 f.release()
 await f.migrateLocal()
 assert.equal(f.read().converted,true)
 assert.equal((await f.file()).n,2)
 assert.equal(f.writes.length,2)
})
