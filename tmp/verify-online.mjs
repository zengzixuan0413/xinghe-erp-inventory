import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9233
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-online-${Date.now()}`
const proc = spawn(chrome, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--window-size=1600,1000', 'about:blank'
], { stdio: 'ignore' })

const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let wsUrl = ''
for (let i = 0; i < 40; i++) {
  try {
    const j = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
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
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map(a => a.value || a.description || '').join(' '))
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
await send('Page.enable'); await send('Runtime.enable')
await send('Page.navigate', { url: 'https://xinghe-erp-inventory.app.workbuddy.host/?sharecode=UNNVVGEGWB' })
await sleep(9000)
console.log('READY:', await evaluate('document.readyState'))
console.log('APP HTML LEN:', await evaluate('document.getElementById("app")?.innerHTML.length'))
console.log('URL:', await evaluate('location.href'))
console.log('TEXT:', (await evaluate('document.body.innerText')).split('\n').filter(l => /云端|WorkBuddy|本地模式/.test(l)).join(' | '))
const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
fs.writeFileSync('D:/work/大三/生产实训/erp-inventory-frontend/tmp/verify-online.png', Buffer.from(data, 'base64'))
const clicked = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.includes('WorkBuddy')); if(b) b.click(); return !!b })()`)
await sleep(3500)
console.log('OAUTH CLICK:', clicked, 'URL:', await evaluate('location.href').catch(() => 'navigating'))
console.log('CONSOLE ERRORS:', errors.length ? errors.join(' || ') : 'none')
ws.close(); proc.kill()
