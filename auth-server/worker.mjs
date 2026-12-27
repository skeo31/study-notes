// Google Identity Services popup code exchange. No cookies or Drive file endpoints.
const scope = 'https://www.googleapis.com/auth/drive.appdata'
const idleWindow = 180 * 86400000
const bytes = s => new TextEncoder().encode(s)
const encode = a => btoa(String.fromCharCode(...new Uint8Array(a)))
const decode = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const random = () => crypto.randomUUID()
const validId = s => typeof s === 'string' && /^[0-9a-f-]{36}$/.test(s)
const reply = (body,status=200) => Response.json(body,{status})
const reject = (error,status=400) => reply({error},status)
const expired = () => reject('expired',401)
const invalid = () => reject('invalid',403)
const keyType = {name:'ECDSA',namedCurve:'P-256'}
const loadPublic = raw => crypto.subtle.importKey('raw',decode(raw),keyType,false,['verify'])
const aad = (env,row) => bytes(JSON.stringify([env.APP_ORIGIN,env.GOOGLE_CLIENT_ID,row.id,row.owner,row.public_key]))

async function vault(env,row,value) {
  const key = await crypto.subtle.importKey('raw',decode(env.SESSION_KEY),'AES-GCM',false,['encrypt','decrypt'])
  const additionalData = aad(env,row)
  if (value !== undefined) {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const data = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,bytes(value))
    return encode(iv)+'.'+encode(data)
  }
  const [iv,data] = row.sealed.split('.').map(decode)
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData},key,data))
}

// Report only fixed categories. Never return provider descriptions, tokens or credentials.
class AuthFailure extends Error {}
async function google(env,fields) {
  const secret = env.GOOGLE_CLIENT_SECRET.trim()
  if (!secret || /[*•]/.test(secret)) throw new AuthFailure('oauth_client')
  let response, data
  try {
    response = await fetch('https://oauth2.googleapis.com/token',{
      method:'POST', redirect:'manual', signal:AbortSignal.timeout(12000),
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({...fields,client_id:env.GOOGLE_CLIENT_ID,client_secret:secret}).toString()
    })
  } catch { throw new AuthFailure('oauth_network') }
  // Our Worker compatibility date predates redirect: 'error'. Never follow a
  // redirect carrying the client secret or accept a redirected OAuth payload.
  if (response.status>=300 && response.status<400) throw new AuthFailure('oauth_redirect')
  try { data = await response.json() } catch { throw new AuthFailure('oauth_response') }
  if (response.status===400 && data?.error==='invalid_grant') return null
  if (!response.ok) {
    if (data?.error==='invalid_client' || data?.error==='deleted_client') throw new AuthFailure('oauth_client')
    if (data?.error==='redirect_uri_mismatch') throw new AuthFailure('oauth_redirect')
    if (data?.error==='unauthorized_client') throw new AuthFailure('oauth_access')
    if (data?.error==='invalid_request') throw new AuthFailure('oauth_request')
    throw new AuthFailure('oauth_response')
  }
  if (!data?.access_token || !(data.expires_in>60)) throw new AuthFailure('oauth_response')
  if (data.scope && !data.scope.split(' ').includes(scope)) return null
  return data
}

function access(row,data) {
  return reply({id:row.id,owner:row.owner,access:data.access_token,seconds:data.expires_in})
}

async function exchange(env,input) {
  if (typeof input.code!=='string' || !input.code || input.code.length>4096 ||
      typeof input.publicKey!=='string' || input.publicKey.length!==88 ||
      typeof input.owner!=='string' || input.owner.length>256) return invalid()
  try { await loadPublic(input.publicKey) } catch { return invalid() }
  const data = await google(env,{grant_type:'authorization_code',code:input.code,redirect_uri:env.APP_ORIGIN})
  if (!data) return reject('consent')
  if (!data.refresh_token) return reject('no_refresh')
  let owner
  try {
    const check = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(permissionId)',{
      headers:{Authorization:'Bearer '+data.access_token},redirect:'manual',signal:AbortSignal.timeout(10000)
    })
    if (!check.ok) return reject('drive',502)
    owner = (await check.json()).user?.permissionId
  } catch { return reject('drive',502) }
  if (!owner || (input.owner && input.owner!==owner)) return reject('account',403)
  const row = {id:random(),owner,public_key:input.publicKey}
  let sealed
  try { sealed = await vault(env,row,data.refresh_token) } catch { return reject('session_key',503) }
  try {
    await env.DB.prepare('INSERT INTO sessions(id,owner,public_key,sealed,nonce,expires) VALUES (?,?,?,?,?,?)')
      .bind(row.id,owner,row.public_key,sealed,random(),Date.now()+idleWindow).run()
  } catch { return reject('session_store',503) }
  return access(row,data)
}

async function session(env,action,input) {
  if (!validId(input.id)) return invalid()
  const row = await env.DB.prepare('SELECT * FROM sessions WHERE id=?').bind(input.id).first()
  if (!row || row.expires<=Date.now()) return expired()
  if (action==='challenge') return reply({nonce:row.nonce})
  if (input.nonce!==row.nonce) return reject('retry',409)
  if (typeof input.proof!=='string' || input.proof.length!==88) return invalid()
  const message = JSON.stringify(['study-notes-v1',env.APP_ORIGIN,action,row.id,row.nonce])
  try {
    if (!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},await loadPublic(row.public_key),
      decode(input.proof),bytes(message))) return invalid()
  } catch { return invalid() }
  if (action==='logout') {
    const r = await env.DB.prepare('DELETE FROM sessions WHERE id=? AND nonce=?').bind(row.id,row.nonce).run()
    return r.meta.changes ? reply({ok:true}) : reject('retry',409)
  }
  // Consume the proof once, even when two requests arrive together.
  const nonce = random()
  const lock = await env.DB.prepare('UPDATE sessions SET nonce=? WHERE id=? AND nonce=?')
    .bind(nonce,row.id,row.nonce).run()
  if (!lock.meta.changes) return reject('retry',409)
  const data = await google(env,{grant_type:'refresh_token',refresh_token:await vault(env,row)})
  if (!data) {
    await env.DB.prepare('DELETE FROM sessions WHERE id=? AND nonce=?').bind(row.id,nonce).run()
    return expired()
  }
  const sealed = data.refresh_token ? await vault(env,row,data.refresh_token) : row.sealed
  // Extend only after a verified refresh. Expiry or logout during the Google
  // request must win, even if the token exchange itself succeeded.
  const now = Date.now()
  if (row.expires<=now) return expired()
  const saved = await env.DB.prepare('UPDATE sessions SET sealed=?,expires=? WHERE id=? AND nonce=? AND expires>?')
    .bind(sealed,now+idleWindow,row.id,nonce,now).run()
  return saved.meta.changes ? access(row,data) : reject('retry',409)
}

async function route(req,env) {
  const action = new URL(req.url).pathname.slice(1)
  if (!['config','exchange','challenge','refresh','logout'].includes(action)) return reject('missing',404)
  if (req.method==='OPTIONS') return new Response(null,{status:204})
  if (req.method!=='POST' || req.headers.get('X-Study-Notes')!=='1' ||
      req.headers.get('Content-Type')!=='application/json') return invalid()
  if (!env.DB || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return reject('setup',503)
  try {
    if (!env.SESSION_KEY || decode(env.SESSION_KEY).length!==32) return reject('session_key',503)
  } catch { return reject('session_key',503) }
  if (!req.body || +req.headers.get('Content-Length')>8192) return reject('size',413)
  const reader=req.body.getReader(), decoder=new TextDecoder()
  let text='', size=0
  for (;;) {
    const {value,done}=await reader.read()
    if (done) break
    size+=value.byteLength
    if (size>8192) { await reader.cancel(); return reject('size',413) }
    text+=decoder.decode(value,{stream:true})
  }
  text+=decoder.decode()
  let input
  try { input=JSON.parse(text) } catch { return invalid() }
  if (action==='config') {
    if (!/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_CLIENT_ID)) return reject('setup',503)
    return reply({client:env.GOOGLE_CLIENT_ID})
  }
  if (input?.client!==env.GOOGLE_CLIENT_ID) return reject('client',403)
  return action==='exchange' ? exchange(env,input) : session(env,action,input)
}

export default {
  async fetch(req,env) {
    if (!env.APP_ORIGIN || req.headers.get('Origin')!==env.APP_ORIGIN) return invalid()
    let response
    try { response=await route(req,env) } catch (e) {
      response=reject(e instanceof AuthFailure ? e.message : 'unavailable',503)
    }
    for (const [name,value] of Object.entries({
      'Access-Control-Allow-Origin':env.APP_ORIGIN, 'Access-Control-Allow-Methods':'POST, OPTIONS',
      'Access-Control-Allow-Headers':'Content-Type, X-Study-Notes','Vary':'Origin',
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
    })) response.headers.set(name,value)
    return response
  },
  async scheduled(event,env) {
    await env.DB.prepare('DELETE FROM sessions WHERE expires<=?').bind(Date.now()).run()
  }
}
