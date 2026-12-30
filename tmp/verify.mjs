import { createPinia, setActivePinia } from 'pinia'
const mem = {}
globalThis.localStorage = {
  getItem: (k) => (k in mem ? mem[k] : null),
  setItem: (k, v) => { mem[k] = String(v) },
  removeItem: (k) => { delete mem[k] }
}
const { useErpStore } = await import('./store-verify-bundle.mjs')
setActivePinia(createPinia())
const store = useErpStore()
const checks = []
const assert = (name, cond, detail = '') => checks.push({ name, ok: !!cond, detail })

// 1. 种子趋势图口径与汇总对齐
const t0 = store.trendData
const sum0 = t0.reduce((s, d) => ({ in: s.in + d.in, delivery: s.delivery + d.delivery, purchaseReturn: s.purchaseReturn + d.purchaseReturn }), { in: 0, delivery: 0, purchaseReturn: 0 })
assert('种子趋势入库=采购入库110', sum0.in === 110 && store.reportSummary.purchaseQty === 110, JSON.stringify(sum0))
assert('种子趋势客户交货=销售出库52', sum0.delivery === 52 && store.reportSummary.saleQty === 52, JSON.stringify(sum0))
assert('种子趋势采购退货=2', sum0.purchaseReturn === 2 && store.reportSummary.returnOutQty === 2, JSON.stringify(sum0))
assert('种子退货单 opType=交货单', store.db.transfers.some(x => x.id === 'BJ/OUT/00001' && x.opType === '交货单' && x.to === '供应商'))
assert('退货单界面文案=采购退货', store.opLabel(store.db.transfers.find(x => x.id === 'BJ/OUT/00001')) === '采购退货')

// 2. 建采购单不推进业务日期
const d0 = store.today()
const p = store.createPurchase({ supplierId: 'S001', warehouse: 'BJ', lines: [{ productId: 'KP-C01', qty: 11, price: 760 }] })
assert('新建采购单成功', p.ok, p.msg)
assert('建采购单后业务日期不变', store.today() === d0, `${d0} -> ${store.today()}`)

// 3. 实收 → 质检退回可见 → 退回 → 上架
const receipt = store.db.transfers.find(t => t.id === p.receiptId)
const vr = store.validateReceipt(receipt.id)
assert('实收验证成功', vr.ok, vr.msg)
const rb = store.purchaseReturnableOf(receipt.id)
assert('实收后质检区可退余量=11', rb[0].remaining === 11, JSON.stringify(rb))
const sr = store.supplierReturn({ transferId: receipt.id, lines: [{ productId: 'KP-C01', qty: 3 }], reason: '镜头破损' })
assert('质检退回成功', sr.ok, sr.msg)
const retDoc = store.db.transfers.find(t => t.id === sr.id)
assert('退货单底层为交货单且单号BJ/OUT/', retDoc.opType === '交货单' && retDoc.to === '供应商' && sr.id.startsWith('BJ/OUT/'), `${retDoc.opType} ${retDoc.id}`)
assert('退货单界面显示采购退货', store.opLabel(retDoc) === '采购退货')
assert('退货后PO回写returnedQty=3', store.db.purchases.find(x => x.id === p.id).lines[0].returnedQty === 3)
const pu = store.db.transfers.find(t => t.opType === '上架' && t.sourceDoc === receipt.id)
const vp = store.validatePutaway(pu.id)
assert('上架成功并含建议货位', vp.ok && vp.suggestions?.length === 1, vp.msg)
assert('上架后质检区可退余量=0', store.purchaseReturnableOf(receipt.id)[0].remaining === 0)
assert('上架子表含建议货位', !!store.suggestPutaway('KP-C01', 8).locationId)

// 4. 新单后趋势图口径仍与汇总一致
const t1 = store.trendData
const sum1 = t1.reduce((s, d) => ({ in: s.in + d.in, delivery: s.delivery + d.delivery, purchaseReturn: s.purchaseReturn + d.purchaseReturn }), { in: 0, delivery: 0, purchaseReturn: 0 })
assert('新单后趋势入库=采购毛入库', sum1.in === store.reportSummary.purchaseQty, `${sum1.in} vs ${store.reportSummary.purchaseQty}`)
assert('新单后趋势采购退货=退货统计', sum1.purchaseReturn === store.reportSummary.returnOutQty, `${sum1.purchaseReturn} vs ${store.reportSummary.returnOutQty}`)

// 5. 建销售单不推进业务日期
const s = store.createSale({ customerId: 'C001', warehouse: 'BJ', lines: [{ productId: 'KP-C01', qty: 2, price: 760 }] })
assert('新建销售单成功', s.ok, s.msg)
assert('建销售单后业务日期不变', store.today() === d0, `${d0} -> ${store.today()}`)
assert('手动推进日期生效', store.advanceBusinessDate() !== d0)

// 6. 录入实收数量真正生效（短收 10→6）与差异确认（多发 5→7）
const p2 = store.createPurchase({ supplierId: 'S001', warehouse: 'BJ', lines: [{ productId: 'KP-A02', qty: 10, price: 260 }] })
const rc2 = store.db.transfers.find(t => t.id === p2.receiptId)
const vr2 = store.validateReceipt(rc2.id, undefined, undefined, undefined, { inputLines: [{ productId: 'KP-A02', receivedQty: 6 }] })
assert('短收按录入实收量生效', vr2.ok && vr2.diffQty === 4, vr2.msg)
assert('质检区只入实收6件', store.qtyAt('KP-A02', 'BJ/收货质检区') === 6, String(store.qtyAt('KP-A02', 'BJ/收货质检区')))
const po2 = store.purchaseOrderLedger.find(x => x.id === p2.id)
assert('PO 已收=6、未清=4', po2.receivedQty === 6 && po2.openQty === 4, `${po2.receivedQty}/${po2.openQty}`)
const pu2 = store.db.transfers.find(t => t.opType === '上架' && t.sourceDoc === rc2.id)
assert('上架单按实收6件生成', pu2.lines[0].qty === 6, String(pu2.lines[0].qty))
const p3 = store.createPurchase({ supplierId: 'S001', warehouse: 'BJ', lines: [{ productId: 'KP-T01', qty: 5, price: 32 }] })
const rc3 = store.db.transfers.find(t => t.id === p3.receiptId)
const vr3 = store.validateReceipt(rc3.id, undefined, undefined, undefined, { inputLines: [{ productId: 'KP-T01', receivedQty: 7 }] })
assert('多发未确认时拦截', !vr3.ok && vr3.msg.includes('超过订单量'), vr3.msg)
const vr3b = store.validateReceipt(rc3.id, undefined, undefined, undefined, { confirmExcess: true, inputLines: [{ productId: 'KP-T01', receivedQty: 7 }] })
assert('差异确认后按7件入库', vr3b.ok && store.qtyAt('KP-T01', 'BJ/收货质检区') === 7, vr3b.msg)

// 7. 存储类别 SC03/SC04 与 R04/R05、C/D 库位闭环
assert('4 个存储类别且承重均 > 0', store.storageCategories.length === 4 && store.storageCategories.every(s => Number(s.maxWeight) > 0), store.storageCategories.map(s => s.id).join(','))
assert('R04/R05 绑定大件设备位/配件耗材位', ['R04', 'R05'].every(id => !!store.ruleMap[id]?.storageCategory), `${store.ruleMap.R04?.storageCategory}/${store.ruleMap.R05?.storageCategory}`)
assert('C/D 库位绑定存储类别', store.locationMap['BJ/库存/C区-大件设备']?.storageCategory === '大件设备位' && store.locationMap['BJ/库存/D区-配件耗材']?.storageCategory === '配件耗材位')

// 8. 流程自检 10/10
const ft = store.runFlowTest()
assert('流程自检 10/10', ft.allPass, `${ft.passed}/${ft.total}`)

// 9. 销售验收①：订单 10 件 → 先发 6 件（部分发货）→ 补发 4 件（已交付）→ 退货按实际交付数量上限
setActivePinia(createPinia())
const s2 = useErpStore()
const soA = s2.createSale({ customerId: 'C001', warehouse: 'BJ', lines: [{ productId: 'KP-C01', qty: 10, price: 760 }] })
assert('验收① 创建 10 件销售单', soA.ok, soA.msg)
const pick1 = s2.db.transfers.find(t => t.id === soA.docIds[0])
assert('验收① 生成三步拣货单', pick1?.opType === '拣货' && pick1.route === 'three_step', `${pick1?.id}/${pick1?.route}`)
const sp = s2.splitPick(pick1.id, [{ productId: 'KP-C01', qty: 6 }])
assert('验收① 部分拣货生成欠货回补单', sp.ok && !!sp.backorderId, sp.msg)
const backPick = s2.db.transfers.find(t => t.id === sp.backorderId)
assert('验收① 欠货回补单为 4 件', backPick?.lines[0].qty === 4 && backPick?.backorder === true, JSON.stringify(backPick?.lines))
const pack1 = s2.db.transfers.find(t => t.id === sp.id)
const out1 = s2.validatePack(pack1.id)
const d1 = s2.validateDelivery(out1.id)
assert('验收① 先发 6 件后订单=部分发货', d1.ok && s2.saleStatus(soA.id) === '部分发货', `${d1.msg} → ${s2.saleStatus(soA.id)}`)
const stA1 = s2.saleOrderStats(soA.id)
assert('验收① 已交6/欠货4', stA1.deliveredQty === 6 && stA1.outstandingQty === 4, `${stA1.deliveredQty}/${stA1.outstandingQty}`)
const overRet = s2.customerReturn({ deliveryId: out1.id, lines: [{ productId: 'KP-C01', qty: 7 }], reason: '测试超额退货' })
assert('验收① 退货超过实际交付 6 件被拦截', !overRet.ok && overRet.msg.includes('超出可退数量'), overRet.msg)
const pick2 = s2.validatePick(backPick.id)
const out2 = s2.validatePack(pick2.id)
const d2 = s2.validateDelivery(out2.id)
assert('验收① 补发 4 件后订单=已交付', d2.ok && s2.saleStatus(soA.id) === '已交付', `${d2.msg} → ${s2.saleStatus(soA.id)}`)
assert('验收① 已交10/欠货0', s2.saleOrderStats(soA.id).deliveredQty === 10 && s2.saleOrderStats(soA.id).outstandingQty === 0)

// 10. 销售验收②：部分退货 / 全退 → 订单终态与退货单、报表同步
const r1 = s2.customerReturn({ deliveryId: out1.id, lines: [{ productId: 'KP-C01', qty: 4 }], reason: '镜片划伤' })
assert('验收② 部分退 4 件成功', r1.ok, r1.msg)
assert('验收② 部分退货订单终态=已交付（部分退货）', s2.saleStatus(soA.id) === '已交付（部分退货）', s2.saleStatus(soA.id))
assert('验收② 退货单状态同步订单终态', s2.db.saleReturns.filter(x => x.saleId === soA.id).every(x => x.orderStatus === '已交付（部分退货）'))
assert('验收② 红冲金额=3040 且净额=4560', s2.saleOrderStats(soA.id).returnAmount === 3040 && s2.saleOrderStats(soA.id).netAmount === 4560, JSON.stringify(s2.saleOrderStats(soA.id)))
const r2 = s2.customerReturn({ deliveryId: out1.id, lines: [{ productId: 'KP-C01', qty: 2 }], reason: '活动取消' })
const r3 = s2.customerReturn({ deliveryId: out2.id, lines: [{ productId: 'KP-C01', qty: 4 }], reason: '活动取消' })
assert('验收② 余下 6 件（2+4）全退成功', r2.ok && r3.ok, `${r2.msg} / ${r3.msg}`)
assert('验收② 全退订单终态=已退货', s2.saleStatus(soA.id) === '已退货', s2.saleStatus(soA.id))
assert('验收② 全部退货单终态=已退货', s2.db.saleReturns.filter(x => x.saleId === soA.id).every(x => x.orderStatus === '已退货'))
assert('验收② 红冲总额=7600 且净额=0', s2.saleOrderStats(soA.id).returnAmount === 7600 && s2.saleOrderStats(soA.id).netAmount === 0)
assert('验收② 客户360与报表同步退货', s2.salesAnalysisFiltered({ status: '已退货' }).byCustomer.find(c => c.customerId === 'C001')?.returnedQty === 10)

// 11. 销售验收③：路线优先级 + 普通三步 / 大件直发一步出库
setActivePinia(createPinia())
const s3 = useErpStore()
assert('验收③ BJ 普通产品默认三步发货', s3.resolveLineRoute('KP-C01', 'BJ').code === 'three_step')
assert('验收③ GZ 分仓默认一步发货', s3.resolveLineRoute('KP-C01', 'GZ').code === 'one_step')
assert('验收③ 大件 KP-M360 走大件直发', s3.resolveLineRoute('KP-M360', 'BJ').code === 'bulk_direct' && s3.resolveLineRoute('KP-M360', 'BJ').reason.includes('产品路线'))
assert('验收③ 路线优先级：订单行 > 仓库默认', s3.resolveLineRoute('KP-C01', 'BJ', 'bulk_direct').code === 'bulk_direct' && s3.resolveLineRoute('KP-C01', 'BJ', 'bulk_direct').reason === '订单行指定')
assert('验收③ 路线优先级：表头 > 订单行', s3.resolveLineRoute('KP-C01', 'BJ', 'one_step', 'bulk_direct').code === 'bulk_direct' && s3.resolveLineRoute('KP-C01', 'BJ', 'one_step', 'bulk_direct').reason === '订单表头指定')
const qtyBefore = s3.qtyAt('KP-M360', 'BJ/库存/C区-大件设备')
const soB = s3.createSale({ customerId: 'C001', warehouse: 'BJ', lines: [
  { productId: 'KP-C01', qty: 2, price: 760 },
  { productId: 'KP-M360', qty: 1, price: 6800 }
] })
assert('验收③ 混合路线订单生成拣货单+直发交货单', soB.ok && s3.db.transfers.some(t => t.id === soB.docIds[0] && t.opType === '拣货') && s3.db.transfers.some(t => t.id === soB.docIds[1] && t.opType === '交货单' && t.directShip), soB.msg)
assert('验收③ 订单详情可见本单混合路线', s3.saleOrderStats(soB.id).routes.length === 2 && s3.saleOrderStats(soB.id).routeSummary.includes('混合路线'), s3.saleOrderStats(soB.id).routeSummary)
const directOut = s3.db.transfers.find(t => t.id === soB.docIds[1])
const dv = s3.validateDelivery(directOut.id)
assert('验收③ 大件一步直出扣减大件货位库存', dv.ok && s3.qtyAt('KP-M360', 'BJ/库存/C区-大件设备') === qtyBefore - 1, `${qtyBefore} → ${s3.qtyAt('KP-M360', 'BJ/库存/C区-大件设备')}`)
assert('验收③ 大件直发后订单=部分发货（普通行待拣货）', s3.saleStatus(soB.id) === '部分发货', s3.saleStatus(soB.id))

// 12. 销售加分项：草稿 → 确认 → 变更时间线
const soC = s3.createSale({ customerId: 'C002', warehouse: 'BJ', lines: [{ productId: 'KP-A02', qty: 3, price: 260 }], draft: true })
assert('加分项 保存订单草稿不生成单据', soC.ok && soC.draft && s3.db.sales.find(x => x.id === soC.id).status === 'draft' && !s3.saleDocs(soC.id).length, soC.msg)
const cf = s3.confirmSale(soC.id)
assert('加分项 确认草稿并生成发货单据', cf.ok && s3.saleDocs(soC.id).length > 0, cf.msg)
const ch = s3.changeSale(soC.id, { promiseDate: '2026-11-05', note: '客户要求延期' })
assert('加分项 订单变更留痕', ch.ok && s3.db.sales.find(x => x.id === soC.id).timeline.some(t => t.action === '订单变更'), ch.msg)

// 13. 趋势图与移动分析按来源方向拆分：采购入库不含客户退货收货
Object.keys(mem).forEach(k => delete mem[k])
setActivePinia(createPinia())
const s4 = useErpStore()
const seedIn = s4.trendData.reduce((a, d) => a + d.in, 0)
const seedCR = s4.trendData.reduce((a, d) => a + d.customerReturn, 0)
assert('拆分口径 种子采购入库=110 且客户退货收货=0', seedIn === 110 && seedCR === 0, `${seedIn}/${seedCR}`)
const soR = s4.createSale({ customerId: 'C001', warehouse: 'BJ', lines: [{ productId: 'KP-C01', qty: 6, price: 760 }] })
const pickR = s4.validatePick(soR.docIds[0])
const outR = s4.validatePack(pickR.id)
const dR = s4.validateDelivery(outR.id)
const cr = s4.customerReturn({ deliveryId: outR.id, lines: [{ productId: 'KP-C01', qty: 3 }], reason: '活动取消' })
assert('拆分口径 客户退货单生成', cr.ok, cr.msg)
const rcv = s4.validateReceipt(cr.id)
assert('拆分口径 客户退货收货验证完成', rcv.ok, rcv.msg)
const tr = s4.trendData.reduce((a, d) => ({ in: a.in + d.in, customerReturn: a.customerReturn + d.customerReturn }), { in: 0, customerReturn: 0 })
assert('拆分口径 采购入库仍=110（不混入客户退货）', tr.in === s4.reportSummary.purchaseQty && tr.in === 110, `${tr.in} vs ${s4.reportSummary.purchaseQty}`)
assert('拆分口径 客户退货收货单独成列=3', tr.customerReturn === 3, String(tr.customerReturn))
const ma = s4.moveAnalysis
const maOf = (n) => ma.find(x => x.opType === n)
assert('拆分口径 移动分析拆为采购收货/客户退货收货', !!maOf('采购收货') && !!maOf('客户退货收货') && !maOf('收货'), ma.map(x => x.opType).join(','))
assert('拆分口径 采购收货=110 / 客户退货收货=3', maOf('采购收货').qty === 110 && maOf('客户退货收货').qty === 3, `${maOf('采购收货')?.qty}/${maOf('客户退货收货')?.qty}`)

// 14. 必须改①：客户退货验货选「退供应商」不得计入采购退货冲减与 PO 回写
Object.keys(mem).forEach(k => delete mem[k])
setActivePinia(createPinia())
const s5 = useErpStore()
const baseReturnAmount = s5.reportSummary.purchaseReturnAmount
const baseReturnQty = s5.reportSummary.returnOutQty
const basePoReturned = s5.db.purchases.find(p => p.id === 'P00021').lines.reduce((a, l) => a + Number(l.returnedQty || 0), 0)
const so5 = s5.createSale({ customerId: 'C001', warehouse: 'BJ', lines: [{ productId: 'KP-C01', qty: 6, price: 760 }] })
const out5 = s5.validatePack(s5.validatePick(so5.docIds[0]).id)
s5.validateDelivery(out5.id)
const cr5 = s5.customerReturn({ deliveryId: out5.id, lines: [{ productId: 'KP-C01', qty: 3 }], reason: '客户退货转退' })
const crQc5 = s5.validateReceipt(cr5.id, '退供应商')
assert('污染① 客户退货验货结论=退供应商', crQc5.ok && s5.db.saleReturns.filter(x => x.id === cr5.id)[0].status === '待退供应商', crQc5.msg)
const custToSup5 = s5.supplierReturn({ transferId: cr5.id, lines: [{ productId: 'KP-C01', qty: 3 }], reason: '客户退货转退供应商' })
assert('污染① 客户退货转退供应商成功', custToSup5.ok, custToSup5.msg)
const custRetDoc5 = s5.db.transfers.find(t => t.id === custToSup5.id)
assert('污染① 退货单业务来源=客户退货且界面=退供应商', custRetDoc5.businessSource === '客户退货' && s5.opLabel(custRetDoc5) === '退供应商')
assert('污染① 采购退货冲减金额不变', s5.reportSummary.purchaseReturnAmount === baseReturnAmount && s5.reportSummary.returnOutQty === baseReturnQty, `${baseReturnAmount}→${s5.reportSummary.purchaseReturnAmount}`)
assert('污染① PO 已退数量不变', s5.db.purchases.find(p => p.id === 'P00021').lines.reduce((a, l) => a + Number(l.returnedQty || 0), 0) === basePoReturned)
assert('污染① 移动分析单独列示客户退货转退供应商', s5.moveAnalysis.some(x => x.opType === '客户退货转退供应商' && x.qty === 3) && s5.moveAnalysis.find(x => x.opType === '采购退货').qty === baseReturnQty)

// 15. 必须改②：上架后质量异常单继承来源批次 PO 与成交价
Object.keys(mem).forEach(k => delete mem[k])
setActivePinia(createPinia())
const s6 = useErpStore()
const po6 = s6.createPurchase({ supplierId: 'S001', warehouse: 'BJ', lines: [{ productId: 'KP-C01', qty: 10, price: 760 }] })
const rc6 = s6.validateReceipt(s6.db.transfers.find(t => t.id === po6.receiptId).id)
const pu6 = s6.validatePutaway(rc6.id)
s6.products.find(p => p.id === 'KP-C01').price = 999 // 改档案价验证仍按 PO 成交价冲减
const stockRow6 = s6.db.stocks.find(s => s.productId === 'KP-C01' && s.sourceDoc === po6.id)
const qa6 = s6.qualityReturnFromStock({ productId: 'KP-C01', fromLocation: stockRow6.locationId, qty: 2, reason: '上架后破损' })
assert('污染② 质量异常单生成', qa6.ok, qa6.msg)
const qaDoc6 = s6.db.transfers.find(t => t.id === qa6.id)
assert('污染② 质量异常单继承 PO 与成交价 760', qaDoc6.poId === po6.id && qaDoc6.lines[0].price === 760 && qaDoc6.businessSource === '采购', JSON.stringify(qaDoc6.lines))
const ret6 = s6.supplierReturn({ transferId: qa6.id, lines: [{ productId: 'KP-C01', qty: 2 }], reason: '质量异常退供应商' })
assert('污染② 质量异常退货成功并按 PO 成交价回写', ret6.ok && s6.db.purchaseReturns.find(x => x.id === ret6.id).price === 760 && s6.db.purchases.find(p => p.id === po6.id).lines[0].returnedQty === 2, ret6.msg)
assert('污染② PO 台账退货冲减=1520', s6.purchaseOrderLedger.find(p => p.id === po6.id).returnAmount === 1520)

// 16. 必须改③⑤：在途采购只算尚未收货；采购建议可用库存按可售货位
Object.keys(mem).forEach(k => delete mem[k])
setActivePinia(createPinia())
const s7 = useErpStore()
const po7 = s7.createPurchase({ supplierId: 'S001', warehouse: 'BJ', lines: [{ productId: 'KP-C01', qty: 10, price: 760 }] })
s7.validateReceipt(po7.receiptId)
s7.supplierReturn({ transferId: po7.receiptId, lines: [{ productId: 'KP-C01', qty: 4 }], reason: '质检不合格' })
assert('污染③ 退货后 PO 未清量=4 但在途采购=0', s7.purchaseOrderLedger.find(p => p.id === po7.id).openQty === 4 && s7.stockSummary.find(r => r.id === 'KP-C01').inTransitPurchase === 0)
const beforeAdd7 = s7.stockSummary.find(r => r.id === 'KP-C01')
const availBefore7 = beforeAdd7.available, qtyBefore7 = beforeAdd7.qty
s7.increase('KP-C01', 'BJ/收货质检区', 5, s7.today(), '临时质检批次')
const sum7 = s7.stockSummary.find(r => r.id === 'KP-C01')
assert('污染⑤ 质检区存货不计入采购建议可用库存', sum7.qty === qtyBefore7 + 5 && sum7.available === availBefore7, `${availBefore7}→${sum7.available}/${sum7.qty}`)

// 17. 必须改④：同一 PO 同产品多行按行回写已收/已退/未清
Object.keys(mem).forEach(k => delete mem[k])
setActivePinia(createPinia())
const s8 = useErpStore()
const po8 = s8.createPurchase({ supplierId: 'S001', warehouse: 'BJ', lines: [
  { productId: 'KP-C01', qty: 3, price: 760 },
  { productId: 'KP-C01', qty: 7, price: 800 }
] })
s8.validateReceipt(po8.receiptId, undefined, undefined, undefined, {
  inputLines: [{ productId: 'KP-C01', receivedQty: 3 }, { productId: 'KP-C01', receivedQty: 7 }]
})
const po8Lines = s8.db.purchases.find(p => p.id === po8.id).lines
assert('污染④ 同产品两行分别回写已收 3 / 7', po8Lines[0].receivedQty === 3 && po8Lines[1].receivedQty === 7, JSON.stringify(po8Lines.map(l => l.receivedQty)))
const ret8 = s8.supplierReturn({ transferId: po8.receiptId, lines: [{ productId: 'KP-C01', qty: 2 }], reason: '首行退货' })
const po8After = s8.db.purchases.find(p => p.id === po8.id).lines
assert('污染④ 退货只回写对应 PO 行并按该行成交价冲减', ret8.ok && po8After[0].returnedQty === 2 && po8After[1].returnedQty === 0 && s8.db.purchaseReturns.find(x => x.id === ret8.id).price === 760, JSON.stringify(po8After.map(l => l.returnedQty)))

// 18. 台账：预计货日 / 逾期天数 / 跟催状态与沟通日志
Object.keys(mem).forEach(k => delete mem[k])
setActivePinia(createPinia())
const s9 = useErpStore()
const d9 = s9.today()
const po9 = s9.createPurchase({ supplierId: 'S001', warehouse: 'BJ', expectedDate: '2026-10-01', lines: [{ productId: 'KP-C01', qty: 5, price: 760 }] })
const led9 = s9.purchaseOrderLedger.find(p => p.id === po9.id)
assert('台账 预计货日/逾期天数/跟催状态初始正确', led9.expectedDate === '2026-10-01' && led9.overdueDays > 0 && led9.arrivalProgress === '逾期' && led9.followStatus === '未跟催' && led9.date === d9, JSON.stringify({ d: led9.expectedDate, o: led9.overdueDays, p: led9.arrivalProgress }))
const f9 = s9.markPurchaseFollowed(po9.id, { status: '已跟催', note: '已电话联系供应商' })
assert('台账 标记已跟催并写入沟通日志', f9.ok && s9.purchaseOrderLedger.find(p => p.id === po9.id).followStatus === '已跟催' && s9.purchaseOrderLedger.find(p => p.id === po9.id).followLogs.length === 1)
const e9 = s9.updatePurchaseExpectedDate(po9.id, '2026-11-05', '供应商确认延期')
const led9b = s9.purchaseOrderLedger.find(p => p.id === po9.id)
assert('台账 修改预计货日后逾期清零且下单日期不变', e9.ok && led9b.expectedDate === '2026-11-05' && led9b.overdueDays === 0 && led9b.date === d9 && led9b.followStatus === '已确认延期' && led9b.followLogs.length === 2)

// 19. 职责分离：销售申请客户退货，库存验收后申请人仍为销售、验收人另记库存
Object.keys(mem).forEach(k => delete mem[k])
setActivePinia(createPinia())
const s10 = useErpStore()
s10.currentRole = 'sale'
const so10 = s10.createSale({ customerId: 'C001', warehouse: 'BJ', lines: [{ productId: 'KP-C01', qty: 6, price: 760 }] })
const pack10 = s10.validatePack(s10.validatePick(so10.docIds[0]).id)
s10.validateDelivery(pack10.id)
const cr10 = s10.customerReturn({ deliveryId: pack10.id, lines: [{ productId: 'KP-C01', qty: 2 }], reason: '客户多订', responsible: '姚瑜巧' })
assert('职责① 客户退货申请人=销售', cr10.ok && s10.db.saleReturns.find(r => r.id === cr10.id).applicant === '姚瑜巧' && s10.db.saleReturns.find(r => r.id === cr10.id).status === '待收货')
s10.currentRole = 'stock'
const qc10 = s10.validateReceipt(cr10.id, '良品上架', '白璇')
const ret10 = s10.db.saleReturns.find(r => r.id === cr10.id)
assert('职责② 库存验收后申请人不变、验收人=库存', qc10.ok && ret10.applicant === '姚瑜巧' && ret10.responsible === '姚瑜巧' && ret10.receiver === '白璇' && ret10.status === '已收货', JSON.stringify({ a: ret10.applicant, r: ret10.responsible, v: ret10.receiver, s: ret10.status }))
assert('职责③ 良品上架后退货单转已上架', s10.validatePutaway(qc10.id).ok && s10.db.saleReturns.find(r => r.id === cr10.id).status === '已上架')

for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'} | ${c.name}${c.detail ? ' | ' + c.detail : ''}`)
console.log(`\n${checks.filter(c => c.ok).length}/${checks.length} PASS`)
process.exit(checks.every(c => c.ok) ? 0 : 1)
