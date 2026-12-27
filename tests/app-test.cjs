// Offline checks. Extract real app functions and model browser events, canvas and file reads in memory.
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
const assert=require('node:assert/strict')
function part(start,end){
 const i=src.indexOf(start),j=src.indexOf(end,i)
 assert(i>=0&&j>i,start)
 return src.slice(i,j)
}
for(const s of src.matchAll(/<script>([^]*?)<\/script>/g))new Function(s[1])
const code=[
 part('const midnightAfter=','function countedDurations'),
 part('function recordTimerThrough','function refreshClock'),
 part('const nums=s=>','function updateSheet('),
 part('async function renderPieces','function showQuestion'),
 part('function paintLine','function readerTop'),
 part('function bindPieceZoom','async function saveDeskImage'),
 part('function finishReaderInk','function releaseReader')
].join('\n')
async function test(){
 const D={m:[]},start=+new Date('2026-12-27T23:40:00'),d={auto:true,logs:[],queue:[[0,'읽기',50],[6,'휴식',10],[2,'영어',30]]}
 setTimerStage(d,0,'읽기',50,0,start)
 for(const mins of [25,100,110])advanceTimer(d,start+mins*60000)
 assert.deepEqual(d.logs.map(x=>[x.d,x.j,x.t]),[['2026-12-27',0,1200],['2026-12-28',0,1800],['2026-12-28',6,600],['2026-12-28',2,1800]])
 console.log('PASS midnight, suspension, automatic routine')
 const flags={}
 assert.deepEqual(parseAnswer('문항,정답,배점\n2,②,3\n1,③,2',2),[['3','2'],['2','3']])
 assert.deepEqual(parseAnswer('문항,정답,배점\n2,②,3',2,flags),[[],[]])
 assert.equal(flags.partial,true)
 const e={keys:'1 2',a:['','']},draft=()=>e
 const els={'#keyfile':{files:[{}],isConnected:true},'#scan':{},'#verified':{},'#answerPage':{value:'1'}}
 const $=k=>els[k],isBookText=()=>false
 let scanBusy=false,destroyed=false,painted=false
 const openDoc=async()=>({count:1,text:async()=>{e.keys='4 3';return ''},destroy(){destroyed=true},paint(){painted=true}})
 await recognize()
 assert.deepEqual([e.keys,painted,destroyed,scanBusy,$('#verified').disabled],['4 3',false,true,false,false])
 console.log('PASS OMR numbered CSV, partial table, edited answer cancels OCR')
 const renderId=1,bookState={},view=[],children=[],host={append:x=>children.push(x),isConnected:true}
 const ctx=new Proxy({},{get:(t,k)=>t[k]||(()=>{})})
 const document={createElement:tag=>({tag,dataset:{},getContext:()=>ctx,getBoundingClientRect:()=>({width:80,height:80,left:0,top:0})})}
 const questionDoc=()=>({paint:async(p,c)=>{if(p===2)throw Error('broken page');c.width=c.height=80}})
 await renderPieces(0,host,{q:[1,2,3].map(p=>[p,0,0,1,1])},renderId)
 assert.deepEqual(children.map(c=>c.tag),['canvas','small','canvas'])
 assert.match(children[1].textContent,/2쪽/)
 console.log('PASS good pages retained around failed portion')
 const handlers={},saved=[],target=children[0]
 Object.assign(target,{isConnected:true,matches:()=>true,closest:()=>null})
 const area={firstElementChild:{id:'piece0',contains:()=>true},after(){},setPointerCapture(){},addEventListener:(k,f)=>handlers[k]=f}
 const desk={querySelectorAll:()=>[area],querySelector:()=>null}
 const inkDrafts=new Map(),inkWrites=new Map(),inkKeys=()=>new Set(),penOnly=false,inkWidths={erase:4}
 const colors={8:"#556677"},makePalette=(_bar,_toggle,_command,color)=>{assert.equal(color,colors[8]);return ({mode:'write',stroke:()=>({pts:[],weight:.001,color:'#222222'})})},fileStore=async(name,v)=>saved.push([name,v.length])
 const bind=deskWriting(desk,{id:'paper',j:8})
 await bind(target,0,1,0,0,80)
 const fire=(type,id,kind='pen')=>handlers[type]({type,button:0,target,pointerId:id,pointerType:kind,clientX:12,clientY:20})
 fire('pointerdown',1);fire('pointermove',1)
 finishReaderInk();finishReaderInk()
 assert.deepEqual(saved,[['paper-0-1',1]])
 fire('pointerdown',2);fire('pointerup',2)
 fire('pointerdown',3,'touch');fire('pointerdown',4,'touch');fire('pointerup',4,'touch');fire('pointerup',3,'touch')
 assert.deepEqual(saved,[['paper-0-1',1],['paper-0-1',2]])
 console.log('PASS suspended stroke saved once, fresh stylus input accepted and pinch canceled')
}
new Function('assert','return ('+test.toString().replace('const D=',code+'\nconst D=')+')()')(assert).catch(e=>{console.error(e);process.exitCode=1})
