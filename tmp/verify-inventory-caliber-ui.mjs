import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9251
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-caliber-${Date.now()}`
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
    const page = (Array.isArray(j) ? j : []).find(t => t.type === 'page')
    if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break }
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
  if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || ''))
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id)
    pending.delete(msg.id)
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)
  }
}
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const num = ++id
  pending.set(num, { resolve, reject })
  ws.send(JSON.stringify({ id: num, method, params }))
})
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''))
  return r.result.value
}
const online = process.env.ONLINE === '1'
const host = online ? 'https://xinghe-erp-inventory.app.workbuddy.host' : 'http://localhost:5178'
const entry = online ? '/?sharecode=UNNVVGEGWB' : '/'
const goto = async (path) => { await send('Page.navigate', { url: host + path }); await sleep(1800) }
const waitFor = async (expr, tries = 25) => {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(expr)) return true } catch {}
    await sleep(300)
  }
  return false
}
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  fs.writeFileSync(`D:/work/大三/生产实训/erp-inventory-frontend/tmp/${name}.png`, Buffer.from(data, 'base64'))
}
const checks = []
const assert = (name, cond, detail = '') => checks.push({ name, ok: !!cond, detail })

await send('Runtime.enable')
await goto(entry)
await waitFor(`document.querySelector('#app .el-main') !== null`)
await evaluate(`localStorage.setItem('erp_current_user','stock'); location.reload()`)
await sleep(1200)
await waitFor(`document.querySelector('#app .el-main') !== null`)
await goto('/inventory')
await waitFor(`document.querySelector('.caliber-card') !== null && document.querySelectorAll('.kpi').length === 6`)
await sleep(600)

const ui = await evaluate(`(() => {
  const body = document.body.innerText
  const kpis = [...document.querySelectorAll('.kpi')].map(k => ({
    label: k.querySelector('.kpi-label')?.innerText.trim(),
    value: k.querySelector('.kpi-value')?.innerText.trim()
  }))
  const caliberRows = [...document.querySelectorAll('.caliber-card .el-table__body tr')].map(tr =>
    [...tr.querySelectorAll('td')].map(td => td.innerText.trim()))
  return {
    noNote: !body.includes('答辩与报表统计均以此表为准'),
    kpis, caliberRows,
    note: body.includes('内部、收货质检、打包、出货库位计入在手库存'),
    defs: body.includes('可售货位在手库存减去预留库存') && body.includes('不含在途采购') && body.includes('可售货位中已被销售订单或拣货单占用')
  }
})()`)
const norm = (v) => (v || '').replace(/\s*件/, '').trim()
const kpiVal = (label) => norm(ui.kpis.find(k => k.label === label)?.value)
const calVal = (name) => norm(ui.caliberRows.find(r => r[0] === name)?.[2])
assert('删除右上角「答辩与报表统计」提示', ui.noNote)
assert('KPI 标签与口径表统一（预留库存 / 在途库存）', kpiVal('预留库存') && kpiVal('在途库存') && !kpiVal('已预留') && !kpiVal('在途'), JSON.stringify(ui.kpis))
assert('口径表定义已精确对齐代码口径', ui.defs && ui.note)
assert('可用库存 KPI 与口径表一致', kpiVal('可用库存') === calVal('可用库存'), `${kpiVal('可用库存')} vs ${calVal('可用库存')}`)
assert('预留库存 KPI 与口径表一致', kpiVal('预留库存') === calVal('预留库存'), `${kpiVal('预留库存')} vs ${calVal('预留库存')}`)
assert('在途库存 KPI 与口径表一致', kpiVal('在途库存') === calVal('在途库存'), `${kpiVal('在途库存')} vs ${calVal('在途库存')}`)
assert('无控制台错误', errors.length === 0, errors.join(' | '))
await shot(online ? 'verify-inventory-caliber-online' : 'verify-inventory-caliber')

console.log(checks.map(c => `${c.ok ? 'PASS' : 'FAIL'} | ${c.name}${c.ok ? '' : ' | ' + c.detail}`).join('\n'))
console.log(`${checks.filter(c => c.ok).length}/${checks.length} PASS`)
ws.close()
proc.kill()
process.exit(checks.every(c => c.ok) ? 0 : 1)
