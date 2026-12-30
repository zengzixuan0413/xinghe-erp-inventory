import { spawn } from 'child_process'
import fs from 'fs'

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9257
const profile = `D:/work/大三/生产实训/erp-inventory-frontend/tmp/chrome-report-${Date.now()}`
const outDir = 'D:/work/大三/生产实训/报告配图'
fs.mkdirSync(outDir, { recursive: true })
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
const host = 'https://xinghe-erp-inventory.app.workbuddy.host'
const goto = async (path) => { await send('Page.navigate', { url: host + path }); await sleep(2000) }
const waitFor = async (expr, tries = 30) => {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(expr)) return true } catch {}
    await sleep(300)
  }
  return false
}
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  const file = `${outDir}/${name}.png`
  fs.writeFileSync(file, Buffer.from(data, 'base64'))
  console.log('截图已保存:', file)
}

await send('Runtime.enable')
await goto('/?sharecode=UNNVVGEGWB')
await waitFor(`document.querySelector('#app')?.children.length > 0`)
await evaluate(`localStorage.setItem('erp_current_user','test'); location.reload()`)
await sleep(1500)
await waitFor(`document.querySelector('#app')?.children.length > 0`)
await goto('/testdeploy')
await waitFor(`document.body.innerText.includes('进销存流程自检')`)
// 先重置演示数据，确保 localStorage 已写入初始快照
await evaluate(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.innerText.includes('重置演示数据'))
  if (b) b.click()
})()`)
await sleep(700)
await evaluate(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.innerText.trim() === '确定')
  if (b) b.click()
})()`)
await sleep(1200)
// 点击「一键跑通自检」并显示自检通过结果
const clicked = await evaluate(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.innerText.includes('一键跑通自检'))
  if (b) { b.click(); return true }
  return false
})()`)
console.log('点击自检按钮:', clicked)
await sleep(1800)
const pageText = await evaluate(`document.body.innerText`)
console.log('自检结果片段:', pageText.match(/自检结果[^\n]*/)?.[0] || '未匹配')
await shot('图2_应用部署页_流程自检与备份')

// 复制已有线上版截图
const copies = [
  ['tmp/verify-online.png', '图1_登录页_云端同步入口.png'],
  ['tmp/verify-stock-shipping-panel.png', '图3_库存角色三步发货作业面板.png']
]
for (const [src, name] of copies) {
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, `${outDir}/${name}`)
    console.log('已复制:', `${outDir}/${name}`)
  }
}
console.log('控制台错误数:', errors.length)
if (errors.length) console.log(errors.slice(0, 5))
ws.close()
proc.kill()
