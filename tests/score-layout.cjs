// Exercise the rendered score panel with synthetic scores and OMR results.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const html=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function part(a,b){
 const i=html.indexOf(a),j=html.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return html.slice(i,j)
}
function app(){
 const page={style:{setProperty(){}},querySelector(){return null}}
 const code=[
  part('const defaultSubjects=', '// Correct a displaced modal'),
  part('const uid=()=>crypto.randomUUID()', 'function init()'),
  part('function subjectFilters(', 'function go(p)'),
  part('function sourceOptions(', 'let newSource='),
  part('function graph(a)', 'function filterWrong(i)'),
  part('function trendPreview()', '// start is the original'),
  part('function scoreAction(e)', '\n')
 ].join('\n')
 return Function('page',code+`
 const subjects={...defaultSubjects},colors=defaultColors,subjectRows=[{id:0,name:'국어',color:colors[0]}]
 const controls=[{},{},{},{}],body={querySelector(){return null}},dialog={
  style:page.style,querySelector:()=>body,querySelectorAll:()=>controls
 }
 const popup=(title,html)=>{dialog.title=title;dialog.html=html}
 const $=s=>s==='#box .homeScores'?dialog:page,sectionLabel=s=>s,sourceList=()=>['평가원','EBS','A&B <끝>']
 return {D,subjects,subjectRows,openHomeScores,dialog,body,controls,tab:()=>[j,src,mode,scoreRange],view:(name='',type=0)=>{src=name;mode=type;report();return page.innerHTML},
  selectPeriod:i=>{period(i);return page.innerHTML}}
 `)(page)
}
function checkPicker(panel){
 assert.equal(panel.match(/<select aria-label="출처"/g)?.length,1)
 assert.match(panel,/<div class="card"><div class="scoreHeading">.*?<\/div>\s*<label class="scoreSource">.*?<select aria-label="출처" onchange="src=this.value;report\(\)"><option value="">전체 출처<\/option>/)
}
function checkPeriod(panel,selected,first,last){
 const picker=panel.match(/<select\b[^>]*aria-label="그래프 회차"[^>]*>([\s\S]*?)<\/select>/)
 assert.ok(picker,'graph period selector')
 const options=[...picker[1].matchAll(/<option\b([^>]*)>([^<]+)<\/option>/g)]
 assert.deepEqual(options.map(m=>m[2].trim()),['전체 회차','최근 3회','최근 5회','최근 10회'])
 assert.equal(Math.max(0,options.findIndex(m=>/\bselected\b/.test(m[1]))),selected)
 const rounds=[...panel.matchAll(/<text\b[^>]*>(\d+)회<\/text>/g)].map(m=>+m[1])
 assert.deepEqual(rounds,Array.from({length:last-first+1},(_,i)=>first+i))
}
test('example graph keeps a visible sample label, score dots and a single source picker in the header',()=>{
 const a=app(),out=a.view()
 checkPicker(out)
 assert.match(out,/<b>국어 모의고사<\/b><span class="chip [^"]*">예시<\/span>/)
 assert.doesNotMatch(out,/모의고사 -|선은 내 점수|성적통지표/)
 assert.match(out,/점은 내 점수/)
 assert.equal(out.match(/<circle /g).length,6)
 checkPeriod(out,0,1,6)
 checkPeriod(a.selectPeriod(1),1,4,6)
 checkPeriod(a.selectPeriod(0),0,1,6)
 assert.match(a.view('',1),/0점이 1등급컷/)
})
test('all rounds is the default, and switching ranges changes the graph and average but not the report table',()=>{
 const a=app()
 a.D.e=Array.from({length:12},(_,i)=>({
  j:0,n:'시험 '+(i+1),d:'2026-10-'+String(i+1).padStart(2,'0'),src:i%2?'EBS':'평가원',v:81+i,c:[85,78,71]
 })).reverse()
 function check(out,index,first,last,mean){
  checkPeriod(out,index,first,last)
  assert.ok(out.includes('컷이 있는 '+(last-first+1)+'회 평균은 1컷 대비 <b>+'+mean+'점</b>'))
  assert.equal(out.match(/<tr>/g).length,last+1) // includes column headings
 }
 const initial=a.view()
 assert.equal(initial.match(/<circle /g).length,12)
 check(initial,0,1,12,1.5)
 check(a.selectPeriod(1),1,10,12,6)
 check(a.selectPeriod(2),2,8,12,5)
 check(a.selectPeriod(3),3,3,12,2.5)
 check(a.selectPeriod(0),0,1,12,1.5)
 check(a.view('EBS',1),0,1,6,2)
 check(a.selectPeriod(1),1,4,6,5)
 check(a.selectPeriod(0),0,1,6,2)
})
test('changing source updates summary, graph and table together, including OMR detail links',()=>{
 const a=app()
 a.D.e=[{j:0,n:'9월 모의',d:'2026-09-01',src:'평가원',v:93,c:[92,85,75],std:132,pct:98}]
 a.D.attempts=[{j:0,n:'10월 실전',d:'2026-10-01',src:'EBS',v:87,full:100,c:[90,83,75],a:[1]}]
 let out=a.view()
 checkPicker(out)
 assert.doesNotMatch(out,/예시/)
 assert.match(out,/87점/)
 assert.match(out,/result\(0\)/)
 assert.match(out,/detail\(0\)/)
 assert.equal(out.match(/<circle /g).length,2)
 out=a.view('평가원')
 checkPicker(out)
 assert.match(out,/value="평가원" selected/)
 assert.match(out,/93점/)
 assert.match(out,/표준점수 132 · 백분위 98/)
 assert.match(out,/평균은 1컷 대비 <b>\+1점<\/b>/)
 assert.doesNotMatch(out,/10월 실전/)
 assert.equal(out.match(/<circle /g).length,1)
 assert.match(a.view('EBS',1),/평균은 1컷 대비 <b>-3점<\/b>/)
})
test('empty filters keep a usable picker, escape names and allow the user to return to all sources',()=>{
 const a=app()
 a.subjects[0]='수학 <선택>'
 a.D.e=[{j:0,n:'수학 1회',d:'2026-09-01',src:'평가원',v:80,c:[]}]
 const empty=a.view('A&B <끝>')
 checkPicker(empty)
 assert.match(empty,/수학 &lt;선택&gt; 모의고사/)
 assert.match(empty,/A&amp;B &lt;끝&gt;<\/span>/)
 assert.match(empty,/이 출처에 등록된 성적이 없어요/)
 assert.doesNotMatch(empty,/예시|<figure>|<끝>|<선택>/)
 assert.match(a.view(),/수학 1회/)
 const missingCuts=a.view('평가원',1)
 checkPicker(missingCuts)
 assert.match(missingCuts,/1등급컷을 입력한 시험이 없어요/)
})
test('cut comparison uses only the selected rounds and leaves missing cuts blank',()=>{
 const a=app()
 a.D.e=Array.from({length:5},(_,i)=>({
  j:0,n:'모의 '+i,d:'2026-12-0'+(i+1),src:'EBS',v:90,c:i===0?[88,80,72]:[]
 }))
 const all=a.view('EBS',1)
 checkPeriod(all,0,1,5)
 assert.match(all,/컷이 있는 1회 평균은 1컷 대비 <b>\+2점/)
 const recent=a.selectPeriod(1)
 assert.match(recent,/선택한 회차 중 1등급컷을 입력한 시험이 없어요/)
 assert.doesNotMatch(recent,/<figure>|평균은/)
 assert.equal(recent.match(/<tr>/g).length,6)
 checkPeriod(a.selectPeriod(0),0,1,5)
})
test('subject strips and timer shortcuts share a 36px minimum height, preserving 44px touch targets',()=>{
 assert.match(html,/:is\(#score,#errors,#files\)>\.filters button,\s*#timer \.instantKeys button\{position:relative;min-height:36px;padding-block:0\}/)
 assert.match(html,/:is\(#score,#errors,#files\)>\.filters button::after,\s*#timer \.instantKeys button::after\{[^}]*inset:-4px 0\}/)
 assert.match(html,/main article>\.filters\{[^}]*padding:4px;/)
 assert.match(html,/#timer \.instantKeys\{display:grid;[^}]*gap:8px 7px\}/)
 assert.match(html,/@container\(max-width:297px\)\{[^\n]*\.instantKeys\{column-gap:4px\}/)
 assert.match(html,/:is\(#files,#errors,#score\)>\.filters button\{[^}]*font-size:13px;/)
 assert.match(html,/#timer \.instantKeys button\{display:flex;[^}]*font-size:13px;/)
})
test('the graph source button remains compact and separate from the subject strip',()=>{
 assert.match(html,/#score \.scoreSource\{[^}]*margin-left:auto;[^}]*height:34px/)
 assert.match(html,/#score \.scoreSource select\{[^}]*height:44px/)
 assert.doesNotMatch(html,/#score>\.filters\+select/)
})

test('home score details filter by subject, source, range and comparison without changing the score tab',()=>{
 const a=app()
 a.subjectRows.push({id:1,name:'수학'})
 a.D.e=Array.from({length:6},(_,i)=>({j:0,d:'2026-12-0'+(i+1),n:'모의 <'+i+'>',v:86+i,src:i?'평가원':'EBS',c:[85]}))
 a.D.attempts=[{j:1,n:'실전',d:'2026-12-07',v:87,full:100,c:[90],a:[1]}]
 a.view('EBS',1);a.selectPeriod(2)
 a.openHomeScores(0)
 const [subject,source,comparison,range]=a.controls
 assert.equal(a.dialog.title,'성적 추이')
 assert.match(a.dialog.html,/전체 회차/)
 const body=()=>a.body.innerHTML
 assert.equal(body().match(/<circle /g).length,6)
 assert.match(body(),/모의 &lt;0&gt;/)
 assert.match(body(),/detail\(0\)/)
 source.value='평가원';source.onchange()
 assert.equal(body().match(/<circle /g).length,5)
 assert.doesNotMatch(body(),/EBS/)
 range.selectedIndex=1;range.onchange()
 assert.equal(body().match(/<circle /g).length,3)
 comparison.selectedIndex=1;comparison.onchange()
 assert.match(body(),/0점이 1등급컷/)
 assert.match(body(),/3회 평균은 1컷 대비 <b>\+5점/)
 subject.value='1';subject.onchange()
 assert.match(body(),/result\(0\)/)
 assert.doesNotMatch(body(),/detail\(/)
 assert.equal(source.value,'')
 assert.deepEqual(a.tab(),[0,'EBS',1,5])
})
