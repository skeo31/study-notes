// Offline tests for real routine handlers. Supply a fake form and in-memory storage.
const assert=require('node:assert/strict'),fs=require('node:fs')
const src=fs.readFileSync(process.argv[2]||'index.html','utf8')
function part(start,end){
 const a=src.indexOf(start),b=src.indexOf(end,a)
 assert(a!==-1&&b>a,start)
 return src.slice(a,b)
}
const impl=[
 part('function realDate(value)','let photo,points='),
 part('const syncKey=','function archiveOwner'),
 part('function commitRecords(changes)','async function clearDemo'),
 part('function setAutoAdvance(auto)','function play(i)'),
 part('function selectedRoutine()','function routineCard()'),
 part('const timerCursor=', 'function recordTimerThrough')
].join('\n')
function test(){
 const key='test',uid=()=>crypto.randomUUID(),esc=String
 const timerOrder=[0,1,2,3,4,5,6,7,1234],field=()=>'',timerOptions=()=>'',timerPage=()=>{}
 const tick=()=>{},$=()=>({select(){}}),alert=()=>{},confirm=()=>true
 let submit,fail=false
 function popup(name,body,fn){submit=fn}
 let D={queue:[[1,'국어',45]],auto:true,track:0,logs:[],start:0,plans:{},m:[],e:[],w:[],attempts:[],target:'2027-11-18',subjects:[{id:1234,name:'일본어',color:'#112233',deleted:false}]}
 let snapshot=copy(D)
 function save(){
  stampChanges(D,snapshot)
  checkRecord(D)
  if(fail)return false
  snapshot=copy(D)
  return true
 }
 function name(routineName,rename=false,duplicate=false){
  submit=null;editRoutineName(rename);return submit?.({routineName,duplicate})
 }
 function stage(n,j=1234,m=60,i=-1){submit=null;queueAdd(i);return submit({j,n,m})}
 assert(name('오전'))
 assert.equal(D.routines.length,2)
 const [legacy,am]=D.routines.map(r=>r.id)
 assert.deepEqual(D.routines[0].queue,[[1,'국어',45]])
 assert.equal(D.activeRoutine,am)
 assert(stage('문법'))
 assert(stage('10분 휴식',6,10))
 assert.equal(name('오전'),false)
 assert.equal(name('  '),false)
 assert.equal(name('<>'),false)
 assert(name('저녁',false,true))
 const pm=D.activeRoutine
 assert.equal(D.queue.length,2)
 assert(stage('문법 + 회화',1234,45,0))
 removeRoutine(1)
 assert(setAutoAdvance(false))
 assert.deepEqual(selectedRoutine().queue,[[1234,'문법 + 회화',45]])
 assert.equal(selectedRoutine().auto,false)
 D=copy(snapshot)
 switchRoutine({value:am})
 assert.deepEqual(D.queue,[[1234,'문법',60],[6,'10분 휴식',10]])
 assert.equal(D.auto,true)
 assert(name('아침',true))
 assert.equal(D.activeRoutine,am)
 D.start=Date.now();D.nextRoutine=1
 switchRoutine({value:pm})
 deleteRoutine()
 assert.equal(D.activeRoutine,am)
 assert.equal(D.routines.length,3)
 D.start=0;D.nextRoutine=-1
 fail=true
 assert.equal(name('오전 수정',true),false)
 assert.equal(selectedRoutine().name,'아침')
 assert.equal(stage('저장 실패',1,5),false)
 assert.equal(D.queue.length,2)
 fail=false
 queueAdd()
 switchRoutine({value:pm})
 assert.equal(submit({n:'late',j:2,m:30}),false)
 assert.equal(selectedRoutine().queue.length,1)
 deleteRoutine()
 assert.equal(D.activeRoutine,legacy)
 assert.equal(D.routines.find(x=>x.id===pm).deleted,true)
 assert.deepEqual(D.queue,[[1,'국어',45]])
 assert.equal(D.auto,true)
 checkRecord(snapshot)
 // Legally imported legacy rows need correction before making a named copy.
 for(const bad of [[1,'',15],[1,' ',15],[1,'국어',0],[1,'국어',1.5],[1,'국어',1441],[1,'국어',12,'extra']]){
  D={...D,activeRoutine:'',queue:[bad]}
  const before=copy(D)
  checkRecord(D)
  assert.equal(name('불러오기'),undefined)
  assert.equal(name('다른 이름',true),undefined)
  switchRoutine({value:am})
  assert.deepEqual(D,before)
  assert(stage('수정 후',1,12,0))
  assert(name('수정 후 저장 '+D.routines.length,true))
  assert.deepEqual(selectedRoutine().queue,[[1,'수정 후',12]])
  checkRecord(snapshot)
 }
 console.log('PASS legacy routine import, duplicate, edit, save failure, late form, manual switch, active lock, auto, deletion')
}
new Function('assert','return ('+test.toString().replace("const key='test',uid=","const key='test';\n"+impl+"\nconst uid=")+')()')(assert)
