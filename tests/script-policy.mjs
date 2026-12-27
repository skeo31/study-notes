// Run with --write after changing either inline script in index.html.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Script } from 'node:vm'

const path=new URL('../index.html',import.meta.url)
const html=readFileSync(path,'utf8')
const scripts=[...html.replace(/\r\n?/g,'\n').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
const inline=scripts.filter(m=>!m[1].trim()).map(m=>m[2])
assert.equal(inline.length,2)
assert.deepEqual(scripts.filter(m=>m[1].trim()).map(m=>m[1].trim()),['src="tesseract.min.js" defer'])
for(const body of inline)new Script(body)
const hashes=inline.map(body=>"'sha256-"+createHash('sha256').update(body).digest('base64')+"'")
const directive="script-src-elem 'self' https://accounts.google.com/gsi/ "+hashes.join(' ')+';'
const policy=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1]
const required=policy.replace(/(script-src [^;]+;)(?: script-src-elem [^;]+;)?/,'$1 '+directive)
assert.ok(required.includes(directive))
if(process.argv.includes('--write')){
 if(required!==policy)writeFileSync(path,html.replace(policy,required))
}else{
 test('page allows only the packaged inline scripts and approved script sources',()=>{
  assert.equal(policy,required,'Refresh the script policy with node tests/script-policy.mjs --write')
  assert.equal(policy.split('script-src-elem ').length,2)
  assert.match(policy,/base-uri 'none'; object-src 'none';/)
 })
 test('notice and timer updates keep the existing network, frame and form restrictions',()=>{
  const directives=new Map(policy.split(';').map(rule=>{
   const [name,...allowed]=rule.trim().split(/\s+/)
   return [name,allowed]
  }))
  assert.deepEqual(directives.get('default-src'),["'self'"])
  assert.deepEqual(directives.get('frame-src'),['https://accounts.google.com'])
  assert.deepEqual(directives.get('form-action'),["'self'",'https://accounts.google.com'])
  assert.deepEqual(directives.get('connect-src'),["'self'",'blob:','data:','https://accounts.google.com',
   'https://www.googleapis.com','https://*.googleusercontent.com','https://study-notes-auth.minseok7807.workers.dev'])
 })
}
