import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9237
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-sales-${Date.now()}`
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
const goto = async (path) => { await send('Page.navigate', { url: 'http://localhost:5178' + path }); await sleep(1600) }
const text = () => evaluate(`document.body.innerText`)
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  fs.writeFileSync(`D:/work/大三/生产实训/erp-inventory-frontend/tmp/${name}.png`, Buffer.from(data, 'base64'))
}
const clickText = async (label, scope = 'button') => evaluate(`(() => {
  const b=[...document.querySelectorAll('${scope}')].find(x=>x.innerText.trim()==='${label}');
  if(!b) return false; b.click(); return true
})()`)

await send('Page.enable')
await send('Runtime.enable')
await goto('/')
await evaluate(`localStorage.setItem('erp_current_user','sale'); location.reload()`)
await sleep(1600)

// 1. 销售工作台
await goto('/sales-workbench')
const wb = await text()
console.log('A. 销售工作台含部分发货/本月退货KPI:', wb.includes('部分发货') && wb.includes('退货'))
console.log('B. 销售工作台含路线列与订单终态:', wb.includes('路线') && wb.includes('订单终态'))
await shot('verify-sales-workbench')

// 2. 三步发货 / 销售订单中心
await goto('/shipping')
const sh = await text()
console.log('C. 发货页含路线/部分发货/欠货回补入口:', sh.includes('发货路线') && sh.includes('改拣货量') && sh.includes('欠货回补'))
console.log('D. 订单列表显示已交/欠货/已退/红冲/订单终态:', sh.includes('已交') && sh.includes('欠货') && sh.includes('红冲') && sh.includes('订单终态'))
console.log('E. 批量打印与订单变更入口:', sh.includes('批量打印') && sh.includes('变更'))
await shot('verify-sales-shipping')

// 3. 报表筛选与打印
await goto('/report')
const rp = await text()
console.log('F. 报表含日期筛选/订单状态/客户对账单/退货明细打印:', rp.includes('本周') && rp.includes('本月') && rp.includes('订单状态') && rp.includes('客户对账单导出') && rp.includes('退货明细打印'))
console.log('G. 当前筛选统计行存在:', rp.includes('命中订单'))
console.log('H. 点击销售趋势Tab:', await clickText('销售趋势', '.el-tabs__item'))
await sleep(700)
await shot('verify-sales-report-trend')
console.log('I. 点击订单终态明细Tab:', await clickText('订单终态明细', '.el-tabs__item'))
await sleep(700)
const rp2 = await text()
console.log('J. 订单终态明细含已交/红冲/路线:', rp2.includes('订单/已交/欠货') && rp2.includes('红冲金额') && rp2.includes('路线'))
await shot('verify-sales-report-orders')

// 4. 客户 360
await goto('/archive?tab=customer')
console.log('K. 打开客户360:', await clickText('客户360'))
await sleep(900)
const a360 = await text()
console.log('L. 客户360含已退数量/红冲金额/订单终态:', a360.includes('已退数量') && a360.includes('红冲金额') && a360.includes('订单终态'))
await shot('verify-sales-customer360')

// 5. 系统说明
await goto('/about')
const ab = await text()
console.log('M. 系统说明含路线优先级/大件直发/部分发货:', ab.includes('订单行') && ab.includes('大件直发') && ab.includes('部分发货') && ab.includes('欠货回补'))

console.log('CONSOLE ERRORS:', errors.length ? errors.join(' || ') : 'none')
ws.close()
proc.kill()
