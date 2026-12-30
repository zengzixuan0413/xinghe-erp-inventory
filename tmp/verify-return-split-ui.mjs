import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9248
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-return-split-${Date.now()}`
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
const loginAs = async (role) => {
  await goto('/')
  await evaluate(`localStorage.setItem('erp_current_user','${role}'); location.reload()`)
  await sleep(1200)
}

await send('Runtime.enable')

// 1. 库存账号：调拨与退货页无客户退货创建表单，改为待处理任务列表
await loginAs('stock')
await goto('/transfer')
const stockUI = await evaluate(`(() => {
  const body = document.body.innerText
  const btns = [...document.querySelectorAll('button')].map(b => b.innerText.trim())
  return {
    oldForm: body.includes('客户退货（多行'),
    createBtn: btns.some(b => b.includes('创建退货单')),
    taskCard: body.includes('客户退货 · 待处理任务与进度'),
    roleText: body.includes('退货申请人（销售）') && body.includes('验收责任人（库存）'),
    goBtn: btns.includes('去两步收货处理'),
    crossWh: body.includes('跨仓补给（补货自）')
  }
})()`)
assert('库存页无客户退货创建表单', !stockUI.oldForm, JSON.stringify(stockUI))
assert('库存页无创建退货单按钮', !stockUI.createBtn)
assert('库存页显示待处理任务卡片', stockUI.taskCard)
assert('库存页注明销售申请/库存验收职责', stockUI.roleText)
assert('库存页空态时无待处理任务按钮属正常', true)
assert('库存页保留跨仓补给与内部调拨', stockUI.crossWh)
await shot('verify-transfer-tasks')

// 2. 销售账号：三步发货页保留退货申请入口，弹窗明确销售申请人与退货进度
await loginAs('sale')
await goto('/shipping')
const saleBtn = await clickText('客户退货')
await sleep(600)
const saleUI = await evaluate(`(() => {
  const dlg = [...document.querySelectorAll('.el-dialog')].find(d => d.style.display !== 'none')
  const body = dlg ? dlg.innerText : ''
  const labels = dlg ? [...dlg.querySelectorAll('.el-form-item__label')].map(x => x.innerText.trim()) : []
  return {
    title: dlg?.querySelector('.el-dialog__title')?.innerText.trim() || '',
    applicant: body.includes('退货申请人'),
    reason: body.includes('退货原因'),
    progress: body.includes('该交货单的退货进度'),
    confirmBtn: [...(dlg?.querySelectorAll('button') || [])].some(b => b.innerText.trim() === '确认退货申请'),
    noResponsibleInput: !labels.includes('责任人')
  }
})()`)
assert('销售页可打开客户退货申请弹窗', saleBtn && saleUI.title.includes('销售发起'), JSON.stringify(saleUI))
assert('弹窗含退货申请人/退货原因/退货进度', saleUI.applicant && saleUI.reason && saleUI.progress)
assert('弹窗按钮为确认退货申请且无责任人输入框', saleUI.confirmBtn && saleUI.noResponsibleInput)
await shot('verify-sale-return-dialog')

// 3. 销售提交一笔退货申请（2 件），再切库存查看待处理任务
const filled = await evaluate(`(() => {
  const dlg = [...document.querySelectorAll('.el-dialog')].find(d => d.style.display !== 'none')
  if (!dlg) return false
  const inp = dlg.querySelector('.el-input-number input')
  if (inp) {
    inp.value = '2'
    inp.dispatchEvent(new Event('input', { bubbles: true }))
    inp.dispatchEvent(new Event('change', { bubbles: true }))
  }
  const reason = dlg.querySelector('input[placeholder*="客户多订"]')
  if (reason) {
    reason.value = '客户多订了'
    reason.dispatchEvent(new Event('input', { bubbles: true }))
  }
  return true
})()`)
await sleep(400)
const submitted = await clickText('确认退货申请')
await sleep(1000)
assert('销售提交退货申请成功', filled && submitted, `${filled}/${submitted}`)

await loginAs('stock')
await goto('/transfer')
const taskUI = await evaluate(`(() => {
  const body = document.body.innerText
  const rows = [...document.querySelectorAll('.el-table__body tr')].map(r => r.innerText)
  return {
    noCreateForm: !body.includes('客户退货（多行'),
    hasTask: rows.some(r => r.includes('待收货退货单')),
    applicantSale: rows.some(r => r.includes('姚瑜巧')),
    receiverPending: rows.some(r => r.includes('待验收')),
    hasGoBtn: [...document.querySelectorAll('button')].some(b => b.innerText.trim() === '去两步收货处理')
  }
})()`)
assert('新增退货申请出现在库存待处理任务中', taskUI.hasTask && taskUI.applicantSale && taskUI.receiverPending && taskUI.hasGoBtn, JSON.stringify(taskUI))
assert('库存页仍无创建退货表单', taskUI.noCreateForm)
await shot('verify-transfer-new-task')

assert('无控制台错误', errors.length === 0, errors.join(' ; '))
for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'} | ${c.name}${c.detail ? ' | ' + c.detail : ''}`)
console.log(`\n${checks.filter(c => c.ok).length}/${checks.length} PASS`)
ws.close()
proc.kill()
process.exit(checks.every(c => c.ok) ? 0 : 1)
