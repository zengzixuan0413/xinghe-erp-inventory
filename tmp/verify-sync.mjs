import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9231
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-sync-${Date.now()}`
const proc = spawn(chrome, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--window-size=1600,1000', 'about:blank'
], { stdio: 'ignore' })

const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let wsUrl = ''
for (let i = 0; i < 40; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`)
    const j = await res.json()
    wsUrl = j.find(t => t.type === 'page')?.webSocketDebuggerUrl
    if (wsUrl) break
  } catch {}
  await sleep(200)
}
if (!wsUrl) { proc.kill(); throw new Error('Chrome CDP unavailable') }

const ws = new WebSocket(wsUrl)
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
let id = 0
const pending = new Map()
const errors = []
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data)
  if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails?.text || 'exception')
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    errors.push(msg.params.args.map(a => a.value || a.description || '').join(' '))
  }
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id)
    pending.delete(msg.id)
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)
  }
}
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const n = ++id
  pending.set(n, { resolve, reject })
  ws.send(JSON.stringify({ id: n, method, params }))
})
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''))
  return r.result.value
}
const goto = async (path) => {
  await send('Page.navigate', { url: 'http://localhost:3000' + path })
  await sleep(1800)
}
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  fs.writeFileSync(`D:/work/大三/生产实训/erp-inventory-frontend/tmp/${name}.png`, Buffer.from(data, 'base64'))
}

await send('Page.enable')
await send('Runtime.enable')
await goto('/login')
const loginText = await evaluate('document.body.innerText')
console.log('LOGIN cloud entries:', loginText.split('\n').filter(l => /云端|本地模式|WorkBuddy/.test(l)).join(' | '))
await shot('verify-login-cloud')

await evaluate(`localStorage.setItem('erp_current_user','stock'); location.href='/inventory'`)
await sleep(2000)
const invText = await evaluate('document.body.innerText')
console.log('INVENTORY caliber:', invText.split('\n').filter(l => /库存数量口径表|在手库存|可用库存|预留库存|在途库存|待检库存|退货库存|特别说明/.test(l)).slice(0, 20).join(' | '))
console.log('HEADER sync:', invText.split('\n').filter(l => /本地模式|云端已同步|开启同步/.test(l)).join(' | '))
await shot('verify-inventory-caliber')

console.log('CONSOLE ERRORS:', errors.length ? errors.join(' || ') : 'none')
ws.close()
proc.kill()
