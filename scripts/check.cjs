const fs = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const assert = require('node:assert/strict')
process.chdir(path.resolve(__dirname, '..'))

// Explicit ownership makes a missing, duplicate or unclassified test a CI failure.
const suites = {
  general: [
    'app-test.cjs','dock-hold.cjs','guide.cjs','library-exams.cjs','log-period.cjs',
    'net-widget.cjs','photo-widget.cjs','routine-edit.cjs','routines.cjs','settings.cjs',
    'storage-check.cjs','study-calendar.cjs','timer-safety.cjs','widget-order.cjs','widget-regression.cjs'
  ],
  pdf: [
    'answer-ocr.cjs','exam-forms.cjs','omr-browser.cjs','scan-guards.cjs','html-reader.cjs','mixed-scan.cjs','pdf-ranges.cjs','reader-load.cjs','reader-store.cjs','scan-rescan.cjs'
  ],
  responsive: [
    'height-grip.cjs','home-widgets.cjs','phone-dock.cjs','phone-timer.cjs','report-layout.cjs','score-layout.cjs',
    'scroll-handoff.cjs','timer-focus.cjs','week-layout.cjs'
  ],
  drive: ['material-color.cjs','restore-safety.cjs','routine-sync.cjs','subject-sync.cjs','sync-check.mjs','sync-regression.mjs'],
  security: ['auth-integration.mjs','script-policy.mjs']
}
const found = fs.readdirSync('tests',{recursive:true}).filter(f=>/\.[cm]?js$/.test(f))
assert.deepEqual(Object.values(suites).flat().sort(),found.sort(),'Update scripts/check.cjs for changes in tests/')
for (const name of Object.keys(suites)) suites[name] = suites[name].map(f=>'tests/'+f)
suites.security.push('auth-server/worker.test.mjs')
const selected = process.argv.slice(2)
if (!selected.length) selected.push(...Object.keys(suites))
for (const name of selected) assert(Object.hasOwn(suites,name),'Unknown suite: '+name)

const failures = []
const summary = ['| Suite | Test | Result | Seconds |','|---|---|---|---:|']
let count = 0
for (const name of selected) {
  for (const file of suites[name]) {
    count++
    const start = Date.now()
    console.log((process.env.GITHUB_ACTIONS?'::group::':'\n')+name+' / node '+file)
    // Each standalone script owns its mocks, browser profiles and process state.
    const result = spawnSync(process.execPath,[file],{
      timeout: file.endsWith('mixed-scan.cjs') ? 600000 : 120000,
      killSignal:'SIGKILL',stdio:['ignore','inherit','inherit']
    })
    const seconds = ((Date.now()-start)/1000).toFixed(1)
    if (process.env.GITHUB_ACTIONS) console.log('::endgroup::')
    const failed = result.error || result.status !== 0
    if (failed) {
      const reason = result.error?.message || result.signal || 'exit '+result.status
      failures.push(file)
      console.error((process.env.GITHUB_ACTIONS?'::error file='+file+'::':'')+name+' / '+file+' / '+reason+' (see log above)')
    }
    summary.push('| '+[name,file,failed?'FAIL':'PASS',seconds].join(' | ')+' |')
  }
}
const report = summary.join('\n')+'\n'
console.log(report,count-failures.length+'/'+count+' passed',failures)
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report)
if (failures.length) process.exitCode = 1
