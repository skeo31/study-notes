'use strict'
// Offline UI checks on the shipped functions, with synthetic books and exam responses only.
const assert=require('node:assert/strict')
const {test}=require('node:test')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function part(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const code=[
 part('const defaultSubjects=','// Correct a displaced modal'),
 part('const uid=()=>crypto.randomUUID()', 'function init()'),
 part('function subjectDot(', 'function go(p)'),
 part('function commitRecords(', 'async function clearDemo'),
 part('function questionLabel(', '// Ignore common passages'),
 part('function examReviews(', 'async function deleteReview('),
 part('function realDate(', 'const wallTime='),
 part('function recordKey(', 'function reviveRecords('),
 part('function saveReview(', 'function draw()'),
 part('let draft=()=>D.sheet', 'function parseAnswer('),
 part('function bubbles(', 'function paperOMR('),
 part('function bookButtons(', 'function cutInput('),
 part('function gradeSheet()', 'function realDate('),
 part('const shortAnswerOK=', 'function photoGradeReady('),
 part('const libraryLayoutKey=', 'function bookAction('),
 part('function bookInfo(', '// Native horizontal scrolling'),
 part('function results()', 'async function delBook('),
 part('function toBook(', '// Measure page structure'),
 'function emptyAnswer(b,x){',part('const empty=k=>', 'const grade=(i,label,on)'),'return empty(1)}'
]
const id=Number.MAX_SAFE_INTEGER-2
function app(){
 const fields={b:{},j:{},v:{},c:{},q:{},custom:{},src:{}}
 const elements={
  '#scoreLimit':{},'#questionLimit':{},'#cutEntry':{},'#autoCuts':{},'#scoreWarning':{scrollIntoView(){}},
  '#box form':{elements:fields},'#box [name=j]':fields.j,'#box [name=q]':fields.q,
  '#box [name=src]':fields.src,'#paperHint':{},'#verified':{checked:true},
  '#box':{close(){}},'#removeAttempt':{},'#errors':{},'#fileListToggle':{setAttribute(){}},
  '#results':{classList:{toggle(){}},querySelectorAll(){return []}}
 }
 return Function('id','elements','fields','assert',code.join('\n')+`
 let timerOrder,timerSubjects,timerColors,body,submit,read,allowed=true,bookState
 const timerFocus={hidden:true},$=s=>elements[s],copy=structuredClone,sectionLabel=s=>s
 const go=()=>{},save=()=>allowed,draw=()=>refreshSubjects(),confirm=()=>true,alert=assert.fail
 const popup=(name,html,callback)=>{body=html;submit=callback}
 const sameContent=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const plan=()=>{fields.j.innerHTML=subjectOptions(6,true)},sourceList=()=>['EBS'],sourceOptions=()=>''
 const watchTray=()=>{},qIcon=()=>'',questionDoc=()=>null
 const bookM=()=>D.m.find(m=>m.id===bookState.id),qList=()=>bookM().qs,readBook=(...args)=>read=args
 D.track=0
 D.subjects=[{id,name:'실험 & 계산',color:'#abc123',deleted:false}]
 D.m=[
  {id:'other',n:'A 1',j:0,u:'HTML',s:0,local:true,html:true,src:'EBS'},
  {id:'paper',n:'A 10',j:id,u:'시험지 · HTML 해설',s:0,local:true,pair:true,src:'EBS'},
  {id:'html',n:'A 2',j:id,u:'HTML',s:0,local:true,html:true,src:'EBS'},
  {id:'link',n:'A 3',j:id,u:'링크',s:0,src:'기타'}
 ]
 draw()
 return {D,day,fields,elements,body:()=>body,submit:v=>submit(v),setup,defaultCount,gradeSheet,
  exam,list,result,retry,saveReview,solve,errors,planForBook,emptyAnswer,toBook,read:()=>read,
  book:b=>bookState=b,allow:v=>allowed=v,draw,subjectFilters,select:()=>{f=r=id+1},
  selection:()=>[f,r],show:(list=false)=>{libraryList=list;query='a';ms='EBS';sortMaterials('name');return $('#results').innerHTML}}
 `)(id,elements,fields,assert)
}
function start(a,book=1){
 a.fields.j.value=String(id)
 a.setup(book)
 assert.match(a.body(),/실험 &amp; 계산/)
 assert.equal(a.fields.q.value,30)
 assert.equal(a.fields.q.readOnly,false)
 assert(a.fields.custom.checked&&a.fields.custom.disabled)
 a.submit({j:String(id),src:'EBS',d:a.day,b:String(book),n:'Test',q:'4'})
 assert.equal(a.D.sheet.standard,false)
 Object.assign(a.D.sheet,{keys:'1 2 3 0',a:['1','3','','000'],short:{3:true}})
}
test('custom OMR grades, counts blank answers separately, links reviews and preserves a failed submission',()=>{
 const a=app()
 start(a)
 const {D}=a
 D.sheet.points='10 20 30 40'
 D.sheet.cuts='90 80 60 50'
 a.allow(false)
 const old=structuredClone(D)
 a.gradeSheet()
 assert.deepEqual(D,old)
 a.allow(true)
 a.gradeSheet()
 assert.equal(D.sheet,null)
 assert.equal(D.attempts[0].hits,2)
 assert.equal(D.attempts[0].v,50)
 assert.equal(a.list(id).length,1)
 assert.equal(a.list(id)[0].scaled,false)
 assert.deepEqual(D.w.map(w=>[w.j,w.q,w.r,w.id]),[[id,2,8,D.e[0].id],[id,3,7,D.e[0].id]])
 assert.match(a.body(),/정답 2\s+오답 1\s+미응답 1/)
 assert.match(a.body(),/questionBook\(1,null,2,4\)/)
 a.result(0,true)
 assert.doesNotMatch(a.body(),/id="resultQ[03]"/)
 assert.match(a.body(),/id="resultQ2"/)
 a.solve(0,true)
 assert.equal(D.w[0].k,1)
 a.solve(0,false)
 assert.equal(D.w[0].k,0)
 a.retry(0)
 assert.deepEqual(D.sheet.a,['','','',''])
 assert.equal(D.sheet.j,id)
 assert.equal(D.sheet.book,'paper')
})
test('unweighted HTML-linked OMR uses the hit rate and only advertises available actions',()=>{
 const a=app()
 start(a,2)
 a.gradeSheet()
 assert.equal(a.D.e[0].v,50)
 assert.equal(a.D.e[0].scaled,true)
 assert.match(a.body(),/readBook\(2\)/)
 assert.doesNotMatch(a.body(),/questionBook\(|번호를 누르면/)
})
test('filters retain archived history across refreshes and clear when its last record disappears',()=>{
 const a=app()
 start(a)
 a.gradeSheet()
 a.D.subjects[0].deleted=true
 a.draw()
 a.select()
 a.draw()
 assert.deepEqual(a.selection(),[id+1,id+1])
 const html=a.show()
 assert(html.indexOf('material-2')>=0&&html.indexOf('material-2')<html.indexOf('material-1'))
 assert.doesNotMatch(html,/material-[03]/)
 assert.match(html,/HTML 열기/)
 assert.match(html,/questionBook\(1\)/)
 assert.doesNotMatch(a.show(true),/material-[03]/)
 a.errors()
 assert.match(a.elements['#errors'].innerHTML,/실험 &amp; 계산 \(삭제됨\)/)
 a.D.m=[];a.D.w=[]
 a.draw()
 assert.deepEqual(a.selection(),[0,0])
})
test('a plan started from a historical book has a selectable subject',()=>{
 const a=app()
 a.D.subjects[0].deleted=true
 a.draw()
 a.planForBook(1)
 assert.equal(a.fields.b.value,'paper')
 assert(a.fields.j.innerHTML.includes('value="'+a.fields.j.value+'" selected'))
})
test('a PDF question with HTML explanations opens the linked answer in the full reader',()=>{
 const a=app(),b={id:'paper',htmlAnswer:true,i:0},x={a:[]}
 a.D.m[1].qs=[x]
 a.book(b)
 assert.match(a.emptyAnswer(b,x),/toBook\(1\)/)
 assert.match(a.emptyAnswer({...b,htmlAnswer:false},x),/등록된 해설지가 없어요/)
 let callback
 a.elements['#reader']={open:true,querySelector:()=>true,addEventListener:(type,fn)=>callback=fn,close(){this.open=false;callback()}}
 a.toBook(1)
 assert.deepEqual(a.read(),[1,1,x])
})
test('manual scores enforce custom limits and keep existing review progress when edited',()=>{
 const a=app(),{D}=a
 a.fields.j.value=String(id)
 a.exam()
 assert.equal(a.fields.v.max,100)
 assert.match(a.elements['#questionLimit'].textContent,/1~200/)
 const row={j:String(id),src:'EBS',n:'Test',d:a.day,c:'90, 80',q:'3, 3, 200',v:'81.5',r:'판단 오류'}
 for(const invalid of [{v:'100.5'},{q:'201'},{v:'10.3'},{c:'80 90'}]){
  assert.equal(a.submit({...row,...invalid}),false)
  assert.equal(D.e.length,0)
  assert.equal(D.w.length,0)
 }
 a.submit(row)
 assert.equal(a.list(id)[0].v,81.5)
 assert.deepEqual(D.w.map(w=>w.q),[3,200])
 a.solve(0,true)
 a.exam(D.e[0])
 a.submit({...row,n:'Updated',q:'3 50',r:'계산 실수'})
 assert.deepEqual(D.w.map(w=>[w.q,w.k,w.r,w.n]),[[3,1,3,'Updated'],[50,0,4,'Updated']])
 assert.equal(a.list(id).length,1)
 assert.equal(D.removed.w['a:'+D.e[0].id+':200'],true)
})
