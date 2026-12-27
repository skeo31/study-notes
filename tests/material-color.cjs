'use strict'
// Run the real editor, title rendering and Drive merge with synthetic data.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function part(start,end){
 const a=src.indexOf(start),b=src.indexOf(end,a)
 assert(a>=0&&b>a,start)
 return src.slice(a,b)
}
const sample={start:0,track:0,queue:[],m:[{id:'book',n:'<자료>',j:0,s:0,src:'EBS',u:'문제',local:true,inkMap:{p:{id:'v1'}},qs:[{id:'q',n:1,memo:'풀이'}]}],
 logs:[],e:[],attempts:[],diary:{},plans:{},w:[],goal:360}
const app=Function('initial',[
 part('const defaultSubjects=','// Correct a displaced modal'),
 part('function commitRecords(', 'async function clearDemo'),
 part('function editBookInfo(', 'function bookMenu('),
 part('function bookInfo(', '// Native horizontal scrolling'),
 `let submit,body,libraryList=false,canSave=true
 const pick={},reset={},title={style:{}},$=s=>({'#bookNameColor':pick,'#bookNameDefault':reset,'#bookTitleEdit':title})[s]
 const popup=(_,html,fn)=>{body=html;submit=fn},alert=()=>{},save=()=>canSave
 const subjects=defaultSubjects,colors=defaultColors
 const bookActions=()=>'',qIcon=()=>'',sourceOptions=()=>'',sourceList=()=>['EBS'],subjectOptions=()=>''
 D=initial
 return {D,pick,reset,title,open(){editBookInfo(D.m[0]);return body},allow:v=>canSave=v,
  submit:(name=D.m[0].n)=>submit({title:name,j:'0',src:'EBS'}),select(c){pick.value=c;pick.oninput()},
  render(list){libraryList=list;return libraryEntry(D.m[0],0,false)},bookNameSpan,bookNameInk}`
].join('\n'))
test('color preview is a draft, persists across reopen and resets without changing the source or notes',()=>{
 const a=app(structuredClone(sample))
 assert.match(a.open(),/id="bookNameColor"/)
 assert.equal(a.title.style.color,'')
 assert.equal(a.reset.disabled,true)
 a.select('#193BA0')
 assert.match(a.title.style.color,/light-dark\(#193ba0,rgb\(/)
 assert.deepEqual(a.D,sample)
 a.allow(false);assert.equal(a.submit(),false);assert.deepEqual(a.D,sample)
 a.allow(true);a.submit()
 const b=app(JSON.parse(JSON.stringify(a.D)))
 b.open();assert.equal(b.pick.value,'#193ba0')
 assert.equal(b.reset.disabled,false)
 for(const list of [false,true])assert.match(b.render(list),/color:light-dark\(#193ba0,.*?&lt;자료&gt;/)
 b.reset.onclick();assert.equal(b.title.style.color,'')
 b.submit();assert.deepEqual(b.D,sample)
})
test('invalid imported colors cannot inject CSS or markup and stale dialogs cannot overwrite new values',()=>{
 const a=app(structuredClone(sample))
 for(const color of ['#123456;color:red','" autofocus="true',['#123456'],null])
  assert.equal(a.bookNameSpan({titleColor:color,n:'<b>'}),'<span>&lt;b&gt;</span>')
 assert.match(a.bookNameInk('#ffffff'),/^light-dark\(rgb\(.*\),#ffffff\)$/)
 a.open();a.select('#1203ff')
 a.D.m[0].titleColor='#336699';assert.equal(a.submit(),false)
 assert.equal(a.D.m[0].titleColor,'#336699')
})
test('Drive merges title colors separately from renamed titles, preserving resets and links',()=>{
 const {combined,stampChanges}=Function([
  "const key='test',steps=[1,3,7,14,30],uid=()=>crypto.randomUUID(),pad=n=>String(n).padStart(2,'0')",
  part('const syncKey=','function archiveOwner'),
  part('function mergeDiary','function badge'),
  part('function sourceHistory','function manageSources'),
  part('function questionLabel','function reviewLabel'),
  part('const timerCursor=', 'function recordTimerThrough'),
  'return {combined,stampChanges}'
 ].join('\n'))()
 const a=structuredClone(sample),b=structuredClone(sample)
 a.m[0].titleColor='#8a1919';stampChanges(a,sample)
 assert(a.m[0]._times.titleColor>0)
 b.m[0].n='새 이름';stampChanges(b,sample)
 const merged=combined(sample,b,a),m=merged.m[0]
 assert.equal(m.n,'새 이름');assert.equal(m.titleColor,'#8a1919')
 assert.deepEqual(m.inkMap,sample.m[0].inkMap)
 assert.equal(m.qs[0].memo,'풀이')
 const c=structuredClone(merged)
 delete c.m[0].titleColor;stampChanges(c,merged)
 assert.equal(combined(merged,c,merged).m[0].titleColor,undefined)
})
