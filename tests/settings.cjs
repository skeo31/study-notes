// Offline regression checks for the actual Settings markup and event handlers.
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function part(start,end){
 const i=src.indexOf(start),j=src.indexOf(end,i)
 assert(i>=0&&j>i,start)
 return src.slice(i,j)
}
const code=[
 part('function orderHandle(', '// User-triggered measurements'),
 part('let menu=Object.keys(allMenuLabels)', 'onhashchange=nav'),
 part('function homeColumns(', 'function home(){'),
 part('function timerColumns(', 'function timerPage('),
 part('function commitRecords(', 'async function clearDemo'),
 part('function settingsChild(', 'function splitDockSetting('),
 part('function closeIcon(', '// Only a Settings child')
].join('\n')
function test(){
 const D={target:'2027-11-18'},store=new Map(),initial={...D}
 let fail=''
 const localStorage={
  setItem(k,v){if(fail===k)throw new Error('Quota exceeded');store.set(k,v)},
  getItem(k){return store.get(k)||null}
 }
 function save(){if(fail==='goal')return false;store.set('goal',JSON.stringify(D));return true}
 const document={activeElement:null,scrollingElement:{scrollTop:0}},location={hash:'#omr'},dock={}
 const go=v=>{location.hash='#'+v;nav()},join=a=>a.join(''),timerPage=()=>renders++
 let renders=0
 const noop=()=>{},scrollTo=noop,home=noop,draw=noop,tick=noop,alert=noop,studyInfo={cloneNode:noop}
 const esc=String,btn=()=>'',row=(a,b)=>a+b,field=(s,v)=>v,tools=String
 const splitDockSetting=()=>'',releaseNotes=()=>'',getSubjectRows=()=>[]
 const window=new EventTarget(),requestAnimationFrame=()=>1,cancelAnimationFrame=noop
 // Keep stable handle identities while the app moves actual rows with insertBefore.
 function orderList(section,keys){
  const events={},children=[],classList={add:noop,remove:noop}
  for(const key of keys){
   const handle=Object.assign(new EventTarget(),{
    focus(){document.activeElement=handle},closest:s=>s==='.orderHandle'?handle:null,
    scrollIntoView:noop,setPointerCapture:noop,hasPointerCapture:()=>false
   })
   const row={dataset:{key},style:{},classList,contains:x=>x===handle,querySelector:()=>handle,
    getBoundingClientRect(){const top=children.indexOf(row)*46;return {top,height:46,bottom:top+46}}}
   children.push(row)
  }
  return {children,events,dataset:{orderList:section},isConnected:true,classList,
   addEventListener(k,f){events[k]=f},
   insertBefore(row,ref){
    children.splice(children.indexOf(row),1)
    children.splice(ref?children.indexOf(ref):children.length,0,row)
   }}
 }
 // Model only the controls that participate in this form, including omitted unchecked boxes.
 function parse(markup){
  const fields={},buttons={},events={},lists={}
  for(const [,section,body] of markup.matchAll(/data-order-list="(\w+)"[^>]*>(.*?)<\/div><small>/gs)){
   const keys=Array.from(body.matchAll(/<div data-key="(\w+)">/g),m=>m[1])
   assert.equal((body.match(/class="orderHandle"/g)||[]).length,keys.length)
   lists[section]=orderList(section,keys)
  }
  for(const [,tag,attrs] of markup.matchAll(/<(button|input|small|div)\b([^>]*)>/g)){
   const attr=k=>new RegExp('(?:^|\\s)'+k+'="?([^" >]+)').exec(attrs)?.[1]
   const name=attr('name'),id=attr('id'),section=attr('data-save-section')
   const el={value:attr('value')||'',checked:/\bchecked\b/.test(attrs),hidden:/\bhidden\b/.test(attrs),
    type:attr('type'),dataset:{saveSection:section},reportValidity:()=>!!el.value,
    focus(){document.activeElement=el}}
   if(name)fields[name]=el
   if(id)fields['#'+id]=el
   if(section)buttons[section]=el
  }
  return {markup,elements:fields,buttons,events,lists,scrollTop:0,append:noop,
   addEventListener(type,fn){events[type]=fn},
   querySelector(s){return s==='.syncMenu'?markup.includes('class="syncMenu"'):fields[s]},
   querySelectorAll(s){return s==='[data-save-section]'?Object.values(buttons):s==='[data-order-list]'?Object.values(lists):[]},
   contains:el=>Object.values(fields).includes(el)}
 }
 class FormData{
  constructor(form){this.form=form}
  *[Symbol.iterator](){
   for(const [key,el] of Object.entries(this.form.elements)){
    if(key.startsWith('#')||(el.type==='checkbox'&&!el.checked))continue
    yield [key,el.type==='checkbox'?'on':el.value]
   }
  }
 }
 const box={
  set innerHTML(v){this.childNodes=[parse(v)]},get form(){return this.childNodes[0]},
  querySelector(s){return s==='form'?this.form:this.form.querySelector(s)},
  querySelectorAll(s){return this.form.querySelectorAll(s)},replaceChildren(...nodes){this.childNodes=nodes},
  close(){this.open=false},showModal(){this.open=true}
 }
 const $=s=>s==='nav'?dock:s==='main'?{scrollTo}:s==='#box'?box:s==='#cloud'?{textContent:'saved'}:box.querySelector(s.replace(/^#box /,''))
 const settingsBack=fn=>{box.form.back=fn;return {}}
 // APP FUNCTIONS
 const el=k=>box.form.elements[k],click=k=>box.form.buttons[k].onclick()
 const set=(k,v)=>{el(k).value=v;box.form.events.input({target:el(k)})}
 const toggle=k=>{el(k).checked=!el(k).checked;box.form.events.change({target:el(k)})}
 function pending(...names){
  assert.ok(box.open)
  const visible=Object.entries(box.form.buttons).filter(([,b])=>!b.hidden).map(([k])=>k)
  assert.deepEqual(visible.sort(),names.sort())
 }
 const submit=()=>box.form.onsubmit({target:box.form,preventDefault:noop})
 const order=section=>box.form.lists[section].children.map(row=>row.dataset.key)
 function arrow(section,i,key){
  const list=box.form.lists[section],target=list.children[i].querySelector('.orderHandle')
  target.focus()
  list.events.keydown({target,key,preventDefault:noop})
  assert.equal(document.activeElement,target)
 }
 function drag(section,from,to,cancel=false){
  const list=box.form.lists[section],target=list.children[from].querySelector('.orderHandle')
  list.events.pointerdown({target,pointerId:1,button:0,clientY:46*from+23,preventDefault:noop})
  for(const name of ['pointermove',cancel?'pointercancel':'pointerup']){
   target.dispatchEvent(Object.assign(new Event(name),{pointerId:1,clientY:46*to+23}))
  }
  assert.ok(list.children.every(row=>!row.style.transform))
 }
 const defaults=structuredClone(layouts)
 const read=({key,labels,visible})=>readLayout(key,labels,visible)
 store.set(menuPrefKey,JSON.stringify(['score','settings','bogus']))
 assert.deepEqual(read(defaults.menu).visible,{omr:true,score:false,errors:true})
 store.set(widgetPrefKey,JSON.stringify({calendar:false,week:true,memo:'yes'}))
 assert.deepEqual(read(defaults.widget).visible,{...defaults.widget.visible,calendar:false,week:true})
 store.set(timerWidgetPrefKey,JSON.stringify({logs:false,order:['rank','gone','rank','logs']}))
 assert.deepEqual(read(defaults.timerWidget).order,['rank','logs','subjects','routine'])
 assert.equal(read(defaults.timerWidget).visible.logs,false)
 store.set(menuPrefKey,'{')
 assert.deepEqual(read(defaults.menu),defaults.menu)
 store.clear()
 console.log('PASS legacy visibility, unknown and duplicate rows, new defaults and invalid storage')
 settings()
 const form=box.form
 for(const title of ['홈 위젯','메뉴 표시','학습 타이머 위젯'])assert.ok(form.markup.includes('>'+title+'</h3>'))
 assert.match(form.markup,/<button class="primary">저장<\/button>/)
 assert.deepEqual(Object.keys(form.buttons).sort(),['menu','target','timerWidget','widget'])
 for(const b of Object.values(form.buttons))assert.equal(b.type,'button')
 for(const k of ['home','timer','files','settings'])assert.equal(el('menu-'+k),undefined)
 pending()
 for(const [k,v] of [['targetName','모의고사'],['d','2028-02-29']]){
  const old=el(k).value
  set(k,v);pending('target');set(k,old);pending()
 }
 for(const [section,group] of Object.entries(layouts)){
  assert.deepEqual(order(section),group.order)
  for(const k of Object.keys(group.visible)){
   toggle(section+'-'+k);pending(section);toggle(section+'-'+k);pending()
  }
  arrow(section,0,'ArrowUp');pending()
  arrow(section,0,'ArrowDown');pending(section)
  arrow(section,1,'ArrowUp');pending()
  const last=group.order.length-1
  drag(section,0,last,true);pending()
  drag(section,0,last);pending(section)
  assert.deepEqual(order(section),[...group.order.slice(1),group.order[0]])
  drag(section,last,0);pending()
 }
 assert.deepEqual(layouts,defaults)
 console.log('PASS all toggles, keyboard and pointer reorder at both ends, cancel and undo')
 // Dismissing settings discards draft changes, including an unsaved ordering.
 drag('menu',0,2);toggle('timerWidget-rank');pending('menu','timerWidget')
 box.close();settings();pending()
 assert.deepEqual(order('menu'),defaults.menu.order);assert.ok(el('timerWidget-rank').checked)
 assert.equal(store.size,0)
 const draft=box.form
 set('targetName','다음 시험');set('d','2028-02-29');toggle('menu-omr');toggle('widget-memo')
 toggle('timerWidget-subjects');arrow('menu',0,'ArrowDown');arrow('widget',0,'ArrowDown')
 drag('timerWidget',3,0)
 draft.scrollTop=176
 openSubjectManager();box.form.back()
 settingsChild('Drive','<div></div>');box.form.back()
 assert.equal(box.form,draft);assert.equal(draft.scrollTop,176)
 assert.equal(el('targetName').value,'다음 시험')
 assert.deepEqual(order('timerWidget'),['routine','logs','subjects','rank'])
 const pendingAll=()=>pending('target','menu','widget','timerWidget')
 pendingAll()
 for(const [k,key] of [['target','goal'],['menu',menuPrefKey],['widget',widgetPrefKey],['timerWidget',timerWidgetPrefKey]]){
  fail=key;click(k);pendingAll()
  assert.deepEqual(D,initial);assert.deepEqual(layouts,defaults);assert.equal(store.size,0)
 }
 fail=''
 click('menu');pending('target','widget','timerWidget');assert.equal(location.hash,'#home')
 assert.deepEqual(Array.from(dock.innerHTML.matchAll(/href="#(\w+)"/g),m=>m[1]),['timer','home','files','score','errors','settings'])
 assert.deepEqual(D,initial);assert.ok(showWidget('memo'))
 click('target');pending('widget','timerWidget')
 assert.deepEqual(JSON.parse(store.get('goal')),{targetName:'다음 시험',target:'2028-02-29'})
 click('widget');pending('timerWidget')
 assert.equal(JSON.parse(store.get(widgetPrefKey)).memo,false)
 const cards={tasks:'T',calendar:'C',memo:'M',recent:'R'}
 assert.deepEqual(homeColumns(cards,1),{first:'TC',second:'R',nested:true})
 const timerCards={logs:()=>'L',subjects:()=>'S',rank:()=>'K',routine:()=>'R'}
 assert.deepEqual(timerColumns(timerCards),['L','SKR'])
 click('timerWidget');pending()
 assert.equal(renders,1);assert.deepEqual(timerColumns(timerCards),['R','LK'])
 for(const [section,group] of Object.entries(layouts)){
  assert.deepEqual(read(defaults[section]),group)
  assert.deepEqual(order(section),group.order)
 }
 console.log('PASS canceled drafts, child navigation, failed writes, retry and independent layout saves')
 // A calendar deep link may temporarily reveal the subject report without saving visibility.
 revealSubjectReport=true
 assert.deepEqual(timerColumns(timerCards),['R','LSK'])
 assert.equal(read(defaults.timerWidget).visible.subjects,false)
 nav();assert.equal(revealSubjectReport,false)
 for(const k of ['logs','rank','routine'])toggle('timerWidget-'+k)
 click('timerWidget');pending()
 assert.deepEqual(timerColumns(timerCards),['',''])
 console.log('PASS timer visibility, temporary report and all optional panels hidden')
 for(const value of ['   ','<bad>','']){
  set('targetName',value);click('target');pending('target');assert.equal(D.targetName,'다음 시험')
 }
 toggle('widget-memo');click('widget');pending('target');assert.ok(showWidget('memo'))
 set('targetName','수능');set('d','');click('target');pending('target');assert.equal(D.target,'2028-02-29')
 set('d',initial.target);toggle('menu-omr');toggle('widget-memo');toggle('timerWidget-rank')
 fail=menuPrefKey;submit();pending('menu')
 assert.equal(D.targetName,'수능');assert.equal(D.target,initial.target);assert.ok(!showWidget('memo'))
 assert.deepEqual(timerColumns(timerCards),['K',''])
 fail='';submit();assert.ok(!box.open)
 settings();pending()
 assert.ok(!el('widget-memo').checked&&el('menu-omr').checked&&el('timerWidget-rank').checked)
 for(const [section,group] of Object.entries(layouts))assert.deepEqual(order(section),group.order)
 console.log('PASS invalid target isolation, global save, partial failure recovery and reopen')
}
new Function('assert','('+test.toString().replace('// APP FUNCTIONS',()=>code)+')()')(assert)
