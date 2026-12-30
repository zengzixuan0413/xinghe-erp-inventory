import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9248
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-panel-${Date.now()}`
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
await waitFor(`document.querySelector('#app')?.children.length > 0`)
// 先由销售新建一张单，生成待拣货单供库存履约
await evaluate(`localStorage.setItem('erp_current_user','sale'); location.reload()`)
await sleep(1200)
await waitFor(`document.querySelector('#app')?.children.length > 0`)
await goto('/shipping')
await waitFor(`document.body.innerText.includes('新建销售订单')`)
await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='确认销售单'); if(b) b.click(); })()`)
await sleep(900)
await evaluate(`localStorage.setItem('erp_current_user','stock'); location.reload()`)
await sleep(1200)
await waitFor(`document.querySelector('#app')?.children.length > 0`)
await goto('/shipping')
await waitFor(`document.body.innerText.includes('业务单据')`)

const stockUI = await evaluate(`(() => {
  const body = document.body.innerText
  const buttons = [...document.querySelectorAll('button')].map(b => b.innerText.trim())
  return {
    panel: body.includes('库存发货作业（不建销售单）'),
    noCreateForm: !body.includes('新建销售订单（按路线生成首步单据）'),
    noAddLine: !buttons.includes('添加一行'),
    noSubmitSale: !buttons.includes('确认销售单'),
    noDraft: !buttons.includes('保存草稿'),
    stats: ['待验证拣货单','待验证打包单','待验证交货单','待处理客户退货收货'].every(k => body.includes(k)),
    pickStat: document.querySelector('.el-descriptions__content')?.innerText.trim(),
    routeTitle: body.includes('发货路线（按订单行'),
    routes: ['三步发货','一步发货','大件直发'].every(k => body.includes(k)),
    split: buttons.includes('改拣货量'),
    validate: buttons.includes('验证'),
    desc: body.includes('销售订单由销售角色创建；库存只负责按路线拣货')
  }
})()`)
assert('库存侧显示「库存发货作业（不建销售单）」卡片', stockUI.panel, JSON.stringify(stockUI))
assert('库存侧不显示新建销售订单表单与输入控件', stockUI.noCreateForm && stockUI.noAddLine && stockUI.noSubmitSale && stockUI.noDraft)
assert('库存侧展示四项发货作业统计', stockUI.stats && stockUI.pickStat === '1 张', JSON.stringify(stockUI))
assert('库存侧展示发货路线表与路线说明', stockUI.routeTitle && stockUI.routes)
assert('库存侧职责说明正确', stockUI.desc)
assert('库存侧右侧仍可改拣货量/验证', stockUI.split && stockUI.validate)
await shot('verify-stock-shipping-panel')

await evaluate(`localStorage.setItem('erp_current_user','sale'); location.reload()`)
await sleep(1200)
await waitFor(`document.querySelector('#app')?.children.length > 0`)
await goto('/shipping')
await waitFor(`document.body.innerText.includes('新建销售订单')`)
const saleUI = await evaluate(`(() => {
  const body = document.body.innerText
  const buttons = [...document.querySelectorAll('button')].map(b => b.innerText.trim())
  return {
    createForm: body.includes('新建销售订单（按路线生成首步单据）'),
    submitSale: buttons.includes('确认销售单'),
    noStockPanel: !body.includes('库存发货作业（不建销售单）')
  }
})()`)
assert('销售侧保留新建销售订单表单', saleUI.createForm && saleUI.submitSale && saleUI.noStockPanel, JSON.stringify(saleUI))
assert('无控制台错误', errors.length === 0, errors.join(' | '))

console.log(checks.map(c => `${c.ok ? 'PASS' : 'FAIL'} | ${c.name}${c.ok ? '' : ' | ' + c.detail}`).join('\n'))
console.log(`${checks.filter(c => c.ok).length}/${checks.length} PASS`)
ws.close()
proc.kill()
process.exit(checks.every(c => c.ok) ? 0 : 1)
