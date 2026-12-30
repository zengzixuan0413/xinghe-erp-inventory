import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9261
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-score-${Date.now()}`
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
const host = 'http://localhost:5178'
const goto = async (path) => { await send('Page.navigate', { url: host + path }); await sleep(1600) }
const waitFor = async (expr, tries = 30) => {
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
const assert = (name, ok) => { checks.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name) }

await send('Runtime.enable')
await goto('/')
await waitFor(`document.querySelector('#app .el-main') !== null`)
await evaluate(`localStorage.setItem('erp_current_user','purchase'); location.reload()`)
await sleep(1200)
await waitFor(`document.querySelector('#app .el-main') !== null`)
await goto('/archive?tab=supplier')
await waitFor(`document.body.innerText.includes('供应商评分')`)
await sleep(500)

const purchaseUI = await evaluate(`(() => {
  const pane = [...document.querySelectorAll('.el-tab-pane')].find(p => p.innerText.includes('供应商评分'))
  const txt = pane?.innerText || ''
  const headers = [...(pane?.querySelectorAll('.el-table__header th') || [])].map(x => x.innerText.trim())
  const rows = [...(pane?.querySelectorAll('.el-table__body tbody tr') || [])].map(tr =>
    [...tr.querySelectorAll('td')].map(td => td.innerText.trim().replace(/\\s+/g,' ')))
  return {
    hasScoreCol: headers.includes('供应商评分'),
    hasQualityBasis: txt.includes('质量 ') && txt.includes('到货 '),
    hasEditBtn: txt.includes('新增供应商') && txt.includes('编辑'),
    rows: rows.slice(0, 3)
  }
})()`)
assert('采购角色可见「供应商评分」列', purchaseUI.hasScoreCol)
assert('评分列展示质量与到货期分项', purchaseUI.hasQualityBasis)
assert('采购角色可编辑供应商档案', purchaseUI.hasEditBtn)
console.log('  评分行:', JSON.stringify(purchaseUI.rows))
await shot('verify-supplier-score-list')

// 打开编辑弹窗
await evaluate(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.innerText.trim() === '编辑')
  if (b) b.click()
})()`)
await sleep(800)
const dialogUI = await evaluate(`(() => {
  const d = document.querySelector('.el-dialog')
  const t = d?.innerText || ''
  return { title: document.querySelector('.el-dialog__title')?.innerText, hasScore: t.includes('综合评分'), hasNote: t.includes('评分依据'), hasRef: t.includes('采购台账参考分'), hasHint: t.includes('产品质量') && t.includes('到货期') }
})()`)
console.log('  弹窗标题:', dialogUI.title)
assert('编辑弹窗含综合评分字段', dialogUI.hasScore)
assert('编辑弹窗含评分依据字段', dialogUI.hasNote)
assert('弹窗展示采购台账参考分与口径', dialogUI.hasRef && dialogUI.hasHint)
await shot('verify-supplier-score-dialog')

// 修改评分并保存
const saved = await evaluate(`(() => {
  const d = document.querySelector('.el-dialog')
  const inp = d?.querySelector('.el-input-number input')
  if (!inp) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(inp, '77')
  inp.dispatchEvent(new Event('input', { bubbles: true }))
  inp.dispatchEvent(new Event('change', { bubbles: true }))
  const b = [...d.querySelectorAll('button')].find(x => x.innerText.trim() === '保存')
  if (b) b.click()
  return true
})()`)
await sleep(900)
const afterSave = await evaluate(`document.body.innerText.includes('77')`)
assert('修改评分保存后列表显示新分数', saved && afterSave)

// 销售角色只读
await evaluate(`localStorage.setItem('erp_current_user','sale'); location.reload()`)
await sleep(1200)
await waitFor(`document.querySelector('#app .el-main') !== null`)
await goto('/archive?tab=supplier')
await waitFor(`document.body.innerText.includes('供应商评分')`)
await sleep(500)
const saleUI = await evaluate(`(() => {
  const pane = [...document.querySelectorAll('.el-tab-pane')].find(p => p.innerText.includes('供应商评分'))
  const txt = pane?.innerText || ''
  return {
    hasScoreCol: txt.includes('供应商评分'),
    hasAddBtn: txt.includes('新增供应商'),
    hasEditBtn: [...(pane?.querySelectorAll('button') || [])].some(b => b.innerText.trim() === '编辑')
  }
})()`)
assert('销售角色可见评分但无新增/编辑按钮', saleUI.hasScoreCol && !saleUI.hasAddBtn && !saleUI.hasEditBtn)
assert('无控制台错误', errors.length === 0)
if (errors.length) console.log(errors.slice(0, 5))

console.log(`\n${checks.filter(c => c.ok).length}/${checks.length} PASS`)
ws.close()
proc.kill()
