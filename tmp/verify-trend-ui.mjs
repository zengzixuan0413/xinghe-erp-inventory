import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9241
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-trend-${Date.now()}`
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
const goto = async (path) => { await send('Page.navigate', { url: 'http://localhost:5178' + path }); await sleep(1800) }
const text = () => evaluate(`document.body.innerText`)
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  fs.writeFileSync(`D:/work/大三/生产实训/erp-inventory-frontend/tmp/${name}.png`, Buffer.from(data, 'base64'))
}

const checks = []
const assert = (name, cond, detail = '') => checks.push({ name, ok: !!cond, detail })

await send('Runtime.enable')
await goto('/')
await evaluate(`localStorage.setItem('erp_current_user','purchase'); location.reload()`)
await sleep(1200)

// 1. 两步收货页：无字段悬停黑框，左侧展开详情仍在
await goto('/receiving')
await sleep(1200)
const receivingInfo = await evaluate(`(() => {
  const cells = [...document.querySelectorAll('.detail-cell')]
  const tips = cells.filter(c => c.closest('.el-tooltip') || c.parentElement?.classList.contains('el-tooltip'))
  const expand = document.querySelector('.el-table__expand-icon')
  return { cells: cells.length, tips: tips.length, expand: !!expand,
    hasTooltipEl: !!document.querySelector('.el-tooltip__popper') }
})()`)
assert('两步收货明细字段无悬停 tooltip 包裹', receivingInfo.cells > 0 && receivingInfo.tips === 0, JSON.stringify(receivingInfo))
assert('左侧展开详情按钮仍在', receivingInfo.expand)
if (receivingInfo.expand) {
  await evaluate(`document.querySelector('.el-table__expand-icon').click()`)
  await sleep(500)
  const t = await text()
  assert('展开后可看到关联 PO / 建议货位 / 退货原因', t.includes('关联 PO：') && t.includes('建议货位') && t.includes('退货原因'))
}
await shot('verify-trend-receiving')

// 2. 报表页：趋势图图例、合计标签、口径提示与移动分析拆分
await goto('/report')
await sleep(1500)
const rt = await text()
assert('趋势合计含客户退货收货', rt.includes('客户退货收货'))
assert('口径提示语已更新', rt.includes('采购收货 = 上架 + 采购退货；拣货 = 打包 = 客户交货；客户退货收货单独统计'))
assert('移动分析含采购收货与客户退货收货', rt.includes('采购收货') && rt.includes('客户退货收货'))
const maRows = await evaluate(`(() => {
  const tables=[...document.querySelectorAll('.el-table')]
  const t=tables.find(x=>x.innerText.includes('作业类型') && x.innerText.includes('单据数'))
  return t ? [...t.querySelectorAll('.el-table__body tr')].map(r=>[...r.querySelectorAll('td')].map(c=>c.innerText.trim()).join('|')) : []
})()`)
assert('移动分析不再有混合「收货」行', maRows.some(r => r.startsWith('采购收货')) && !maRows.some(r => r.startsWith('收货|')), maRows.join(' ; '))
const legend = await evaluate(`(() => {
  const el=[...document.querySelectorAll('div')].find(d=>d.className && String(d.className).includes('echarts'))
  return el ? (window.__chartLegend || '') : ''
})()`)
await shot('verify-trend-report')
assert('无控制台错误', errors.length === 0, errors.join(' | '))

for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'} | ${c.name}${c.detail ? ' | ' + c.detail : ''}`)
console.log(`${checks.filter(c => c.ok).length}/${checks.length} PASS`)
ws.close(); proc.kill()
process.exit(checks.every(c => c.ok) ? 0 : 1)
