// Offline checks for the first-visit guide. Use the real launch, nav and player handlers.
const assert=require('node:assert/strict')
const {test}=require('node:test')
const html=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function section(a,b){
 const i=html.indexOf(a),j=html.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return html.slice(i,j)
}
const source=[
 section('function closeIcon()', 'function popup('),
 section('function menuStart()', 'onhashchange=nav'),
 section('function safeGet(k)', 'function validateData('),
 section('const guideHiddenKey=', 'const chunk=4*1024*1024')
].join('\n')
function storage(){
 const data=new Map()
 return {getItem:k=>data.get(k)??null,setItem(k,v){if(this.full)throw Error('full');data.set(k,v)},removeItem:k=>data.delete(k),clear:()=>data.clear()}
}
function fixture(localStorage=storage(),sessionStorage=storage(),opts={}){
 const noop=()=>{},listeners={},location={hash:opts.hash||'',replace(hash){this.hash=hash}}
 const fields={},safety={childElementCount:0}
 const element=()=>({setAttribute(k,v){this[k]=v}})
 const media={append(video){this.video=video}},retry={}
 const document={
  body:{append(dialog){fields['#studyGuide']=dialog}},addEventListener:noop,
  createElement(tag){
   if(tag==='video')return {...element(),pause(){this.paused=true},removeAttribute(k){delete this[k]},load(){this.loaded=true},remove(){this.removed=true}}
   assert.equal(tag,'dialog')
   return {...element(),
    set innerHTML(s){
     this.markup=s
     this.tabs=Array.from(s.matchAll(/data-guide="(\w+)"[^>]*>([^<]+)/g),m=>({...element(),dataset:{guide:m[1]},textContent:m[2]}))
     const options=Array.from(s.matchAll(/<option value="([\d.]+)"( selected)?>/g),m=>({value:m[1],selected:!!m[2]}))
     this.controls={input:{},small:{},select:{options,value:options.find(o=>o.selected).value,add(o){options.push(o)}},
      '.guideNotice':{},'.guideMedia':media,'.guideError':{querySelector:()=>retry}}
    },
    querySelectorAll(){return this.tabs},querySelector(k){return this.controls[k]},
    showModal(){this.open=true},close(){this.open=false;this.onclose()},remove(){delete fields['#studyGuide']}
   }
  }
 }
 document.activeElement=document.body
 const $=k=>k==='#safety'?safety:k==='dialog[open]'?opts.dialog||fields['#studyGuide']:k==='#studyGuide'?fields[k]:{scrollTo:noop}
 const D={m:[],e:[],w:[],queue:[],logs:[],plans:{},diary:{},start:opts.timer||0,goal:360,target:'2027-11-18'}
 const layouts={menu:{visible:{home:!opts.hideHome,timer:true},order:['timer','home']}}
 const menu=['home','timer','files'],join=items=>items.join(''),navItems={home:['홈',''],timer:['타이머','']}
 const scrollTo=noop,home=noop,warmPDF=noop,revealSubjectReport=false
 const setTimeout=noop,setInterval=noop,addEventListener=(k,f)=>listeners[k]=f,removeEventListener=k=>delete listeners[k]
 const timerFocus={hidden:true},historyTx=async()=>null,syncKey='cache',key='legacy',hasOldScores=()=>false
 const notice=()=>safety.childElementCount++,draw=noop,badge=noop,mirror=noop,tick=noop
 const owner='',baseDoc=null,resumeDriveSession=()=>opts.drive
 let lastRaw,booted,changed,broken=false,blocked=false,restoring=false,stored=true,busy=false,authBusy=false
 function Option(text,value){this.value=value}
 // GUIDE
 return {launch,openGuide,offer:()=>offerGuide(location.hash),location,media,safety,retry,document,sessionStorage,
  hashChanged:()=>listeners.hashchange?.(),get dialog(){return fields['#studyGuide']}}
}
const app=Function('assert','storage','return ('+fixture.toString().replace('// GUIDE',source)+')')(assert,storage)
test('first landing, temporary dismissal, browser opt-out and manual Settings access',async()=>{
 const local=storage(),session=storage()
 let a=app(local,session)
 await a.launch()
 assert.ok(a.dialog?.open)
 assert.match(a.dialog.markup,/다시 보지 않기/)
 assert.match(a.dialog.markup,/주요 변경점.*미니 타이머.*0\.5초간 길게.*접어도 측정은 계속.*짧게 누르면 학습 타이머/s)
 assert.match(a.dialog.markup,/Google Drive 연결하기.*설정 → Drive 연결 · 관리.*Google 계정으로 로그인.*권한.*✓ 동기화됨.*같은 계정.*지금 동기화/s)
 assert.doesNotMatch(a.dialog.markup,/<(?:form|input)[^>]+(?:email|password)/)
 assert.match(a.dialog.markup,/Safari에서 홈 화면에 추가하기.*주소창 왼쪽.*가로줄 메뉴.*공유.*홈 화면에 추가.*웹 앱으로 열기.*추가/s)
 assert.match(html,/id="guideOpen" type="button"[^>]+onclick="openGuide\(\)"/)
 a.dialog.close()
 assert.ok(!a.dialog)
 a=app(local,session)
 await a.launch()
 assert.ok(!a.dialog,'same session')
 a=app(local)
 await a.launch()
 const hide=a.dialog.controls.input
 hide.checked=true;hide.onchange()
 a.dialog.close()
 a=app(local)
 await a.launch()
 assert.ok(!a.dialog,'permanent opt-out survives a new session')
 a.openGuide()
 const check=a.dialog.controls.input
 assert.equal(check.checked,true)
 check.checked=false;check.onchange()
 a.dialog.close()
 a=app(local)
 await a.launch()
 assert.ok(a.dialog.open,'manual re-enable')
})
test('default, explicit home and customized first page all offer help without redirect loops',async()=>{
 for(const opts of [{},{hash:'#home'},{hideHome:true}]){
  const a=app(undefined,undefined,opts)
  await a.launch()
  assert.equal(a.location.hash,opts.hideHome?'#timer':opts.hash||'')
  a.hashChanged()
  assert.ok(a.dialog?.open)
  a.location.hash='#files';a.hashChanged()
  assert.ok(!a.dialog)
 }
})
test('deep links, running timers, existing dialogs and storage warnings are left alone',async()=>{
 for(const opts of [{hash:'#files'},{hash:'#timer'},{timer:100},{dialog:true}]){
  const a=app(undefined,undefined,opts)
  await a.launch()
  assert.ok(!a.dialog)
 }
 const a=app()
 a.safety.childElementCount=1
 await a.launch()
 assert.ok(!a.dialog)
 const b=app(),pending=b.launch()
 b.location.hash='#timer'
 await pending
 assert.ok(!b.dialog,'navigation while reading the initial device snapshot')
})
test('wait for Drive and do not interrupt someone who moved on',async()=>{
 for(const action of ['stay','navigate','edit','background']){
  let done
  const a=app(undefined,undefined,{drive:new Promise(resolve=>done=resolve)})
  await a.launch()
  assert.ok(!a.dialog)
  if(action==='navigate')a.location.hash='#timer'
  if(action==='edit')a.document.activeElement={}
  if(action==='background')a.document.hidden=true
  done();await Promise.resolve()
  assert.equal(!!a.dialog,action==='stay')
 }
})
test('all three videos, native controls, speed selection, native changes, errors, retry and teardown',()=>{
 const a=app()
 a.openGuide()
 const {tabs,controls}=a.dialog,speed=controls.select,v=a.media.video
 assert.match(a.dialog.markup,/스터디 노트 사용법 <span>· elevenlabs\.io<\/span>/)
 assert.deepEqual(tabs.map(t=>t.textContent),['대학생용','고등학생용','설정·부가기능'])
 assert.match(controls['.guideNotice'].textContent,/HTML 강의자료/)
 assert.equal(v.src,'guide/campus.mp4')
 assert.equal(v.poster,'guide/campus.jpg')
 assert.deepEqual([v.controls,v.playsInline,v.preload,!!v.autoplay],[true,true,'none',false])
 assert.deepEqual([v.playbackRate,v.defaultPlaybackRate],[1.3,1.3])
 v.playbackRate=Math.fround(1.3);v.onratechange()
 assert.equal(speed.value,'1.3')
 assert.deepEqual(speed.options.map(o=>+o.value),[0.75,1,1.25,1.3,1.5,1.75,2])
 speed.value='1.5';speed.onchange()
 assert.deepEqual([v.playbackRate,v.defaultPlaybackRate],[1.5,1.5])
 tabs[1].onclick()
 assert.ok(v.paused&&v.removed&&!v.src&&!v.onerror&&!v.onratechange)
 const core=a.media.video
 assert.equal(core.src,'guide/core.mp4')
 assert.equal(core.poster,'guide/core.jpg')
 assert.equal(core.playbackRate,1.5)
 assert.deepEqual(tabs.map(t=>t['aria-pressed']),['false','true','false'])
 assert.match(controls['.guideNotice'].textContent,/OMR 채점/)
 core.playbackRate=0.5;core.onratechange()
 assert.equal(speed.value,'0.5')
 core.onerror()
 assert.ok(core.hidden&&!controls['.guideError'].hidden)
 a.retry.onclick()
 assert.ok(controls['.guideError'].hidden&&a.media.video.loaded)
 assert.equal(a.media.video.src,'guide/core.mp4')
 assert.equal(a.media.video.playbackRate,0.5)
 speed.value='2';speed.onchange()
 tabs[2].onclick()
 assert.deepEqual(tabs.map(t=>t['aria-pressed']),['false','false','true'])
 assert.equal(a.media.video.src,'guide/settings.mp4')
 assert.equal(a.media.video.poster,'guide/settings.jpg')
 assert.equal(a.media.video.playbackRate,2)
 assert.equal(a.media.video.preload,'none')
 assert.equal(!!a.media.video.autoplay,false)
 assert.match(controls['.guideNotice'].textContent,/좌우 배치/)
 a.dialog.close()
 assert.ok(a.media.video.paused&&a.media.video.removed&&!a.media.video.src)
})
test('storage write failure cannot misrepresent the opt-out',()=>{
 const local=storage(),a=app(local)
 a.openGuide()
 const {input,small}=a.dialog.controls
 local.full=true;input.checked=true;input.onchange()
 assert.equal(input.checked,false)
 assert.match(small.textContent,/저장하지 못했어요/)
})

test('a storage warning dismisses the guide and releases the video',async()=>{
 for(const id of ['tab','local','broken']){
  const a=app()
  await a.launch()
  const video=a.media.video,warning={}
  const $=sel=>sel==='#safety'?{querySelector:()=>warning}:sel==='#studyGuide'?a.dialog:{open:false}
  const notice=Function('$','timerFocus',section('function notice(id,message)', 'function safeGet(k)')+'\nreturn notice')($,{hidden:true})
  notice(id,'저장 상태 확인')
  assert.ok(!a.dialog)
  assert.equal(warning.textContent,'저장 상태 확인')
  assert.ok(video.paused&&video.removed)
 }
})
