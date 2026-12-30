import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9245
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-ledger-${Date.now()}`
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
const goto = async (path) => { await send('Page.navigate', { url: 'http://localhost:5178' + path }); await sleep(1700) }
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  fs.writeFileSync(`D:/work/大三/生产实训/erp-inventory-frontend/tmp/${name}.png`, Buffer.from(data, 'base64'))
}
const clickText = async (label) => evaluate(`(() => {
  const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='${label}');
  if(b){b.click();return true} return false
})()`)
const checks = []
const assert = (name, cond, detail = '') => checks.push({ name, ok: !!cond, detail })

await send('Runtime.enable')
await goto('/')
await evaluate(`localStorage.setItem('erp_current_user','purchase'); location.reload()`)
await sleep(1100)

// 1. 新建采购单表单标签改为「预计到货日」
await goto('/receiving')
const formText = await evaluate(`document.body.innerText`)
assert('新建采购单表单显示预计到货日', formText.includes('预计到货日') && !formText.includes('到货日期'))

// 2. 台账列与筛选
await goto('/receiving?tab=ledger')
const head = await evaluate(`[...document.querySelectorAll('.el-table__header th')].map(x=>x.innerText.trim())`)
for (const col of ['日期', '预计货日', '逾期天数', '跟催状态', '最近跟催日期', '订单量', '已收', '已退', '未清', '订单金额', '退货冲减', '净入库额', '操作']) {
  assert(`台账含「${col}」列`, head.includes(col), head.join(' / '))
}
const body = await evaluate(`document.body.innerText`)
assert('到货进度筛选存在', body.includes('到货进度'))
assert('操作列含标记已跟催/改预计日/取消PO', body.includes('标记已跟催') && body.includes('改预计日') && body.includes('取消 PO'))

// 3. 标记已跟催弹窗
assert('点击标记已跟催打开弹窗', await clickText('标记已跟催'))
await sleep(400)
const followTitle = await evaluate(`[...document.querySelectorAll('.el-dialog__title')].filter(x=>x.offsetParent!==null).map(x=>x.innerText.trim()).join('|')`)
assert('跟催弹窗标题含沟通日志', followTitle.includes('沟通日志'), followTitle)
assert('点击保存跟催', await clickText('保存跟催'))
await sleep(500)
assert('跟催状态更新为已跟催', (await evaluate(`document.body.innerText`)).includes('已跟催'))

// 4. 修改预计到货日弹窗
assert('点击改预计日打开弹窗', await clickText('改预计日'))
await sleep(400)
const expectedTitle = await evaluate(`[...document.querySelectorAll('.el-dialog__title')].filter(x=>x.offsetParent!==null).map(x=>x.innerText.trim()).join('|')`)
assert('预计货日弹窗标题正确', expectedTitle.includes('修改预计到货日'), expectedTitle)
await shot('verify-purchase-ledger')

// 5. 报表口径：仓库间中转
await goto('/report')
const reportText = await evaluate(`document.body.innerText`)
assert('报表「在途」改叫仓库间中转', reportText.includes('仓库间中转') && !reportText.includes('在手 / 已预留 / 在途'))
assert('无控制台错误', errors.length === 0, errors.join(' | '))

for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'} | ${c.name}${c.detail ? ' | ' + c.detail : ''}`)
console.log(`${checks.filter(c => c.ok).length}/${checks.length} PASS`)
ws.close(); proc.kill()
process.exit(checks.every(c => c.ok) ? 0 : 1)
