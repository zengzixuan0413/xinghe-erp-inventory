import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9229
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-profile-${Date.now()}`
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
    const targets = Array.isArray(j) ? j : await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
    const page = targets.find(t => t.type === 'page')
    wsUrl = page?.webSocketDebuggerUrl
    if (wsUrl) break
  } catch {}
  await sleep(200)
}
if (!wsUrl) { proc.kill(); throw new Error('Chrome CDP unavailable') }

const ws = new WebSocket(wsUrl)
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
let id = 0
const pending = new Map()
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data)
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
await goto('/')
// 注入采购会话并刷新
await evaluate(`localStorage.setItem('erp_current_user','purchase'); location.reload()`)
await sleep(1800)

await goto('/receiving')
const receivingText = await evaluate(`document.body.innerText`)
console.log('=== RECEIVING ===')
console.log(receivingText.split('\n').filter(l => /业务日期|质检退回|录入实收|采购退货|交货单|展开/.test(l)).slice(0, 30).join('\n'))
await shot('verify-receiving')

// 展开第一行明细
await evaluate(`document.querySelector('.el-table__expand-icon')?.click()`)
await sleep(600)
const expandText = await evaluate(`document.querySelector('.expand-box')?.innerText || ''`)
console.log('=== EXPAND ===')
console.log(expandText.slice(0, 600))
await shot('verify-receiving-expand')

await goto('/report')
const reportText = await evaluate(`document.body.innerText`)
console.log('=== REPORT ===')
console.log(reportText.split('\n').filter(l => /入库|客户交货|采购退货|口径|业务汇总|已完成/.test(l)).slice(0, 25).join('\n'))
await shot('verify-report')

// 检查页面 JS 错误
console.log('=== LOCALSTORAGE ===')
console.log(await evaluate(`(() => { const raw = localStorage.getItem('erp_inventory_db_v9'); if (!raw) return 'no snapshot yet'; const d = JSON.parse(raw); return JSON.stringify({businessDate:d.db.businessDate, retTypes:[...new Set(d.db.transfers.filter(t=>t.to==='供应商').map(t=>t.opType))], transfers:d.db.transfers.length}) })()`))

ws.close()
proc.kill()
