export function money(n) {
  return '¥' + Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// 业务日期：与 store.today() 一致，取固定基准日（保存在 localStorage 快照中，手动推进才变化）
export function today() {
  try {
    const raw = localStorage.getItem('erp_inventory_db_v9')
    if (raw) {
      const data = JSON.parse(raw)
      if (data?.db?.businessDate) return data.db.businessDate
    }
  } catch (e) {}
  return '2026-10-23'
}

// 界面作业文案：底层为 P3 手册的「交货单」，退供应商时界面显示为「采购退货」
export function opLabel(t) {
  if (!t) return ''
  if (t.to === '供应商' && (t.opType === '交货单' || t.opType === '采购退货单')) {
    return t.businessSource === '客户退货' ? '退供应商' : '采购退货'
  }
  return t.opType
}

export function statusLabel(s) {
  return {
    draft: '草稿', waiting: '等待其他作业', pending: '正在等待', ready: '就绪', done: '已完成', cancel: '已取消',
    confirm: '已确认', delivered: '已交付', partial: '部分发货',
    returned: '已退货', partial_return: '部分退货', closed: '已关闭'
  }[s] || s
}

export function statusType(s) {
  return {
    draft: 'info', waiting: 'warning', pending: 'warning', ready: 'primary', done: 'success', cancel: 'danger',
    confirm: 'success', delivered: 'success', partial: 'warning',
    returned: 'danger', partial_return: 'warning', closed: 'info'
  }[s] || 'info'
}

export function opTypeColor(op) {
  const map = {
    '收货': '#1677ff', '采购收货': '#1677ff', '客户退货收货': '#f56c6c', '中转收货': '#8c8c8c',
    '上架': '#13c2c2', '拣货': '#fa8c16', '打包': '#722ed1',
    '交货单': '#52c41a', '客户交货': '#52c41a', '采购退货': '#fa8c16',
    '采购退货单': '#fa8c16', '退供应商': '#eb2f96', '客户退货转退供应商': '#eb2f96', '质量异常单': '#f56c6c', '内部调拨': '#2f54eb', '补给': '#eb2f96', '盘点': '#8c8c8c'
  }
  return map[op] || '#64748b'
}
