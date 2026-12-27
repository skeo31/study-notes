// Run with Node 24. Real transfer logic, mocked UI and in-memory storage.
const source=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function section(a,b){
 const start=source.indexOf(a),end=source.indexOf(b,start)
 if(start<0||end<0)throw Error(a)
 return source.slice(start,end)
}
const code=[
 section('function backupSnapshot','function backup()'),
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
 section('async function writeInk','async function uploadPending')
].join('\n')
async function checks(){
 const day='2026-12-27',copy=structuredClone,subjects=['국어'],timerSubjects=subjects,uid=()=>crypto.randomUUID()
 const arrays=['m','e','attempts','logs','w'],baseDoc=null,chunk=512
 const box={open:true,close(){this.open=false}},$=()=>box,document={querySelector(){return {isConnected:true}}},settings=()=>box.open=true
 let D={target:'2027-11-18',e:[],m:[],logs:[],w:[],plans:{},t:0,start:0,day},lastRaw='',stored=true
 const save=()=>{identify(D);lastRaw=JSON.stringify(D);return true},draw=save
 let assetsBusy=0,busy=false,restoring=false,broken=false
 const inkWrites=new Map(),inkDrafts=new Map(),db=new Map(),retireInk=()=>{}
 let deviceStore=async(k,v)=>v===undefined?db.get(k):db.set(k,v)
 const importBooks=async books=>{
  const added=[]
  for(const entry of books){
   for(const [k,v] of entry.strokes){db.set(k,copy(v));added.push(k)}
  }
  return added
 }
 const undoImport=k=>db.delete(k),currentTab=()=>true,checkpoint=async()=>true,notice=()=>{},countRecords=()=>'',mergeSources=()=>{},migrateScores=()=>{}
 const alert=x=>alerts.push(x),confirm=()=>true,download=out=>file=out
  const cases=[],check=(v,label)=>{if(!v)throw Error(label);cases.push(label)}
  let file,alerts=[]
  const id=uid(),k=id+'-0-1'
  const m={id,n:'수능 연습',j:0,u:'',s:0,local:true,pair:true,qs:[]}
  const pdf=new File(['original'],'book.txt',{type:'text/plain'})
  await deviceStore(id,[pdf,new File(['solution'],'key.txt',{type:'text/plain'})])
  D.m.push(m);check(save(),'persist')
  const old=[{color:'red',pts:[[0,2],[9,7]]}],next=[{cut:true,weight:0.02,pts:[[2,8]]}]
  await writeInk(m,k,old)
  const json=backupSnapshot()
  await exportPack({})
  check(file?.size>12,'export '+alerts.join(','))
  const verify=await unpack(file)
  check(same(verify.books[0].strokes[0][1],old)&&await verify.books[0].pair[1].text()==='solution','ink + solutions')
  await writeInk(m,k,next)
  const restoreHere=async source=>{settings();await restoreData(source,document.querySelector('#box form'))}
  await restoreHere(async()=>({data:json}))
  check(!alerts.length&&same(await fileStore(k),next),'JSON preserves current ink '+alerts.join(','))
  await restoreHere(()=>unpack(file))
  check(!alerts.length&&same(await fileStore(k),old),'full backup restores ink '+alerts.join(','))
  const cut=new File([file.slice(0,-1)],'cut.notes')
  let fail=0
  try{await unpack(cut)}catch{fail++}
  check(fail===1,'truncation rejected')
  const len=+(await file.slice(0,12).text())
  const bad=async edit=>{
   const object=JSON.parse(await file.slice(12,12+len).text())
   edit(object)
   const meta=new TextEncoder().encode(JSON.stringify(object))
   try{await unpack(new File([String(meta.length).padStart(12,'0'),meta,file.slice(12+len)],'bad.notes'))}catch{return true}
  }
  check(await bad(a=>a.inks[k][0].pts=[[1,null]]),'invalid coordinates rejected')
  check(await bad(a=>a.inks.other=[]),'orphan ink rejected')
  check(await bad(a=>a.data.m[0].inks.push(k)),'duplicate ink rejected')
  const prior=lastRaw,read=deviceStore
  const retry=await unpack(file),pending=retry.books[0].strokes[0][0]
  deviceStore=async(q,v)=>q===pending&&v===undefined?[]:read(q,v)
  await restoreHere(async()=>retry)
  deviceStore=read
  check(alerts.length===1&&lastRaw===prior&&(await read(pending))===undefined,'ink mismatch rolls back')
  alerts=[]
  const dup=backupSnapshot()
  dup.m[0].qs=[{id:'same',n:1}]
  dup.m.push({...dup.m[0],id:uid(),qs:[{id:'same',n:2}]})
  await restoreHere(async()=>({data:dup}))
  check(alerts.length===1&&lastRaw===prior,'duplicate question links rejected')
  const remote={inks:[k],inkMap:{[k]:{id:'old-cloud'}}}
  mergeImportedInk(remote,{inks:[k],inkMap:{[k]:{pending:'new-pending'}}},true)
  check(remote.inkMap[k].pending==='new-pending','JSON preserves pending strokes over stale cloud pointers')
  const recovered={inks:[k],inkMap:{[k]:{id:'previous'}}}
  mergeImportedInk(recovered,{inks:[k],inkMap:{[k]:{pending:'current'}}},false)
  check(recovered.inkMap[k].id==='previous','recovery keeps selected revision')
  const earlier={inks:[k],inkMap:{[k]:{id:'old-cloud'}}}
  mergeImportedInk(earlier,{inks:[k]},true)
  check(!earlier.inkMap[k]&&earlier.inks.includes(k),'legacy ink without a pointer')
  const replace=await unpack(file),loader=async()=>replace
  alerts=[];stored=false
  await restoreHere(loader)
  check(alerts.length===1&&lastRaw===prior&&(await read(replace.books[0].strokes[0][0]))===undefined,'failed local save reverses inserted strokes')
  alerts=[];stored=true
  const custom={id:9001,name:'물리',color:'#1133aa',deleted:true},other={...custom,id:9002,name:'독서',deleted:false}
  const r={id:'exam',name:'기말고사',queue:[[custom.id,'연습',30]],auto:true,deleted:false}
  const here={...r,id:'later',name:'독서 연습',queue:[[other.id,'읽기',20]]}
  D.subjects=[custom];D.routines=[r];D.activeRoutine=r.id;D.queue=copy(r.queue);D.auto=true;D.targetName='기말고사'
  D.m[0].j=custom.id
  save()
  const snapshot=backupSnapshot()
  await exportPack({})
  const pack=await unpack(file)
  check(same(snapshot.subjects,pack.data.subjects)&&same(snapshot.routines,pack.data.routines)&&pack.data.targetName==='기말고사','JSON + full transfer include custom settings')
  const newer=copy(D)
  newer.subjects=[other];newer.routines=[here];newer.activeRoutine=here.id;newer.queue=copy(here.queue)
  newer.m=[{id:uid(),n:'책',s:0,u:'',j:other.id}];delete newer.targetName
  for(const load of [async()=>({data:copy(snapshot)}),()=>unpack(file)]){
   D=copy(newer);save()
   await restoreHere(load)
   check(!alerts.length&&D.subjects.some(row=>row.id===custom.id&&row.deleted)&&
    D.subjects.some(row=>row.id===other.id)&&D.routines.length===2&&D.activeRoutine===r.id&&
    D.m.length===2&&D.m.some(m=>m.j===other.id)&&D.targetName==='기말고사','restoring custom subjects retains later books and routines '+alerts.join(','))
  }
  return cases
}
eval('('+checks.toString().replace('const day=',()=>code+'\nconst day=')+')()').then(console.log).catch(e=>{console.error(e);process.exitCode=1})
