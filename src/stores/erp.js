import { defineStore } from 'pinia'
import { ElMessage } from 'element-plus'
import {
  products as seedProducts, suppliers as seedSuppliers, customers as seedCustomers,
  warehouses as seedWarehouses, locations as seedLocations, storageCategories as seedStorageCategories,
  putawayRules as seedPutawayRules, operationTypes as seedOperationTypes, removalStrategies,
  deliveryRoutes as seedDeliveryRoutes,
  initialStocks, initialPurchases, initialSales, initialTransfers,
  roles, accounts, roleHome
} from '@/mock/seed'

const STORAGE_KEY = 'erp_inventory_db_v9'
const SESSION_KEY = 'erp_current_user'
const APP_NAME = '星河科普 · 科普器材与活动物资 ERP（多仓多步）'
// 固定业务基准日：新建单据不再自动顺延，仅在演示需要时手动推进，避免业务日期随建单乱跳
const BUSINESS_BASE_DATE = '2026-10-23'

// 调拨单状态：草稿 → 等待其他作业 / 正在等待 / 就绪 → 已完成 / 已取消
export const TRANSFER_STATUS = {
  draft: '草稿',
  waiting: '等待其他作业',
  pending: '正在等待',
  ready: '就绪',
  done: '已完成',
  cancel: '已取消'
}

// 采购单状态：已确认 / 部分收货 / 已退货 / 已完成 / 已关闭 / 已取消
export const PURCHASE_STATUS = {
  confirm: '已确认',
  partial: '部分收货',
  returned: '已退货',
  done: '已完成',
  closed: '已关闭',
  cancel: '已取消'
}

function deepClone(o) { return JSON.parse(JSON.stringify(o)) }

// 云端协同轮询间隔（毫秒）：各成员电脑自动拉取最新快照
const CLOUD_PULL_INTERVAL = 5000
let cloudPullTimer = null
let cloudPushTimer = null
let lastCloudError = ''

// 采购行未清量 = 订单量 − 已收 + 已退 − 关闭剩余（兼容历史无 orderedQty/receivedQty 的行）
function purchaseLineOpen(l) {
  const ordered = Number(l.orderedQty ?? l.qty ?? 0)
  const received = Number(l.receivedQty ?? ordered)
  const returned = Number(l.returnedQty || 0)
  const closed = Number(l.closedQty || 0)
  return Math.max(0, ordered - received + returned - closed)
}
function purchaseLinePrice(l, productMap) {
  return Number(l.price ?? productMap[l.productId]?.price ?? 0)
}
// 在途采购只算「已确认、尚未收货」的部分，不含退货后重新变大的未清量
function purchaseLineIncoming(l) {
  const ordered = Number(l.orderedQty ?? l.qty ?? 0)
  const received = Number(l.receivedQty ?? ordered)
  const closed = Number(l.closedQty || 0)
  return Math.max(0, ordered - received - closed)
}
// 同一 PO 同产品多行时按收货单携带的 poLineIndex 精确回写；历史无索引时按产品顺序分配未占用行
function matchPoLine(po, line, used = new Set()) {
  const lines = po?.lines || []
  const idx = Number(line.poLineIndex)
  if (Number.isInteger(idx) && idx >= 0 && idx < lines.length && lines[idx].productId === line.productId && !used.has(idx)) {
    used.add(idx)
    return lines[idx]
  }
  const found = lines.findIndex((x, i) => x.productId === line.productId && !used.has(i))
  if (found >= 0) { used.add(found); return lines[found] }
  return null
}

function defaultDB() {
  return {
    stocks: deepClone(initialStocks),
    purchases: deepClone(initialPurchases),
    sales: deepClone(initialSales),
    transfers: deepClone(initialTransfers),
    moves: [
      { id: 'MV00001', type: 'in', productId: 'KP-C01', qty: 30, locationId: 'BJ/收货质检区', from: '供应商', to: 'BJ/收货质检区', opType: '收货', ref: 'BJ/IN/00001', date: '2026-10-16', note: '两步收货·收到质检区' },
      { id: 'MV00002', type: 'out', productId: 'KP-C01', qty: 2, locationId: 'BJ/收货质检区', from: 'BJ/收货质检区', to: '供应商', opType: '交货单', ref: 'BJ/OUT/00001', date: '2026-10-16', note: '质检不合格退供应商（交货单退货类型）' },
      { id: 'MV00003', type: 'in', productId: 'KP-C01', qty: 28, locationId: 'BJ/库存/A区-光学仪器货架/A-02', from: 'BJ/收货质检区', to: 'BJ/库存/A区-光学仪器货架/A-02', opType: '上架', ref: 'BJ/STOR/00001', date: '2026-10-16', note: '上架到 A-02（18+10）' },
      { id: 'MV00004', type: 'out', productId: 'KP-C01', qty: 20, locationId: 'BJ/库存/A区-光学仪器货架/A-01', from: 'BJ/库存/A区-光学仪器货架/A-01', to: 'BJ/打包区', opType: '拣货', ref: 'BJ/PICK/00001', date: '2026-10-20', note: 'FIFO 从 A-01 拣货' },
      { id: 'MV00005', type: 'out', productId: 'KP-C01', qty: 20, locationId: 'BJ/打包区', from: 'BJ/打包区', to: 'BJ/出货区', opType: '打包', ref: 'BJ/PACK/00001', date: '2026-10-20', note: '装入包裹 PACK0000002' },
      { id: 'MV00006', type: 'out', productId: 'KP-C01', qty: 20, locationId: 'BJ/出货区', from: 'BJ/出货区', to: '客户', opType: '交货单', ref: 'BJ/OUT/00002', date: '2026-10-20', note: '交给客户' }
    ],
    purchaseReturns: [
      { id: 'BJ/OUT/00001', transferId: 'BJ/IN/00001', productId: 'KP-C01', qty: 2, price: 760, amount: 1520, date: '2026-10-16', reason: '质检不合格退供应商' }
    ],
    saleReturns: [],
    businessDate: BUSINESS_BASE_DATE,
    seq: {
      po: 21, so: 36, mv: 6, pr: 0, sr: 0,
      'BJ/IN': 1, 'BJ/STOR': 1, 'BJ/PICK': 1, 'BJ/PACK': 1, 'BJ/OUT': 2,
      'BJ/INT': 0, 'BJ/RPL': 0, 'SH/IN': 1, 'SH/STOR': 0, 'GZ/IN': 1,
      p: 7, s: 2, c: 3, w: 3, l: 20, r: 5
    },
    reservationMode: 'confirm', // confirm 确认时 / manual 手动 / before 计划日期前
    starred: []
  }
}

// 兼容旧版：缺字段时补默认，并把历史「采购退货单」迁移回 P3 手册规定的「交货单」退货类型
function migrateLegacyReturnTypes(list) {
  for (const t of list || []) {
    if (t.opType === '采购退货单' && t.to === '供应商') t.opType = '交货单'
  }
  return list
}

// 兼容旧版：缺字段时补默认
function mergeDB(parsed) {
  const base = defaultDB()
  if (!parsed || typeof parsed !== 'object') return base
  return {
    ...base, ...parsed,
    stocks: Array.isArray(parsed.stocks) ? parsed.stocks : base.stocks,
    purchases: Array.isArray(parsed.purchases) ? parsed.purchases : base.purchases,
    sales: Array.isArray(parsed.sales) ? parsed.sales : base.sales,
    transfers: migrateLegacyReturnTypes(Array.isArray(parsed.transfers) ? parsed.transfers : base.transfers),
    moves: migrateLegacyReturnTypes(Array.isArray(parsed.moves) ? parsed.moves : base.moves),
    purchaseReturns: Array.isArray(parsed.purchaseReturns) ? parsed.purchaseReturns : base.purchaseReturns,
    saleReturns: Array.isArray(parsed.saleReturns) ? parsed.saleReturns : [],
    businessDate: parsed.businessDate || base.businessDate,
    starred: Array.isArray(parsed.starred) ? parsed.starred : [],
    seq: { ...base.seq, ...(parsed.seq || {}) }
  }
}

// 兼容旧快照：补齐新增存储类别与 C/D 区、R04/R05 的存储类别绑定，不覆盖用户已有配置
function normalizeConfig(snap) {
  const sc = Array.isArray(snap.storageCategories) && snap.storageCategories.length
    ? snap.storageCategories : deepClone(seedStorageCategories)
  for (const s of seedStorageCategories) {
    if (!sc.some(x => x.id === s.id)) sc.push(deepClone(s))
  }
  snap.storageCategories = sc
  const locs = Array.isArray(snap.locations) && snap.locations.length ? snap.locations : deepClone(seedLocations)
  for (const l of seedLocations) {
    const cur = locs.find(x => x.id === l.id)
    if (cur && !cur.storageCategory && l.storageCategory) cur.storageCategory = l.storageCategory
  }
  snap.locations = locs
  const rules = Array.isArray(snap.putawayRules) && snap.putawayRules.length ? snap.putawayRules : deepClone(seedPutawayRules)
  for (const rr of seedPutawayRules) {
    const cur = rules.find(x => x.id === rr.id)
    if (cur && !cur.storageCategory && rr.storageCategory) cur.storageCategory = rr.storageCategory
  }
  snap.putawayRules = rules
  return snap
}

function loadSnapshot() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !parsed.db) return null
    const arr = (key, seed) => Array.isArray(parsed[key]) && parsed[key].length ? parsed[key] : deepClone(seed)
    return normalizeConfig({
      app: parsed.app, version: parsed.version,
      products: arr('products', seedProducts),
      suppliers: arr('suppliers', seedSuppliers),
      customers: arr('customers', seedCustomers),
      warehouses: arr('warehouses', seedWarehouses),
      locations: arr('locations', seedLocations),
      storageCategories: arr('storageCategories', seedStorageCategories),
      putawayRules: arr('putawayRules', seedPutawayRules),
      db: mergeDB(parsed.db)
    })
  } catch (e) { return null }
}

function loadSessionAccount() {
  try {
    const u = localStorage.getItem(SESSION_KEY)
    return accounts.find(a => a.username === u) || null
  } catch (e) { return null }
}

export const useErpStore = defineStore('erp', {
  state: () => {
    const snap = loadSnapshot()
    const acc = loadSessionAccount()
    return {
      products: snap ? snap.products : deepClone(seedProducts),
      suppliers: snap ? snap.suppliers : deepClone(seedSuppliers),
      customers: snap ? snap.customers : deepClone(seedCustomers),
      warehouses: snap ? snap.warehouses : deepClone(seedWarehouses),
      locations: snap ? snap.locations : deepClone(seedLocations),
      storageCategories: snap ? snap.storageCategories : deepClone(seedStorageCategories),
      putawayRules: snap ? snap.putawayRules : deepClone(seedPutawayRules),
      operationTypes: deepClone(seedOperationTypes),
      removalStrategies: deepClone(removalStrategies),
      deliveryRoutes: deepClone(seedDeliveryRoutes),
      roles, accounts, roleHome,
      currentUser: acc ? acc.username : null,
      currentRole: acc ? acc.role : 'stock',
      db: snap ? snap.db : defaultDB(),
      logs: [],
      // 云端协同状态：local=仅本地演示；cloud=云端已同步；syncing=同步中；error=云端异常
      cloudSession: null,
      cloudRev: 0,
      syncStatus: 'local',
      syncMessage: '',
      cloudSyncing: false
    }
  },

  getters: {
    productMap: (s) => Object.fromEntries(s.products.map(p => [p.id, p])),
    supplierMap: (s) => Object.fromEntries(s.suppliers.map(p => [p.id, p])),
    customerMap: (s) => Object.fromEntries(s.customers.map(p => [p.id, p])),
    warehouseMap: (s) => Object.fromEntries(s.warehouses.map(p => [p.code, p])),
    locationMap: (s) => Object.fromEntries(s.locations.map(p => [p.id, p])),
    ruleMap: (s) => Object.fromEntries(s.putawayRules.map(p => [p.id, p])),

    currentAccount() {
      return this.accounts.find(a => a.username === this.currentUser) || null
    },
    currentPerson() {
      return this.roles.find(r => r.key === this.currentRole)?.person || ''
    },
    currentOperator() {
      return this.currentAccount?.name || this.currentPerson || this.currentRole || '系统'
    },

    // 客户退货单列表（按销售单行成交价红冲金额）
    saleReturnList() {
      return this.db.saleReturns.map(r => ({
        ...r,
        productName: this.productMap[r.productId]?.name || r.productId,
        deliveryId: r.deliveryId,
        amount: Number(r.qty || 0) * Number(r.price ?? this.productMap[r.productId]?.price ?? 0)
      }))
    },
    saleReturnStats() {
      const list = this.saleReturnList
      return {
        count: list.length,
        qty: list.reduce((s, r) => s + Number(r.qty || 0), 0),
        amount: list.reduce((s, r) => s + r.amount, 0),
        byStatus: list.reduce((m, r) => { m[r.status || '待收货'] = (m[r.status || '待收货'] || 0) + 1; return m }, {})
      }
    },

    // 内部库位：计入公司库存
    internalLocations() {
      return this.locations.filter(l => ['内部', '收货质检', '打包', '出货'].includes(l.type))
    },
    internalLocationIds() {
      return this.internalLocations.map(l => l.id)
    },
    // 可售库位：只有真正存货的货位（不含收货质检/打包/出货区）
    sellableLocations() {
      return this.locations.filter(l => l.type === '内部')
    },
    sellableLocationIds() {
      return this.sellableLocations.map(l => l.id)
    },

    // 产品库存汇总（按仓库筛选时用 warehouseQty）
    stockSummary() {
      const incomingByProduct = {}
      for (const po of this.db.purchases.filter(x => x.status !== 'cancel')) {
        for (const l of po.lines || []) {
          incomingByProduct[l.productId] = (incomingByProduct[l.productId] || 0) + purchaseLineIncoming(l)
        }
      }
      return this.products.map(p => {
        const rows = this.db.stocks.filter(s => s.productId === p.id && this.internalLocationIds.includes(s.locationId))
        const sellableRows = rows.filter(s => this.sellableLocationIds.includes(s.locationId))
        const qty = rows.reduce((sum, r) => sum + r.qty, 0)
        const reserved = rows.reduce((sum, r) => sum + (r.reserved || 0), 0)
        // 可用库存与销售统一按「可售货位」口径：不含收货质检区、打包区、出货区
        const available = Math.max(0, sellableRows.reduce((sum, r) => sum + r.qty, 0) - reserved)
        const inTransitPurchase = incomingByProduct[p.id] || 0
        const suggestQty = Math.max(0, Number(p.safety || 0) - available - inTransitPurchase)
        const byWarehouse = {}
        for (const w of this.warehouses) {
          const wlocs = this.locations.filter(l => l.warehouse === w.code).map(l => l.id)
          byWarehouse[w.code] = rows.filter(r => wlocs.includes(r.locationId)).reduce((s, r) => s + r.qty, 0)
        }
        return {
          ...p, qty, reserved, available, inTransitPurchase, suggestQty, byWarehouse,
          amount: qty * p.price,
          locations: rows.filter(r => r.qty > 0).map(r => ({
            locationId: r.locationId,
            locationName: this.locationMap[r.locationId]?.name || r.locationId,
            qty: r.qty, reserved: r.reserved || 0, batch: r.batch || '', sourceDoc: r.sourceDoc || ''
          })),
          warning: suggestQty > 0
        }
      })
    },

    // 库存预警 → 采购建议：建议采购量 = 安全库存 − 可用库存 − 在途采购
    purchaseSuggestions() {
      return this.stockSummary.filter(r => r.suggestQty > 0)
        .map(r => ({ productId: r.id, name: r.name, unit: r.unit, safety: r.safety, available: r.available, inTransitPurchase: r.inTransitPurchase, suggestQty: r.suggestQty, price: r.price }))
    },

    // 采购订单台账（订单量 / 已收 / 已退 / 未清 / 毛额 / 退货额 / 净额）
    purchaseOrderLedger() {
      return this.db.purchases.map(p => {
        const lines = (p.lines || []).map(l => {
          const ordered = Number(l.orderedQty ?? l.qty)
          const received = Number(l.receivedQty ?? ordered)
          const returned = Number(l.returnedQty || 0)
          const closed = Number(l.closedQty || 0)
          return { ...l, orderedQty: ordered, receivedQty: received, returnedQty: returned, closedQty: closed, openQty: Math.max(0, ordered - received + returned - closed) }
        })
        const sum = (key) => lines.reduce((s, l) => s + l[key], 0)
        const grossAmount = lines.reduce((s, l) => s + l.receivedQty * purchaseLinePrice(l, this.productMap), 0)
        const returnAmount = lines.reduce((s, l) => s + l.returnedQty * purchaseLinePrice(l, this.productMap), 0)
        const openQty = sum('openQty')
        const receivedQty = sum('receivedQty')
        const expectedDate = p.expectedDate || p.date
        const today = this.today()
        const overdueDays = openQty > 0 && expectedDate && expectedDate < today
          ? Math.round((Date.parse(today + 'T00:00:00') - Date.parse(expectedDate + 'T00:00:00')) / 86400000)
          : 0
        const arrivalProgress = openQty <= 0 ? '已到齐' : overdueDays > 0 ? '逾期' : receivedQty > 0 ? '部分到货' : '未到货'
        return {
          ...p, lines, statusLabel: PURCHASE_STATUS[p.status] || p.status,
          expectedDate, overdueDays, arrivalProgress,
          followStatus: p.followStatus || '未跟催', lastFollowDate: p.lastFollowDate || '',
          followLogs: p.followLogs || [],
          orderQty: sum('orderedQty'), receivedQty,
          returnedQty: sum('returnedQty'), openQty,
          grossAmount, returnAmount, netAmount: grossAmount - returnAmount
        }
      })
    },

    // 在途库存（仓库间中转）
    inTransit() {
      return this.db.stocks.filter(s => s.locationId === '仓库间中转' && s.qty > 0)
        .map(s => ({ ...s, productName: this.productMap[s.productId]?.name || s.productId }))
    },

    totalSkuQty() { return this.stockSummary.reduce((s, r) => s + r.qty, 0) },
    totalStockAmount() { return this.stockSummary.reduce((s, r) => s + r.amount, 0) },
    totalReservedQty() { return this.stockSummary.reduce((s, r) => s + r.reserved, 0) },
    warningCount() { return this.stockSummary.filter(r => r.warning).length },

    pendingPurchase() { return this.db.purchases.filter(p => !['done', 'closed', 'cancel'].includes(p.status)) },
    pendingSale() { return this.db.sales.filter(s => !['done', 'delivered', 'partial', 'cancel'].includes(s.status)) },

    // 按作业类型等待处理的调拨单（P3 概述看板；采购退货按界面文案单独显示）
    transferByOpType() {
      const map = {}
      for (const t of this.db.transfers) {
        if (t.status === 'done' || t.status === 'cancel') continue
        const opType = this.opLabel(t)
        if (!map[opType]) map[opType] = { opType, total: 0, ready: 0, pending: 0, waiting: 0, starred: 0 }
        map[opType].total++
        if (t.status === 'ready') map[opType].ready++
        if (t.status === 'pending') map[opType].pending++
        if (t.status === 'waiting') map[opType].waiting++
        if (this.db.starred.includes(t.id)) map[opType].starred++
      }
      return Object.values(map)
    },
    pendingTransfers() { return this.db.transfers.filter(t => !['done', 'cancel'].includes(t.status)) },
    transfersOf(idPrefix) { return this.db.transfers.filter(t => t.id.startsWith(idPrefix)) },

    // 业务关联：采购来源 / 销售去向 / 退货 / 调拨 / 当前库存
    linkage() {
      return this.products.map(p => {
        const poList = this.db.purchases.filter(x => x.status !== 'cancel' && x.lines?.some(l => l.productId === p.id && Number(l.receivedQty ?? l.qty) > 0))
        const soList = this.db.sales.filter(x => x.lines?.some(l => l.productId === p.id) && ['done', 'delivered', 'partial'].includes(x.status))
        const sumLines = (arr) => arr.reduce((s, x) => s + (x.lines || []).filter(l => l.productId === p.id).reduce((a, l) => a + Number(l.receivedQty ?? l.qty), 0), 0)
        const prList = this.db.purchaseReturns.filter(x => x.productId === p.id && x.businessSource !== '客户退货')
        const srList = this.db.saleReturns.filter(x => x.productId === p.id)
        const inQty = sumLines(poList)
        const outQty = sumLines(soList)
        const transferIn = this.db.transfers.filter(t => t.status === 'done' && this.internalLocationIds.includes(t.to))
          .reduce((s, t) => s + (t.lines || []).filter(l => l.productId === p.id).reduce((a, l) => a + l.qty, 0), 0)
        const returnOut = prList.reduce((s, x) => s + x.qty, 0)
        const returnIn = srList.reduce((s, x) => s + x.qty, 0)
        return {
          id: p.id, name: p.name, image: p.image,
          purchaseCount: poList.length, saleCount: soList.length,
          inQty, outQty, transferIn, returnOut, returnIn,
          currentQty: this.qtyOf(p.id),
          purchaseIds: poList.map(x => x.id), saleIds: soList.map(x => x.id),
          returnIds: [...prList.map(x => x.id), ...srList.map(x => x.id)]
        }
      })
    },

    // 进销存汇总
    reportSummary() {
      // 金额按单据行成交价（price）汇总，不受产品档案当前价变动影响
      const amtOfLines = (arr, key) => arr.reduce((s, x) => s + (x[key] || []).reduce((a, l) => a + Number(l.qty || 0) * Number(l.price ?? this.productMap[l.productId]?.price ?? 0), 0), 0)
      const validPO = this.db.purchases.filter(p => p.status !== 'cancel')
      const donePO = validPO.filter(p => ['done', 'returned', 'closed'].includes(p.status))
      const doneSO = this.db.sales.filter(s => ['done', 'delivered', 'partial', 'returned', 'partial_return'].includes(s.status))
      const validSO = this.db.sales.filter(s => !['cancel', 'draft'].includes(s.status))
      const doneT = this.db.transfers.filter(t => t.status === 'done')
      // 采购按实收行汇总毛入库金额，退货按 PO 行成交价冲减
      const purchaseQty = validPO.reduce((s, p) => s + (p.lines || []).reduce((a, l) => a + Number(l.receivedQty ?? l.qty), 0), 0)
      const purchaseAmount = validPO.reduce((s, p) => s + (p.lines || []).reduce((a, l) => a + Number(l.receivedQty ?? l.qty) * purchaseLinePrice(l, this.productMap), 0), 0)
      const validPurchaseReturns = this.db.purchaseReturns.filter(x => x.businessSource !== '客户退货')
      const purchaseReturnAmount = validPurchaseReturns.reduce((s, x) => s + Number(x.amount ?? x.qty * (this.productMap[x.productId]?.price ?? 0)), 0)
      // 销售金额/数量按实际已交付数量（支持部分发货与欠货回补），退货另行红冲
      const saleAmount = doneSO.reduce((sum, s) => sum + (this.saleOrderStats(s.id)?.deliveredAmount || 0), 0)
      const saleQty = doneSO.reduce((sum, s) => sum + (this.saleOrderStats(s.id)?.deliveredQty || 0), 0)
      return {
        purchaseCount: validPO.filter(p => (p.lines || []).some(l => Number(l.receivedQty ?? l.qty) > 0)).length,
        purchaseQty, purchaseAmount, purchaseReturnAmount, purchaseNetAmount: purchaseAmount - purchaseReturnAmount,
        saleCount: doneSO.length, saleQty, saleAmount,
        transferCount: doneT.length,
        returnOutQty: validPurchaseReturns.reduce((s, x) => s + x.qty, 0),
        returnInQty: this.db.saleReturns.reduce((s, x) => s + x.qty, 0),
        saleReturnAmount: this.saleReturnStats.amount,
        saleNetAmount: saleAmount - this.saleReturnStats.amount,
        stockQty: this.totalSkuQty, stockAmount: this.totalStockAmount,
        reservedQty: this.totalReservedQty, inTransitQty: this.inTransit.reduce((s, x) => s + x.qty, 0),
        warningCount: this.warningCount,
        overdueCount: this.db.sales.filter(s => !['done', 'delivered', 'cancel'].includes(s.status) && (s.promiseDate || s.date) < this.today()).length,
        purchaseDoneRate: this.db.purchases.length ? Math.round(donePO.length / this.db.purchases.length * 100) : 0,
        saleDoneRate: validSO.length ? Math.round(doneSO.length / validSO.length * 100) : 0,
        saleReturnRate: saleAmount ? Math.round(this.saleReturnStats.amount / saleAmount * 1000) / 10 : 0
      }
    },

    // 销售分析：默认全量；按日期范围与订单状态筛选的方法在 actions 中
    salesAnalysis() { return this.salesAnalysisFiltered({}) },

    // 出入库趋势：按已完成单据的业务日期 + 来源方向聚合
    // 采购入库 = 仅「供应商 → 收货」；客户退货收货 = 仅「客户 → 收货」单独成柱；不含仓库间中转
    // 客户交货 = 交货单 → 客户；采购退货 = 交货单 → 供应商
    trendData() {
      const map = {}
      for (const t of this.db.transfers.filter(x => x.status === 'done')) {
        const d = t.date || '未标注'
        if (!map[d]) map[d] = { date: d, in: 0, customerReturn: 0, delivery: 0, purchaseReturn: 0 }
        const qty = (t.lines || []).reduce((s, l) => s + Number(l.receivedQty ?? l.qty), 0)
        if (t.opType === '收货' && t.from === '供应商') map[d].in += qty
        else if (t.opType === '收货' && t.from === '客户') map[d].customerReturn += qty
        else if (t.opType === '交货单' && t.to === '客户') map[d].delivery += qty
        else if ((t.opType === '交货单' || t.opType === '采购退货单') && t.to === '供应商' && t.businessSource !== '客户退货') map[d].purchaseReturn += qty
      }
      return Object.values(map).sort((a, b) => a.date.localeCompare(b.date)).slice(-8)
    },

    // 库存资金按类别构成
    categoryAmount() {
      const map = {}
      for (const r of this.stockSummary) map[r.category] = (map[r.category] || 0) + r.amount
      return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
    },

    // 库存资金按仓库构成
    warehouseAmount() {
      return this.warehouses.map(w => ({
        name: w.name,
        value: this.stockSummary.reduce((s, r) => s + (r.byWarehouse[w.code] || 0) * r.price, 0)
      }))
    },

    // 移动分析（按业务方向拆行：收货 → 采购收货 / 客户退货收货；交货单 → 客户交货 / 采购退货）
    moveAnalysis() {
      const map = {}
      for (const t of this.db.transfers.filter(t => t.status === 'done')) {
        let opType
        if (t.opType === '收货') {
          if (t.from === '客户') opType = '客户退货收货'
          else if (t.from === '仓库间中转') opType = '中转收货'
          else opType = '采购收货'
        } else if (t.opType === '交货单') {
          opType = t.to === '供应商'
            ? (t.businessSource === '客户退货' ? '客户退货转退供应商' : '采购退货')
            : '客户交货'
        } else {
          opType = t.opType === '采购退货单' ? '采购退货' : t.opType
        }
        if (!map[opType]) map[opType] = { opType, qty: 0, count: 0 }
        map[opType].qty += (t.lines || []).reduce((s, l) => s + Number(l.receivedQty ?? l.qty), 0)
        map[opType].count++
      }
      return Object.values(map).sort((a, b) => b.qty - a.qty)
    }
  },

  actions: {
    // 销售分析：默认全量；支持日期范围与订单状态筛选（ReportView）
    salesAnalysis() { return this.salesAnalysisFiltered({}) },

    salesAnalysisFiltered({ from = '', to = '', status = '' } = {}) {
      const allSO = this.db.sales.filter(s => !['cancel', 'draft'].includes(s.status))
      const inRange = (s) => (!from || (s.date || '') >= from) && (!to || (s.date || '') <= to)
      const matchStatus = (s) => !status || this.saleStatus(s.id) === status
      const validSO = allSO.filter(s => inRange(s) && matchStatus(s))
      const doneSO = validSO.filter(s => ['done', 'delivered', 'partial', 'returned', 'partial_return'].includes(s.status))
      const linePrice = (l, p) => Number(l.price ?? this.productMap[p]?.price ?? 0)
      const month = this.today().slice(0, 7)
      const byCustomer = {}, byProduct = {}, byWarehouse = {}
      const statsMap = {}
      for (const s of validSO) {
        const st = this.saleOrderStats(s.id) || { delivered: {}, deliveredQty: 0, deliveredAmount: 0, returned: {}, returnedQty: 0, returnedAmount: 0 }
        statsMap[s.id] = st
        const c = byCustomer[s.customerId] || (byCustomer[s.customerId] = { customerId: s.customerId, name: this.customerMap[s.customerId]?.name || s.customerId, orderCount: 0, qty: 0, amount: 0, returnedQty: 0, returnedAmount: 0 })
        c.orderCount++
        for (const [pid, qty] of Object.entries(st.delivered)) {
          const amt = qty * linePrice({ price: s.lines?.find(l => l.productId === pid)?.price }, pid)
          c.qty += qty; c.amount += amt
          const p = byProduct[pid] || (byProduct[pid] = { productId: pid, name: this.productMap[pid]?.name || pid, qty: 0, amount: 0, returnedQty: 0 })
          p.qty += qty; p.amount += amt
        }
        const w = byWarehouse[s.warehouse] || (byWarehouse[s.warehouse] = { warehouse: s.warehouse, name: this.warehouseMap[s.warehouse]?.name || s.warehouse, orderCount: 0, qty: 0, amount: 0 })
        w.orderCount++
        w.qty += st.deliveredQty; w.amount += st.deliveredAmount
      }
      const activeReturns = this.db.saleReturns.filter(r =>
        validSO.some(s => s.id === r.saleId) && this.db.transfers.find(t => t.id === r.id)?.status !== 'cancel')
      for (const r of activeReturns) {
        const amt = Number(r.qty || 0) * Number(r.price ?? this.productMap[r.productId]?.price ?? 0)
        const c = byCustomer[allSO.find(s => s.id === r.saleId)?.customerId]
        if (c) { c.returnedQty += Number(r.qty || 0); c.returnedAmount += amt; c.netAmount = c.amount - c.returnedAmount }
        const p = byProduct[r.productId]
        if (p) p.returnedQty += Number(r.qty || 0)
      }
      for (const c of Object.values(byCustomer)) if (c.netAmount === undefined) c.netAmount = c.amount
      const custList = Object.values(byCustomer).map(c => ({ ...c, returnRate: c.amount ? Math.round(c.returnedAmount / c.amount * 1000) / 10 : 0 }))
      const prodList = Object.values(byProduct)
      const overdueOrders = validSO.filter(s => !['done', 'delivered', 'returned', 'partial_return'].includes(s.status) && (s.promiseDate || s.date) < this.today())
      const delivAmount = doneSO.reduce((a, s) => a + (statsMap[s.id]?.deliveredAmount || 0), 0)
      const returnAmount = activeReturns.reduce((a, r) => a + Number(r.qty || 0) * Number(r.price ?? this.productMap[r.productId]?.price ?? 0), 0)
      // 按订单日期汇总销售趋势（最近 8 个月）
      const trendMap = {}
      for (const s of validSO) {
        const m = (s.date || '').slice(0, 7)
        if (!m) continue
        const st = statsMap[s.id] || this.saleOrderStats(s.id)
        if (!trendMap[m]) trendMap[m] = { month: m, amount: 0, returnAmount: 0, qty: 0 }
        trendMap[m].amount += st?.deliveredAmount || 0
        trendMap[m].qty += st?.deliveredQty || 0
      }
      for (const r of activeReturns) {
        const m = (r.date || '').slice(0, 7)
        if (!trendMap[m]) trendMap[m] = { month: m, amount: 0, returnAmount: 0, qty: 0 }
        trendMap[m].returnAmount += Number(r.qty || 0) * Number(r.price ?? this.productMap[r.productId]?.price ?? 0)
      }
      return {
        byCustomer: custList,
        byProduct: prodList,
        byWarehouse: Object.values(byWarehouse),
        topCustomers: [...custList].sort((a, b) => b.amount - a.amount).slice(0, 5),
        topProducts: [...prodList].sort((a, b) => b.amount - a.amount).slice(0, 5),
        monthlyTrend: Object.values(trendMap).sort((a, b) => a.month.localeCompare(b.month)).slice(-8),
        overdueOrders,
        completionRate: validSO.length ? Math.round(doneSO.length / validSO.length * 100) : 0,
        returnRate: delivAmount ? Math.round(returnAmount / delivAmount * 1000) / 10 : 0,
        monthlySales: doneSO.filter(s => s.date?.startsWith(month)).reduce((a, s) => a + (statsMap[s.id]?.deliveredAmount || 0), 0),
        monthlyReturnQty: activeReturns.filter(r => r.date?.startsWith(month)).reduce((a, r) => a + Number(r.qty || 0), 0)
      }
    },

    // 带参数的库存查询（Pinia 中带参方法放 actions，getter 无法接收外部参数）
    qtyOf(productId) {
      const ids = this.internalLocationIds
      return this.db.stocks.filter(s => s.productId === productId && ids.includes(s.locationId))
        .reduce((sum, r) => sum + r.qty, 0)
    },
    qtyAt(productId, locationId) {
      const row = this.db.stocks.find(s => s.productId === productId && s.locationId === locationId)
      return row ? row.qty : 0
    },
    reservedOf(productId, warehouse) {
      return this.db.stocks.filter(s => s.productId === productId && s.locationId !== '供应商' && s.locationId !== '客户'
        && (!warehouse || this.locationMap[s.locationId]?.warehouse === warehouse))
        .reduce((sum, r) => sum + (r.reserved || 0), 0)
    },
    availableOf(productId, warehouse) {
      // 可售库存只算真正货位（不含收货质检/打包/出货区），可按仓库过滤，减去预留
      const ids = this.sellableLocationIds.filter(id => !warehouse || this.locationMap[id]?.warehouse === warehouse)
      const sellable = this.db.stocks.filter(s => s.productId === productId && ids.includes(s.locationId))
        .reduce((sum, r) => sum + r.qty, 0)
      return Math.max(0, sellable - this.reservedOf(productId, warehouse))
    },

    // 按位置统计库存（P3 报表 9.3）
    stockByLocation(warehouseFilter) {
      const rows = this.db.stocks.filter(s => s.qty > 0 && this.internalLocationIds.includes(s.locationId))
      return rows
        .filter(r => !warehouseFilter || this.locationMap[r.locationId]?.warehouse === warehouseFilter)
        .map(r => ({
          ...r,
          locationName: this.locationMap[r.locationId]?.name || r.locationId,
          type: this.locationMap[r.locationId]?.type || '',
          productName: this.productMap[r.productId]?.name || r.productId,
          amount: r.qty * (this.productMap[r.productId]?.price || 0)
        }))
        .sort((a, b) => a.locationId.localeCompare(b.locationId))
    },

    snapshotPayload() {
      return {
        app: APP_NAME, version: 3,
        products: this.products, suppliers: this.suppliers, customers: this.customers,
        warehouses: this.warehouses, locations: this.locations,
        storageCategories: this.storageCategories, putawayRules: this.putawayRules,
        db: this.db
      }
    },

    applySnapshot(snap) {
      if (!snap || !snap.db) return
      const cfg = normalizeConfig({
        products: deepClone(snap.products), suppliers: deepClone(snap.suppliers),
        customers: deepClone(snap.customers), warehouses: deepClone(snap.warehouses),
        locations: deepClone(snap.locations), storageCategories: deepClone(snap.storageCategories),
        putawayRules: deepClone(snap.putawayRules)
      })
      const arr = (key, seed) => Array.isArray(cfg[key]) && cfg[key].length ? cfg[key] : deepClone(seed)
      this.products = arr('products', seedProducts)
      this.suppliers = arr('suppliers', seedSuppliers)
      this.customers = arr('customers', seedCustomers)
      this.warehouses = arr('warehouses', seedWarehouses)
      this.locations = arr('locations', seedLocations)
      this.storageCategories = arr('storageCategories', seedStorageCategories)
      this.putawayRules = arr('putawayRules', seedPutawayRules)
      this.db = mergeDB(snap.db)
    },

    persist() {
      const payload = this.snapshotPayload()
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
      this.queueCloudPush()
    },

    // ===== 云端多人同步（WorkBuddy 账号登录后自动启用）=====
    queueCloudPush() {
      if (typeof window === 'undefined' || !this.cloudSession) return
      if (cloudPushTimer) clearTimeout(cloudPushTimer)
      cloudPushTimer = setTimeout(() => {
        cloudPushTimer = null
        this.pushToCloud()
      }, 350)
    },

    async pushToCloud() {
      if (!this.cloudSession || this.cloudSyncing) return
      this.cloudSyncing = true
      this.syncStatus = 'syncing'
      try {
        const api = await import('@/utils/cloudSync')
        const row = await api.writeCloudState({
          snapshot: this.snapshotPayload(),
          rev: this.cloudRev,
          updatedBy: this.currentOperator
        })
        if (!row) {
          // 并发冲突：不覆盖他人数据，直接拉取最新版本并提示重新操作
          this.cloudSyncing = false
          await this.pullFromCloud(true)
          this.syncStatus = 'error'
          this.syncMessage = '其他成员刚更新了云端数据，已自动拉取最新版本，请重新执行本次操作'
          if (typeof window !== 'undefined') ElMessage.warning(this.syncMessage)
          return
        }
        this.cloudRev = Number(row.rev || 0)
        this.syncStatus = 'cloud'
        this.syncMessage = ''
        lastCloudError = ''
      } catch (e) {
        this.syncStatus = 'error'
        this.syncMessage = `云端同步失败：${e?.message || '请检查网络后点击重试'}`
        if (this.syncMessage !== lastCloudError && typeof window !== 'undefined') {
          lastCloudError = this.syncMessage
          ElMessage.error(this.syncMessage)
        }
      } finally {
        this.cloudSyncing = false
      }
    },

    async pullFromCloud(silent = false) {
      if (!this.cloudSession || this.cloudSyncing) return
      try {
        const api = await import('@/utils/cloudSync')
        const row = await api.readCloudState()
        if (!row) {
          // 云端首次为空：把本机当前数据作为初始快照上传
          await this.pushToCloud()
          return
        }
        const remoteRev = Number(row.rev || 0)
        if (remoteRev > this.cloudRev) {
          this.applySnapshot(row.snapshot)
          this.cloudRev = remoteRev
          localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshotPayload()))
          this.syncStatus = 'cloud'
          this.syncMessage = ''
          lastCloudError = ''
          this.addLog('info', `已同步云端最新数据（版本 ${remoteRev}）`)
          if (!silent && typeof window !== 'undefined') ElMessage.info('已同步其他成员的最新数据')
        } else {
          this.syncStatus = 'cloud'
          this.syncMessage = ''
          lastCloudError = ''
        }
      } catch (e) {
        this.syncStatus = 'error'
        this.syncMessage = `云端连接失败：${e?.message || '请检查网络后点击重试'}`
        if (this.syncMessage !== lastCloudError && typeof window !== 'undefined') {
          lastCloudError = this.syncMessage
          ElMessage.error(this.syncMessage)
        }
      }
    },

    async initCloudSync() {
      if (typeof window === 'undefined') return
      try {
        const api = await import('@/utils/cloudSync')
        const session = await api.getCloudSession()
        this.cloudSession = session
        if (!session) { this.syncStatus = 'local'; return }
        await this.pullFromCloud(true)
        if (cloudPullTimer) clearInterval(cloudPullTimer)
        cloudPullTimer = setInterval(() => this.pullFromCloud(false), CLOUD_PULL_INTERVAL)
        window.addEventListener('focus', () => this.pullFromCloud(false))
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') this.pullFromCloud(false)
        })
      } catch (e) {
        this.syncStatus = 'error'
        this.syncMessage = `云端初始化失败：${e?.message || ''}`
      }
    },

    async cloudSignIn() {
      const api = await import('@/utils/cloudSync')
      await api.signInWithWorkBuddy()
    },

    async cloudSignOut() {
      if (cloudPullTimer) { clearInterval(cloudPullTimer); cloudPullTimer = null }
      if (cloudPushTimer) { clearTimeout(cloudPushTimer); cloudPushTimer = null }
      if (this.cloudSession) {
        const api = await import('@/utils/cloudSync')
        await api.signOutCloud()
      }
      this.cloudSession = null
      this.cloudRev = 0
      this.syncStatus = 'local'
      this.syncMessage = ''
    },

    async manualSync() {
      if (!this.cloudSession) return
      await this.pullFromCloud(true)
      if (this.syncStatus === 'cloud') await this.pushToCloud()
    },

    addLog(level, text) {
      const now = new Date()
      this.logs.unshift({
        time: now.toLocaleTimeString('zh-CN', { hour12: false }),
        date: now.toISOString().slice(0, 10), level, text,
        by: this.currentOperator
      })
      if (this.logs.length > 100) this.logs.length = 100
    },

    // 销售订单时间线（持久化在 db.sales[].timeline）
    addTimeline(saleId, action, detail) {
      const so = this.db.sales.find(s => s.id === saleId)
      if (!so) return
      if (!Array.isArray(so.timeline)) so.timeline = []
      so.timeline.push({ at: new Date().toISOString(), by: this.currentOperator, action, detail: detail || '' })
    },

    // 某交货单各产品的已交付 / 已退 / 剩余可退
    returnableOf(deliveryId) {
      const d = this.db.transfers.find(x => x.id === deliveryId)
      if (!d || d.opType !== '交货单' || d.status !== 'done') return []
      const returned = {}
      for (const r of this.db.saleReturns.filter(x => x.deliveryId === deliveryId)) {
        const doc = this.db.transfers.find(t => t.id === r.id)
        if (doc?.status === 'cancel') continue
        returned[r.productId] = (returned[r.productId] || 0) + Number(r.qty || 0)
      }
      return (d.lines || []).map(l => ({
        productId: l.productId,
        delivered: Number(l.qty || 0),
        returned: returned[l.productId] || 0,
        remaining: Math.max(0, Number(l.qty || 0) - (returned[l.productId] || 0))
      }))
    },

    setRole(key) {
      this.currentRole = key
      const r = this.roles.find(x => x.key === key)
      this.addLog('info', `切换角色：${r ? r.name : key}`)
    },

    login(username, password) {
      const acc = this.accounts.find(a => a.username === username && a.password === password)
      if (!acc) return { ok: false, msg: '账号或密码错误，请使用下方演示账号' }
      this.currentUser = acc.username
      this.currentRole = acc.role
      localStorage.setItem(SESSION_KEY, acc.username)
      this.addLog('success', `账号 ${acc.username} 登录成功`)
      return { ok: true, msg: `欢迎，账号 ${acc.username}`, home: this.roleHome[acc.role] }
    },
    logout() {
      const name = this.currentAccount?.name
      this.currentUser = null
      localStorage.removeItem(SESSION_KEY)
      this.addLog('info', `${name || '用户'} 退出登录`)
    },
    switchAccount(roleKey) {
      const acc = this.accounts.find(a => a.role === roleKey)
      if (!acc) return { ok: false, msg: '未找到对应演示账号' }
      this.currentUser = acc.username
      this.currentRole = acc.role
      localStorage.setItem(SESSION_KEY, acc.username)
      this.addLog('info', `切换演示账号：${acc.name}`)
      return { ok: true, home: this.roleHome[roleKey] }
    },

    nextId(prefix) {
      this.db.seq[prefix] = (this.db.seq[prefix] || 0) + 1
      return `${prefix.toUpperCase()}${String(this.db.seq[prefix]).padStart(5, '0')}`
    },
    nextDoc(warehouse, prefix) {
      const key = `${warehouse}/${prefix}`
      this.db.seq[key] = (this.db.seq[key] || 0) + 1
      return `${key}/${String(this.db.seq[key]).padStart(5, '0')}`
    },
    nextMasterId(prefix, width = 5) {
      this.db.seq[prefix] = (this.db.seq[prefix] || 0) + 1
      return `${prefix.toUpperCase()}${String(this.db.seq[prefix]).padStart(width, '0')}`
    },
    // 业务日期：固定基准日，新建单据不再自动顺延；仅在手动推进时 +1 天
    today() { return this.db?.businessDate || BUSINESS_BASE_DATE },
    // 界面作业文案：底层保持 P3 手册的「交货单」类型，靠 to==='供应商' 区分采购退货
    opLabel(t) {
      if (!t) return ''
      if (t.to === '供应商' && (t.opType === '交货单' || t.opType === '采购退货单')) {
        return t.businessSource === '客户退货' ? '退供应商' : '采购退货'
      }
      return t.opType
    },
    advanceBusinessDate() {
      const cur = this.today()
      const d = new Date(`${cur}T00:00:00Z`)
      d.setUTCDate(d.getUTCDate() + 1)
      this.db.businessDate = d.toISOString().slice(0, 10)
      return this.db.businessDate
    },

    // ===== 库存原语 =====
    // sourceDoc 用于按来源收货单/质量异常单追踪质检区批次，防止退错同物料其他来源的货
    increase(productId, locationId, qty, batch, sourceDoc) {
      let row = this.db.stocks.find(s => s.productId === productId && s.locationId === locationId
        && (s.batch || '') === (batch || '') && (s.sourceDoc || '') === (sourceDoc || ''))
      if (!row) {
        row = { productId, locationId, qty: 0, reserved: 0, batch: batch || '', sourceDoc: sourceDoc || '' }
        this.db.stocks.push(row)
      }
      row.qty += Number(qty)
    },

    // 按策略从库位扣减（fifo/lifo/location），返回明细
    deduct(productId, qty, { locations, warehouse, strategy = 'fifo', useReserved = false } = {}) {
      let remain = Number(qty)
      const ids = locations || this.sellableLocationIds.filter(id => !warehouse || this.locationMap[id]?.warehouse === warehouse)
      let rows = this.db.stocks.filter(s => s.productId === productId && ids.includes(s.locationId) && s.qty > 0)
      if (strategy === 'fifo') rows.sort((a, b) => (a.batch || '').localeCompare(b.batch || '') || a.locationId.localeCompare(b.locationId))
      else if (strategy === 'lifo') rows.sort((a, b) => (b.batch || '').localeCompare(a.batch || '') || a.locationId.localeCompare(b.locationId))
      else rows.sort((a, b) => a.locationId.localeCompare(b.locationId))
      const detail = []
      for (const row of rows) {
        if (remain <= 0) break
        const usable = useReserved ? row.qty : Math.max(0, row.qty - (row.reserved || 0))
        const use = Math.min(usable, remain)
        if (use <= 0) continue
        row.qty -= use
        if (useReserved && row.reserved) row.reserved = Math.max(0, row.reserved - use)
        remain -= use
        detail.push({ locationId: row.locationId, qty: use, batch: row.batch || '' })
      }
      return { ok: remain === 0, detail, remaining: remain }
    },

    reserve(productId, qty, warehouse) {
      let remain = Number(qty)
      const ids = this.sellableLocationIds.filter(id => !warehouse || this.locationMap[id]?.warehouse === warehouse)
      const rows = this.db.stocks.filter(s => s.productId === productId && ids.includes(s.locationId) && s.qty > (s.reserved || 0))
        .sort((a, b) => (a.batch || '').localeCompare(b.batch || ''))
      for (const row of rows) {
        if (remain <= 0) break
        const free = row.qty - (row.reserved || 0)
        const use = Math.min(free, remain)
        row.reserved = (row.reserved || 0) + use
        remain -= use
      }
      return remain === 0
    },
    unreserve(productId, qty, warehouse) {
      let remain = Number(qty)
      const rows = this.db.stocks.filter(s => s.productId === productId && (s.reserved || 0) > 0
        && (!warehouse || this.locationMap[s.locationId]?.warehouse === warehouse))
        .sort((a, b) => (b.reserved || 0) - (a.reserved || 0))
      for (const row of rows) {
        if (remain <= 0) break
        const use = Math.min(row.reserved, remain)
        row.reserved -= use
        remain -= use
      }
    },

    addMove(type, productId, qty, from, to, opType, ref, date, note) {
      this.db.moves.unshift({
        id: this.nextId('mv'), type, productId, qty: Number(qty),
        locationId: to && this.internalLocationIds.includes(to) ? to : from,
        from, to, opType, ref, date: date || this.today(), note
      })
    },

    // ===== 上架规则：计算建议货位（P3 第 11 章）=====
    suggestPutaway(productId, qty) {
      const p = this.productMap[productId]
      if (!p) return { locationId: 'BJ/库存', reason: '产品不存在，回落到 BJ/库存' }
      const rule = this.putawayRules.find(r => r.category === p.category)
      if (!rule) return { locationId: 'BJ/库存', reason: '未匹配上架规则，回落到 BJ/库存' }
      if (rule.subLocation === '否') {
        return { locationId: rule.storageTo, reason: `规则 ${rule.id}：${p.category} → ${rule.storageTo}` }
      }
      // 在"存储到"下找同存储类别的子货位
      const children = this.locations.filter(l => l.parent === rule.storageTo && l.storageCategory === rule.storageCategory)
      const sc = this.storageCategories.find(s => s.name === rule.storageCategory)
      let best = null
      for (const loc of children) {
        const rows = this.db.stocks.filter(s => s.locationId === loc.id && s.qty > 0)
        const same = rows.filter(s => s.productId === productId)
        const other = rows.filter(s => s.productId !== productId)
        // 混放策略
        if (sc?.allowNew === '位置内产品相同时' && other.length) continue
        if (sc?.allowNew === '位置为空时' && rows.length) continue
        // 按产品容量
        const cap = sc?.capacity?.[productId]
        if (cap && same.reduce((s, r) => s + r.qty, 0) + qty > cap) continue
        // 最大重量
        if (sc?.maxWeight) {
          const w = rows.reduce((s, r) => s + r.qty * (this.productMap[r.productId]?.weight || 0), 0) + qty * (p.weight || 0)
          if (w > sc.maxWeight) continue
        }
        if (!best || same.length > 0) best = loc
        if (same.length > 0) break // 优先放已有同产品的货位
      }
      if (!best) {
        return { locationId: rule.storageTo, reason: `各货位放不下整行 ${qty}，回落到 ${rule.storageTo}（系统不自动拆行）` }
      }
      return { locationId: best.id, reason: `规则 ${rule.id}：${p.category} → ${best.name}（${rule.storageCategory}）` }
    },

    // ===== 采购：确认生成收货单（两步收货第 1 步）=====
    createPurchase({ supplierId, warehouse, lines, date, expectedDate, note, supplierDoc }) {
      if (!lines?.length) return { ok: false, msg: '请至少添加一行采购明细' }
      if (lines.some(l => !l.productId || l.qty <= 0)) return { ok: false, msg: '采购明细的产品或数量无效' }
      if (lines.some(l => l.price !== undefined && Number(l.price) < 0)) return { ok: false, msg: '采购单价不能为负数' }
      const wh = warehouse || 'BJ'
      const d = date || this.today()
      const id = this.nextId('po')
      this.db.purchases.unshift({
        id, supplierId, warehouse: wh, date: d, expectedDate: expectedDate || d, supplierDoc,
        status: 'confirm', note,
        followStatus: '未跟催', lastFollowDate: '', followLogs: [],
        createdBy: this.currentOperator, createdAt: new Date().toISOString(),
        lines: lines.map(l => ({
          ...l, qty: Number(l.qty), orderedQty: Number(l.qty), receivedQty: 0, returnedQty: 0, closedQty: 0,
          price: Number(l.price ?? this.productMap[l.productId]?.price ?? 0)
        }))
      })
      // 按"购买"规则生成收货单，目的位置 = 收货质检区；明细带 poLineIndex 便于多行精确回写 PO
      const rcLoc = `${wh}/收货质检区`
      const receiptId = this.nextDoc(wh, 'IN')
      this.db.transfers.unshift({
        id: receiptId, opType: '收货', warehouse: wh, from: '供应商', to: rcLoc,
        sourceDoc: id, status: 'ready', date: d,
        lines: lines.map((l, idx) => ({ productId: l.productId, orderedQty: Number(l.qty), receivedQty: Number(l.qty), qty: Number(l.qty), price: Number(l.price ?? this.productMap[l.productId]?.price ?? 0), poLineIndex: idx }))
      })
      this.persist()
      this.addLog('success', `采购单 ${id} 已确认，生成收货单 ${receiptId}（→ ${rcLoc}）`)
      return { ok: true, id, receiptId, msg: `采购单 ${id} 已确认，生成收货单 ${receiptId}` }
    },

    // 修改预计到货日：只改预计日，保留下单日期，并记入跟催日志
    updatePurchaseExpectedDate(poId, expectedDate, note = '') {
      const po = this.db.purchases.find(p => p.id === poId)
      if (!po) return { ok: false, msg: '采购单不存在' }
      if (!expectedDate) return { ok: false, msg: '请选择预计到货日' }
      const before = po.expectedDate || po.date
      po.expectedDate = expectedDate
      po.followStatus = '已确认延期'
      po.lastFollowDate = this.today()
      po.followLogs = [...(po.followLogs || []), {
        date: this.today(), status: '已确认延期',
        note: note || `预计到货日 ${before} → ${expectedDate}`, operator: this.currentOperator
      }]
      this.persist()
      this.addLog('info', `采购单 ${poId} 预计到货日 ${before} → ${expectedDate}`)
      return { ok: true, msg: `${poId} 预计到货日已改为 ${expectedDate}` }
    },

    // 标记已跟催 / 记录沟通日志（不占主表列，回看时展开日志）
    markPurchaseFollowed(poId, { status = '已跟催', note = '' } = {}) {
      const po = this.db.purchases.find(p => p.id === poId)
      if (!po) return { ok: false, msg: '采购单不存在' }
      po.followStatus = status
      po.lastFollowDate = this.today()
      po.followLogs = [...(po.followLogs || []), {
        date: this.today(), status, note: note || '已跟催供应商确认到货', operator: this.currentOperator
      }]
      this.persist()
      this.addLog('info', `采购单 ${poId} 跟催：${status}${note ? '（' + note + '）' : ''}`)
      return { ok: true, msg: `${poId} 已记录「${status}」` }
    },

    // 采购单状态按「已收 − 已退 vs 订单量」判定：未收齐→部分收货；收齐后退货/净额不足→已退货；无未清→已完成/已关闭
    refreshPurchaseStatus(po) {
      if (!po || po.status === 'cancel') return po?.status || 'cancel'
      const open = (po.lines || []).reduce((s, l) => s + purchaseLineOpen(l), 0)
      const ordered = (po.lines || []).reduce((s, l) => s + Number(l.orderedQty ?? l.qty), 0)
      const received = (po.lines || []).reduce((s, l) => s + Number(l.receivedQty ?? l.qty), 0)
      const returned = (po.lines || []).reduce((s, l) => s + Number(l.returnedQty || 0), 0)
      const closed = (po.lines || []).some(l => Number(l.closedQty || 0) > 0)
      if (open > 0) po.status = received >= ordered ? 'returned' : 'partial'
      else po.status = closed ? 'closed' : returned > 0 ? 'returned' : 'done'
      return po.status
    },

    // 某收货单每行在质检区「未上架、未退回」的实时可退余量（按来源单/批次追踪）
    purchaseReturnableOf(transferId) {
      const t = this.db.transfers.find(x => x.id === transferId)
      if (!t || t.status !== 'done') return []
      return (t.lines || []).map(l => {
        const ordered = Number(l.orderedQty ?? l.qty)
        const received = Number(l.receivedQty ?? ordered)
        const alreadyReturned = this.db.purchaseReturns
          .filter(r => r.transferId === transferId && r.productId === l.productId)
          .reduce((s, r) => s + Number(r.qty || 0), 0)
        const stock = this.db.stocks.filter(s => s.productId === l.productId && s.locationId === t.to && (s.sourceDoc || '') === (t.id || ''))
          .reduce((s, r) => s + r.qty, 0)
        return {
          productId: l.productId, received, alreadyReturned,
          qaQty: stock, poLineIndex: l.poLineIndex, poId: l.poId, price: l.price,
          remaining: Math.max(0, Math.min(received - alreadyReturned, stock))
        }
      })
    },

    // 验证收货：按实收量进货检区（此时不进可售库存）；客户退货支持质检结论分支
    validateReceipt(transferId, qcResult, responsible, qcNote, options = {}) {
      const t = this.db.transfers.find(x => x.id === transferId)
      if (!t) return { ok: false, msg: '收货单不存在' }
      if (t.status !== 'ready') return { ok: false, msg: `状态为「${TRANSFER_STATUS[t.status]}」，不能验证` }
      const isCustomerReturn = t.from === '客户'
      const inputLines = Array.isArray(options.inputLines) ? options.inputLines : null
      const lines = (t.lines || []).map((l, idx) => {
        const input = inputLines?.[idx] || inputLines?.find(x => x.productId === l.productId)
        const qty = Number(input ? input.receivedQty : (l.receivedQty ?? l.qty))
        return {
          ...l,
          orderedQty: Number(l.orderedQty ?? l.qty),
          receivedQty: qty,
          qty
        }
      })
      if (lines.some(l => l.qty < 0 || !Number.isFinite(l.qty))) {
        return { ok: false, msg: '实收数量必须为非负数字' }
      }
      if (!isCustomerReturn) {
        const excess = lines.find(l => l.qty > l.orderedQty)
        if (excess && !options.confirmExcess) {
          return { ok: false, msg: `${this.productMap[excess.productId]?.name || excess.productId} 实收 ${excess.qty} 超过订单量 ${excess.orderedQty}，请走差异确认或退货，不允许静默入库` }
        }
        if (lines.every(l => l.qty === 0)) return { ok: false, msg: '实收数量为 0，无可验证入库的货物' }
      }
      const result = isCustomerReturn ? (qcResult || t.qcResult || '良品上架') : '良品上架'
      t.qcResult = result
      if (responsible) t.responsible = responsible
      if (qcNote) t.note = [t.note, qcNote].filter(Boolean).join('；')
      t.status = 'done'
      t.lines = lines
      const setReturnStatus = (status) => {
        const rows = this.db.saleReturns.filter(x => x.id === t.id)
        for (const r of rows) {
          r.status = status
          // responsible 保留销售退货申请人；库存验收人单独记录，避免职责混淆
          if (responsible) r.receiver = responsible
          if (qcNote) r.qcNote = qcNote
        }
        const saleId = rows[0]?.saleId
        if (saleId) this.syncSaleStatus(saleId)
      }
      if (isCustomerReturn && result === '不良品报废') {
        for (const l of lines) {
          this.addMove('in', l.productId, l.qty, '客户', '库存损失', '退货报废', t.id, t.date, qcNote || '退货质检不合格报废')
        }
        setReturnStatus('已报废')
        this.persist()
        this.addLog('warning', `客户退货 ${transferId} 质检结论：不良品报废，未入库`)
        return { ok: true, id: '库存损失', msg: '质检结论：不良品报废，货记入「库存损失」，未进入可售库存' }
      }
      // 按来源单/批次入质检区，后续上架与采购退货按来源单精确扣减
      for (const l of lines) this.increase(l.productId, t.to, l.qty, t.date, t.id)
      for (const l of lines) this.addMove('in', l.productId, l.qty, t.from, t.to, t.opType, t.id, t.date, isCustomerReturn ? `客户退货验收：${result}` : '收到收货质检区')
      if (!isCustomerReturn) {
        const po = this.db.purchases.find(p => p.id === t.sourceDoc)
        if (po) {
          const used = new Set()
          for (const l of lines) {
            const pl = matchPoLine(po, l, used)
            if (pl) {
              pl.orderedQty = Number(pl.orderedQty ?? pl.qty)
              pl.receivedQty = Number(pl.receivedQty || 0) + l.qty
              pl.price = Number(pl.price ?? purchaseLinePrice(pl, this.productMap))
            }
          }
          this.refreshPurchaseStatus(po)
        }
      }
      if (isCustomerReturn && result === '退供应商') {
        setReturnStatus('待退供应商')
        this.persist()
        this.addLog('warning', `客户退货 ${transferId} 质检结论：待退供应商，货在 ${t.to}`)
        return { ok: true, id: t.id, msg: `收货完成 → ${t.to}；质检结论「退供应商」，可在两步收货页退回供应商（记为客户退货后续处理，不计入采购退货冲减与 PO 回写）` }
      }
      if (isCustomerReturn) setReturnStatus('已收货')
      // 自动生成上架单（按实收量）
      const putawayId = this.nextDoc(t.warehouse, 'STOR')
      this.db.transfers.unshift({
        id: putawayId, opType: '上架', warehouse: t.warehouse, from: t.to, to: `${t.warehouse}/库存`,
        sourceDoc: t.id, status: 'ready', date: t.date,
        lines: lines.filter(l => l.qty > 0).map(l => ({ productId: l.productId, orderedQty: l.qty, receivedQty: l.qty, qty: l.qty }))
      })
      this.persist()
      const diffLines = !isCustomerReturn ? lines.filter(l => l.qty < l.orderedQty) : []
      const diffQty = diffLines.reduce((s, l) => s + (l.orderedQty - l.qty), 0)
      this.addLog('success', `收货单 ${transferId} 验证完成，实收 ${lines.reduce((s, l) => s + l.qty, 0)} 件，自动生成上架单 ${putawayId}${diffQty ? `，欠收 ${diffQty} 件` : ''}`)
      return {
        ok: true, id: putawayId, diffQty, diffLines, poId: !isCustomerReturn ? t.sourceDoc : '',
        msg: `收货完成 → ${t.to}，实收 ${lines.reduce((s, l) => s + l.qty, 0)} 件，已生成上架单 ${putawayId}${diffQty ? `（欠收 ${diffQty} 件，差额留在 PO 未清量）` : ''}`
      }
    },

    // 欠单处理：为短收部分生成补收收货单 / 关闭剩余未清量
    createShortReceipt(receiptId, { mode = 'reopen' } = {}) {
      const t = this.db.transfers.find(x => x.id === receiptId)
      if (!t || t.status !== 'done' || t.from === '客户') return { ok: false, msg: '只有已验证的采购收货单可处理欠收' }
      const shortLines = (t.lines || []).filter(l => Number(l.orderedQty) > Number(l.qty))
        .map(l => ({ productId: l.productId, orderedQty: Number(l.orderedQty) - Number(l.qty), receivedQty: Number(l.orderedQty) - Number(l.qty), qty: Number(l.orderedQty) - Number(l.qty), price: l.price, poLineIndex: l.poLineIndex }))
      if (!shortLines.length) return { ok: false, msg: '该收货单无欠收数量' }
      if (mode === 'close') {
        const po = this.db.purchases.find(p => p.id === t.sourceDoc)
        if (po) {
          const used = new Set()
          for (const l of shortLines) {
            const pl = matchPoLine(po, l, used)
            if (pl) pl.closedQty = Number(pl.closedQty || 0) + l.qty
          }
          this.refreshPurchaseStatus(po)
        }
        this.persist()
        this.addLog('warning', `收货单 ${receiptId} 欠收 ${shortLines.reduce((s, l) => s + l.qty, 0)} 件已关闭剩余，不再补收`)
        return { ok: true, msg: '已关闭剩余未清量，采购单不再提示补收' }
      }
      const id = this.nextDoc(t.warehouse, 'IN')
      this.db.transfers.unshift({
        id, opType: '收货', warehouse: t.warehouse, from: '供应商', to: t.to,
        sourceDoc: t.sourceDoc, status: 'ready', date: this.today(),
        lines: shortLines, note: `补收欠单（源自 ${receiptId}）`
      })
      this.persist()
      this.addLog('info', `已创建欠单 ${id}，补收 ${shortLines.reduce((s, l) => s + l.qty, 0)} 件`)
      return { ok: true, id, msg: `已创建欠单 ${id}，可在收货验收后补收` }
    },

    // 质检不合格：从收货质检区退回供应商（按来源收货单/批次追踪，回写采购单与退货金额）
    supplierReturn({ transferId, lines, date, reason }) {
      const t = this.db.transfers.find(x => x.id === transferId)
      if (!t || t.status !== 'done') return { ok: false, msg: '只有已完成的收货单才能退回' }
      const valid = (lines || []).filter(l => Number(l.qty) > 0)
      if (!valid.length) return { ok: false, msg: '请填写要退回的数量' }
      const returnable = this.purchaseReturnableOf(transferId)
      for (const l of valid) {
        const row = returnable.find(r => r.productId === l.productId)
        if (!row) return { ok: false, msg: `${this.productMap[l.productId]?.name || l.productId} 不属于该收货单` }
        if (Number(l.qty) > row.remaining) {
          return { ok: false, msg: `${this.productMap[l.productId]?.name || l.productId} 超出可退余量：实收 ${row.received} 件，已退 ${row.alreadyReturned} 件，质检区未上架余量 ${row.qaQty} 件，最多可退 ${row.remaining} 件` }
        }
      }
      const wh = t.warehouse
      const id = this.nextDoc(wh, 'OUT')
      const d = date || this.today()
      // 业务来源：客户退货验货后转退供应商的货，不能计入采购退货冲减，也不回写 PO
      const businessSource = t.from === '客户' ? '客户退货' : '采购'
      const poId = businessSource === '采购'
        ? ((t.lines || []).find(x => x.poId)?.poId || (t.opType === '质量异常单' ? '' : t.sourceDoc))
        : ''
      const po = poId ? this.db.purchases.find(p => p.id === poId) : null
      const used = new Set()
      const returnLines = []
      for (const l of valid) {
        this.increase(l.productId, '供应商', 0) // 确保对方位置存在（不计库存）
        let remain = Number(l.qty)
        const rows = this.db.stocks.filter(s => s.productId === l.productId && s.locationId === t.to && (s.sourceDoc || '') === (t.id || ''))
        for (const row of rows) {
          if (remain <= 0) break
          const take = Math.min(row.qty, remain)
          row.qty -= take
          remain -= take
        }
        // 按来源单据行逐段匹配 PO 行（同 PO 同产品多行时按 poLineIndex 精确回写）
        let unmatched = Number(l.qty)
        for (const tl of (t.lines || [])) {
          if (tl.productId !== l.productId || unmatched <= 0) continue
          const take = Math.min(unmatched, Number(tl.qty ?? tl.receivedQty ?? l.qty))
          const pl = po ? matchPoLine(po, { productId: l.productId, poLineIndex: tl.poLineIndex }, used) : null
          const price = pl ? purchaseLinePrice(pl, this.productMap)
            : Number(tl.price ?? this.productMap[l.productId]?.price ?? 0)
          this.addMove('out', l.productId, take, t.to, '供应商', '交货单', id, d,
            reason || (businessSource === '客户退货' ? '客户退货转退供应商' : '质检不合格退供应商（交货单退货类型）'))
          this.db.purchaseReturns.unshift({
            id, transferId, poId: pl?.id || '', productId: l.productId, qty: take,
            price, amount: take * price, date: d, reason, businessSource,
            sourceDoc: tl.sourceDoc || ''
          })
          if (pl) pl.returnedQty = Number(pl.returnedQty || 0) + take
          returnLines.push({ productId: l.productId, qty: take, poId: pl?.id || '', price, poLineIndex: tl.poLineIndex })
          unmatched -= take
        }
      }
      if (po) this.refreshPurchaseStatus(po)
      // P3 第 3 章 / 第 7 章 FAQ：从收货单退回使用「交货单」的退货类型，单号仍为 BJ/OUT/，靠 to==='供应商' 区分
      this.db.transfers.unshift({
        id, opType: '交货单', warehouse: wh, from: t.to, to: '供应商', sourceDoc: `退回${t.id}`,
        status: 'done', date: d, businessSource, poId: po?.id || '',
        lines: returnLines, note: reason
      })
      // 同步扣减对应上架单的需求数量（P3：退货后上架单数量减少，需重新预留）
      const putaway = this.db.transfers.find(x => x.opType === '上架' && x.sourceDoc === t.id && x.status !== 'done')
      if (putaway) {
        for (const l of valid) {
          const pl = putaway.lines.find(x => x.productId === l.productId)
          if (pl) { pl.qty = Math.max(0, pl.qty - l.qty); pl.orderedQty = pl.qty; pl.receivedQty = pl.qty }
        }
        putaway.lines = putaway.lines.filter(x => x.qty > 0)
      }
      this.persist()
      const label = businessSource === '客户退货' ? '客户退货转退供应商' : '采购退货'
      this.addLog('warning', `${label} ${id}：从 ${t.to} 退回供应商 ${valid.reduce((s, l) => s + Number(l.qty), 0)} 件${po ? `，采购单 ${po.id} 已冲减` : ''}${putaway ? '，上架单已同步减量' : ''}`)
      return { ok: true, id, msg: `${label} ${id} 已完成，货从收货质检区退回供应商${po ? `，采购单 ${po.id} 已回写` : '（不计入采购退货冲减与 PO 回写）'}` }
    },

    // 取消采购单：仅当尚无实收或所有关联收货/上架单均未完成时可用
    cancelPurchase(poId) {
      const po = this.db.purchases.find(p => p.id === poId)
      if (!po) return { ok: false, msg: '采购单不存在' }
      if (po.status === 'cancel') return { ok: false, msg: '采购单已取消' }
      if ((po.lines || []).some(l => Number(l.receivedQty ?? 0) > 0)) {
        return { ok: false, msg: '已有货物验收，不能取消采购单；请走采购退货流程' }
      }
      const docs = this.db.transfers.filter(t => t.sourceDoc === poId || this.db.transfers.find(x => x.id === t.sourceDoc)?.sourceDoc === poId)
      if (docs.some(t => t.status === 'done')) return { ok: false, msg: '已有完成的关联作业单，不能取消采购单' }
      for (const t of docs) t.status = 'cancel'
      po.status = 'cancel'
      this.persist()
      this.addLog('warning', `采购单 ${poId} 已取消，${docs.length} 张关联单据同步取消`)
      return { ok: true, msg: `采购单 ${poId} 已取消，${docs.length} 张关联单据同步取消` }
    },

    // 上架后发现质量问题：库存货位 → 收货质检区，之后可由采购发起采购退货
    qualityReturnFromStock({ productId, fromLocation, qty, reason, date }) {
      const q = Number(qty)
      if (!productId || !fromLocation || !q || q <= 0) return { ok: false, msg: '请选择产品、库存货位并填写数量' }
      const loc = this.locationMap[fromLocation]
      if (!loc || loc.type !== '内部' || !fromLocation.includes('/库存')) {
        return { ok: false, msg: '只能从库存货位发起上架后质量异常退货' }
      }
      // 优先扣减带 PO 来源批次的库存，保证质量异常单继承来源 PO 与成交价
      const rows = this.db.stocks.filter(s => s.productId === productId && s.locationId === fromLocation && s.qty > 0)
        .sort((a, b) => (b.sourceDoc ? 1 : 0) - (a.sourceDoc ? 1 : 0) || (a.batch || '').localeCompare(b.batch || ''))
      const free = rows.reduce((sum, s) => sum + Math.max(0, s.qty - (s.reserved || 0)), 0)
      if (free < q) {
        return { ok: false, msg: `${this.productMap[productId]?.name} 在该货位未预留库存不足：${free}` }
      }
      const wh = loc.warehouse
      const qcLoc = `${wh}/收货质检区`
      const id = this.nextDoc(wh, 'QA')
      const d = date || this.today()
      let remain = q
      const qaLines = []
      for (const s of rows) {
        if (remain <= 0) break
        const take = Math.min(remain, Math.max(0, s.qty - (s.reserved || 0)))
        s.qty -= take
        remain -= take
        // 继承来源批次对应的 PO 与成交价，避免退货按物料档案现价冲减
        const srcPoId = s.poId || (this.db.purchases.some(p => p.id === s.sourceDoc) ? s.sourceDoc
          : this.db.transfers.find(t => t.id === s.sourceDoc)?.sourceDoc) || ''
        const po = srcPoId ? this.db.purchases.find(p => p.id === srcPoId) : null
        const pl = po?.lines?.find(x => x.productId === productId && Number(x.receivedQty ?? x.qty) > Number(x.returnedQty || 0))
          || po?.lines?.find(x => x.productId === productId)
        const poLineIndex = po && pl ? po.lines.indexOf(pl) : undefined
        const price = pl ? purchaseLinePrice(pl, this.productMap) : Number(this.productMap[productId]?.price ?? 0)
        const key = `${srcPoId}|${price}|${s.sourceDoc || ''}`
        const exist = qaLines.find(x => x.key === key)
        if (exist) exist.qty += take
        else qaLines.push({ key, productId, qty: take, poId: po?.id || '', price, poLineIndex, sourceDoc: s.sourceDoc || '' })
      }
      this.increase(productId, qcLoc, q, d, id)
      this.addMove('transfer', productId, q, fromLocation, qcLoc, '质量异常单', id, d, reason || '上架后发现质量问题，转质检区待采购退货')
      const firstPo = qaLines.find(x => x.poId)
      this.db.transfers.unshift({
        id, opType: '质量异常单', warehouse: wh, from: fromLocation, to: qcLoc,
        sourceDoc: '质量异常转质检', poId: firstPo?.poId || '',
        businessSource: firstPo ? '采购' : '客户退货',
        status: 'done', date: d,
        lines: qaLines.map(({ key, ...rest }) => rest),
        note: reason || '上架后发现质量问题'
      })
      this.persist()
      this.addLog('warning', `质量异常单 ${id}：${this.productMap[productId]?.name}×${q} 由 ${fromLocation} 转至 ${qcLoc}${firstPo ? `，继承采购单 ${firstPo.poId} 成交价` : ''}，可发起采购退货`)
      return { ok: true, id, msg: `已将 ${q} 件转至 ${qcLoc}${firstPo ? `（继承 ${firstPo.poId} 成交价）` : ''}，可在「两步收货」页发起采购退货` }
    },

    // 验证上架：按上架规则把货从质检区放到货位
    validatePutaway(transferId) {
      const t = this.db.transfers.find(x => x.id === transferId)
      if (!t) return { ok: false, msg: '上架单不存在' }
      if (t.status !== 'ready') return { ok: false, msg: `状态为「${TRANSFER_STATUS[t.status]}」，不能验证` }
      const rcDoc = this.db.transfers.find(x => x.id === t.sourceDoc)
      const poId = rcDoc?.from === '客户' ? ''
        : (rcDoc?.sourceDoc || (this.db.purchases.some(p => p.id === t.sourceDoc) ? t.sourceDoc : ''))
      const stockSource = poId || (rcDoc?.from === '客户' ? '客户退货' : t.sourceDoc)
      const suggestions = []
      for (const l of t.lines) {
        const s = this.suggestPutaway(l.productId, l.qty)
        suggestions.push({ productId: l.productId, qty: l.qty, locationId: s.locationId, reason: s.reason })
      }
      // 先整体校验质检区余量，避免部分扣减后失败导致数据不一致
      for (const s of suggestions) {
        const available = this.db.stocks.filter(x => x.productId === s.productId && x.locationId === t.from)
          .reduce((sum, x) => sum + x.qty, 0)
        if (available < s.qty) {
          return { ok: false, msg: `${this.productMap[s.productId]?.name || s.productId} 在 ${t.from} 仅剩 ${available} 件，无法上架 ${s.qty} 件` }
        }
      }
      for (const s of suggestions) {
        // 优先按来源收货单扣减质检区对应批次，防止占用同物料其他来源的货
        let remain = Number(s.qty)
        const candidates = this.db.stocks.filter(x => x.productId === s.productId && x.locationId === t.from && x.qty > 0)
          .sort((a, b) => ((b.sourceDoc || '') === (t.sourceDoc || '')) - ((a.sourceDoc || '') === (t.sourceDoc || '')) || (a.batch || '').localeCompare(b.batch || ''))
        for (const row of candidates) {
          if (remain <= 0) break
          const take = Math.min(row.qty, remain)
          row.qty -= take
          remain -= take
        }
        if (remain > 0) return { ok: false, msg: `${this.productMap[s.productId]?.name || s.productId} 在 ${t.from} 库存不足，无法上架 ${s.qty} 件` }
        this.increase(s.productId, s.locationId, s.qty, this.today(), stockSource)
        this.addMove('in', s.productId, s.qty, t.from, s.locationId, '上架', t.id, t.date, s.reason)
      }
      t.status = 'done'
      t.suggestions = suggestions
      // 采购单状态按「已收 − 已退 vs 订单量」刷新，不再无条件置 done
      const po = this.db.purchases.find(p => p.id === t.sourceDoc) || this.db.purchases.find(p => p.id === this.db.transfers.find(x => x.id === t.sourceDoc)?.sourceDoc)
      if (po) this.refreshPurchaseStatus(po)
      // 客户退货上架完成 → 更新退货单状态
      const srcDoc = this.db.transfers.find(x => x.id === t.sourceDoc)
      if (srcDoc?.from === '客户') {
        const returnRows = this.db.saleReturns.filter(x => x.id === srcDoc.id)
        for (const r of returnRows) r.status = '已上架'
        const so = this.db.sales.find(s => s.id === returnRows[0]?.saleId)
        if (so) {
          this.syncSaleStatus(so.id)
          this.addTimeline(so.id, '退货验收上架', `${t.id} 验收上架完成，库存恢复，订单终态：${this.saleStatus(so.id)}`)
        }
      }
      this.persist()
      this.addLog('success', `上架单 ${transferId} 验证完成，${suggestions.length} 行按上架规则入库`)
      return { ok: true, suggestions, msg: '上架完成，货位库存已更新' }
    },

    // ===== 销售：出库路线（P3 第 5 章）+ 三步发货 / 大件直发 + 部分发货回补 =====
    // 路线优先级：订单行 > 产品 > 产品类别 > 仓库默认（表头指定路线等价于对所有行指定订单行路线）
    resolveLineRoute(productId, warehouse, lineRoute, headerRoute) {
      const p = this.productMap[productId]
      const wh = warehouse || 'BJ'
      const whDefault = wh === 'BJ' ? 'three_step' : 'one_step'
      const bulk = this.deliveryRoutes.find(r => r.code === 'bulk_direct')
      let code = '', reason = ''
      if (headerRoute && headerRoute !== 'auto') { code = headerRoute; reason = '订单表头指定' }
      else if (lineRoute && lineRoute !== 'auto') { code = lineRoute; reason = '订单行指定' }
      else if (p?.routeCode) { code = p.routeCode; reason = '产品路线' }
      else if (bulk?.products?.includes(productId)) { code = 'bulk_direct'; reason = '产品路线（大件直发）' }
      else if (bulk?.categories?.includes(p?.category)) { code = 'bulk_direct'; reason = '产品类别路线（大件直发）' }
      else { code = whDefault; reason = '仓库默认路线' }
      const cfg = this.deliveryRoutes.find(r => r.code === code) || this.deliveryRoutes.find(r => r.code === whDefault)
      return { code: cfg.code, name: cfg.name, steps: cfg.steps, reason, desc: cfg.desc }
    },

    // 销售单履约统计：订单量 / 已交付 / 欠货 / 已退 / 红冲金额 / 路线
    saleOrderStats(saleId) {
      const so = this.db.sales.find(s => s.id === saleId)
      if (!so) return null
      const priceOf = (pid) => Number(so.lines?.find(l => l.productId === pid)?.price ?? this.productMap[pid]?.price ?? 0)
      const delivered = {}, returned = {}
      for (const d of this.saleDocs(saleId).filter(x => x.opType === '交货单' && x.status === 'done' && x.to === '客户')) {
        for (const l of d.lines || []) delivered[l.productId] = (delivered[l.productId] || 0) + Number(l.receivedQty ?? l.qty)
      }
      for (const r of this.db.saleReturns.filter(x => x.saleId === saleId)) {
        const doc = this.db.transfers.find(t => t.id === r.id)
        if (doc?.status === 'cancel') continue
        returned[r.productId] = (returned[r.productId] || 0) + Number(r.qty || 0)
      }
      const orderQty = (so.lines || []).reduce((s, l) => s + Number(l.qty), 0)
      const deliveredQty = Object.values(delivered).reduce((s, v) => s + v, 0)
      const returnedQty = Object.values(returned).reduce((s, v) => s + v, 0)
      const orderAmount = (so.lines || []).reduce((s, l) => s + Number(l.qty) * priceOf(l.productId), 0)
      const deliveredAmount = Object.entries(delivered).reduce((s, [pid, q]) => s + q * priceOf(pid), 0)
      const returnAmount = Object.entries(returned).reduce((s, [pid, q]) => s + q * priceOf(pid), 0)
      const outstandingQty = (so.lines || []).reduce((s, l) => s + Math.max(0, Number(l.qty) - (delivered[l.productId] || 0)), 0)
      const routes = [...new Set((so.lines || []).map(l => l.routeName || this.deliveryRoutes.find(r => r.code === l.route)?.name || '三步发货（拣货→打包→交货）'))]
      return {
        orderQty, deliveredQty, returnedQty, outstandingQty,
        orderAmount, deliveredAmount, returnAmount, netAmount: deliveredAmount - returnAmount,
        delivered, returned, routes, routeSummary: routes.join(' + ') + (routes.length > 1 ? '（混合路线）' : '')
      }
    },

    // 销售订单终态（含退货售后）：已确认/拣货中/…/部分发货/已交付/已交付（部分退货）/已退货/已取消
    saleStatus(saleId) {
      const so = this.db.sales.find(s => s.id === saleId)
      if (!so) return '未知'
      if (so.status === 'cancel') return '已取消'
      if (so.status === 'draft') return '订单草稿'
      const st = this.saleOrderStats(saleId)
      const base = this.saleDeliveryStatus(saleId)
      if (st.deliveredQty > 0 && st.returnedQty >= st.deliveredQty) return '已退货'
      if (st.returnedQty > 0) return base === '已交付' ? '已交付（部分退货）' : '部分发货（部分退货）'
      return base
    },

    // 同步销售单库内状态码，并把订单终态回写到关联退货单（退货单状态与订单终态一致）
    syncSaleStatus(saleId) {
      const so = this.db.sales.find(s => s.id === saleId)
      if (!so || so.status === 'cancel') return
      const label = this.saleStatus(saleId)
      const base = this.saleDeliveryStatus(saleId)
      so.status = label === '已退货' ? 'returned'
        : label.includes('部分退货') ? 'partial_return'
          : base === '已交付' ? 'delivered' : base === '部分发货' ? 'partial' : 'confirm'
      for (const r of this.db.saleReturns.filter(x => x.saleId === saleId)) r.orderStatus = label
    },

    // 校验销售单库存与客户信用（草稿确认 / 改单复用）
    validateSaleOrder(so, lines, excludeId = so.id) {
      if (Number(so.customer?.creditLimit) > 0) {
        const cust = this.customerMap[so.customerId]
        const openAmount = this.db.sales
          .filter(s => s.id !== excludeId && s.customerId === so.customerId && !['done', 'delivered', 'returned', 'partial_return', 'cancel', 'draft'].includes(s.status))
          .reduce((sum, s) => sum + (s.lines || []).reduce((a, l) => a + l.qty * Number(l.price ?? this.productMap[l.productId]?.price ?? 0), 0), 0)
        const amount = lines.reduce((s, l) => s + Number(l.qty) * Number(l.price ?? this.productMap[l.productId]?.price ?? 0), 0)
        if (openAmount + amount > Number(cust.creditLimit)) {
          return { ok: false, msg: `超出客户赊销额度：额度 ¥${cust.creditLimit}，未完成订单占用 ¥${openAmount.toFixed(2)}，本次 ¥${amount.toFixed(2)}` }
        }
      }
      for (const l of lines) {
        if (this.availableOf(l.productId, so.warehouse) < l.qty) {
          return { ok: false, msg: `${this.productMap[l.productId]?.name} 在${this.warehouseMap[so.warehouse]?.name}可用库存不足：货位 ${this.availableOf(l.productId, so.warehouse)}，无法下单 ${l.qty}` }
        }
      }
      return { ok: true }
    },

    // 新建销售单（draft=true 仅保存草稿，不预留、不生成单据）
    createSale({ customerId, warehouse, lines, date, promiseDate, note, customerDoc, shipContact, shipAddress, shipPhone, route, draft }) {
      if (!lines?.length) return { ok: false, msg: '请至少添加一行销售明细' }
      if (lines.some(l => !l.productId || l.qty <= 0)) return { ok: false, msg: '销售明细的产品或数量无效' }
      if (lines.some(l => l.price !== undefined && Number(l.price) < 0)) return { ok: false, msg: '销售单价不能为负数' }
      const wh = warehouse || 'BJ'
      const cust = this.customerMap[customerId]
      if (!cust) return { ok: false, msg: '请选择客户' }
      if (cust.status === '停用') return { ok: false, msg: `客户「${cust.name}」已停用，不能下单` }
      const resolved = lines.map(l => {
        const rp = this.resolveLineRoute(l.productId, wh, l.route, route)
        return {
          ...l, qty: Number(l.qty), price: Number(l.price ?? this.productMap[l.productId]?.price ?? 0),
          route: rp.code, routeName: rp.name, routeReason: rp.reason
        }
      })
      const amount = resolved.reduce((s, l) => s + l.qty * l.price, 0)
      if (!draft) {
        const v = this.validateSaleOrder({ customerId, warehouse: wh, customer: cust }, resolved)
        if (!v.ok) return v
      }
      const id = this.nextId('so')
      const routeSummary = [...new Set(resolved.map(l => l.routeName))].join(' + ') + (new Set(resolved.map(l => l.route)).size > 1 ? '（混合路线）' : '')
      this.db.sales.unshift({
        id, customerId, warehouse: wh, date: date || this.today(),
        promiseDate: promiseDate || date || this.today(),
        customerDoc, status: draft ? 'draft' : 'confirm', note, route: route || 'auto', routeSummary,
        shipContact: shipContact || cust?.contact || '',
        shipAddress: shipAddress || cust?.address || '',
        shipPhone: shipPhone || cust?.phone || '',
        createdBy: this.currentOperator, createdAt: new Date().toISOString(),
        timeline: [{ at: new Date().toISOString(), by: this.currentOperator, action: draft ? '保存订单草稿' : '创建并确认订单', detail: `金额 ¥${amount.toFixed(2)}，路线：${routeSummary}${draft ? '' : `，${this.db.reservationMode === 'confirm' ? '确认时预留库存' : '未预留'}`}` }],
        lines: resolved
      })
      if (draft) {
        this.persist()
        this.addLog('info', `销售订单草稿 ${id} 已保存，待确认后生成发货单据`)
        return { ok: true, id, draft: true, msg: `销售订单草稿 ${id} 已保存，可在订单列表点「确认订单」发货` }
      }
      const res = this.issueSaleDocuments(id)
      this.persist()
      this.addLog('success', `销售单 ${id} 已确认，路线：${routeSummary}，生成单据 ${res.ids.join('、')}`)
      return { ok: true, id, docIds: res.ids, msg: `销售单 ${id} 已确认（${routeSummary}），生成 ${res.ids.join('、')}` }
    },

    // 确认草稿订单：校验库存/信用 → 预留 → 按路线生成单据
    confirmSale(saleId) {
      const so = this.db.sales.find(s => s.id === saleId)
      if (!so) return { ok: false, msg: '销售订单不存在' }
      if (so.status !== 'draft') return { ok: false, msg: '只有草稿订单可确认' }
      const v = this.validateSaleOrder({ ...so, customer: this.customerMap[so.customerId] }, so.lines || [])
      if (!v.ok) return v
      so.status = 'confirm'
      const res = this.issueSaleDocuments(saleId)
      this.addTimeline(saleId, '确认订单', `按路线生成 ${res.ids.join('、')}`)
      this.persist()
      this.addLog('success', `销售单 ${saleId} 已确认，生成 ${res.ids.join('、')}`)
      return { ok: true, id: saleId, docIds: res.ids, msg: `销售单 ${saleId} 已确认，生成 ${res.ids.join('、')}` }
    },

    // 按行路线生成首步单据：三步发货 → 拣货单；大件直发/一步发货 → 交货单（库存→客户）
    issueSaleDocuments(saleId) {
      const so = this.db.sales.find(s => s.id === saleId)
      const wh = so.warehouse
      const d = so.date || this.today()
      if (this.db.reservationMode === 'confirm') for (const l of so.lines) this.reserve(l.productId, l.qty, wh)
      const ids = []
      const three = so.lines.filter(l => l.route === 'three_step')
      const direct = so.lines.filter(l => l.route !== 'three_step')
      if (three.length) {
        const pickId = this.nextDoc(wh, 'PICK')
        this.db.transfers.unshift({
          id: pickId, opType: '拣货', warehouse: wh, from: `${wh}/库存`, to: `${wh}/打包区`,
          sourceDoc: saleId, status: this.db.reservationMode === 'manual' ? 'pending' : 'ready',
          date: d, route: 'three_step', routeName: '三步发货（拣货→打包→交货）',
          lines: three.map(l => ({ productId: l.productId, qty: l.qty }))
        })
        ids.push(pickId)
      }
      if (direct.length) {
        const outId = this.nextDoc(wh, 'OUT')
        const r0 = this.resolveLineRoute(direct[0].productId, wh, direct[0].route)
        this.db.transfers.unshift({
          id: outId, opType: '交货单', warehouse: wh, from: `${wh}/库存`, to: '客户',
          sourceDoc: saleId, status: this.db.reservationMode === 'manual' ? 'pending' : 'ready',
          date: d, route: r0.code, routeName: r0.name, directShip: true,
          lines: direct.map(l => ({ productId: l.productId, qty: l.qty })),
          note: `${r0.name}：一步出库`
        })
        ids.push(outId)
      }
      return { ok: true, ids }
    },

    // 订单变更（改交期 / 备注 / 客户单号 / 路线与数量，未发货前可改，全程留痕）
    changeSale(saleId, patch = {}) {
      const so = this.db.sales.find(s => s.id === saleId)
      if (!so) return { ok: false, msg: '销售订单不存在' }
      if (so.status === 'cancel') return { ok: false, msg: '已取消订单不能变更' }
      const changes = []
      for (const k of ['promiseDate', 'note', 'customerDoc']) {
        if (patch[k] !== undefined && String(patch[k] ?? '') !== String(so[k] ?? '')) {
          changes.push(`${k === 'promiseDate' ? '承诺日期' : k === 'note' ? '备注' : '客户单号'}：${so[k] || '—'} → ${patch[k] || '—'}`)
          so[k] = patch[k]
        }
      }
      if (Array.isArray(patch.lines) && patch.lines.length) {
        const docs = this.saleDocs(saleId)
        if (docs.some(t => t.status === 'done')) return { ok: false, msg: '已有发货作业完成，不能再修改订单明细/路线；请走退货或新订单' }
        const resolved = patch.lines.map(l => {
          const rp = this.resolveLineRoute(l.productId, so.warehouse, l.route, patch.route ?? so.route)
          return { ...l, qty: Number(l.qty), price: Number(l.price ?? this.productMap[l.productId]?.price ?? 0), route: rp.code, routeName: rp.name, routeReason: rp.reason }
        })
        const v = this.validateSaleOrder({ ...so, customer: this.customerMap[so.customerId] }, resolved)
        if (!v.ok) return v
        if (this.db.reservationMode === 'confirm') for (const l of so.lines) this.unreserve(l.productId, l.qty, so.warehouse)
        so.lines = resolved
        so.routeSummary = [...new Set(resolved.map(l => l.routeName))].join(' + ') + (new Set(resolved.map(l => l.route)).size > 1 ? '（混合路线）' : '')
        if (this.db.reservationMode === 'confirm') for (const l of resolved) this.reserve(l.productId, l.qty, so.warehouse)
        for (const t of docs) t.status = 'cancel'
        const issued = this.issueSaleDocuments(saleId)
        changes.push(`明细/路线变更为 ${so.routeSummary}，重新生成 ${issued.ids.join('、')}`)
      }
      if (!changes.length) return { ok: false, msg: '没有需要变更的字段' }
      this.addTimeline(saleId, '订单变更', changes.join('；'))
      this.persist()
      this.addLog('info', `销售订单 ${saleId} 变更：${changes.join('；')}`)
      return { ok: true, msg: `订单 ${saleId} 已变更并记录时间线` }
    },

    // 部分拣货与欠货回补：拣货数量可改，少于需求时生成欠货/回补拣货单（沿用未拣部分的预留）
    splitPick(transferId, lines) {
      const t = this.db.transfers.find(x => x.id === transferId)
      if (!t || t.opType !== '拣货') return { ok: false, msg: '拣货单不存在' }
      if (t.status !== 'ready') return { ok: false, msg: `状态为「${TRANSFER_STATUS[t.status]}」，只有就绪的拣货单可修改拣货数量` }
      const picked = [], backorder = []
      for (const l of t.lines || []) {
        const input = (lines || []).find(x => x.productId === l.productId)
        const q = input ? Number(input.qty) : Number(l.qty)
        if (!Number.isFinite(q) || q < 0) return { ok: false, msg: '拣货数量必须为非负数字' }
        if (q > Number(l.qty)) return { ok: false, msg: `${this.productMap[l.productId]?.name} 本次拣货不能超过单据需求 ${l.qty} 件` }
        if (q > 0) picked.push({ ...l, orderedQty: Number(l.qty), qty: q })
        if (q < Number(l.qty)) backorder.push({ ...l, orderedQty: Number(l.qty), qty: Number(l.qty) - q })
      }
      if (!picked.length) return { ok: false, msg: '本次拣货数量不能全为 0' }
      const backQty = backorder.reduce((s, l) => s + l.qty, 0)
      if (!backQty) return this.validatePick(transferId)
      const snapshot = { lines: deepClone(t.lines), partial: t.partial, backorderId: t.backorderId, note: t.note }
      const backId = this.nextDoc(t.warehouse, 'PICK')
      this.db.transfers.unshift({
        id: backId, opType: '拣货', warehouse: t.warehouse, from: t.from, to: t.to,
        sourceDoc: t.sourceDoc, status: this.db.reservationMode === 'manual' ? 'pending' : 'ready',
        date: t.date, route: t.route || 'three_step', routeName: t.routeName || '三步发货（拣货→打包→交货）',
        backorder: true, note: `欠货回补单（由 ${t.id} 部分拣货生成）`, lines: backorder
      })
      t.lines = picked
      t.partial = true
      t.backorderId = backId
      t.note = `部分拣货，欠货 ${backQty} 件，回补单 ${backId}`
      const res = this.validatePick(transferId)
      if (!res.ok) {
        this.db.transfers = this.db.transfers.filter(x => x.id !== backId)
        Object.assign(t, snapshot)
        return res
      }
      this.addTimeline(t.sourceDoc, '部分拣货 / 欠货回补', `${transferId} 拣 ${picked.reduce((s, l) => s + l.qty, 0)} 件，欠货 ${backQty} 件已生成回补单 ${backId}`)
      return { ok: true, id: res.id, backorderId: backId, msg: `${res.msg}；欠货 ${backQty} 件已生成回补拣货单 ${backId}，补发完订单自动转「已交付」` }
    },

    // 拣货：库存 → 打包区（按 FIFO 下架策略取货）
    validatePick(transferId) {
      const t = this.db.transfers.find(x => x.id === transferId)
      if (!t) return { ok: false, msg: '拣货单不存在' }
      if (t.status !== 'ready') return { ok: false, msg: `状态为「${TRANSFER_STATUS[t.status]}」，需先预留库存` }
      const details = []
      for (const l of t.lines) {
        // 先释放本单预留，再按 FIFO 从可售货位扣减，避免预留量卡住自身拣货
        if (this.db.reservationMode === 'confirm') this.unreserve(l.productId, l.qty, t.warehouse)
        const res = this.deduct(l.productId, l.qty, { warehouse: t.warehouse, strategy: 'fifo', useReserved: false })
        if (!res.ok) return { ok: false, msg: `${this.productMap[l.productId]?.name} 库存不足，无法拣货` }
        for (const d of res.detail) {
          this.increase(l.productId, t.to, d.qty, d.batch)
          this.addMove('out', l.productId, d.qty, d.locationId, t.to, '拣货', t.id, t.date, `FIFO 从 ${d.locationId} 拣货`)
        }
        details.push(...res.detail)
      }
      t.status = 'done'
      t.pickDetails = details
      const packId = this.nextDoc(t.warehouse, 'PACK')
      this.db.transfers.unshift({
        id: packId, opType: '打包', warehouse: t.warehouse, from: t.to, to: `${t.warehouse}/出货区`,
        sourceDoc: t.sourceDoc, fromPickId: t.id, status: 'ready', date: t.date,
        route: t.route || 'three_step', routeName: t.routeName || '三步发货（拣货→打包→交货）',
        lines: deepClone(t.lines)
      })
      this.addTimeline(t.sourceDoc, '拣货完成', `${transferId} → 打包单 ${packId}（FIFO）`)
      this.persist()
      this.addLog('success', `拣货单 ${transferId} 完成（FIFO），生成打包单 ${packId}`)
      return { ok: true, id: packId, msg: `拣货完成，生成打包单 ${packId}` }
    },

    // 打包：打包区 → 出货区
    validatePack(transferId) {
      const t = this.db.transfers.find(x => x.id === transferId)
      if (!t) return { ok: false, msg: '打包单不存在' }
      if (t.status !== 'ready') return { ok: false, msg: `状态为「${TRANSFER_STATUS[t.status]}」，不能验证` }
      const packageId = this.nextId('pack')
      for (const l of t.lines) {
        const row = this.db.stocks.find(s => s.productId === l.productId && s.locationId === t.from)
        if (row && row.qty >= l.qty) row.qty -= l.qty
        this.increase(l.productId, t.to, l.qty)
        this.addMove('out', l.productId, l.qty, t.from, t.to, '打包', t.id, t.date, `装入包裹 ${packageId}`)
      }
      t.status = 'done'
      t.packageId = packageId
      const outId = this.nextDoc(t.warehouse, 'OUT')
      this.db.transfers.unshift({
        id: outId, opType: '交货单', warehouse: t.warehouse, from: t.to, to: '客户',
        sourceDoc: t.sourceDoc, fromPackId: t.id, status: 'ready', date: t.date,
        route: t.route || 'three_step', routeName: t.routeName || '三步发货（拣货→打包→交货）',
        lines: deepClone(t.lines), packageId
      })
      this.addTimeline(t.sourceDoc, '打包完成', `${transferId} → 包裹 ${packageId} → 交货单 ${outId}`)
      this.persist()
      this.addLog('success', `打包单 ${transferId} 完成，装入 ${packageId}，生成交货单 ${outId}`)
      return { ok: true, id: outId, msg: `打包完成（${packageId}），生成交货单 ${outId}` }
    },

    // 发货：出货区 → 客户；大件直发/一步发货为 库存 → 客户（FIFO 直接从货位出库并释放预留）
    validateDelivery(transferId) {
      const t = this.db.transfers.find(x => x.id === transferId)
      if (!t) return { ok: false, msg: '交货单不存在' }
      if (t.status !== 'ready') return { ok: false, msg: `状态为「${TRANSFER_STATUS[t.status]}」，不能验证` }
      if (t.directShip || t.from === `${t.warehouse}/库存`) {
        for (const l of t.lines) {
          if (this.db.reservationMode === 'confirm') this.unreserve(l.productId, l.qty, t.warehouse)
          const res = this.deduct(l.productId, l.qty, { warehouse: t.warehouse, strategy: 'fifo', useReserved: false })
          if (!res.ok) return { ok: false, msg: `${this.productMap[l.productId]?.name} 库存不足，无法执行${t.routeName || '大件直发'}` }
          for (const d of res.detail) {
            this.addMove('out', l.productId, d.qty, d.locationId, t.to, '交货单', t.id, t.date, `${t.routeName || '一步发货'}：直接从 ${d.locationId} 出库`)
          }
        }
      } else {
        for (const l of t.lines) {
          const row = this.db.stocks.find(s => s.productId === l.productId && s.locationId === t.from)
          if (row && row.qty >= l.qty) row.qty -= l.qty
          this.addMove('out', l.productId, l.qty, t.from, t.to, '交货单', t.id, t.date, '交付客户')
        }
      }
      t.status = 'done'
      const so = this.db.sales.find(s => s.id === t.sourceDoc)
      if (so) {
        this.syncSaleStatus(so.id)
        so.actualDeliveryDate = t.date || this.today()
        this.addTimeline(so.id, '交货验证', `${transferId}（${t.routeName || '三步发货'}）已出库，订单状态：${this.saleStatus(so.id)}；不代表客户签收`)
      }
      this.persist()
      this.addLog('success', `交货单 ${transferId} 完成（${t.routeName || '三步发货'}），货已交付客户`)
      return { ok: true, msg: `发货完成，销售订单状态：${so ? this.saleStatus(so.id) : '已交付'}` }
    },

    // 销售单关联单据（含部分发货欠货回补单及打包/交货下游链路）
    saleDocs(saleId) {
      const ids = new Set()
      const picks = this.db.transfers.filter(t => t.opType === '拣货' && t.sourceDoc === saleId)
      const packIds = this.db.transfers.filter(t => t.opType === '打包' && (picks.some(p => p.id === t.fromPickId || p.id === t.sourceDoc) || t.sourceDoc === saleId)).map(t => t.id)
      for (const t of this.db.transfers) {
        if (t.sourceDoc === saleId || packIds.includes(t.id) || packIds.includes(t.fromPackId)) ids.add(t.id)
      }
      return this.db.transfers.filter(t => ids.has(t.id))
    },

    // 销售订单交付状态（不含退货终态，退货见 saleStatus）
    saleDeliveryStatus(saleId) {
      const so = this.db.sales.find(s => s.id === saleId)
      if (!so) return '未知'
      if (so.status === 'cancel') return '已取消'
      if (so.status === 'draft') return '订单草稿'
      const docs = this.saleDocs(saleId)
      const delivered = {}
      for (const d of docs.filter(x => x.opType === '交货单' && x.status === 'done' && x.to === '客户')) {
        for (const l of d.lines || []) delivered[l.productId] = (delivered[l.productId] || 0) + Number(l.receivedQty ?? l.qty)
      }
      if (so.lines.every(l => (delivered[l.productId] || 0) >= l.qty)) return '已交付'
      if (so.lines.some(l => (delivered[l.productId] || 0) > 0)) return '部分发货'
      const pick = docs.find(x => x.opType === '拣货' && !['done', 'cancel'].includes(x.status))
      const pack = docs.find(x => x.opType === '打包' && !['done', 'cancel'].includes(x.status))
      const out = docs.find(x => x.opType === '交货单' && !['done', 'cancel'].includes(x.status))
      if (out && ['ready', 'pending'].includes(out.status)) return '待发货'
      if (pack && ['ready', 'pending'].includes(pack.status)) return '待打包'
      if (pick && ['ready', 'pending'].includes(pick.status)) return '拣货中'
      return '已确认'
    },

    // 取消销售订单：尚未发生拣货/打包/交货（含部分发货）时整单取消，并释放预留、同步取消下游单据
    cancelSale(saleId) {
      const so = this.db.sales.find(s => s.id === saleId)
      if (!so) return { ok: false, msg: '销售订单不存在' }
      if (so.status === 'cancel') return { ok: false, msg: '销售订单已取消' }
      const status = this.saleDeliveryStatus(saleId)
      if (['已交付', '部分发货'].includes(status)) {
        return { ok: false, msg: '已有货物交付客户，不能取消订单，请走客户退货流程' }
      }
      const docs = this.saleDocs(saleId)
      if (docs.some(t => t.status === 'done')) {
        return { ok: false, msg: '已有拣货/打包作业完成，不能整单取消；请先取消未验证单据或走客户退货' }
      }
      // 只有「确认时预留」且拣货未完成才占用预留，取消时按原仓库精确释放
      if (this.db.reservationMode === 'confirm' && !docs.some(t => t.opType === '拣货' && t.status === 'done')) {
        for (const l of so.lines) this.unreserve(l.productId, l.qty, so.warehouse)
      }
      for (const t of docs) t.status = 'cancel'
      so.status = 'cancel'
      this.addTimeline(saleId, '取消订单', `释放预留库存，${docs.length} 张关联单据同步取消`)
      this.persist()
      this.addLog('warning', `销售订单 ${saleId} 已取消，释放预留库存，${docs.length} 张关联单据同步取消`)
      return { ok: true, msg: `销售订单 ${saleId} 已取消，可用库存已释放，${docs.length} 张关联单据同步取消` }
    },

    // 手动预留 / 取消预留（对应 P3 预留策略）
    reserveTransfer(transferId) {
      const t = this.db.transfers.find(x => x.id === transferId)
      if (!t || !['pending', 'ready'].includes(t.status)) return { ok: false, msg: '单据状态不允许预留' }
      for (const l of t.lines) if (!this.reserve(l.productId, l.qty, t.warehouse)) return { ok: false, msg: `${this.productMap[l.productId]?.name} 库存不足，无法全部预留` }
      t.status = 'ready'
      this.persist()
      this.addLog('info', `${transferId} 已手动预留，转为就绪`)
      return { ok: true, msg: '预留成功，单据已就绪' }
    },
    unreserveTransfer(transferId) {
      const t = this.db.transfers.find(x => x.id === transferId)
      if (!t) return { ok: false, msg: '单据不存在' }
      for (const l of t.lines) this.unreserve(l.productId, l.qty)
      if (t.status === 'ready') t.status = 'pending'
      this.persist()
      this.addLog('info', `${transferId} 已取消预留`)
      return { ok: true, msg: '已取消预留' }
    },
    toggleStar(transferId) {
      const i = this.db.starred.indexOf(transferId)
      if (i >= 0) this.db.starred.splice(i, 1)
      else this.db.starred.push(transferId)
      this.persist()
      return { ok: true }
    },
    setReservationMode(mode) {
      this.db.reservationMode = mode
      this.persist()
      this.addLog('info', `预留方式改为：${{ confirm: '确认时', manual: '手动', before: '计划日期前' }[mode]}`)
      return { ok: true }
    },

    // 客户退货：多行退货 + 累计退货≤已交付−已退 + 成交价红冲 + 待仓库验收上架
    customerReturn({ deliveryId, lines, date, reason, responsible }) {
      const d = this.db.transfers.find(x => x.id === deliveryId)
      if (!d || d.opType !== '交货单' || d.status !== 'done') return { ok: false, msg: '只有已完成的交货单才能客户退货' }
      const rows = this.returnableOf(deliveryId)
      const valid = (lines || []).filter(l => Number(l.qty) > 0)
      if (!valid.length) return { ok: false, msg: '请填写要退回的数量' }
      // 合并同一产品的多行后校验累计退货上限
      const merged = {}
      for (const l of valid) merged[l.productId] = (merged[l.productId] || 0) + Number(l.qty)
      for (const [pid, qty] of Object.entries(merged)) {
        const row = rows.find(r => r.productId === pid)
        if (!row) return { ok: false, msg: '所选产品不属于该交货单' }
        if (qty > row.remaining) {
          return { ok: false, msg: `${this.productMap[pid]?.name || pid} 超出可退数量：已交付 ${row.delivered} 件，已退 ${row.returned} 件，剩余可退 ${row.remaining} 件` }
        }
      }
      const wh = d.warehouse
      const rcId = this.nextDoc(wh, 'IN')
      const rcLoc = `${wh}/收货质检区`
      const so = this.db.sales.find(s => s.id === d.sourceDoc) ||
        this.db.sales.find(s => this.saleDocs(s.id).some(x => x.id === deliveryId))
      const priceOf = (pid) => Number(so?.lines?.find(l => l.productId === pid)?.price ?? this.productMap[pid]?.price ?? 0)
      const opBy = responsible || this.currentOperator
      const totalQty = valid.reduce((s, l) => s + Number(l.qty), 0)
      const totalAmount = valid.reduce((s, l) => s + Number(l.qty) * priceOf(l.productId), 0)
      for (const l of valid) {
        const price = priceOf(l.productId)
        this.db.saleReturns.unshift({
          id: rcId, deliveryId, saleId: so?.id || '', customerId: so?.customerId || '',
          productId: l.productId, qty: Number(l.qty), price, amount: Number(l.qty) * price,
          date: date || this.today(), reason: reason || '',
          applicant: opBy, responsible: opBy, receiver: '', status: '待收货'
        })
      }
      // 退货收货单先待验收，验证收货时才增加质检区库存（避免重复入库）
      this.db.transfers.unshift({
        id: rcId, opType: '收货', warehouse: wh, from: '客户', to: rcLoc,
        sourceDoc: `退回${deliveryId}`, status: 'ready', date: date || this.today(),
        lines: valid.map(l => ({ productId: l.productId, qty: Number(l.qty) })),
        note: reason || '客户退货', applicant: opBy, responsible: '', qcResult: '良品上架'
      })
      if (so) {
        this.syncSaleStatus(so.id)
        this.addTimeline(so.id, '客户退货申请', `${rcId} 退货 ${valid.length} 行 / ${totalQty} 件，红冲 ¥${totalAmount.toFixed(2)}，订单终态：${this.saleStatus(so.id)}`)
      }
      this.persist()
      this.addLog('warning', `客户退货单 ${rcId}：${valid.length} 行共 ${totalQty} 件 / ¥${totalAmount.toFixed(2)}，待仓库验货质检`)
      return { ok: true, id: rcId, msg: `退货单 ${rcId} 已生成（${valid.length} 行 / ${totalQty} 件），订单状态：${so ? this.saleStatus(so.id) : '—'}` }
    },

    // ===== 调拨：直接内部调拨（一张单，无中转）=====
    internalTransfer({ productId, qty, from, to, date, note }) {
      const q = Number(qty)
      if (!q || q <= 0) return { ok: false, msg: '调拨数量必须大于 0' }
      if (!from || !to || from === to) return { ok: false, msg: '请选择不同的源库位与目标库位' }
      if (this.qtyAt(productId, from) < q) return { ok: false, msg: `源库位库存不足，当前仅 ${this.qtyAt(productId, from)}` }
      const wh = this.locationMap[from]?.warehouse || 'BJ'
      const id = this.nextDoc(wh, 'INT')
      const row = this.db.stocks.find(s => s.productId === productId && s.locationId === from)
      row.qty -= q
      this.increase(productId, to, q)
      this.addMove('out', productId, q, from, to, '内部调拨', id, date || this.today(), note || '直接内部调拨')
      this.db.transfers.unshift({
        id, opType: '内部调拨', warehouse: wh, from, to, sourceDoc: note || '',
        status: 'done', date: date || this.today(), lines: [{ productId, qty: q }], note
      })
      this.persist()
      this.addLog('info', `内部调拨 ${id}：${from} → ${to} ×${q}（无中转，验证即到）`)
      return { ok: true, id, msg: `调拨 ${id} 完成：${from} → ${to}` }
    },

    // ===== 跨仓补给（补货自）：经仓库间中转，多张单 =====
    replenish({ productId, qty, fromWarehouse, toWarehouse, date }) {
      const q = Number(qty)
      if (!q || q <= 0) return { ok: false, msg: '补货数量必须大于 0' }
      if (fromWarehouse === toWarehouse) return { ok: false, msg: '源仓与目标仓不能相同' }
      const target = this.warehouseMap[toWarehouse]
      if (!target?.supplyFrom || target.supplyFrom !== fromWarehouse) {
        return { ok: false, msg: `${target?.name || toWarehouse} 未设置「补货自 ${fromWarehouse}」` }
      }
      if (this.availableOf(productId) < q) return { ok: false, msg: `${this.productMap[productId]?.name} 可用库存不足，当前仅 ${this.availableOf(productId)}` }
      const d = date || this.today()
      const pickId = this.nextDoc(fromWarehouse, 'PICK')
      const packId = this.nextDoc(fromWarehouse, 'PACK')
      const outId = this.nextDoc(fromWarehouse, 'OUT')
      const inId = this.nextDoc(toWarehouse, 'IN')
      // 北京拣货 → 打包 → 发往中转（库存先离开北京）
      const res = this.deduct(productId, q, { warehouse: fromWarehouse, strategy: 'fifo' })
      if (!res.ok) return { ok: false, msg: `${this.productMap[productId]?.name} 在源仓库存不足，无法补给` }
      this.increase(productId, '仓库间中转', q)
      this.addMove('out', productId, q, res.detail[0]?.locationId || `${fromWarehouse}/库存`, '仓库间中转', '拣货', pickId, d, `补给${target.name}`)
      this.db.transfers.unshift(
        { id: pickId, opType: '拣货', warehouse: fromWarehouse, from: `${fromWarehouse}/库存`, to: '仓库间中转', sourceDoc: `${fromWarehouse}→${toWarehouse}`, status: 'done', date: d, lines: [{ productId, qty: q }] },
        { id: packId, opType: '打包', warehouse: fromWarehouse, from: `${fromWarehouse}/打包区`, to: `${fromWarehouse}/出货区`, sourceDoc: pickId, status: 'done', date: d, lines: [{ productId, qty: q }] },
        { id: outId, opType: '交货单', warehouse: fromWarehouse, from: `${fromWarehouse}/出货区`, to: '仓库间中转', sourceDoc: `${fromWarehouse}→${toWarehouse}`, status: 'done', date: d, lines: [{ productId, qty: q }] }
      )
      // 中转 → 目标仓收货（货到达，中转清空）
      const transitRow = this.db.stocks.find(s => s.productId === productId && s.locationId === '仓库间中转')
      if (transitRow) transitRow.qty -= q
      this.increase(productId, `${toWarehouse}/库存`, q, d)
      this.addMove('in', productId, q, '仓库间中转', `${toWarehouse}/库存`, '收货', inId, d, `北京补给到达${target.name}`)
      this.db.transfers.unshift({ id: inId, opType: '收货', warehouse: toWarehouse, from: '仓库间中转', to: `${toWarehouse}/库存`, sourceDoc: outId, status: 'done', date: d, lines: [{ productId, qty: q }] })
      this.persist()
      this.addLog('success', `跨仓补给完成：${fromWarehouse} → ${toWarehouse} ×${q}（经仓库间中转，4张单）`)
      return { ok: true, ids: [pickId, packId, outId, inId], msg: `补给完成：${fromWarehouse} → ${toWarehouse} ×${q}` }
    },

    // 取消调拨单：先判断原状态再释放预留，并同步下游单据与销售订单状态
    cancelTransfer(transferId) {
      const t = this.db.transfers.find(x => x.id === transferId)
      if (!t) return { ok: false, msg: '单据不存在' }
      if (t.status === 'done') return { ok: false, msg: '已完成的单据不能取消，请走退货流程' }
      if (t.status === 'cancel') return { ok: false, msg: '单据已取消' }
      const prevStatus = t.status
      const saleId = t.opType === '拣货' || t.opType === '交货单'
        ? t.sourceDoc
        : this.db.transfers.find(x => x.id === t.sourceDoc)?.sourceDoc
      const so = this.db.sales.find(s => s.id === saleId)
      // 关键：必须在改状态之前判断，否则释放预留分支永远不成立（拣货单与直发交货单均持有预留）
      const needUnreserve = prevStatus === 'ready' && this.db.reservationMode === 'confirm'
        && (t.opType === '拣货' || t.directShip)
      t.status = 'cancel'
      if (needUnreserve) {
        for (const l of t.lines) this.unreserve(l.productId, l.qty, t.warehouse)
      }
      // 只级联取消本单据的下游链路，不误伤同一订单的欠货回补单或直发单
      let cascaded = 0
      if (so) {
        const chain = new Set([t.id])
        if (t.opType === '拣货') {
          for (const d of this.saleDocs(so.id)) {
            if (d.opType === '打包' && (d.fromPickId === t.id || (!d.fromPickId && d.sourceDoc === t.sourceDoc))) chain.add(d.id)
          }
        } else if (t.opType === '打包') {
          for (const d of this.saleDocs(so.id)) {
            if (d.opType === '交货单' && d.fromPackId === t.id) chain.add(d.id)
          }
        }
        for (const d of this.saleDocs(so.id)) {
          if (chain.has(d.id) && !['done', 'cancel'].includes(d.status)) { d.status = 'cancel'; cascaded++ }
        }
        const docs = this.saleDocs(so.id)
        if (docs.length && docs.every(x => x.status === 'cancel')) so.status = 'cancel'
        else this.syncSaleStatus(so.id)
        this.addTimeline(so.id, '取消关联作业单', `${transferId} 已取消${needUnreserve ? '并释放预留' : ''}${cascaded ? `，级联取消 ${cascaded} 张下游单` : ''}，订单状态：${this.saleStatus(so.id)}`)
      }
      this.persist()
      this.addLog('warning', `${transferId} 已取消${needUnreserve ? '，预留库存已释放' : ''}${so ? `，销售单 ${so.id} 状态：${this.saleStatus(so.id)}` : ''}`)
      return { ok: true, msg: `单据已取消${needUnreserve ? '，预留库存已释放' : ''}${cascaded ? `，${cascaded} 张下游单据同步取消` : ''}${so && so.status === 'cancel' ? `，销售单 ${so.id} 已取消` : ''}` }
    },

    // ===== 库存直接操作（期初建账 / 盘点）=====
    directInbound({ productId, locationId, qty, date, note }) {
      if (!qty || qty <= 0) return { ok: false, msg: '数量必须大于 0' }
      const loc = locationId || 'BJ/库存'
      this.increase(productId, loc, qty, date || this.today())
      this.addMove('in', productId, Number(qty), '供应商', loc, '收货', 'DIRECT', date || this.today(), note || '期初建账/直接入库')
      this.persist()
      this.addLog('success', `新增库存：${this.productMap[productId]?.name} @${loc} +${qty}`)
      return { ok: true, msg: `新增库存成功，${loc} +${qty}` }
    },
    adjustStock(productId, locationId, delta, reason) {
      let row = this.db.stocks.find(s => s.productId === productId && s.locationId === locationId)
      if (!row) { row = { productId, locationId, qty: 0, reserved: 0, batch: '' }; this.db.stocks.push(row) }
      row.qty = Math.max(0, row.qty + Number(delta))
      this.addMove(delta >= 0 ? 'in' : 'out', productId, Math.abs(delta), delta >= 0 ? '库存损失' : locationId, delta >= 0 ? locationId : '库存损失', '盘点', 'ADJUST', this.today(), reason || '盘点调整')
      this.persist()
      this.addLog('info', `库存盘点：${this.productMap[productId]?.name} @${locationId} ${delta > 0 ? '+' : ''}${delta}`)
      return { ok: true, msg: '库存已调整' }
    },

    // ===== 基础档案 CRUD =====
    addProduct(data) {
      const id = this.nextMasterId('p', 4)
      this.products.unshift({ id: `KP-${id}`, image: '📦', weight: 10, ...data })
      this.persist(); this.addLog('success', `新增物料 ${id}：${data.name}`)
      return { ok: true, id: `KP-${id}`, msg: `物料 ${data.name} 已新增` }
    },
    updateProduct(id, data) {
      const p = this.products.find(x => x.id === id)
      if (!p) return { ok: false, msg: '物料不存在' }
      Object.assign(p, data); this.persist(); this.addLog('info', `更新物料 ${id}`)
      return { ok: true, msg: '物料已更新' }
    },
    deleteProduct(id) {
      const used = this.db.purchases.some(x => x.lines?.some(l => l.productId === id)) ||
        this.db.sales.some(x => x.lines?.some(l => l.productId === id)) ||
        this.db.stocks.some(x => x.productId === id && x.qty > 0)
      if (used) return { ok: false, msg: '该物料已被单据或库存引用，不能删除' }
      this.products = this.products.filter(x => x.id !== id); this.persist()
      return { ok: true, msg: '物料已删除' }
    },
    addSupplier(data) {
      const id = this.nextMasterId('s', 3)
      this.suppliers.unshift({ id, ...data }); this.persist()
      return { ok: true, id, msg: `供应商 ${data.name} 已新增` }
    },
    updateSupplier(id, data) {
      const s = this.suppliers.find(x => x.id === id)
      if (!s) return { ok: false, msg: '供应商不存在' }
      Object.assign(s, data); this.persist(); return { ok: true, msg: '供应商已更新' }
    },
    deleteSupplier(id) {
      if (this.db.purchases.some(x => x.supplierId === id)) return { ok: false, msg: '该供应商已被采购单引用，不能删除' }
      this.suppliers = this.suppliers.filter(x => x.id !== id); this.persist(); return { ok: true, msg: '已删除' }
    },
    addCustomer(data) {
      const id = this.nextMasterId('c', 3)
      this.customers.unshift({ id, ...data }); this.persist()
      return { ok: true, id, msg: `客户 ${data.name} 已新增` }
    },
    updateCustomer(id, data) {
      const c = this.customers.find(x => x.id === id)
      if (!c) return { ok: false, msg: '客户不存在' }
      Object.assign(c, data); this.persist(); return { ok: true, msg: '客户已更新' }
    },
    deleteCustomer(id) {
      if (this.db.sales.some(x => x.customerId === id)) return { ok: false, msg: '该客户已被销售单引用，不能删除' }
      this.customers = this.customers.filter(x => x.id !== id); this.persist(); return { ok: true, msg: '已删除' }
    },

    // ===== 仓库 / 库位 / 上架规则 CRUD =====
    addLocation(data) {
      const id = data.id || `${data.warehouse}/${data.name}`
      if (this.locations.some(l => l.id === id)) return { ok: false, msg: '库位编号已存在' }
      this.locations.push({ id, parent: null, storageCategory: '', barcode: '', type: '内部', ...data })
      this.persist(); this.addLog('success', `新建库位 ${id}`)
      return { ok: true, id, msg: `库位 ${id} 已创建` }
    },
    updateLocation(id, data) {
      const l = this.locations.find(x => x.id === id)
      if (!l) return { ok: false, msg: '库位不存在' }
      Object.assign(l, data); this.persist(); return { ok: true, msg: '库位已更新' }
    },
    deleteLocation(id) {
      if (this.db.stocks.some(s => s.locationId === id && s.qty > 0)) return { ok: false, msg: '该库位仍有库存，不能删除' }
      if (this.locations.some(l => l.parent === id)) return { ok: false, msg: '该库位下还有子库位，不能删除' }
      this.locations = this.locations.filter(l => l.id !== id); this.persist(); return { ok: true, msg: '库位已删除' }
    },
    addPutawayRule(data) {
      const id = this.nextId('r')
      this.putawayRules.push({ id, subLocation: '最近位置', storageCategory: '', priority: this.putawayRules.length + 1, ...data })
      this.persist(); this.addLog('success', `新建上架规则 ${id}`)
      return { ok: true, id, msg: `上架规则 ${id} 已创建` }
    },
    updatePutawayRule(id, data) {
      const r = this.putawayRules.find(x => x.id === id)
      if (!r) return { ok: false, msg: '规则不存在' }
      Object.assign(r, data); this.persist(); return { ok: true, msg: '规则已更新' }
    },
    deletePutawayRule(id) {
      this.putawayRules = this.putawayRules.filter(r => r.id !== id); this.persist(); return { ok: true, msg: '规则已删除' }
    },

    // ===== 数据备份与恢复 =====
    exportData() {
      return JSON.stringify({
        app: APP_NAME, version: 3, exportedAt: new Date().toISOString(),
        products: this.products, suppliers: this.suppliers, customers: this.customers,
        warehouses: this.warehouses, locations: this.locations,
        storageCategories: this.storageCategories, putawayRules: this.putawayRules,
        db: this.db
      }, null, 2)
    },
    importData(text) {
      try {
        const data = normalizeConfig(JSON.parse(text))
        if (!data.db || !Array.isArray(data.db.stocks) || !Array.isArray(data.db.transfers)) {
          return { ok: false, msg: '文件格式不正确：缺少库存或调拨数据' }
        }
        this.products = Array.isArray(data.products) && data.products.length ? data.products : deepClone(seedProducts)
        this.suppliers = Array.isArray(data.suppliers) ? data.suppliers : deepClone(seedSuppliers)
        this.customers = Array.isArray(data.customers) ? data.customers : deepClone(seedCustomers)
        this.warehouses = Array.isArray(data.warehouses) && data.warehouses.length ? data.warehouses : deepClone(seedWarehouses)
        this.locations = Array.isArray(data.locations) && data.locations.length ? data.locations : deepClone(seedLocations)
        this.storageCategories = Array.isArray(data.storageCategories) ? data.storageCategories : deepClone(seedStorageCategories)
        this.putawayRules = Array.isArray(data.putawayRules) ? data.putawayRules : deepClone(seedPutawayRules)
        this.db = mergeDB(data.db)
        this.persist(); this.logs = []
        this.addLog('success', `数据导入成功：${this.db.transfers.length} 张调拨单、${this.db.moves.length} 条移动历史`)
        return { ok: true, msg: `导入成功：${this.db.transfers.length} 张调拨单、${this.db.moves.length} 条流水` }
      } catch (e) { return { ok: false, msg: 'JSON 解析失败：' + e.message } }
    },

    // ===== 流程自检（覆盖 P3 全链路）=====
    runFlowTest() {
      const results = [
        { step: '1. 多仓与库位', ok: this.warehouses.length === 3 && this.locations.length >= 20, detail: `${this.warehouses.length} 个仓库 / ${this.locations.length} 个库位，层级与类型完整` },
        { step: '2. 上架规则', ok: this.putawayRules.length === 5 && this.storageCategories.length === 4 && this.putawayRules.every(r => !!r.storageCategory) && this.storageCategories.every(s => Number(s.maxWeight) > 0), detail: `${this.putawayRules.length} 条上架规则绑定 ${this.storageCategories.length} 个存储类别（承重/容量/混放完整）` },
        { step: '3. 两步收货', ok: !!this.db.transfers.find(t => t.opType === '收货' && t.status === 'done'), detail: '收货 → 收货质检区 → 上架 → 货位' },
        { step: '4. 三步发货', ok: ['拣货', '打包', '交货单'].every(op => this.db.transfers.some(t => t.opType === op && t.status === 'done')), detail: '拣货 → 打包 → 交货单逐张生成' },
        { step: '5. 调拨状态机', ok: Object.keys(TRANSFER_STATUS).length === 6, detail: '草稿/等待其他作业/正在等待/就绪/已完成/已取消 六态' },
        { step: '6. 预留策略', ok: ['confirm', 'manual', 'before'].includes(this.db.reservationMode), detail: `当前预留方式：${this.db.reservationMode}` },
        { step: '7. 跨仓补给', ok: this.warehouseMap.GZ?.supplyFrom === 'BJ', detail: '广州科普基地仓「补货自」北京科普器材主仓，经中转库位' },
        { step: '8. 退货流向', ok: this.db.transfers.some(t => t.opType === '交货单' && t.to === '供应商'), detail: '退供应商用交货单退货类型 BJ/OUT/（P3 第3章/第7章），界面显示「采购退货」；客户退回质检区再上架' },
        { step: '9. 库存报表', ok: this.stockByLocation().length > 0 && this.moveAnalysis.length > 0, detail: '按位置统计库存 + 移动分析可用' },
        { step: '10. 数据持久化', ok: !!localStorage.getItem(STORAGE_KEY), detail: 'localStorage 读写正常，刷新保留' }
      ]
      const passed = results.filter(r => r.ok).length
      this.addLog(passed === results.length ? 'success' : 'error', `流程自检：${passed}/${results.length} 项通过`)
      return { results, passed, total: results.length, allPass: passed === results.length }
    },

    resetData() {
      this.db = defaultDB()
      this.products = deepClone(seedProducts); this.suppliers = deepClone(seedSuppliers)
      this.customers = deepClone(seedCustomers); this.warehouses = deepClone(seedWarehouses)
      this.locations = deepClone(seedLocations); this.storageCategories = deepClone(seedStorageCategories)
      this.putawayRules = deepClone(seedPutawayRules)
      this.persist(); this.logs = []
      this.addLog('info', '演示数据已重置为星河科普 3 仓初始状态')
    }
  }
})
