import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9231
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-final-${Date.now()}`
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
  if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text)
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
const goto = async (path) => { await send('Page.navigate', { url: 'http://localhost:3000' + path }); await sleep(1700) }
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  fs.writeFileSync(`D:/work/大三/生产实训/erp-inventory-frontend/tmp/${name}.png`, Buffer.from(data, 'base64'))
}

await send('Page.enable')
await send('Runtime.enable')
await goto('/')
await evaluate(`localStorage.setItem('erp_current_user','purchase'); location.reload()`)
await sleep(1700)

await goto('/receiving')
const recText = await evaluate(`document.body.innerText`)
console.log('A. 无日期提示条:', !recText.includes('固定基准日，新建单据不再自动顺延'))
await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='确认采购单'); if(b) b.click(); return !!b })()`)
await sleep(700)
const recText2 = await evaluate(`document.body.innerText`)
console.log('B. 建单后有录入实收按钮:', recText2.includes('录入实收'))
await shot('verify-final-receiving')

// 打开第一张待验证收货单的「录入实收」弹窗
console.log('C. 打开弹窗:', await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='录入实收'); if(!b) return false; b.click(); return true })()`))
await sleep(600)
const dlgText = await evaluate(`document.querySelector('.el-dialog')?.innerText || ''`)
console.log('D. 按钮为确认收货:', dlgText.includes('确认收货') && !dlgText.includes('确认验收'))
await shot('verify-final-receipt-dialog')

// 将实收量改为 6（原订单量 10）
console.log('E. 修改实收量:', await evaluate(`(() => {
  const inp = document.querySelector('.el-dialog .el-input-number input');
  if (!inp) return 'no input';
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(inp, '6');
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return inp.value;
})()`))
await sleep(400)
console.log('F. 差额列显示 -4:', (await evaluate(`document.querySelector('.el-dialog')?.innerText || ''`)).includes('-4'))
await evaluate(`(() => { const b=[...document.querySelectorAll('.el-dialog button')].find(x=>x.innerText.trim()==='确认收货'); if(b) b.click(); return !!b })()`)
await sleep(900)
const snap = await evaluate(`(() => { const d = JSON.parse(localStorage.getItem('erp_inventory_db_v9')); const t = d.db.transfers.find(x => x.opType==='收货' && x.status==='done' && x.lines?.some(l=>l.receivedQty===6)); return t ? JSON.stringify({id:t.id, lines:t.lines, qa: d.db.stocks.filter(s=>s.locationId==='BJ/收货质检区').map(s=>s.productId+':'+s.qty)}) : 'not found' })()`)
console.log('G. 实收6件已回写:', snap)
console.log('H. 弹出欠单处理:', (await evaluate(`document.body.innerText`)).includes('欠收 4 件'))
await shot('verify-final-short-dialog')

await evaluate(`localStorage.setItem('erp_current_user','stock'); location.reload()`)
await sleep(1700)
await goto('/warehouse')
const whText = await evaluate(`document.body.innerText`)
console.log('I. 4 个存储类别:', ['SC01', 'SC02', 'SC03', 'SC04'].every(x => whText.includes(x)))
console.log('J. 大件设备位/配件耗材位:', whText.includes('大件设备位') && whText.includes('配件耗材位'))
console.log('K. R04/R05 已绑定:', await evaluate(`(() => { const rows=[...document.querySelectorAll('.el-table tr')].filter(r=>r.innerText.includes('R04')||r.innerText.includes('R05')); return rows.map(r=>r.innerText.replace(/\\s+/g,' ').slice(0,160)).join(' || ') })()`))
await shot('verify-final-warehouse')

await goto('/about')
const aboutText = await evaluate(`document.body.innerText`)
console.log('L. 系统说明页已加载且无 P3 手册口径说明块:', aboutText.includes('多步收发货流程') && !aboutText.includes('P3 手册口径说明'))
await shot('verify-final-about')
console.log('CONSOLE ERRORS:', errors.length ? errors.join(' || ') : 'none')

ws.close()
proc.kill()
