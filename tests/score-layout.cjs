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
 const page={style:{setProperty(){}}}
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
 const $=()=>page,sectionLabel=s=>s,sourceList=()=>['평가원','EBS','A&B <끝>']
 return {D,subjects,view:(name='',type=0)=>{src=name;mode=type;report();return page.innerHTML}}
 `)(page)
}
function checkPicker(panel){
 assert.equal(panel.match(/<select aria-label="출처"/g)?.length,1)
 assert.match(panel,/<div class="card"><div class="scoreHeading">.*?<\/div>\s*<label class="scoreSource">.*?<select aria-label="출처" onchange="src=this.value;report\(\)"><option value="">전체 출처<\/option>/)
}
test('example graph keeps a visible sample label, score dots and a single source picker in the header',()=>{
 const a=app(),out=a.view()
 checkPicker(out)
 assert.match(out,/<b>국어 모의고사<\/b><span class="chip [^"]*">예시<\/span>/)
 assert.doesNotMatch(out,/모의고사 -|선은 내 점수|성적통지표/)
 assert.match(out,/점은 내 점수/)
 assert.equal(out.match(/<circle /g).length,3)
 assert.match(a.view('',1),/0점이 1등급컷/)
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
