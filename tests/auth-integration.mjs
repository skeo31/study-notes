// Offline integration test. Use the app and Worker with an in-memory D1 adapter.
// No browser profile, real account, third-party requests or persistent secrets.
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
import worker from '../auth-server/worker.mjs'
import {test} from 'node:test'
const source=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const segment=(from,to)=>{
 const i=source.indexOf(from),j=source.indexOf(to,i)
 assert(i>=0&&j>i,from)
 return source.slice(i,j)
}
const code=segment('const driveScope=', 'async function driveCreate')
const origin='https://skeo31.github.io',client='100-example.apps.googleusercontent.com'
const env={APP_ORIGIN:origin,GOOGLE_CLIENT_ID:client,GOOGLE_CLIENT_SECRET:'test',SESSION_KEY:randomBytes(32).toString('base64')}
const db=new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('../auth-server/migrations/0001_sessions.sql',import.meta.url),'utf8'))
env.DB={prepare(sql){const s=db.prepare(sql);return {bind(...p){return {first:()=>s.get(...p),run:()=>({meta:s.run(...p)})}}}}}
const count=()=>db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n
let account='personA',offline=false,failStore=false,configDown=false,refused=false,conflict=false
const store=new Map(),keys=new Map(),messages=[],uploads=[],calls=[]
const storage={getItem:k=>store.get(k)??null,setItem(k,v){
 if(failStore&&k.endsWith(':deviceSession'))throw Error('full')
 store.set(k,v)
},removeItem:k=>store.delete(k)}
// Worker requests only ever reach this provider stub.
globalThis.fetch=async (url,options)=>{
 if(url==='https://oauth2.googleapis.com/token'){
  const fields=new URLSearchParams(options.body)
  const fresh=fields.has('code')
  return Response.json({access_token:'short-'+account,expires_in:3600,
   ...(fresh&&!refused?{refresh_token:'long-'+account}:{}),scope:'https://www.googleapis.com/auth/drive.appdata'})
 }
 assert.equal(url,'https://www.googleapis.com/drive/v3/about?fields=user(permissionId)')
 return Response.json({user:{permissionId:account}})
}
async function transport(url,options){
 const target=new URL(url)
 assert.equal(options.credentials,'omit')
 assert.equal(options.referrerPolicy,'no-referrer')
 if(target.hostname==='www.googleapis.com'){
  assert.equal(target.pathname,'/drive/v3/about')
  assert.ok(options.headers.Authorization.startsWith('Bearer short-'))
  return globalThis.fetch(url,options)
 }
 assert.equal(target.origin,'https://study-notes-auth.minseok7807.workers.dev')
 const action=target.pathname.slice(1)
 calls.push(action)
 if(configDown&&action==='config')throw TypeError('offline')
 if(conflict&&action==='logout'){conflict=false;return Response.json({error:'retry'},{status:409})}
 const response=await worker.fetch(new Request(url,{method:'POST',headers:{...options.headers,Origin:origin},body:options.body}),env)
 assert.equal(response.headers.get('Access-Control-Allow-Origin'),origin)
 return response
}
function app(){
 const panel={},box={open:true,close(){this.open=false}}
 const context={key:'test',syncKey:'test:sync',location:{origin},booted:true,stored:true,broken:false,restoring:false,busy:false,
  navigator:{get onLine(){return !offline}},window:{},fetch:transport,localStorage:storage,sessionStorage:storage,
  $:q=>q==='#box'?box:q==='#gis'?null:panel,btn:x=>x,retentionInfo:()=>'',safeGet:storage.getItem,
  addEventListener:()=>{},badge:s=>messages.push(s),alert:s=>messages.push(s),checkpoint:async()=>true,
  currentTab:()=>true,sync:async()=>uploads.push(account)}
 let popup
 context.google=context.window.google={accounts:{oauth2:{initCodeClient:o=>({requestCode:()=>{popup=o}})}}}
 const local=code.replace(segment('async function sessionKeyStore','async function signedAuth'),
 'async function sessionKeyStore(id,v){if(v===null)keys.delete(id);else if(v)keys.set(id,v);return keys.get(id)}\n')
 const api=Function(...Object.keys(context),'keys',local+
 '\nreturn {prepareDriveLogin,connectDrive,resumeDriveSession,disconnectDrive,googleFetch,driveActions,renewDrive,active:()=>active,ready:()=>loginClient(),session:rememberedSession}')(...Object.values(context),keys)
 return {...api,panel,popup:()=>popup,login:async()=>{api.connectDrive();assert.equal(popup.client_id,client);await popup.callback({code:"example"})}}
}
test('one-click connection, local storage failures, refresh and disconnection',async()=>{
 let a=app()
 configDown=true;await a.prepareDriveLogin()
 assert.match(a.panel.innerHTML,/다시 시도/)
 configDown=false;await a.prepareDriveLogin()
 assert.match(a.panel.innerHTML,/Google 계정으로 로그인/)
 assert(!a.panel.innerHTML.includes('input'))
 a.connectDrive();a.popup().error_callback({type:'popup_failed_to_open'})
 assert.match(messages.at(-1),/팝업/)
 refused=true;await a.login();assert.equal(count(),0);assert.equal(uploads.length,0)
 refused=false;failStore=true;await a.login()
 assert.equal(store.size,0);assert.equal(keys.size,0);assert.equal(count(),0)
 failStore=false;await a.login()
 assert.equal(a.active(),true);assert.equal(count(),1);assert.deepEqual(uploads,['personA'])
 assert(!JSON.stringify([...store]).match(/short-|long-/))
 const id=a.session()
 assert.equal(keys.get(id).extractable,false)
 a=app();offline=true;await a.resumeDriveSession()
 assert(!a.active());assert.equal(a.session(),id)
 offline=false;await a.resumeDriveSession();assert(a.active());assert.equal(uploads.length,2)
 assert.equal(calls.filter(x=>x==='config').length,2)
 conflict=true;await a.disconnectDrive();assert(!a.active());assert.equal(count(),0)
 assert.equal(keys.size,0);assert.equal(a.session(),null);assert(!conflict)
 account='personB';a=app();await a.login()
 assert(!a.active());assert.equal(count(),0);assert.equal(uploads.length,2)
 account='personA';await a.login();assert(a.active())
 db.exec('UPDATE sessions SET expires=1')
 a=app();await a.resumeDriveSession();assert(!a.active());assert(!a.session());assert.equal(keys.size,0)
 await worker.scheduled(null,env);assert.equal(count(),0)
})
test('material links and deployment markers',()=>{
 const url=Function(segment('function safeMaterialURL','function linkRow')+';return safeMaterialURL')()
 assert.equal(url('https://example.org/path'),'https://example.org/path')
 assert.equal(url('https://name@example.org'),'')
 assert.equal(url('ftp://example.org'),'')
 assert.equal(url('broken address'),'')
 assert(!source.includes('sessionStorage.setItem(sessionKey,'))
 assert(!source.includes('initTokenClient('))
 assert(!/\d+-[\w-]+\.apps\.googleusercontent\.com/.test(source))
 assert(source.includes('Content-Security-Policy'))
})
