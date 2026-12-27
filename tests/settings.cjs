// Offline regression checks for the actual Settings markup and event handlers.
const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(process.argv[2]||'index.html','utf8')
function part(start,end){
 const i=src.indexOf(start),j=src.indexOf(end,i)
 assert(i>=0&&j>i,start)
 return src.slice(i,j)
}
const code=[
 part('const menuLabels=','// User-triggered measurements'),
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
 const document={activeElement:null},location={hash:'#omr'},go=v=>{location.hash='#'+v}
 const noop=()=>{},nav=noop,home=noop,draw=noop,tick=noop,alert=noop,studyInfo={cloneNode:noop}
 const esc=String,btn=()=>'',row=(a,b)=>a+b,field=(s,v)=>v,tools=String
 const splitDockSetting=()=>'',releaseNotes=()=>'',getSubjectRows=()=>[]
 // Model only the controls that participate in this form, including omitted unchecked boxes.
 function parse(markup){
  const fields={},buttons={},events={}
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
  return {markup,elements:fields,buttons,events,scrollTop:0,append:noop,
   addEventListener(type,fn){events[type]=fn},
   querySelector(s){return s==='.syncMenu'?markup.includes('class="syncMenu"'):fields[s]},
   querySelectorAll(s){return s==='[data-save-section]'?Object.values(buttons):[]},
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
 const $=s=>s==='#box'?box:s==='#cloud'?{textContent:'saved'}:box.querySelector(s.replace(/^#box /,''))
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
 settings()
 const form=box.form
 assert.match(form.markup,/<h3[^>]*>홈 위젯<\/h3>/)
 assert.match(form.markup,/<h3[^>]*>메뉴 표시<\/h3>/)
 assert.match(form.markup,/<button class="primary">저장<\/button>/)
 assert.deepEqual(Object.keys(form.buttons).sort(),['menu','target','widget'])
 for(const b of Object.values(form.buttons))assert.equal(b.type,'button')
 pending()
 for(const [k,v] of [['targetName','모의고사'],['d','2028-02-29']]){
  const old=el(k).value
  set(k,v);pending('target');set(k,old);pending()
 }
 for(const k of [...Object.keys(menuLabels).map(k=>'menu-'+k),...Object.keys(widgetLabels).map(k=>'widget-'+k)]){
  toggle(k);pending(k.split('-')[0]);toggle(k);pending()
 }
 console.log('PASS settings hierarchy, local save visibility and undo for all choices')
 set('targetName','다음 시험');set('d','2028-02-29');toggle('menu-omr');toggle('widget-memo')
 form.scrollTop=176
 openSubjectManager();box.form.back()
 settingsChild('Drive','<div></div>');box.form.back()
 assert.equal(box.form,form);assert.equal(form.scrollTop,176)
 pending('target','menu','widget')
 for(const [k,key] of [['target','goal'],['menu',menuPrefKey],['widget',widgetPrefKey]]){
  fail=key;click(k);pending('target','menu','widget')
  assert.deepEqual(D,initial);assert.ok(!hiddenMenu.length&&showWidget('memo'))
 }
 fail=''
 click('menu');pending('target','widget');assert.equal(location.hash,'#home')
 assert.deepEqual(JSON.parse(store.get(menuPrefKey)),['omr'])
 assert.deepEqual(D,initial);assert.ok(showWidget('memo'))
 click('target');pending('widget')
 assert.deepEqual(JSON.parse(store.get('goal')),{targetName:'다음 시험',target:'2028-02-29'})
 click('widget');pending()
 assert.equal(JSON.parse(store.get(widgetPrefKey)).memo,false)
 console.log('PASS child navigation, write failure, retry and independent saves')
 for(const value of ['   ','<bad>','']){
  set('targetName',value);click('target');pending('target');assert.equal(D.targetName,'다음 시험')
 }
 toggle('widget-memo');click('widget');pending('target');assert.ok(showWidget('memo'))
 set('targetName','수능');set('d','');click('target');pending('target');assert.equal(D.target,'2028-02-29')
 set('d',initial.target);toggle('menu-omr');toggle('widget-memo')
 fail=menuPrefKey;submit();pending('menu')
 assert.equal(D.targetName,'수능');assert.equal(D.target,initial.target);assert.ok(!showWidget('memo'))
 fail='';submit();assert.ok(!box.open)
 settings();pending()
 assert.ok(!el('widget-memo').checked&&el('menu-omr').checked)
 console.log('PASS invalid target isolation, global save, partial failure recovery and reopen')
}
new Function('assert','('+test.toString().replace('// APP FUNCTIONS',()=>code)+')()')(assert)
