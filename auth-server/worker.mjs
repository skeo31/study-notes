// Google Identity Services popup code exchange. No cookies or Drive file endpoints.
const scope = 'https://www.googleapis.com/auth/drive.appdata'
const idleWindow = 180 * 86400000
// More than the upstream request timeout. A terminated Worker cannot hold a lock forever.
const refreshLeaseMs = 30000
const providerToken = value => typeof value==='string' && value.length>0 && value.length<=8192 && !/\s/.test(value)
const bytes = s => new TextEncoder().encode(s)
const encode = a => btoa(String.fromCharCode(...new Uint8Array(a)))
const decode = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const random = () => crypto.randomUUID()
const validId = s => typeof s === 'string' && /^[0-9a-f-]{36}$/.test(s)
const reply = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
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
  if (!providerToken(data?.access_token) || !Number.isSafeInteger(data.expires_in) || data.expires_in<=60 ||
      (data.refresh_token!==undefined && !providerToken(data.refresh_token)) ||
      (data.token_type!==undefined && String(data.token_type).toLowerCase()!=='bearer')) throw new AuthFailure('oauth_response')
  if (data.scope!==undefined) {
    if (typeof data.scope!=='string') throw new AuthFailure('oauth_response')
    const scopes=data.scope.trim().split(/\s+/)
    if (!scopes.includes(scope)) return null
    // Identity scopes are compatible. Never pass a token with wider Drive access to the page.
    if (scopes.some(s=>s!==scope && /^https:\/\/www\.googleapis\.com\/auth\/drive(?:\.|$)/.test(s))) {
      throw new AuthFailure('oauth_access')
    }
  }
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
  if (typeof owner!=='string' || !owner || owner.length>256) return reject('drive',502)
  if (input.owner && input.owner!==owner) return reject('account',403)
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
  const row = await env.DB.prepare(action==='challenge' ?
    'SELECT nonce,expires FROM sessions WHERE id=?' : 'SELECT * FROM sessions WHERE id=?').bind(input.id).first()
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
  // A second tab can obtain a different challenge while Google is rotating a
  // token. Serialize refresh per device but keep signed logout available.
  if (Number(row.nonce.split(':')[1])>Date.now()) return reject('retry',409)
  const lease = random()+':'+(Date.now()+refreshLeaseMs)
  const lock = await env.DB.prepare('UPDATE sessions SET nonce=? WHERE id=? AND nonce=? AND expires>?')
    .bind(lease,row.id,row.nonce,Date.now()).run()
  if (!lock.meta.changes) return reject('retry',409)
  try {
    const data = await google(env,{grant_type:'refresh_token',refresh_token:await vault(env,row)})
    if (!data) {
      const removed = await env.DB.prepare('DELETE FROM sessions WHERE id=? AND nonce=?').bind(row.id,lease).run()
      return removed.meta.changes ? expired() : reject('retry',409)
    }
    const sealed = data.refresh_token ? await vault(env,row,data.refresh_token) : row.sealed
    // Only a verified refresh can extend expiry. Concurrent logout wins.
    const now = Date.now()
    if (row.expires<=now) return expired()
    const saved = await env.DB.prepare('UPDATE sessions SET sealed=?,expires=?,nonce=? WHERE id=? AND nonce=? AND expires>?')
      .bind(sealed,now+idleWindow,random(),row.id,lease,now).run()
    return saved.meta.changes ? access(row,data) : reject('retry',409)
  } catch (e) {
    // Keep the previous token on a provider outage and permit a fresh signed retry.
    await env.DB.prepare('UPDATE sessions SET nonce=? WHERE id=? AND nonce=?').bind(random(),row.id,lease).run()
    throw e
  }
}

async function route(req,env) {
  const action = new URL(req.url).pathname.slice(1)
  if (!['config','exchange','challenge','refresh','logout'].includes(action)) return reject('missing',404)
  if (req.method==='OPTIONS') return new Response(null,{status:204})
  if (req.method!=='POST' || req.headers.get('X-Study-Notes')!=='1' ||
      req.headers.get('Content-Type')!=='application/json') return invalid()
  if (!env.DB || !/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_CLIENT_ID)) return reject('setup',503)
  // Signed device logout needs neither the OAuth secret nor token decryption.
  if (action!=='logout' && action!=='challenge') {
    if (!env.GOOGLE_CLIENT_SECRET) return reject('setup',503)
    try {
      if (!env.SESSION_KEY || decode(env.SESSION_KEY).length!==32) return reject('session_key',503)
    } catch { return reject('session_key',503) }
  }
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
  if (!input || typeof input!=='object' || Array.isArray(input)) return invalid()
  if (action==='config') return reply({client:env.GOOGLE_CLIENT_ID})
  if (input?.client!==env.GOOGLE_CLIENT_ID) return reject('client',403)
  return action==='exchange' ? exchange(env,input) : session(env,action,input)
}

export default {
  async fetch(req,env) {
    // Public deployment marker. Never read bindings or inspect session data here.
    if (req.method==='GET' && new URL(req.url).pathname==='/health') {
      const result=reply({service:'study-notes-auth',version:'1.5.1'})
      result.headers.set('X-Content-Type-Options','nosniff')
      result.headers.set('Referrer-Policy','no-referrer')
      return result
    }
    if (!env.APP_ORIGIN || req.headers.get('Origin')!==env.APP_ORIGIN) return invalid()
    let response
    try {
      const id=env.GOOGLE_CLIENT_ID?.trim()
      response=await route(req,id===env.GOOGLE_CLIENT_ID ? env : {
        APP_ORIGIN:env.APP_ORIGIN, DB:env.DB, SESSION_KEY:env.SESSION_KEY,
        GOOGLE_CLIENT_ID:id, GOOGLE_CLIENT_SECRET:env.GOOGLE_CLIENT_SECRET
      })
    } catch (e) {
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
