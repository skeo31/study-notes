// Exercise the shipped persistence, validation and Drive merge code with
// synthetic documents. No browser account, network request or real records.
const {readFileSync}=require('node:fs')
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=readFileSync(process.argv[2]||'index.html','utf8')
function section(a,b){
 const start=src.indexOf(a),end=src.indexOf(b,start)
 assert(start>=0&&end>start,a)
 return src.slice(start,end)
}
const day='2026-12-28',custom=Number.MAX_SAFE_INTEGER-2
const defaults={id:0,name:'국어',color:'#f7cf40',deleted:false}
const physics={id:custom,name:'물리',color:'#119955',deleted:false}
const base=()=>({version:2,t:0,target:'2027-11-18',goal:360,start:0,track:0,auto:false,day,queue:[],e:[],m:[],w:[],logs:[],attempts:[],diary:{},plans:{}})
const routine=(id,j=0)=>({id,name:id,auto:false,deleted:false,queue:[[j,'읽기',15],[7,'쉬기',5]]})
function app(initial=base()){
 return Function('D','day',[
  "const key='test',steps=[1,3,7,14,30],uid=()=>crypto.randomUUID(),pad=n=>String(n).padStart(2,'0')",
  "const defaultSubjects=['국어','수학','영어','통합사회','통합과학','한국사'],defaultColors=['#f7cf40','#a7db61','#ff8b77','#c5abfa','#7dcefa','#aa7652'],lengths28=[45,30,45,25,25,20]",
  section('function realDate','let photo,points'),
  section('function validateData','function historyStore'),
  section('const syncKey=','function archiveOwner'),
  section('function mergeDiary','function badge'),
  section('function sourceHistory','function manageSources'),
  section('function questionLabel','function reviewLabel'),
  section('const midnightAfter=', 'function refreshClock'),
  section('function checkTransfer','// Question IDs'),
  section('function restoreArchivedValue','async function restoreOverwrite'),
  section('function commitRecords','async function clearDemo'),
  section('function revisionReason','function retryLocal'),
  section('function save(){\n identify(D)','const retired='),
  section('function retentionCovers','// Visit each relevant branch'),
  'let lastRaw=JSON.stringify([D,null,""]),active=false,adopting=false,restoring=false,broken=false,refuse=false',
  'const mirror=()=>{},notice=()=>{},badge=()=>{},currentTab=()=>true,localStorage={setItem(){if(refuse)throw Error()}}',
  'booted=true',
  'return {D,advanceTimer,validateData,combined,stampChanges,commitRecords,restoreArchivedValue,retentionCovers,read:()=>decodeCache(lastRaw)[0],fail:()=>refuse=true}'
 ].join('\n'))(structuredClone(initial),day)
}
const {advanceTimer,validateData,combined,stampChanges,restoreArchivedValue,retentionCovers}=app()
function edit(prior,changes){
 const data=structuredClone(prior)
 Object.assign(data,structuredClone(changes))
 stampChanges(data,prior)
 return validateData(data)
}
test('auto-advance toggles on the same running preset survive sync in both directions',()=>{
 for(const auto of [true,false]){
  const p={...routine('A'),auto}
  const start=+new Date('2026-12-28T10:00:00')
  const prior=edit(base(),{routines:[p],activeRoutine:p.id,queue:p.queue,auto,start,limit:15,label:'읽기',nextRoutine:1})
  const changed=edit(prior,{routines:[{...p,auto:!auto}],auto:!auto,timerCutoff:auto?start:0})
  for(const [a,b] of [[prior,changed],[changed,prior]]){
   const x=validateData(combined(prior,a,b))
   assert.equal(x.auto,!auto)
   assert.equal(x.activeRoutine,p.id)
   advanceTimer(x,start+15*60*1000)
   assert.equal(x.start,auto?0:start+15*60*1000)
   if(auto)assert.equal(x.logs.at(-1).stoppedAt,start+15*60*1000)
  }
 }
})
test('concurrent edits to different routine stages keep their position and occur once',()=>{
 const p=routine('A')
 const prior=edit(base(),{routines:[p],activeRoutine:p.id,queue:p.queue})
 const changed=queue=>edit(prior,{routines:[{...p,queue}],queue})
 const l=changed([[0,'독서',30],p.queue[1]])
 const r=changed([p.queue[0],[7,'산책',15]])
 for(const [a,b] of [[l,r],[r,l]]){
  const x=validateData(combined(prior,a,b))
  assert.deepEqual(x.queue,[[0,'독서',30],[7,'산책',15]])
  assert.deepEqual(x.routines[0].queue,x.queue)
 }
})
test('same stage edits converge to one step, with the displaced sequence restorable',()=>{
 const p=routine('A')
 const prior=edit(base(),{routines:[p],activeRoutine:p.id,queue:p.queue})
 const changed=queue=>edit(prior,{routines:[{...p,queue}],queue})
 const l=changed([[0,'독서',30],p.queue[1]])
 const r=changed([[0,'독서',45],p.queue[1]])
 for(const [a,b] of [[l,r],[r,l]]){
  const events=[],x=validateData(combined(prior,a,b,events))
  assert.equal(x.queue.length,2)
  assert.deepEqual(combined(prior,b,a).queue,x.queue)
  const conflict=events.find(e=>e.kind==='routines'&&e.field==='queue')
  assert.ok(conflict)
  restoreArchivedValue(x,conflict)
  validateData(x)
  assert.deepEqual(x.routines[0].queue,x.queue[0][2]===30?r.queue:l.queue)
 }
})
test('a freshly restored backup can meet its own Drive copy without doubling the preset',()=>{
 const p=routine('A',custom)
 const cloud=edit(base(),{subjects:[physics],routines:[p],activeRoutine:p.id,queue:p.queue})
 // A fresh browser restores the same backup before first connecting Drive.
 const restored=structuredClone(cloud)
 stampChanges(restored,base(),{restore:true})
 for(const [a,b] of [[cloud,restored],[restored,cloud]]){
  const x=validateData(combined(null,a,b))
  assert.deepEqual(x.queue,p.queue)
  assert.deepEqual(x.routines[0].queue,p.queue)
 }
})
test('restore retains stage IDs so a later Drive addition appears exactly once',()=>{
 const p=routine('A',custom)
 const cloud=edit(base(),{subjects:[physics],routines:[p],activeRoutine:p.id,queue:p.queue})
 const restored=structuredClone(cloud)
 stampChanges(restored,base(),{restore:true})
 assert.deepEqual(restored._queueIds,cloud._queueIds)
 assert.deepEqual(restored.routines[0]._queueIds,cloud.routines[0]._queueIds)
 const more=[...p.queue,[custom,'복습',5]]
 const newer=edit(cloud,{routines:[{...p,queue:more}],queue:more})
 for(const [l,r] of [[restored,newer],[newer,restored]]){
  assert.deepEqual(validateData(combined(null,l,r)).queue,more)
 }
})
test('two intentionally identical additions to an existing routine survive',()=>{
 const p=routine('A')
 const prior=edit(base(),{routines:[p],activeRoutine:p.id,queue:p.queue})
 const q=[...p.queue,[0,'정리',5]]
 const append=()=>edit(prior,{routines:[{...p,queue:q}],queue:q})
 const l=append(),r=append()
 for(const [a,b] of [[l,r],[r,l]]){
  assert.deepEqual(validateData(combined(prior,a,b)).queue,[...q,q.at(-1)])
 }
})
test('editing a stage and appending one on another device does not replay the old stage',()=>{
 const p=routine('A')
 const prior=edit(base(),{routines:[p],activeRoutine:p.id,queue:p.queue})
 const changed=queue=>edit(prior,{routines:[{...p,queue}],queue})
 const l=changed([[0,'독서',30],p.queue[1]])
 const r=changed([...p.queue,[7,'산책',15]])
 for(const [a,b] of [[l,r],[r,l]]){
  const x=validateData(combined(prior,a,b))
  assert.deepEqual(x.queue,[...l.queue,r.queue.at(-1)])
  assert.deepEqual(combined(x,x,x).queue,x.queue)
 }
})
