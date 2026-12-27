// Node 24. No Google account, production resources or network needed.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import worker from './worker.mjs'

const db = new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('migrations/0001_sessions.sql',import.meta.url),'utf8'))
const DB = {prepare(sql){
  const s=db.prepare(sql)
  return {bind(...values){return {first:()=>s.get(...values),run:()=>({meta:s.run(...values)})}}}
}}
const origin='https://example.org', client='100-test.apps.googleusercontent.com'
const env={DB,APP_ORIGIN:origin,GOOGLE_CLIENT_ID:client,GOOGLE_CLIENT_SECRET:'test-only',SESSION_KEY:randomBytes(32).toString('base64')}
const headers={'Origin':origin,'X-Study-Notes':'1','Content-Type':'application/json'}
const req=(action,body={},h=headers,method='POST')=>worker.fetch(new Request('https://auth.example.org/'+action,{
  method,headers:h,body:method==='POST'?JSON.stringify({client,...body}):undefined
}),env)
const keyPair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify'])
const b64=b=>Buffer.from(b).toString('base64')
const publicKey=b64(await crypto.subtle.exportKey('raw',keyPair.publicKey))
const login={code:'test',owner:'one',publicKey}
const register=async()=>{const r=await req('exchange',login);assert.equal(r.status,200);return (await r.json()).id}
async function signed(action,id) {
  const {nonce}=await (await req('challenge',{id})).json()
  const input=JSON.stringify(['study-notes-v1',origin,action,id,nonce])
  const proof=b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keyPair.privateKey,Buffer.from(input)))
  return {id,nonce,proof}
}
let failure=false,refreshes=0
globalThis.fetch=async(url,options)=>{
  if(url==='https://www.googleapis.com/drive/v3/about?fields=user(permissionId)')return Response.json({user:{permissionId:'one'}})
  assert.equal(url,'https://oauth2.googleapis.com/token')
  assert.equal(options.headers['Content-Type'],'application/x-www-form-urlencoded')
  const params=new URLSearchParams(options.body)
  assert.equal(params.get('client_secret'),env.GOOGLE_CLIENT_SECRET)
  if(params.has('refresh_token')){
    refreshes++
    if(failure==='network')throw Error('offline')
    if(failure==='grant')return Response.json({error:'invalid_grant'},{status:400})
    assert.equal(params.get('refresh_token'),refreshes===1?'secret-refresh':'rotated-refresh')
    return Response.json({refresh_token:'rotated-refresh',access_token:'new',expires_in:3600})
  }
  assert.equal(params.get('redirect_uri'),origin)
  return Response.json({access_token:'short',expires_in:3600,refresh_token:params.get('code')==='missing'?undefined:'secret-refresh'})
}

test('origin, preflight, custom header, client, account and missing offline grant',async()=>{
  assert.equal((await req('exchange',login,{...headers,Origin:'https://wrong.example'})).status,403)
  assert.equal((await req('exchange',login,{...headers,'X-Study-Notes':''})).status,403)
  assert.equal((await req('exchange',login,headers,'OPTIONS')).status,204)
  assert.equal((await req('exchange',{...login,client:'unknown'})).status,403)
  assert.equal((await req('exchange',{...login,owner:'two'})).status,403)
  assert.equal((await (await req('exchange',{...login,code:'missing'})).json()).error,'no_refresh')
  assert.equal(db.prepare('SELECT count(*) AS n FROM sessions').get().n,0)
})
test('encrypted storage, device proof, one-time challenge, rotation, outage and revocation',async()=>{
  const id=await register()
  assert(!JSON.stringify(db.prepare('SELECT * FROM sessions').get()).includes('secret-refresh'))
  const body=await signed('refresh',id)
  assert.equal((await req('logout',body)).status,403)
  assert.equal((await req('refresh',{...body,proof:b64(randomBytes(64))})).status,403)
  const pair=await Promise.all([req('refresh',body),req('refresh',body)])
  assert.deepEqual(pair.map(r=>r.status).sort(),[200,409])
  const response=pair.find(r=>r.ok)
  assert.equal(response.headers.get('Cache-Control'),'no-store')
  assert.deepEqual(await response.json(),{id,owner:'one',access:'new',seconds:3600})
  assert.equal((await req('refresh',body)).status,409)
  assert.equal((await req('refresh',await signed('refresh',id))).status,200)
  failure='network'
  assert.equal((await req('refresh',await signed('refresh',id))).status,503)
  failure='grant'
  assert.equal((await req('refresh',await signed('refresh',id))).status,401)
  assert.equal((await req('challenge',{id})).status,401)
  failure=false
})
test('device-specific sign-out and expired session cleanup',async()=>{
  const a=await register(),b=await register()
  assert.equal((await req('logout',await signed('logout',a))).status,200)
  assert.equal((await req('challenge',{id:a})).status,401)
  assert.equal((await req('challenge',{id:b})).status,200)
  db.prepare('UPDATE sessions SET expires=0 WHERE id=?').run(b)
  assert.equal((await req('challenge',{id:b})).status,401)
  await worker.scheduled({},env)
  assert.equal(db.prepare('SELECT count(*) AS n FROM sessions').get().n,0)
})

const day=86400000
const expiry=id=>db.prepare('SELECT expires FROM sessions WHERE id=?').get(id)?.expires
function clock(t){
  const start=Date.now()
  let now=start
  t.mock.method(Date,'now',()=>now)
  return {start,at:days=>{now=start+days*day}}
}

test('only successful refresh rolls the 180-day window per device, including without rotation',async t=>{
  const {start,at}=clock(t)
  const id=await register(), idle=await register()
  assert.equal(expiry(id),start+180*day)
  const sealed=db.prepare('SELECT sealed FROM sessions WHERE id=?').get(id).sealed
  let online=false
  t.mock.method(globalThis,'fetch',async()=>{
    if(!online)throw Error('offline')
    return Response.json({access_token:'new',expires_in:3600})
  })
  at(100)
  const body=await signed('refresh',id)
  assert.equal((await req('refresh',{...body,proof:b64(randomBytes(64))})).status,403)
  assert.equal(expiry(id),start+180*day)
  assert.equal((await req('refresh',body)).status,503)
  assert.equal(expiry(id),start+180*day)
  online=true
  at(179)
  const retry=await signed('refresh',id)
  assert.equal((await req('refresh',retry)).status,200)
  assert.equal(expiry(id),start+359*day)
  assert.equal(db.prepare('SELECT sealed FROM sessions WHERE id=?').get(id).sealed,sealed)
  at(180)
  assert.equal((await req('refresh',retry)).status,409)
  assert.equal(expiry(id),start+359*day)
  assert.equal((await req('challenge',{id:idle})).status,401)
  await worker.scheduled({},env)
  assert.equal(expiry(idle),undefined)
  at(358)
  assert.equal((await req('refresh',await signed('refresh',id))).status,200)
  assert.equal(expiry(id),start+538*day)
  at(538)
  assert.equal((await req('challenge',{id})).status,401)
  await worker.scheduled({},env)
  assert.equal(expiry(id),undefined)
})

test('existing 90-day session adopts sliding expiry only on successful refresh',async t=>{
  const {start,at}=clock(t)
  const id=await register()
  db.prepare('UPDATE sessions SET expires=? WHERE id=?').run(start+90*day,id)
  at(89)
  refreshes=0
  assert.equal((await req('refresh',await signed('refresh',id))).status,200)
  assert.equal(expiry(id),start+269*day)
  at(91)
  assert.equal((await req('logout',await signed('logout',id))).status,200)
  assert.equal(expiry(id),undefined)
})

for(const event of ['expiry','logout']){
  test(event+' during Google refresh cannot revive a session',async t=>{
    const {start,at}=clock(t)
    const id=await register()
    at(179)
    t.mock.method(globalThis,'fetch',async()=>{
      if(event==='expiry')at(180)
      else assert.equal((await req('logout',await signed('logout',id))).status,200)
      return Response.json({access_token:'discard',expires_in:3600})
    })
    const r=await req('refresh',await signed('refresh',id))
    assert.equal(r.status,event==='expiry'?401:409)
    assert.equal(expiry(id),event==='expiry'?start+180*day:undefined)
    assert.equal((await req('challenge',{id})).status,401)
    await worker.scheduled({},env)
    assert.equal(expiry(id),undefined)
  })
}

test('Google errors are classified without reflecting private fields or creating a session',async t=>{
  const count=()=>db.prepare('SELECT count(*) AS n FROM sessions').get().n
  const before=count()
  let error
  t.mock.method(globalThis,'fetch',async()=>Response.json({error,error_description:'sensitive'}, {status:error==='invalid_client'?401:400}))
  for(const [code,reason] of [['invalid_client','oauth_client'],['redirect_uri_mismatch','oauth_redirect'],
    ['unauthorized_client','oauth_access'],['invalid_request','oauth_request'],['invalid_grant','consent'],['sensitive','oauth_response']]){
    error=code
    const r=await req('exchange',login)
    assert.deepEqual(await r.json(),{error:reason})
    assert.equal(r.headers.get('Cache-Control'),'no-store')
  }
  assert.equal(count(),before)
})

test('masked credentials and invalid session keys fail safely, whitespace is trimmed',async t=>{
  const isolated={...env}
  const call=()=>worker.fetch(new Request('https://auth.example.org/exchange',{
    method:'POST',headers,body:JSON.stringify({client,...login})
  }),isolated).then(r=>r.json())
  let called=false
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    called=true
    const params=new URLSearchParams(options.body)
    assert.equal(params.get('client_secret'),'a+b&c')
    assert.equal(params.get('code'),login.code)
    return Response.json({error:'invalid_grant'},{status:400})
  })
  isolated.SESSION_KEY='bad key!'
  assert.deepEqual(await call(),{error:'session_key'})
  isolated.SESSION_KEY=env.SESSION_KEY
  isolated.GOOGLE_CLIENT_SECRET='****1234'
  assert.deepEqual(await call(),{error:'oauth_client'})
  assert.equal(called,false)
  isolated.GOOGLE_CLIENT_SECRET='  a+b&c  '
  assert.deepEqual(await call(),{error:'consent'})
  assert.equal(called,true)
})

test('Worker-compatible redirect handling rejects redirects at both Google endpoints',async t=>{
  let redirectAt=1, calls=0
  const before=db.prepare('SELECT count(*) AS n FROM sessions').get().n
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.redirect,'manual')
    if(++calls===redirectAt) return Response.redirect('https://elsewhere.invalid/',302)
    return Response.json({access_token:'only-for-google',expires_in:3600,refresh_token:'test'})
  })
  assert.deepEqual(await (await req('exchange',login)).json(),{error:'oauth_redirect'})
  assert.equal(calls,1)
  redirectAt=2
  calls=0
  assert.deepEqual(await (await req('exchange',login)).json(),{error:'drive'})
  assert.equal(calls,2)
  assert.equal(db.prepare('SELECT count(*) AS n FROM sessions').get().n,before)
})

test('first visit obtains only the public client ID on the configured site',async()=>{
  const request=(originValue)=>new Request('https://auth.example.org/config',{method:'POST',headers:{...headers,Origin:originValue},body:'{}'})
  const r=await worker.fetch(request(origin),env)
  assert.equal(r.status,200)
  assert.deepEqual(await r.json(),{client})
  assert.equal(r.headers.get('Cache-Control'),'no-store')
  assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin)
  assert.equal((await req('config',{},headers,'OPTIONS')).status,204)
  assert.equal((await req('config',{},headers,'GET')).ok,false)
  assert.equal((await worker.fetch(request('https://other.example'),env)).ok,false)
  assert.equal((await worker.fetch(request(origin),{...env,GOOGLE_CLIENT_ID:'invalid'})).status,503)
})

test('two tabs requesting fresh challenges serialize a token rotation and a later signed retry',async t=>{
  const id=await register()
  let calls=0, other
  t.mock.method(globalThis,'fetch',async(_url,options)=>{
    const body=new URLSearchParams(options.body)
    if (++calls===1) {
      assert.equal(body.get('refresh_token'),'secret-refresh')
      other=await signed('refresh',id)
      const busy=await req('refresh',other)
      assert.equal(busy.status,409)
      assert.deepEqual(await busy.json(),{error:'retry'})
      return Response.json({access_token:'updated',refresh_token:'replaced',expires_in:3600})
    }
    assert.equal(body.get('refresh_token'),'replaced')
    return Response.json({access_token:'new',expires_in:3600})
  })
  assert.equal((await req('refresh',await signed('refresh',id))).status,200)
  assert.equal(calls,1)
  assert.equal((await req('refresh',other)).status,409)
  assert.equal((await req('refresh',await signed('refresh',id))).status,200)
  assert.equal(calls,2)
  assert.equal((await req('logout',await signed('logout',id))).status,200)
})

test('abandoned refresh lock times out and does not extend a session on its own',async t=>{
  const {start,at}=clock(t)
  const id=await register()
  db.prepare('UPDATE sessions SET nonce=? WHERE id=?').run(crypto.randomUUID()+':'+(start+30000),id)
  t.mock.method(globalThis,'fetch',async()=>Response.json({access_token:'recovered',expires_in:3600}))
  assert.equal((await req('refresh',await signed('refresh',id))).status,409)
  assert.equal(expiry(id),start+180*day)
  at(1)
  assert.equal((await req('refresh',await signed('refresh',id))).status,200)
  assert.equal(expiry(id),start+181*day)
  assert.equal((await req('logout',await signed('logout',id))).status,200)
})

test('signed logout can remove a device even when OAuth secrets are unavailable',async()=>{
  const id=await register()
  const call=(action,fields)=>worker.fetch(new Request('https://auth.example.org/'+action,{
    method:'POST',headers,body:JSON.stringify({client,...fields})
  }),{...env,SESSION_KEY:'',GOOGLE_CLIENT_SECRET:''})
  assert.equal((await call('refresh',await signed('refresh',id))).status,503)
  assert.equal((await call('challenge',{id})).status,200)
  assert.equal((await call('logout',await signed('logout',id))).status,200)
  assert.equal(expiry(id),undefined)
})

test('unexpected provider data or wider Drive permissions are not forwarded or persisted',async t=>{
  const {start,at}=clock(t)
  const id=await register()
  const app='https://www.googleapis.com/auth/drive.appdata'
  let response
  t.mock.method(globalThis,'fetch',async()=>Response.json({access_token:'private',expires_in:3600,...response}))
  at(1)
  for(const fields of [{access_token:[]},{refresh_token:12},{expires_in:'never'},{token_type:'unsupported'},
    {scope:[app]},{scope:app+' https://www.googleapis.com/auth/drive.readonly'}]){
    response=fields
    const result=await req('refresh',await signed('refresh',id))
    assert.equal(result.status,503)
    assert.deepEqual(await result.json(),{error:typeof fields.scope==='string'?'oauth_access':'oauth_response'})
    assert.equal(expiry(id),start+180*day)
  }
  response={scope:'openid email https://www.googleapis.com/auth/userinfo.profile '+app,token_type:'Bearer'}
  assert.equal((await req('refresh',await signed('refresh',id))).status,200)
  assert.equal(expiry(id),start+181*day)
  assert.equal((await req('logout',await signed('logout',id))).status,200)
})

test('invalid configuration requests are not cached and trailing client ID whitespace is ignored',async()=>{
  const config=(body,values={})=>worker.fetch(new Request('https://auth.example.org/config',{
    method:'POST',headers,body
  }),{...env,...values})
  const denied=await req('config',{},{...headers,Origin:'https://wrong.example'})
  assert.equal(denied.headers.get('Cache-Control'),'no-store')
  assert.equal(denied.headers.has('Access-Control-Allow-Origin'),false)
  for(const body of ['null','[]','{','false']){
    const response=await config(body)
    assert.equal(response.status,403)
    assert.deepEqual(await response.json(),{error:'invalid'})
  }
  assert.equal((await config(' '.repeat(8193))).status,413)
  assert.deepEqual(await (await config('{}',{GOOGLE_CLIENT_ID:' '+client+' '})).json(),{client})
})

test('login configuration checks deployment bindings without opening a session or calling Google',async t=>{
  const network=t.mock.method(globalThis,'fetch',()=>{ throw Error('Unexpected network call') })
  const prepare=t.mock.method(DB,'prepare',()=>{ throw Error('Unexpected database query') })
  const config=bindings=>worker.fetch(new Request('https://auth.example.org/config',{
    method:'POST',headers,body:'{}'
  }),bindings)
  for (const [binding,error] of [['DB','setup'],['GOOGLE_CLIENT_SECRET','setup'],['SESSION_KEY','session_key']]) {
    const r=await config({...env,[binding]:undefined})
    assert.equal(r.status,503)
    assert.deepEqual(await r.json(),{error})
    assert.equal(r.headers.get('Cache-Control'),'no-store')
  }
  const ready=await config(env)
  assert.equal(ready.status,200)
  assert.deepEqual(await ready.json(),{client})
  assert.equal(prepare.mock.callCount(),0)
  assert.equal(network.mock.callCount(),0)
})

test('public health marker returns only deployment metadata and never requires configured bindings',async()=>{
  const url='https://auth.example.org/health'
  for (const config of [env,{}]) {
    const r=await worker.fetch(new Request(url),config)
    assert.equal(r.status,200)
    assert.equal(r.headers.get('Cache-Control'),'no-store')
    assert.equal(r.headers.has('Access-Control-Allow-Origin'),false)
    assert.deepEqual(await r.json(),{service:'study-notes-auth',version:'1.5.1'})
  }
  assert.equal((await worker.fetch(new Request(url,{method:'POST'}),env)).status,403)
  assert.equal((await worker.fetch(new Request('https://auth.example.org/config'),env)).status,403)
})
