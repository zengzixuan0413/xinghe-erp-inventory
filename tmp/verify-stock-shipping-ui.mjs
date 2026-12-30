import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9243
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-stock-${Date.now()}`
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
const checks = []
const assert = (name, cond, detail = '') => checks.push({ name, ok: !!cond, detail })

await send('Runtime.enable')
await goto('/')
// 先用销售角色建一张单，生成待拣货单，供库存角色执行履约
await evaluate(`localStorage.setItem('erp_current_user','sale'); location.reload()`)
await sleep(1200)
await goto('/shipping')
await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='确认销售单'); if(b) b.click(); })()`)
await sleep(900)

// 切换到库存角色
await evaluate(`localStorage.setItem('erp_current_user','stock'); location.reload()`)
await sleep(1200)

// 1. 库存账号菜单中出现「三步发货」
const menu = await evaluate(`[...document.querySelectorAll('.el-menu-item')].map(x=>x.innerText.trim())`)
assert('库存菜单含三步发货', menu.some(x => x.includes('三步发货')), menu.join(' / '))

// 2. 直接访问 /shipping 不被弹回 /warehouse
await goto('/shipping')
const path = await evaluate(`location.pathname`)
assert('库存账号直达 /shipping 未跳转', path === '/shipping', path)

// 3. 仓储履约操作按钮可见，销售建单按钮不可见
const ui = await evaluate(`(() => {
  const body = document.body.innerText
  const buttons = [...document.querySelectorAll('button')].map(b => b.innerText.trim())
  return {
    split: buttons.includes('改拣货量'),
    validate: buttons.includes('验证'),
    submitSale: buttons.includes('确认销售单'),
    draft: buttons.includes('保存草稿'),
    returnSale: buttons.includes('客户退货'),
    notice: body.includes('当前角色负责仓储履约')
  }
})()`)
assert('库存可见改拣货量/验证按钮', ui.split && ui.validate, JSON.stringify(ui))
assert('库存不可见确认销售单/保存草稿/客户退货', !ui.submitSale && !ui.draft && !ui.returnSale, JSON.stringify(ui))
assert('角色提示语正确', ui.notice)
await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='改拣货量'); if(b) b.click(); })()`)
await sleep(500)
const dialog = await evaluate(`(() => { const d=document.querySelector('.el-dialog__title'); return d ? d.innerText.trim() : '' })()`)
assert('库存可打开改拣货量弹窗', dialog.includes('改拣货量'), dialog)
await evaluate(`(() => { const b=[...document.querySelectorAll('.el-dialog__headerbtn')].pop(); if(b) b.click(); })()`)
await sleep(300)
await shot('verify-stock-shipping')
assert('无控制台错误', errors.length === 0, errors.join(' | '))

for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'} | ${c.name}${c.detail ? ' | ' + c.detail : ''}`)
console.log(`${checks.filter(c => c.ok).length}/${checks.length} PASS`)
ws.close(); proc.kill()
process.exit(checks.every(c => c.ok) ? 0 : 1)
