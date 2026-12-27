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
  section('const midnightAfter=', 'function recordTimerThrough'),
  section('function checkTransfer','// Question IDs'),
  section('function restoreArchivedValue','async function restoreOverwrite'),
  section('function commitRecords','async function clearDemo'),
  section('function revisionReason','function retryLocal'),
  section('function save(){\n identify(D)','const retired='),
  section('function retentionCovers','// Visit each relevant branch'),
  'let lastRaw=JSON.stringify([D,null,""]),active=false,adopting=false,restoring=false,broken=false,refuse=false',
  'const mirror=()=>{},notice=()=>{},badge=()=>{},currentTab=()=>true,localStorage={setItem(){if(refuse)throw Error()}}',
  'booted=true',
  'return {D,validateData,combined,stampChanges,commitRecords,restoreArchivedValue,retentionCovers,read:()=>decodeCache(lastRaw)[0],fail:()=>refuse=true}'
 ].join('\n'))(structuredClone(initial),day)
}
const {validateData,combined,stampChanges,restoreArchivedValue,retentionCovers}=app()
function edit(prior,changes){
 const data=structuredClone(prior)
 Object.assign(data,structuredClone(changes))
 stampChanges(data,prior)
 return validateData(data)
}
test('settings persist offline and failed commits keep the prior document',()=>{
 const a=app()
 const prefs={subjects:[physics],routines:[routine('study',custom)],activeRoutine:'study',queue:routine('study',custom).queue,targetName:'자격증'}
 assert(a.commitRecords(structuredClone(prefs)))
 const before=a.read()
 assert.deepEqual(before,a.D)
 assert(before.subjects[0]._at&&before.routines[0]._at&&before._times.targetName)
 a.fail()
 assert.equal(a.commitRecords({subjects:[],routines:[],queue:[],activeRoutine:''}),false)
 assert.deepEqual(a.D,before)
})
test('legacy, hidden and custom subjects are resolved from each snapshot only',()=>{
 const template={j:custom,n:'시험',d:day,a:['1'],short:{},page:1,keys:'1'}
 const d={...base(),track:custom,subjects:[{...physics,deleted:true}],queue:[[custom,'시험',10],[6,'기타',5],[7,'휴식',3]],
  logs:[{j:custom,d:day,time:'10:30',t:120}],plans:{[day]:[['08:00','학습',15,false,null,custom],['09:00','복습',5,false,null,6]]},
  sheet:{...template},attempts:[{...template,hits:1,v:1,full:1,correct:['1'],weights:[1],c:[]}],
  m:[{n:'교재',j:custom,u:'',s:0}],e:[{j:custom,n:'성적',v:10,c:[],d:day}],w:[{j:custom,due:day,r:1,k:0}]}
 validateData(d)
 validateData(base())
 for(const [key,val] of Object.entries(d)){
  if(!['sheet','track','queue','logs','plans','attempts','m','e','w'].includes(key))continue
  assert.throws(()=>validateData({...base(),[key]:val}),key)
 }
 assert.throws(()=>validateData({...d,sheet:{...template,j:7}}))
 assert.throws(()=>validateData({...d,plans:{[day]:[['09:00','복습',5,false,null,7]]}}))
 assert.throws(()=>validateData({...d,e:[{...d.e[0],j:6}]}))
 assert(!retentionCovers({...base(),subjects:[physics]},base()))
})
test('invalid IDs, names, colors, clocks, stages and dangling routine selections fail closed',()=>{
 const r=routine('abc')
 for(const changes of [
  {subjects:null},{subjects:[physics,physics]},...[6,7,8.5,-1,custom+1,'8'].map(id=>({subjects:[{...physics,id}]})),
  ...['','foo\nbar',' abc','\u007f','x<y','x>y','a'.repeat(17)].map(name=>({subjects:[{...physics,name}]})),
  ...['red','#abc','#11aa22;','url(x)','#abcdEF00'].map(color=>({subjects:[{...physics,color}]})),
  {subjects:[{...physics,deleted:1}]},{subjects:[{...physics,_at:-1}]},{subjects:[{...physics,_times:{id:2}}]},
  {targetName:'a'.repeat(25)},{targetName:'<b>'},{activeRoutine:'bad'},{routines:[r,r]},
  {routines:[{...r,name:'x'.repeat(41)}]},{routines:[{...r,auto:1}]},{routines:[{...r,id:'\"><"'}]},
  ...[[0,'',1],[0,'   ',5],[8,'x',5],[0,'x',0],[0,'x',1.1],[0,'x',1441]].map(stage=>({routines:[{...r,queue:[stage]}]}))
 ])assert.throws(()=>validateData({...base(),...changes}),JSON.stringify(changes))
})
test('two first edits to one default converge with independent colors and labels',()=>{
 const initial=base(),a=edit(initial,{subjects:[{...defaults,name:'문학'}],targetName:'기말'}),
 b=edit(initial,{subjects:[{...defaults,color:'#990011'},physics],target:'2027-06-11'})
 for(const [l,r] of [[a,b],[b,a]]){
  const x=validateData(combined(initial,l,r))
  assert.deepEqual(x.subjects.map(({name,color})=>[name,color]),[['문학','#990011'],['물리','#119955']])
  assert.equal(x.targetName,'기말')
  assert.equal(x.target,'2027-06-11')
  assert.deepEqual(combined(x,x,x).subjects,x.subjects)
 }
})
test('a delete and rename converge, missing catalogs do not erase rows, and displaced values can be restored',()=>{
 const prior=edit(base(),{subjects:[defaults,physics]})
 const left=edit(prior,{subjects:[{...defaults,name:'독서'},{...physics,deleted:true}]})
 const right=edit(prior,{subjects:[{...defaults,name:'문학'},{...physics,name:'과학'}]})
 const events=[],x=validateData(combined(prior,left,right,events))
 assert.equal(x.subjects[1].deleted,true)
 assert.equal(x.subjects[1].name,'과학')
 assert.deepEqual(combined(prior,right,left).subjects,x.subjects)
 assert.deepEqual(combined(x,base(),base()).subjects,x.subjects)
 const e=events.find(e=>e.kind==='subjects'&&e.id===0)
 assert.equal(x.subjects[0].name,e.after)
 restoreArchivedValue(x,e)
 assert.equal(x.subjects[0].name,e.before)
})
test('routine switches do not concatenate unrelated queues or interrupt an active stage',()=>{
 const a=routine('A'),b=routine('B',5),prior=edit(base(),{routines:[a,b]})
 const l=edit(prior,{activeRoutine:'A',queue:a.queue}),r=edit(prior,{activeRoutine:'B',queue:b.queue})
 const x=validateData(combined(prior,l,r))
 assert.deepEqual(x.queue,x.routines.find(row=>row.id===x.activeRoutine).queue)
 assert.equal(x.activeRoutine,combined(prior,r,l).activeRoutine)
 const live={...l,start:Date.now()-1000,limit:15,nextRoutine:1}
 const run=validateData(combined(prior,r,live))
 assert.equal(run.activeRoutine,'A')
 assert.deepEqual(run.queue,a.queue)
 assert.equal(run.nextRoutine,1)
})
test('parallel additions and renamed presets merge without losing steps',()=>{
 const p=routine('A'),prior=edit(base(),{routines:[p],activeRoutine:p.id,queue:p.queue})
 const a={...p,name:'저녁',queue:[...p.queue,[3,'오답',10]]}
 const b={...p,auto:true,queue:[...p.queue,[2,'단어',30]]}
 const left=edit(prior,{routines:[a],queue:a.queue}),right=edit(prior,{routines:[b],auto:true,queue:b.queue})
 const x=validateData(combined(prior,left,right))
 assert.equal(x.routines[0].name,'저녁')
 assert(x.auto)
 assert.equal(x.queue.length,4)
 assert.deepEqual(x.queue,x.routines[0].queue)
 assert.deepEqual(x.routines,combined(prior,right,left).routines)
})
test('an unnamed queue remains recoverable when another device selects a named routine',()=>{
 const legacy=edit(base(),{queue:[[0,'기출',25]]}),named=routine('evening',2)
 const preset=edit(base(),{routines:[named],activeRoutine:named.id,queue:named.queue})
 const converted=edit(legacy,{routines:[{...routine('legacy'),queue:legacy.queue},named],activeRoutine:named.id,queue:named.queue})
 const more=edit(legacy,{queue:[...legacy.queue,[1,'추가',15]]})
 // An older client may carry the new selection fields unchanged while
 // continuing to write its edits to the original top-level queue only.
 const oldClient=edit(preset,{queue:[...named.queue,[0,'복습',10]]})
 for(const [common,unnamed,active] of [[null,legacy,preset],[legacy,more,converted],[preset,oldClient,preset]]){
  for(const [l,r] of [[unnamed,active],[active,unnamed]]){
   const events=[],x=validateData(combined(common,l,r,events))
   assert.deepEqual(x.queue,named.queue)
   const displaced=events.filter(e=>e.kind==='queue')
   assert.equal(displaced.length,1)
   assert.deepEqual(displaced[0].before,unnamed.queue)
   restoreArchivedValue(x,displaced[0])
   assert.deepEqual(x.queue,unnamed.queue)
   assert.equal(x.activeRoutine,'')
   assert.deepEqual(x.routines.find(row=>row.id===named.id).queue,named.queue)
  }
 }
 const events=[]
 combined(null,legacy,converted,events)
 assert(!events.some(e=>e.kind==='queue'),'a saved copy in the catalog needs no extra archive')
})
