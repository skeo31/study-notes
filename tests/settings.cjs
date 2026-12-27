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
 const document={activeElement:null,scrollingElement:{scrollTop:0}},location={hash:'#omr',replace(hash){this.hash=hash}},dock={}
 const go=v=>{location.hash='#'+v;nav()},join=a=>a.join(''),timerPage=()=>renders++
 let renders=0
 const noop=()=>{},scrollTo=noop,home=noop,draw=noop,tick=noop,alert=noop,warmPDF=noop,studyInfo={cloneNode:noop}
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
  for(const [,section,body] of markup.matchAll(/data-order-list="(\w+)"[^>]*>(.*?)<\/div><small\b/gs)){
   const keys=Array.from(body.matchAll(/<div data-key="(\w+)">/g),m=>m[1])
   assert.equal((body.match(/class="orderHandle"/g)||[]).length,keys.length)
   lists[section]=orderList(section,keys)
  }
  for(const [,tag,attrs,content] of markup.matchAll(/<(button|input|small|div)\b([^>]*)>([^<]*)/g)){
   const attr=k=>new RegExp('(?:^|\\s)'+k+'="?([^" >]+)').exec(attrs)?.[1]
   const name=attr('name'),id=attr('id'),section=attr('data-save-section')
   const changed={}
   const el={value:attr('value')||'',checked:/\bchecked\b/.test(attrs),hidden:/\bhidden\b/.test(attrs),
    textContent:content,getAttribute:k=>changed[k]??attr(k),setAttribute:(k,v)=>changed[k]=String(v),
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
 const edit=section=>el('#'+section+'Edit').onclick()
 function expanded(...sections){
  for(const key of Object.keys(layouts)){
   const b=el('#'+key+'Edit'),id=key+'Panel',open=sections.includes(key)
   assert.equal(b.type,'button');assert.equal(b.getAttribute('aria-controls'),id)
   assert.equal(b.getAttribute('aria-expanded'),String(open))
   assert.equal(b.textContent,open?'접기':'편집');assert.equal(el('#'+id).hidden,!open)
  }
 }
 function toggle(k){
  const section=k.split('-')[0],event={target:el(k)}
  assert.ok(!el('#'+section+'Panel').hidden)
  event.target.checked=!event.target.checked
  box.form.lists[section].events.input?.(event)
  box.form.events.input(event);box.form.events.change(event)
 }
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
 const pages=['home','timer','files','omr','score','errors']
 assert.deepEqual(read(defaults.menu).visible,{home:true,timer:true,files:true,omr:true,score:false,errors:true})
 const none=Object.fromEntries(pages.map(k=>[k,false]))
 for(const old of [pages,none]){
  store.set(menuPrefKey,JSON.stringify(old))
  assert.deepEqual(read(defaults.menu).visible,{...none,home:true})
 }
 store.set(widgetPrefKey,JSON.stringify({calendar:false,week:true,memo:'yes'}))
 assert.deepEqual(read(defaults.widget).visible,{...defaults.widget.visible,calendar:false,week:true})
 store.set(timerWidgetPrefKey,JSON.stringify({logs:false,order:['rank','gone','rank','logs']}))
 assert.deepEqual(read(defaults.timerWidget).order,['rank','split','logs','subjects','routine'])
 assert.deepEqual(defaults.widget.order.slice(0,3),['calendar','tasks','split'])
 assert.ok(!defaults.menu.order.includes('split'))
 for(const order of [['split','memo','split','calendar'],['tasks','split'],['tasks','memo','calendar']]){
  store.set(widgetPrefKey,JSON.stringify({order,calendar:false}))
  const group=read(defaults.widget)
  assert.equal(group.order.filter(k=>k==='split').length,1)
  assert.ok(group.order.indexOf('calendar')<group.order.indexOf('split'))
  assert.equal(group.visible.calendar,false)
 }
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
 assert.equal(el('menu-settings'),undefined)
 for(const k of pages)assert.equal(el('menu-'+k).getAttribute('role'),'switch')
 for(const k of Object.keys(layouts)){
  assert.ok(form.markup.includes('</div><button type="button" class="primary" data-save-section="'+k+'"'))
 }
 pending();expanded()
 edit('widget');expanded('widget');edit('menu');expanded('menu','widget')
 edit('widget');expanded('menu');pending()
 edit('timerWidget');edit('widget');expanded(...Object.keys(layouts))
 console.log('PASS each settings editor starts collapsed and toggles independently of save buttons')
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
  if(section==='widget'){
   assert.deepEqual(order(section).slice(0,3),['tasks','calendar','split'])
   arrow(section,1,'ArrowDown');arrow(section,2,'ArrowUp')
   drag(section,2,0)
   assert.deepEqual(order(section).slice(0,3),['tasks','calendar','split'])
   drag(section,1,0);pending()
   drag(section,2,0)
   assert.deepEqual(order(section).slice(0,3),['calendar','split','tasks'])
   drag(section,1,last);assert.equal(order(section)[last],'split')
   drag(section,last,2);pending()
   drag(section,3,1);assert.deepEqual(order(section).slice(0,4),['calendar','mini','tasks','split'])
   drag(section,1,3);pending()
  }else{
   assert.deepEqual(order(section),[...group.order.slice(1),group.order[0]])
   drag(section,last,0);pending()
  }
 }
 assert.deepEqual(layouts,defaults)
 console.log('PASS all toggles, keyboard and pointer reorder at both ends, cancel and undo')
 // Dismissing settings discards draft changes, including an unsaved ordering.
 drag('menu',0,2);toggle('timerWidget-rank');pending('menu','timerWidget')
 box.close();settings();pending();expanded()
 assert.deepEqual(order('menu'),defaults.menu.order);assert.ok(el('timerWidget-rank').checked)
 assert.equal(store.size,0)
 const draft=box.form
 for(const k of Object.keys(layouts))edit(k)
 set('targetName','다음 시험');set('d','2028-02-29');toggle('menu-omr');toggle('widget-memo')
 toggle('timerWidget-subjects');arrow('menu',0,'ArrowDown');arrow('widget',0,'ArrowDown')
 drag('timerWidget',4,0);drag('timerWidget',2,1)
 edit('menu');edit('timerWidget');expanded('widget')
 draft.scrollTop=176
 openSubjectManager();box.form.back()
 settingsChild('Drive','<div></div>');box.form.back()
 assert.equal(box.form,draft);assert.equal(draft.scrollTop,176);expanded('widget')
 assert.equal(el('targetName').value,'다음 시험')
 assert.deepEqual(order('timerWidget'),['routine','split','logs','subjects','rank'])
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
 edit('timerWidget')
 for(const k of ['logs','rank','routine'])toggle('timerWidget-'+k)
 click('timerWidget');pending()
 assert.deepEqual(timerColumns(timerCards),['',''])
 console.log('PASS timer visibility, temporary report and all optional panels hidden')
 for(const value of ['   ','<bad>','']){
  set('targetName',value);click('target');pending('target');assert.equal(D.targetName,'다음 시험')
 }
 toggle('widget-memo');click('widget');pending('target');assert.ok(showWidget('memo'))
 set('targetName','수능');set('d','');click('target');pending('target');assert.equal(D.target,'2028-02-29')
 edit('menu')
 set('d',initial.target);toggle('menu-omr');toggle('widget-memo');toggle('timerWidget-rank')
 for(const k of Object.keys(layouts))edit(k)
 expanded();pending('target','menu','widget','timerWidget')
 fail=menuPrefKey;submit();pending('menu')
 assert.equal(D.targetName,'수능');assert.equal(D.target,initial.target);assert.ok(!showWidget('memo'))
 assert.deepEqual(timerColumns(timerCards),['','K'])
 fail='';submit();assert.ok(!box.open)
 settings();pending();expanded()
 assert.ok(!el('widget-memo').checked&&el('menu-omr').checked&&el('timerWidget-rank').checked)
 for(const [section,group] of Object.entries(layouts))assert.deepEqual(order(section),group.order)
 edit('widget')
 drag('widget',2,5);pending('widget')
 click('widget');pending()
 assert.equal(read(defaults.widget).order.indexOf('split'),5)
 assert.deepEqual(homeColumns({calendar:'C',tasks:'T',mini:'M',photo:'P',week:'W',recent:'R'},2),{first:'TC',second:'R',nested:false})
 edit('widget')
 console.log('PASS invalid target isolation, global save, partial failure recovery and reopen')
 // With no hash, hiding home must immediately open the first visible page in saved order.
 location.hash='';edit('menu')
 drag('menu',2,0);drag('menu',6,0)
 toggle('menu-home');click('menu');pending()
 assert.equal(location.hash,'#files')
 assert.deepEqual(order('menu').slice(0,3),['settings','files','timer'])
 location.hash='';nav();assert.equal(location.hash,'#files')
 for(const k of ['files','timer','omr','score'])toggle('menu-'+k)
 const notice=el('#menuNotice')
 assert.equal(notice.getAttribute('role'),'status')
 toggle('menu-errors');pending('menu')
 assert.ok(el('menu-errors').checked);assert.match(notice.textContent,/하나 이상/)
 click('menu');pending();assert.equal(location.hash,'#errors')
 assert.deepEqual(Array.from(dock.innerHTML.matchAll(/href="#(\w+)"/g),m=>m[1]),['settings','errors'])
 const stored=store.get(menuPrefKey)
 assert.equal(saveLayout('menu',{}),false)
 assert.equal(store.get(menuPrefKey),stored)
 toggle('menu-errors');pending();assert.ok(el('menu-errors').checked)
 toggle('menu-timer');pending('menu');assert.equal(notice.textContent,'')
 toggle('menu-home');toggle('menu-errors');click('menu');pending()
 assert.equal(location.hash,'#home')
 console.log('PASS final page rejection, inline feedback, saved order fallback and home priority')
 for(const page of pages){
  if(!el('menu-'+page).checked)toggle('menu-'+page)
  for(const key of pages)if(key!==page&&el('menu-'+key).checked)toggle('menu-'+key)
  click('menu');pending();assert.equal(location.hash,'#'+page)
  toggle('menu-'+page);pending();assert.ok(el('menu-'+page).checked)
  assert.deepEqual(read(defaults.menu).visible,{...none,[page]:true})
 }
 console.log('PASS each of the six pages can be the sole visible page')
}
new Function('assert','('+test.toString().replace('// APP FUNCTIONS',()=>code)+')()')(assert)
