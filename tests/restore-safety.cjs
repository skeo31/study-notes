// Node 24. Run the application restore path with synthetic documents and no browser storage.
const {readFileSync}=require('node:fs')
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=readFileSync(process.argv[2]||'index.html','utf8')
function section(a,b){
 const start=src.indexOf(a),end=src.indexOf(b,start)
 if(start<0||end<0)throw Error(a)
 return src.slice(start,end)
}
const day='2026-12-28'
const backup=()=>({version:2,t:0,start:0,day,target:'2027-11-18',plans:{},m:[],w:[],e:[],logs:[]})
const question=()=>({id:'q1',n:'1',q:[[1,0,0,100,50]],a:[],f:[false,false,false],memo:'필기'})
const book=()=>({id:'book1',n:'수능',j:0,u:'',s:0,local:true,qs:[question()]})
const app=Function('D',[
 section('function transferRun','function commitRecords'),
 section('function realDate','let photo,points'),
 section('const transferMetaLimit','const syncKey='),
 section('function same(a,b)','let baseDoc='),
 section('function repairAttempts','function markRemoved'),
 section('function reviveRecords','function plainTime'),
 section('function verifySyncIds','// Decide the linked'),
 section('function validateData','function decodeCache'),
 section('async function unpack','// WebKit can persist'),
 section('const inkKeys=','addEventListener('),
 `const copy=structuredClone,uid=()=>crypto.randomUUID(),baseDoc=null,arrays=['m','e','attempts','logs','w']
 const box={open:true,close(){this.open=false}},$=()=>box,currentTab=()=>true
 const inkDrafts=new Map(),lastRaw='',stored=true,notice=()=>{},countRecords=()=>'',mergeSources=()=>{},migrateScores=()=>{}
 let assetsBusy=0,busy=false,restoring=false,broken=false
 const events=[],alert=message=>events.push(['alert',message]),confirm=message=>{events.push(['confirm',message]);return true}
 const checkpoint=async()=>{events.push(['checkpoint']);return true},draw=()=>events.push(['draw'])
 return {events,current:()=>D,unpack,run:(data,recovery=false)=>restoreData(async()=>({data}),{isConnected:true},recovery)}`
].join('\n'))
function fixture(){
 const initial={...backup(),logs:[{_sid:'here',d:day,j:0,time:'09:00',t:600}],m:[book()]}
 const subject=app(structuredClone(initial))
 return {...subject,initial}
}
for(const [name,change] of [
 ['missing legacy day and timer list',d=>{delete d.version;delete d.day;delete d.logs}],
 ['missing timer list',d=>delete d.logs],
 ['null timer list',d=>d.logs=null],
 ['incompatible schema',d=>d.version=3],
 ['invalid legacy day',d=>{delete d.version;delete d.logs;d.t=300;d.day='2026-02-29'}],
 ['invalid crop dimensions',d=>d.m[0].qs[0].q[0][3]=0],
 ['malformed question flags',d=>d.m[0].qs[0].f=[true]],
 ['ambiguous question links',d=>d.m.push({...book(),id:'book2'})],
 ['local book replaced by a web link',d=>{d.m[0].local=false;delete d.m[0].qs}]
]){
 test(name+' stops before confirmation or writes',async()=>{
  const {initial,current,events,run}=fixture(),data={...backup(),m:[book()]}
  change(data)
  await run(data)
  assert.deepEqual(events.map(e=>e[0]),['alert'])
  assert.deepEqual(current(),initial)
 })
}
test('explicit empty list is accepted and replacement counts are shown',async()=>{
 const {current,events,run}=fixture()
 await run(backup())
 assert.deepEqual(events.map(e=>e[0]),['confirm','checkpoint','draw'])
 assert.match(events[0][1],/타이머 기록 1건 → 0건/)
 assert.equal(current().logs.length,0)
 assert.equal(current().removed.logs.here,true)
})
test('unversioned daily total is retained for the existing startup migration',async()=>{
 const {current,events,run}=fixture(),data=backup()
 delete data.version;delete data.logs;data.t=300
 await run(data)
 assert.deepEqual(events.map(e=>e[0]),['confirm','checkpoint','draw'])
 assert.equal(current().t,300)
})
test('recovery points without a log list keep the live timer history',async()=>{
 const {initial,current,events,run}=fixture(),data=backup()
 delete data.logs
 await run(data,true)
 assert.deepEqual(events.map(e=>e[0]),['confirm','checkpoint','draw'])
 assert.deepEqual(current().logs,initial.logs)
})
test('valid Korean JSON and full export metadata decode without changing crops',async()=>{
 const {unpack,run,events,current}=fixture(),data={...backup(),m:[book()]}
 const json=new File([JSON.stringify(data)],'data.json')
 const restored=await unpack(json)
 await run(restored.data)
 assert.deepEqual(events.map(e=>e[0]),['confirm','checkpoint','draw'])
 assert.deepEqual(current().m[0].qs,data.m[0].qs)
 const metadata=new Blob([JSON.stringify({data:{...backup(),targetName:'수능'},files:[],inks:{}})])
 const pack=new File([String(metadata.size).padStart(12,'0'),metadata],'data.notes')
 assert.equal((await unpack(pack)).data.targetName,'수능')
})
test('invalid UTF-8 in a JSON string is not silently replaced',async()=>{
 const {unpack}=fixture()
 const damaged=new File(['{"n":"',Uint8Array.of(255),'"}'],'damaged.json')
 await assert.rejects(unpack(damaged))
})
test('invalid full archive length prefix is rejected even when numerically equivalent',async()=>{
 const {unpack}=fixture(),meta=new Blob([JSON.stringify({data:backup(),files:[],inks:{}})])
 await assert.rejects(unpack(new File([String(meta.size).padStart(12,' '),meta],'damaged.notes')))
})
test('JSON metadata size is checked before any read',async()=>{
 const {unpack}=fixture()
 let reads=0
 await assert.rejects(unpack({name:'huge.json',size:8e7+1,text(){reads++;return '{}'},arrayBuffer(){reads++;return new ArrayBuffer(0)}}))
 assert.equal(reads,0)
})
test('older empty question flags migrate without losing the crop',async()=>{
 const {current,run}=fixture(),m=book()
 m.qs[0].f=[]
 await run({...backup(),m:[m]})
 assert.deepEqual(current().m[0].qs[0],question())
})
