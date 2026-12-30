// 种子数据：业务流程参照 P3《真实业务场景 - 仓库、库位与多步收发货路线 - 基于 Odoo 20》
// 场景：星河科普 · 科普器材与科普活动物资
//  北京科普器材主仓(BJ) / 上海科普活动分仓(SH) / 广州科普基地仓(GZ)
// 纯前端实现，不依赖 Odoo

// ===== 产品（科普器材与科普活动物资，含类别/重量，用于上架规则与容量判断）=====
export const products = [
  { id: 'KP-C01', name: '学生生物显微镜', category: '科普器材/光学仪器', price: 760, unit: '台', safety: 10, weight: 18, image: '🔬' },
  { id: 'KP-D140', name: '天文观测望远镜 1.4m', category: '科普活动/展陈物资', price: 1450, unit: '台', safety: 5, weight: 42, image: '🔭' },
  { id: 'KP-K03', name: '折叠科普展架', category: '科普活动/展陈物资', price: 380, unit: '套', safety: 8, weight: 24, image: '🪧' },
  { id: 'KP-M360', name: '移动式科普体验舱 3.6m', category: '科普活动/大件设备', price: 6800, unit: '套', safety: 1, weight: 120, image: '🚀' },
  { id: 'KP-P04', name: '四人位科普实验台', category: '科普活动/互动装置', price: 2100, unit: '套', safety: 2, weight: 65, image: '🧪' },
  { id: 'KP-A02', name: '机器人套件控制盒', category: '科普器材/配件耗材', price: 260, unit: '个', safety: 15, weight: 6, image: '🤖' },
  { id: 'KP-T01', name: '科普活动耗材包', category: '科普器材/配件耗材', price: 32, unit: '包', safety: 50, weight: 2, image: '📦' }
]

// ===== 供应商 / 客户 =====
export const suppliers = [
  { id: 'S001', name: '北京星仪光学仪器厂', contact: '王经理', phone: '010-5228 1200', code: 'XY', score: 92, scoreNote: '镜片质量稳定、到货准时，偶有包装破损' },
  { id: 'S002', name: '南京科展科普设备有限公司', contact: '李经理', phone: '025-6655 3300', code: 'KZ', score: 86, scoreNote: '大件设备质量合格，到货期偶有延迟' }
]

export const customers = [
  { id: 'C001', name: '北京市科学技术馆', contact: '展教部·赵主任', phone: '010-6890 3311', address: '北京科技馆展教中心' },
  { id: 'C002', name: '上海青少年科普活动中心', contact: '活动部·钱老师', phone: '021-6322 8080', address: '浦东科普活动园区' },
  { id: 'C003', name: '广州科普活动基地', contact: '运营处·孙主任', phone: '020-6660 7788', address: '黄埔科普基地' }
]

// ===== 仓库（简称即单号前缀）=====
export const warehouses = [
  { code: 'BJ', name: '北京科普器材主仓', address: '星河科普·北京亦庄科普器材中心仓（科创大道1288号）', inboundSteps: 2, outboundSteps: 3, supplyFrom: null, color: '#1677ff' },
  { code: 'SH', name: '上海科普活动分仓', address: '上海闵行区申长路（科普活动物资前置仓）', inboundSteps: 1, outboundSteps: 1, supplyFrom: null, color: '#52c41a' },
  { code: 'GZ', name: '广州科普基地仓', address: '广州黄埔区科学大道（华南科普活动基地仓）', inboundSteps: 1, outboundSteps: 1, supplyFrom: 'BJ', color: '#fa8c16' }
]

// ===== 库位层级（区 → 货位）=====
// type: 虚拟 / 内部 / 收货质检 / 打包 / 出货 / 中转 / 客户 / 供应商
export const locations = [
  // 北京科普器材主仓
  { id: 'BJ/库存', name: 'BJ/库存', warehouse: 'BJ', type: '虚拟', parent: null, storageCategory: '', barcode: '' },
  { id: 'BJ/库存/A区-光学仪器货架', name: 'BJ/库存/A区-光学仪器货架', warehouse: 'BJ', type: '虚拟', parent: 'BJ/库存', storageCategory: '', barcode: '' },
  { id: 'BJ/库存/A区-光学仪器货架/A-01', name: 'BJ/库存/A-01', warehouse: 'BJ', type: '内部', parent: 'BJ/库存/A区-光学仪器货架', storageCategory: '光学仪器货架位', barcode: 'BJ-A-01' },
  { id: 'BJ/库存/A区-光学仪器货架/A-02', name: 'BJ/库存/A-02', warehouse: 'BJ', type: '内部', parent: 'BJ/库存/A区-光学仪器货架', storageCategory: '光学仪器货架位', barcode: 'BJ-A-02' },
  { id: 'BJ/库存/A区-光学仪器货架/A-03', name: 'BJ/库存/A-03', warehouse: 'BJ', type: '内部', parent: 'BJ/库存/A区-光学仪器货架', storageCategory: '光学仪器货架位', barcode: 'BJ-A-03' },
  { id: 'BJ/库存/B区-活动物资托盘', name: 'BJ/库存/B区-活动物资托盘', warehouse: 'BJ', type: '虚拟', parent: 'BJ/库存', storageCategory: '', barcode: '' },
  { id: 'BJ/库存/B区-活动物资托盘/B-01', name: 'BJ/库存/B-01', warehouse: 'BJ', type: '内部', parent: 'BJ/库存/B区-活动物资托盘', storageCategory: '活动物资托盘位', barcode: 'BJ-B-01' },
  { id: 'BJ/库存/B区-活动物资托盘/B-02', name: 'BJ/库存/B-02', warehouse: 'BJ', type: '内部', parent: 'BJ/库存/B区-活动物资托盘', storageCategory: '活动物资托盘位', barcode: 'BJ-B-02' },
  { id: 'BJ/库存/B区-活动物资托盘/B-03', name: 'BJ/库存/B-03', warehouse: 'BJ', type: '内部', parent: 'BJ/库存/B区-活动物资托盘', storageCategory: '活动物资托盘位', barcode: 'BJ-B-03' },
  { id: 'BJ/库存/C区-大件设备', name: 'BJ/库存/C区-大件设备', warehouse: 'BJ', type: '内部', parent: 'BJ/库存', storageCategory: '大件设备位', barcode: 'BJ-C' },
  { id: 'BJ/库存/D区-配件耗材', name: 'BJ/库存/D区-配件耗材', warehouse: 'BJ', type: '内部', parent: 'BJ/库存', storageCategory: '配件耗材位', barcode: 'BJ-D' },
  { id: 'BJ/收货质检区', name: 'BJ/收货质检区', warehouse: 'BJ', type: '收货质检', parent: null, storageCategory: '', barcode: 'BJ-IN' },
  { id: 'BJ/打包区', name: 'BJ/打包区', warehouse: 'BJ', type: '打包', parent: null, storageCategory: '', barcode: 'BJ-PACK' },
  { id: 'BJ/出货区', name: 'BJ/出货区', warehouse: 'BJ', type: '出货', parent: null, storageCategory: '', barcode: 'BJ-OUT' },
  // 上海科普活动分仓
  { id: 'SH/库存', name: 'SH/库存', warehouse: 'SH', type: '内部', parent: null, storageCategory: '', barcode: 'SH-STOCK' },
  { id: 'SH/进货', name: 'SH/进货', warehouse: 'SH', type: '收货质检', parent: null, storageCategory: '', barcode: 'SH-IN' },
  // 广州科普基地仓
  { id: 'GZ/库存', name: 'GZ/库存', warehouse: 'GZ', type: '内部', parent: null, storageCategory: '', barcode: 'GZ-STOCK' },
  { id: 'GZ/进货', name: 'GZ/进货', warehouse: 'GZ', type: '收货质检', parent: null, storageCategory: '', barcode: 'GZ-IN' },
  // 中转与虚拟位置
  { id: '仓库间中转', name: '仓库间中转（在途）', warehouse: '', type: '中转', parent: null, storageCategory: '', barcode: '' },
  { id: '供应商', name: '供应商', warehouse: '', type: '供应商', parent: null, storageCategory: '', barcode: '' },
  { id: '客户', name: '客户', warehouse: '', type: '客户', parent: null, storageCategory: '', barcode: '' },
  { id: '库存损失', name: '库存损失', warehouse: '', type: '库存损失', parent: null, storageCategory: '', barcode: '' }
]

// ===== 存储类别（承重 / 混放 / 按产品容量）=====
export const storageCategories = [
  { id: 'SC01', name: '光学仪器货架位', maxWeight: 600, allowNew: '允许混放', capacity: { 'KP-C01': 24 }, note: '显微镜每格最多24台' },
  { id: 'SC02', name: '活动物资托盘位', maxWeight: 900, allowNew: '位置内产品相同时', capacity: { 'KP-K03': 12 }, note: '折叠科普展架每格最多12套' },
  { id: 'SC03', name: '大件设备位', maxWeight: 1500, allowNew: '位置为空时', capacity: { 'KP-M360': 6, 'KP-P04': 12 }, note: '按设备托盘承重，不混放；体验舱最多6套、实验台最多12套' },
  { id: 'SC04', name: '配件耗材位', maxWeight: 600, allowNew: '允许混放', capacity: { 'KP-A02': 120, 'KP-T01': 200 }, note: '按货架承重设置；允许同类耗材混放；控制盒最多120个、耗材包最多200包' }
]

// ===== 上架规则（产品类别 → 存储到 + 子位置策略）=====
export const putawayRules = [
  { id: 'R01', category: '科普器材/光学仪器', storageTo: 'BJ/库存/A区-光学仪器货架', subLocation: '最近位置', storageCategory: '光学仪器货架位', priority: 1 },
  { id: 'R02', category: '科普活动/展陈物资', storageTo: 'BJ/库存/B区-活动物资托盘', subLocation: '最近位置', storageCategory: '活动物资托盘位', priority: 2 },
  { id: 'R03', category: '科普活动/互动装置', storageTo: 'BJ/库存/B区-活动物资托盘', subLocation: '最近位置', storageCategory: '活动物资托盘位', priority: 3 },
  { id: 'R04', category: '科普活动/大件设备', storageTo: 'BJ/库存/C区-大件设备', subLocation: '否', storageCategory: '大件设备位', priority: 4 },
  { id: 'R05', category: '科普器材/配件耗材', storageTo: 'BJ/库存/D区-配件耗材', subLocation: '否', storageCategory: '配件耗材位', priority: 5 }
]

// ===== 出库路线（P3 第 5 章：路线优先级 订单行 > 产品 > 类别 > 仓库）=====
export const deliveryRoutes = [
  { code: 'three_step', name: '三步发货（拣货→打包→交货）', steps: 3, priority: 50, desc: 'BJ 主仓默认：库存 → 打包区 → 出货区 → 客户' },
  { code: 'one_step', name: '一步发货（直接交货）', steps: 1, priority: 50, desc: 'SH/GZ 分仓默认：库存 → 客户，一张交货单完成' },
  { code: 'bulk_direct', name: '大件直发（一步出库）', steps: 1, priority: 20, categories: ['科普活动/大件设备'], products: ['KP-M360'], desc: 'P3 第 5 章：大件不进打包区，交货单直接从库存 → 客户；可挂产品类别/产品/订单行' }
]

// ===== 下架策略（先进先出 / 后进先出 / 最近位置）=====
export const removalStrategies = [
  { key: 'fifo', name: '先进先出（FIFO）', desc: '按入库批次从早到晚取货，默认策略' },
  { key: 'lifo', name: '后进先出（LIFO）', desc: '按入库批次从晚到早取货' },
  { key: 'location', name: '最近位置', desc: '按库位完整名称排序取货' }
]

// ===== 期初库存 =====
export const initialStocks = [
  { productId: 'KP-C01', locationId: 'BJ/库存/A区-光学仪器货架/A-01', qty: 24, batch: '2026-10-16' },
  { productId: 'KP-C01', locationId: 'BJ/库存/A区-光学仪器货架/A-02', qty: 6, batch: '2026-10-16' },
  { productId: 'KP-K03', locationId: 'BJ/库存/B区-活动物资托盘/B-01', qty: 10, batch: '2026-10-16' },
  { productId: 'KP-D140', locationId: 'BJ/库存/B区-活动物资托盘/B-03', qty: 12, batch: '2026-10-16' },
  { productId: 'KP-M360', locationId: 'BJ/库存/C区-大件设备', qty: 3, batch: '2026-10-16' },
  { productId: 'KP-P04', locationId: 'BJ/库存/C区-大件设备', qty: 8, batch: '2026-10-16' },
  { productId: 'KP-A02', locationId: 'BJ/库存/D区-配件耗材', qty: 40, batch: '2026-10-16' },
  { productId: 'KP-T01', locationId: 'BJ/库存/D区-配件耗材', qty: 60, batch: '2026-10-16' },
  // 广州科普基地仓期初
  { productId: 'KP-C01', locationId: 'GZ/库存', qty: 18, batch: '2026-10-16' }
]

// ===== 期初单据（演示多步流程）=====
export const initialPurchases = [
  {
    id: 'P00021', supplierId: 'S001', warehouse: 'BJ', date: '2026-10-16',
    status: 'returned', note: '星仪光学到货，两步收货已完成，质检不合格退货 2 台', supplierDoc: 'XY-2610-077',
    lines: [
      { productId: 'KP-C01', qty: 30, orderedQty: 30, receivedQty: 30, returnedQty: 2, closedQty: 0, price: 760 },
      { productId: 'KP-K03', qty: 20, orderedQty: 20, receivedQty: 20, returnedQty: 0, closedQty: 0, price: 380 },
      { productId: 'KP-D140', qty: 10, orderedQty: 10, receivedQty: 10, returnedQty: 0, closedQty: 0, price: 1450 },
      { productId: 'KP-T01', qty: 50, orderedQty: 50, receivedQty: 50, returnedQty: 0, closedQty: 0, price: 32 }
    ]
  }
]

export const initialSales = [
  {
    id: 'S00036', customerId: 'C001', warehouse: 'BJ', date: '2026-10-20',
    status: 'delivered', note: '北京科技馆科普活动物资，三步发货已交付', customerDoc: 'KJG-PO-26102',
    lines: [
      { productId: 'KP-C01', qty: 20, price: 760 },
      { productId: 'KP-K03', qty: 8, price: 380 },
      { productId: 'KP-D140', qty: 8, price: 1450 },
      { productId: 'KP-A02', qty: 16, price: 260 }
    ]
  }
]

// 已完成的多步调拨单（用于报表与移动历史演示）
export const initialTransfers = [
  { id: 'BJ/IN/00001', opType: '收货', warehouse: 'BJ', from: '供应商', to: 'BJ/收货质检区', sourceDoc: 'P00021', status: 'done', date: '2026-10-16', lines: [{ productId: 'KP-C01', orderedQty: 30, receivedQty: 30, qty: 30 }, { productId: 'KP-K03', orderedQty: 20, receivedQty: 20, qty: 20 }, { productId: 'KP-D140', orderedQty: 10, receivedQty: 10, qty: 10 }, { productId: 'KP-T01', orderedQty: 50, receivedQty: 50, qty: 50 }] },
  { id: 'BJ/OUT/00001', opType: '交货单', warehouse: 'BJ', from: 'BJ/收货质检区', to: '供应商', sourceDoc: '退回BJ/IN/00001', status: 'done', date: '2026-10-16', lines: [{ productId: 'KP-C01', qty: 2 }], note: '质检不合格退供应商' },
  { id: 'BJ/STOR/00001', opType: '上架', warehouse: 'BJ', from: 'BJ/收货质检区', to: 'BJ/库存', sourceDoc: 'BJ/IN/00001', status: 'done', date: '2026-10-16', lines: [{ productId: 'KP-C01', qty: 28 }, { productId: 'KP-K03', qty: 20 }, { productId: 'KP-D140', qty: 10 }, { productId: 'KP-T01', qty: 50 }] },
  { id: 'BJ/PICK/00001', opType: '拣货', warehouse: 'BJ', from: 'BJ/库存', to: 'BJ/打包区', sourceDoc: 'S00036', status: 'done', date: '2026-10-20', lines: [{ productId: 'KP-C01', qty: 20 }, { productId: 'KP-K03', qty: 8 }, { productId: 'KP-D140', qty: 8 }, { productId: 'KP-A02', qty: 16 }] },
  { id: 'BJ/PACK/00001', opType: '打包', warehouse: 'BJ', from: 'BJ/打包区', to: 'BJ/出货区', sourceDoc: 'BJ/PICK/00001', status: 'done', date: '2026-10-20', lines: [{ productId: 'KP-C01', qty: 20 }, { productId: 'KP-K03', qty: 8 }, { productId: 'KP-D140', qty: 8 }, { productId: 'KP-A02', qty: 16 }], packageId: 'PACK0000002' },
  { id: 'BJ/OUT/00002', opType: '交货单', warehouse: 'BJ', from: 'BJ/出货区', to: '客户', sourceDoc: 'S00036', status: 'done', date: '2026-10-20', lines: [{ productId: 'KP-C01', qty: 20 }, { productId: 'KP-K03', qty: 8 }, { productId: 'KP-D140', qty: 8 }, { productId: 'KP-A02', qty: 16 }], packageId: 'PACK0000002' }
]

// ===== 作业类型（单号前缀 + 默认库位 + 退货类型）=====
export const operationTypes = [
  { key: 'receipt', name: '收货', prefix: 'IN', from: '供应商', to: 'BJ/收货质检区', returnType: 'delivery', warehouse: 'BJ' },
  { key: 'putaway', name: '上架', prefix: 'STOR', from: 'BJ/收货质检区', to: 'BJ/库存', warehouse: 'BJ' },
  { key: 'pick', name: '拣货', prefix: 'PICK', from: 'BJ/库存', to: 'BJ/打包区', reservation: '确认时', warehouse: 'BJ' },
  { key: 'pack', name: '打包', prefix: 'PACK', from: 'BJ/打包区', to: 'BJ/出货区', warehouse: 'BJ' },
  { key: 'delivery', name: '交货单', prefix: 'OUT', from: 'BJ/出货区', to: '客户', returnType: 'receipt', warehouse: 'BJ' },
  { key: 'internal', name: '内部调拨', prefix: 'INT', from: 'BJ/库存', to: 'SH/库存', warehouse: 'BJ' },
  { key: 'replenish', name: '补给', prefix: 'RPL', from: 'BJ/库存', to: '仓库间中转', warehouse: 'BJ' }
]

// 四个角色（科普活动物资保障项目组 + 图2分组要求）
export const roles = [
  { key: 'stock', name: '库存', desc: '建仓与库位规划、上架规则、收货上架、拣货打包交货、调拨与库存报表', icon: 'Box', color: '#1677ff', person: '白璇' },
  { key: 'purchase', name: '采购', desc: '科普器材采购订单、供应商档案、确认到货与采购退货', icon: 'ShoppingCart', color: '#52c41a', person: '林慧仪' },
  { key: 'sale', name: '销售', desc: '科普活动物资领用/销售订单、客户档案、三步发货与客户退货', icon: 'TrendCharts', color: '#fa8c16', person: '姚瑜巧' },
  { key: 'test', name: '应用部署', desc: '负责全流程自检、状态校验、数据备份与上线部署', icon: 'Monitor', color: '#722ed1', person: '曾子萱' }
]

// 每个角色登录后的主页
export const roleHome = {
  stock: '/warehouse',
  purchase: '/receiving',
  sale: '/sales-workbench',
  test: '/testdeploy'
}

// 演示账号：密码统一 123456
export const accounts = [
  { username: 'stock', password: '123456', role: 'stock', name: '白璇（库存）' },
  { username: 'purchase', password: '123456', role: 'purchase', name: '林慧仪（采购）' },
  { username: 'sale', password: '123456', role: 'sale', name: '姚瑜巧（销售）' },
  { username: 'test', password: '123456', role: 'test', name: '曾子萱（应用部署）' }
]
