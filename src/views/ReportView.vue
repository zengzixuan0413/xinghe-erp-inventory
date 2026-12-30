<template>
  <div>
    <h2 class="page-title">报表分析</h2>
    <p class="page-desc">进销存汇总、销售分析（按客户/产品/仓库）、客户退货统计、移动分析与库存资金构成。采购按实收行汇总毛入库金额并按 PO 行成交价冲减退货得到净入库金额；销售出库与退货红冲按单据行成交价计算，不受产品档案当前价调整影响；库存资金按产品档案价估算。</p>

    <el-row :gutter="16">
      <el-col :xs="24" :sm="12" :md="6" v-for="c in cards" :key="c.label">
        <el-card shadow="hover"><div class="stat-card">
          <div class="stat-icon" :style="{ background: c.color }"><el-icon :size="24"><component :is="c.icon" /></el-icon></div>
          <div><div class="stat-value">{{ c.value }}</div><div class="stat-label">{{ c.label }}</div></div>
        </div></el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16" class="mt16">
      <el-col :md="16">
        <el-card shadow="never">
          <template #header>
            <div class="toolbar" style="margin:0">
              <span style="font-weight:600">出入库趋势（按已完成单据业务日期 + 来源方向）</span>
              <div class="spacer"></div>
              <el-tag type="info" size="small" effect="plain">采购入库 {{ trendTotals.in }} / 客户退货收货 {{ trendTotals.customerReturn }} / 客户交货 {{ trendTotals.delivery }} / 采购退货 {{ trendTotals.purchaseReturn }}</el-tag>
            </div>
          </template>
          <div ref="trendEl" style="height:290px"></div>
          <div class="hint">口径：采购收货 = 上架 + 采购退货；拣货 = 打包 = 客户交货；客户退货收货单独统计。</div>
        </el-card>
      </el-col>
      <el-col :md="8">
        <el-card shadow="never">
          <template #header>库存资金按仓库构成</template>
          <div ref="pieEl" style="height:290px"></div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16" class="mt16">
      <el-col :md="12">
        <el-card shadow="never">
          <template #header>
            <div class="toolbar" style="margin:0">
              <span>进销存业务汇总（多步）</span>
              <div class="spacer"></div>
              <el-button size="small" :icon="Download" @click="exportCsv">导出 CSV</el-button>
              <el-button size="small" :icon="Printer" @click="printReport">打印</el-button>
            </div>
          </template>
          <el-descriptions :column="1" border size="small">
            <el-descriptions-item label="已入库采购单">{{ r.purchaseCount }} 张 / {{ r.purchaseQty }} 件</el-descriptions-item>
            <el-descriptions-item label="采购毛入库金额（按成交价）">{{ money(r.purchaseAmount) }}</el-descriptions-item>
            <el-descriptions-item label="采购退货冲减 / 净入库金额">{{ money(r.purchaseReturnAmount) }} / {{ money(r.purchaseNetAmount) }}</el-descriptions-item>
            <el-descriptions-item label="已交付销售单">{{ r.saleCount }} 张 / {{ r.saleQty }} 件</el-descriptions-item>
            <el-descriptions-item label="销售出库金额（按成交价）">{{ money(r.saleAmount) }}</el-descriptions-item>
            <el-descriptions-item label="客户退货红冲金额">{{ money(r.saleReturnAmount) }}（{{ r.returnInQty }} 件）</el-descriptions-item>
            <el-descriptions-item label="销售净额（出库−退货红冲）">{{ money(r.saleNetAmount) }}</el-descriptions-item>
            <el-descriptions-item label="销售完成率 / 退货率 / 超期订单">{{ a.completionRate }}% / {{ a.returnRate }}% / {{ r.overdueCount }} 张</el-descriptions-item>
            <el-descriptions-item label="已完成的调拨单">{{ r.transferCount }} 张</el-descriptions-item>
            <el-descriptions-item label="采购退货（退供应商）">{{ r.returnOutQty }} 件</el-descriptions-item>
            <el-descriptions-item label="在手 / 已预留 / 仓库间中转">{{ r.stockQty }} / {{ r.reservedQty }} / {{ r.inTransitQty }} 件</el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>
      <el-col :md="12">
        <el-card shadow="never">
          <template #header>
            <span>移动分析（按作业类型汇总）</span>
          </template>
          <el-table :data="store.moveAnalysis" border size="small">
            <el-table-column prop="opType" label="作业类型">
              <template #default="{row}"><el-tag size="small" :color="opColor(row.opType)" style="color:#fff;border:none">{{ row.opType }}</el-tag></template>
            </el-table-column>
            <el-table-column prop="count" label="单据数" width="90" />
            <el-table-column prop="qty" label="件数" width="90" />
          </el-table>
          <el-alert type="info" :closable="false" show-icon style="margin-top:12px"
            title="采购收货 = 上架 + 采购退货；拣货 = 打包 = 客户交货；客户退货收货单独统计。不满足则说明有单据卡在中间。" />
          <el-divider content-position="left">库存资金占用 TOP 5</el-divider>
          <div v-for="(p, i) in topStock" :key="p.id" class="bar-row">
            <span class="bar-index">{{ i + 1 }}</span>
            <span class="bar-name">{{ p.name }}</span>
            <div class="bar-track"><div class="bar-fill" :style="{ width: p.percent + '%' }"></div></div>
            <span class="bar-value">{{ money(p.amount) }}</span>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 销售分析：筛选 + 按客户 / 产品 / 仓库 / 趋势 / 订单终态 / TOP5 -->
    <el-card shadow="never" style="margin-top:16px">
      <template #header><b>销售分析（按订单日期与终态筛选，按成交价统计实际交付与退货红冲）</b></template>
      <div class="toolbar">
        <el-radio-group v-model="quickRange" size="small" @change="applyQuickRange">
          <el-radio-button label="all">全部</el-radio-button>
          <el-radio-button label="week">本周</el-radio-button>
          <el-radio-button label="month">本月</el-radio-button>
        </el-radio-group>
        <el-date-picker v-model="range" type="daterange" value-format="YYYY-MM-DD" range-separator="至"
          start-placeholder="开始日期" end-placeholder="结束日期" size="small" style="width:240px"
          @change="quickRange = 'custom'" />
        <el-select v-model="statusFilter" placeholder="订单状态" clearable size="small" style="width:190px">
          <el-option v-for="s in statusOptions" :key="s" :label="s" :value="s" />
        </el-select>
        <el-button size="small" @click="resetFilter">重置</el-button>
        <div class="spacer"></div>
        <el-button size="small" :icon="Download" @click="exportStatement">客户对账单导出</el-button>
        <el-button size="small" :icon="Printer" @click="printReturns">退货明细打印</el-button>
      </div>
      <div class="hint" style="margin-bottom:10px">
        当前筛选：{{ range?.[0] || '不限' }} ~ {{ range?.[1] || '不限' }} · 状态：{{ statusFilter || '全部' }} ·
        命中订单 {{ filteredOrders.length }} 张，已交付 {{ money(filteredStats.deliveredAmount) }}，退货红冲 {{ money(filteredStats.returnAmount) }}，净额 {{ money(filteredStats.netAmount) }}
      </div>
      <el-tabs v-model="tab">
        <el-tab-pane label="按客户统计" name="customer">
          <el-table :data="a.byCustomer" border size="small">
            <el-table-column label="客户" min-width="160"><template #default="{row}">{{ row.name }}</template></el-table-column>
            <el-table-column prop="orderCount" label="订单数" width="80" />
            <el-table-column prop="qty" label="销售数量" width="90" />
            <el-table-column label="销售金额" width="120"><template #default="{row}">{{ money(row.amount) }}</template></el-table-column>
            <el-table-column prop="returnedQty" label="退货数量" width="90" />
            <el-table-column label="红冲金额" width="120"><template #default="{row}">{{ money(row.returnedAmount) }}</template></el-table-column>
            <el-table-column label="净额" width="120"><template #default="{row}">{{ money(row.netAmount) }}</template></el-table-column>
            <el-table-column label="退货率" width="90"><template #default="{row}">{{ row.returnRate }}%</template></el-table-column>
          </el-table>
        </el-tab-pane>
        <el-tab-pane label="按产品统计" name="product">
          <el-table :data="a.byProduct" border size="small">
            <el-table-column label="产品" min-width="180"><template #default="{row}">{{ row.name }}</template></el-table-column>
            <el-table-column prop="qty" label="销量" width="100" />
            <el-table-column label="销售金额" width="130"><template #default="{row}">{{ money(row.amount) }}</template></el-table-column>
            <el-table-column prop="returnedQty" label="退货数量" width="110" />
          </el-table>
        </el-tab-pane>
        <el-tab-pane label="按仓库统计" name="warehouse">
          <el-table :data="a.byWarehouse" border size="small">
            <el-table-column label="仓库" min-width="180"><template #default="{row}">{{ row.name }}</template></el-table-column>
            <el-table-column prop="orderCount" label="订单数" width="90" />
            <el-table-column prop="qty" label="数量" width="100" />
            <el-table-column label="销售金额" width="130"><template #default="{row}">{{ money(row.amount) }}</template></el-table-column>
          </el-table>
        </el-tab-pane>
        <el-tab-pane label="销售趋势" name="trend">
          <div ref="saleTrendEl" style="height:300px"></div>
          <div class="hint">按订单日期汇总每月实际交付金额、退货红冲金额与净额；受上方日期范围与订单状态筛选影响。</div>
        </el-tab-pane>
        <el-tab-pane label="订单终态明细" name="orders">
          <el-table :data="filteredOrders" border size="small">
            <el-table-column prop="id" label="订单号" width="100" />
            <el-table-column label="客户" min-width="140"><template #default="{row}">{{ store.customerMap[row.customerId]?.name || row.customerId }}</template></el-table-column>
            <el-table-column prop="date" label="订单日期" width="105" />
            <el-table-column label="订单/已交/欠货" width="130"><template #default="{row}">{{ st(row.id).orderQty }} / {{ st(row.id).deliveredQty }} / {{ st(row.id).outstandingQty }}</template></el-table-column>
            <el-table-column label="已退数量" width="90"><template #default="{row}">{{ st(row.id).returnedQty }}</template></el-table-column>
            <el-table-column label="已交金额" width="120"><template #default="{row}">{{ money(st(row.id).deliveredAmount) }}</template></el-table-column>
            <el-table-column label="红冲金额" width="120"><template #default="{row}">{{ money(st(row.id).returnAmount) }}</template></el-table-column>
            <el-table-column label="净额" width="120"><template #default="{row}">{{ money(st(row.id).netAmount) }}</template></el-table-column>
            <el-table-column label="订单终态" width="170"><template #default="{row}"><el-tag size="small" :type="statusType(store.saleStatus(row.id))">{{ store.saleStatus(row.id) }}</el-tag></template></el-table-column>
            <el-table-column label="路线" min-width="170"><template #default="{row}">{{ st(row.id).routeSummary }}</template></el-table-column>
          </el-table>
        </el-tab-pane>
        <el-tab-pane label="销售排行 TOP 5" name="top">
          <el-row :gutter="16">
            <el-col :md="12">
              <div class="sub-title">客户 TOP 5</div>
              <div v-for="(p,i) in a.topCustomers" :key="p.customerId" class="bar-row">
                <span class="bar-index">{{ i + 1 }}</span><span class="bar-name">{{ p.name }}</span>
                <div class="bar-track"><div class="bar-fill" :style="{ width: pct(p.amount, a.topCustomers[0]?.amount) + '%' }"></div></div>
                <span class="bar-value">{{ money(p.amount) }}</span>
              </div>
            </el-col>
            <el-col :md="12">
              <div class="sub-title">产品 TOP 5</div>
              <div v-for="(p,i) in a.topProducts" :key="p.productId" class="bar-row">
                <span class="bar-index">{{ i + 1 }}</span><span class="bar-name">{{ p.name }}</span>
                <div class="bar-track"><div class="bar-fill" :style="{ width: pct(p.amount, a.topProducts[0]?.amount) + '%' }"></div></div>
                <span class="bar-value">{{ money(p.amount) }}</span>
              </div>
            </el-col>
          </el-row>
          <el-alert v-if="a.overdueOrders.length" type="warning" :closable="false" show-icon style="margin-top:12px"
            :title="`超期未交付订单 ${a.overdueOrders.length} 张：${a.overdueOrders.map(o=>o.id).join('、')}`" />
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <!-- 客户退货单列表与统计 -->
    <el-card shadow="never" style="margin-top:16px">
      <template #header>
        <div class="toolbar" style="margin:0">
          <span><b>客户退货单列表与统计</b></span>
          <div class="spacer"></div>
          <el-tag size="small" type="warning">{{ store.saleReturnStats.count }} 行 / {{ store.saleReturnStats.qty }} 件 / {{ money(store.saleReturnStats.amount) }}</el-tag>
        </div>
      </template>
      <el-table :data="store.saleReturnList" border size="small">
        <el-table-column prop="id" label="退货收货单" width="130" />
        <el-table-column prop="deliveryId" label="原交货单" width="130" />
        <el-table-column label="客户" min-width="150"><template #default="{row}">{{ store.customerMap[row.customerId]?.name || '—' }}</template></el-table-column>
        <el-table-column label="产品" min-width="150"><template #default="{row}">{{ row.productName }}</template></el-table-column>
        <el-table-column prop="qty" label="数量" width="80" />
        <el-table-column label="成交单价" width="105"><template #default="{row}">{{ money(row.price) }}</template></el-table-column>
        <el-table-column label="红冲金额" width="115"><template #default="{row}">{{ money(row.amount) }}</template></el-table-column>
        <el-table-column label="订单终态" width="165">
          <template #default="{row}"><el-tag size="small" :type="statusType(row.orderStatus)">{{ row.orderStatus || '—' }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="105">
          <template #default="{row}"><el-tag size="small" :type="row.status==='已上架'?'success':row.status==='已报废'?'danger':'warning'">{{ row.status || '待收货' }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="reason" label="原因" min-width="140" />
        <el-table-column label="退货申请人（销售）" width="135"><template #default="{row}">{{ row.applicant || row.responsible || '—' }}</template></el-table-column>
        <el-table-column label="验收责任人（库存）" width="135"><template #default="{row}">{{ row.receiver || '待验收' }}</template></el-table-column>
        <el-table-column prop="date" label="日期" width="105" />
      </el-table>
      <div class="hint" style="margin-top:10px">职责分工：销售按交货单发起退货申请并填写原因；库存负责退货收货、质检、重新上架或不合格品处理。状态流转：待收货 → 已收货（库存验货）→ 已上架（重新入库）；质检不良品报废或待退供应商时按质检结论标记。</div>
    </el-card>

    <!-- 打印区域 -->
    <div v-if="printMode === 'report'" class="print-only" id="reportPrintArea">
      <h1>星河科普 ERP · 进销存与销售分析报表</h1>
      <p>筛选范围：{{ range?.[0] || '不限' }} ~ {{ range?.[1] || '不限' }}　状态：{{ statusFilter || '全部' }}　业务日期：{{ store.today() }}</p>
      <p>采购毛入库（成交价）：{{ money(r.purchaseAmount) }}　采购退货冲减：{{ money(r.purchaseReturnAmount) }}　采购净入库：{{ money(r.purchaseNetAmount) }}　销售出库金额（成交价）：{{ money(r.saleAmount) }}　客户退货红冲：{{ money(r.saleReturnAmount) }}　销售净额：{{ money(r.saleNetAmount) }}</p>
      <h3>按客户统计</h3>
      <table class="print-table"><thead><tr><th>客户</th><th>订单数</th><th>数量</th><th>金额</th><th>退货数量</th><th>红冲金额</th><th>净额</th><th>退货率</th></tr></thead>
        <tbody><tr v-for="c in a.byCustomer" :key="c.customerId"><td>{{ c.name }}</td><td>{{ c.orderCount }}</td><td>{{ c.qty }}</td><td>{{ money(c.amount) }}</td><td>{{ c.returnedQty }}</td><td>{{ money(c.returnedAmount) }}</td><td>{{ money(c.netAmount) }}</td><td>{{ c.returnRate }}%</td></tr></tbody></table>
      <h3>按产品统计</h3>
      <table class="print-table"><thead><tr><th>产品</th><th>销量</th><th>金额</th><th>退货数量</th></tr></thead>
        <tbody><tr v-for="p in a.byProduct" :key="p.productId"><td>{{ p.name }}</td><td>{{ p.qty }}</td><td>{{ money(p.amount) }}</td><td>{{ p.returnedQty }}</td></tr></tbody></table>
      <div class="print-sign">制表：____________　审核：____________　日期：____________</div>
    </div>
    <div v-if="printMode === 'returns'" class="print-only" id="returnPrintArea">
      <h1>星河科普 ERP · 客户退货明细表</h1>
      <p>筛选范围：{{ range?.[0] || '不限' }} ~ {{ range?.[1] || '不限' }}　状态：{{ statusFilter || '全部' }}　业务日期：{{ store.today() }}</p>
      <table class="print-table"><thead><tr><th>退货单</th><th>原交货单</th><th>客户</th><th>产品</th><th>数量</th><th>成交单价</th><th>红冲金额</th><th>订单终态</th><th>状态</th><th>原因</th><th>退货申请人（销售）</th><th>验收责任人（库存）</th><th>日期</th></tr></thead>
        <tbody><tr v-for="s in printReturnRows" :key="s.id + s.productId">
          <td>{{ s.id }}</td><td>{{ s.deliveryId }}</td><td>{{ store.customerMap[s.customerId]?.name || '—' }}</td>
          <td>{{ s.productName }}</td><td>{{ s.qty }}</td><td>{{ money(s.price) }}</td><td>{{ money(s.amount) }}</td>
          <td>{{ s.orderStatus || '—' }}</td><td>{{ s.status || '待收货' }}</td><td>{{ s.reason }}</td><td>{{ s.applicant || s.responsible }}</td><td>{{ s.receiver || '待验收' }}</td><td>{{ s.date }}</td>
        </tr></tbody></table>
      <p>合计：{{ printReturnRows.length }} 行 / {{ printReturnRows.reduce((s,x)=>s+Number(x.qty||0),0) }} 件 / {{ money(printReturnRows.reduce((s,x)=>s+Number(x.amount||0),0)) }}</p>
      <div class="print-sign">制表：____________　审核：____________　日期：____________</div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, onMounted, nextTick, watch } from 'vue'
import * as echarts from 'echarts'
import { Download, Printer } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { useErpStore } from '@/stores/erp'
import { money, opTypeColor, statusType } from '@/utils/format'

const store = useErpStore()
const trendEl = ref(), pieEl = ref(), saleTrendEl = ref()
let trendChart = null, pieChart = null, saleTrendChart = null
const opColor = (op) => opTypeColor(op)
const tab = ref('customer')
const statusOptions = ['已交付', '部分发货', '已交付（部分退货）', '部分发货（部分退货）', '已退货', '拣货中', '待打包', '待发货', '已确认', '订单草稿', '已取消']

// 销售分析筛选：默认全部；支持本周/本月/自定义日期范围与订单终态
const quickRange = ref('all')
const range = ref(null)
const statusFilter = ref('')
const printMode = ref('report')
const st = (id) => store.saleOrderStats(id) || { orderQty: 0, deliveredQty: 0, outstandingQty: 0, returnedQty: 0, deliveredAmount: 0, returnAmount: 0, netAmount: 0, routeSummary: '' }
const dateFrom = computed(() => range.value?.[0] || '')
const dateTo = computed(() => range.value?.[1] || '')
const filteredOrders = computed(() => store.db.sales.filter(s => {
  if (['cancel', 'draft'].includes(s.status)) return false
  if (dateFrom.value && (s.date || '') < dateFrom.value) return false
  if (dateTo.value && (s.date || '') > dateTo.value) return false
  return !statusFilter.value || store.saleStatus(s.id) === statusFilter.value
}))
const filteredStats = computed(() => filteredOrders.value.reduce((acc, s) => {
  const x = st(s.id)
  acc.deliveredAmount += x.deliveredAmount; acc.returnAmount += x.returnAmount; acc.netAmount += x.netAmount
  return acc
}, { deliveredAmount: 0, returnAmount: 0, netAmount: 0 }))
const printReturnRows = computed(() => store.saleReturnList.filter(r => {
  const s = store.db.sales.find(x => x.id === r.saleId)
  if (s && dateFrom.value && (s.date || '') < dateFrom.value) return false
  if (s && dateTo.value && (s.date || '') > dateTo.value) return false
  if (statusFilter.value && (!s || store.saleStatus(s.id) !== statusFilter.value)) return false
  return true
}))
function applyQuickRange(v) {
  if (v === 'all') { range.value = null; return }
  const d = new Date(store.today() + 'T00:00:00')
  const end = store.today()
  if (v === 'month') {
    range.value = [`${end.slice(0, 7)}-01`, end]
  } else if (v === 'week') {
    const day = d.getDay() || 7
    d.setDate(d.getDate() - day + 1)
    const start = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    range.value = [start, end]
  }
}
function resetFilter() { quickRange.value = 'all'; range.value = null; statusFilter.value = '' }

const r = computed(() => store.reportSummary)
const a = computed(() => store.salesAnalysisFiltered({ from: dateFrom.value, to: dateTo.value, status: statusFilter.value }))
const cards = computed(() => [
  { label: '采购净入库金额', value: money(r.value.purchaseNetAmount), icon: 'ShoppingCart', color: '#52c41a' },
  { label: '销售净额', value: money(r.value.saleNetAmount), icon: 'TrendCharts', color: '#fa8c16' },
  { label: '库存总金额', value: money(r.value.stockAmount), icon: 'Wallet', color: '#1677ff' },
  { label: '库存预警物料', value: r.value.warningCount, icon: 'Warning', color: '#f56c6c' }
])
const trendTotals = computed(() => store.trendData.reduce((s, d) => ({
  in: s.in + d.in, customerReturn: s.customerReturn + d.customerReturn,
  delivery: s.delivery + d.delivery, purchaseReturn: s.purchaseReturn + d.purchaseReturn
}), { in: 0, customerReturn: 0, delivery: 0, purchaseReturn: 0 }))
const topStock = computed(() => {
  const list = [...store.stockSummary].sort((a, b) => b.amount - a.amount).slice(0, 5)
  const max = list[0]?.amount || 1
  return list.map(p => ({ ...p, percent: Math.max(4, Math.round(p.amount / max * 100)) }))
})
const pct = (v, max) => max ? Math.max(4, Math.round(v / max * 100)) : 0

function renderCharts() {
  if (!trendEl.value || !pieEl.value) return
  if (!trendChart) trendChart = echarts.init(trendEl.value)
  if (!pieChart) pieChart = echarts.init(pieEl.value)
  const t = store.trendData
  trendChart.setOption({
    tooltip: { trigger: 'axis' }, legend: { data: ['采购入库', '客户退货收货', '客户交货', '采购退货'], top: 0 },
    grid: { left: 10, right: 16, bottom: 30, top: 40, containLabel: true },
    xAxis: { type: 'category', data: t.map(x => x.date), axisLabel: { fontSize: 11 } },
    yAxis: { type: 'value', name: '件' },
    series: [
      { name: '采购入库', type: 'bar', data: t.map(x => x.in), label: { show: true, position: 'top', fontSize: 10 }, itemStyle: { color: '#52c41a', borderRadius: [4, 4, 0, 0] } },
      { name: '客户退货收货', type: 'bar', data: t.map(x => x.customerReturn), label: { show: true, position: 'top', fontSize: 10 }, itemStyle: { color: '#f56c6c', borderRadius: [4, 4, 0, 0] } },
      { name: '客户交货', type: 'bar', data: t.map(x => x.delivery), label: { show: true, position: 'top', fontSize: 10 }, itemStyle: { color: '#1677ff', borderRadius: [4, 4, 0, 0] } },
      { name: '采购退货', type: 'bar', data: t.map(x => x.purchaseReturn), label: { show: true, position: 'top', fontSize: 10 }, itemStyle: { color: '#fa8c16', borderRadius: [4, 4, 0, 0] } }
    ]
  }, true)
  pieChart.setOption({
    tooltip: { trigger: 'item', formatter: p => `${p.name}<br/>${money(p.value)} (${p.percent}%)` },
    legend: { type: 'scroll', bottom: 0, textStyle: { fontSize: 11 } },
    series: [{ type: 'pie', radius: ['40%', '66%'], center: ['50%', '43%'], data: store.warehouseAmount, label: { show: false } }]
  }, true)
  if (saleTrendEl.value) {
    if (!saleTrendChart) saleTrendChart = echarts.init(saleTrendEl.value)
    const m = a.value.monthlyTrend
    saleTrendChart.setOption({
      tooltip: { trigger: 'axis', valueFormatter: v => money(v) },
      legend: { data: ['销售金额', '退货红冲', '净额'], top: 0 },
      grid: { left: 10, right: 16, bottom: 30, top: 40, containLabel: true },
      xAxis: { type: 'category', data: m.map(x => x.month) },
      yAxis: { type: 'value', name: '元' },
      series: [
        { name: '销售金额', type: 'bar', data: m.map(x => x.amount), itemStyle: { color: '#1677ff', borderRadius: [4, 4, 0, 0] } },
        { name: '退货红冲', type: 'bar', data: m.map(x => x.returnAmount), itemStyle: { color: '#fa8c16', borderRadius: [4, 4, 0, 0] } },
        { name: '净额', type: 'line', smooth: true, data: m.map(x => Math.round((x.amount - x.returnAmount) * 100) / 100), itemStyle: { color: '#f56c6c' } }
      ]
    }, true)
  }
}
onMounted(async () => {
  await nextTick(); renderCharts()
  window.addEventListener('resize', () => { trendChart?.resize(); pieChart?.resize(); saleTrendChart?.resize() })
})
watch(() => JSON.stringify(store.trendData) + JSON.stringify(store.warehouseAmount) + JSON.stringify(a.value.monthlyTrend), async () => { await nextTick(); renderCharts() })
watch(tab, async () => { await nextTick(); renderCharts() })

function exportCsv() {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const rows = [['模块', '名称', '数量/订单数', '金额', '退货数量', '退货率']]
  rows.push(['汇总', '采购毛入库金额', r.value.purchaseQty, r.value.purchaseAmount, '', ''])
  rows.push(['汇总', '采购退货冲减', '', r.value.purchaseReturnAmount, r.value.returnOutQty, ''])
  rows.push(['汇总', '采购净入库金额', '', r.value.purchaseNetAmount, '', ''])
  rows.push(['汇总', '销售出库金额', r.value.saleCount, r.value.saleAmount, r.value.returnInQty, `${a.value.returnRate}%`])
  rows.push(['汇总', '客户退货红冲', '', r.value.saleReturnAmount, '', ''])
  rows.push(['汇总', '销售净额', '', r.value.saleNetAmount, '', ''])
  for (const c of a.value.byCustomer) rows.push(['按客户', c.name, c.orderCount, c.amount, c.returnedQty, `${c.returnRate}%`])
  for (const p of a.value.byProduct) rows.push(['按产品', p.name, p.qty, p.amount, p.returnedQty, ''])
  for (const w of a.value.byWarehouse) rows.push(['按仓库', w.name, w.orderCount, w.amount, '', ''])
  for (const s of store.saleReturnList) rows.push(['退货明细', `${s.id}/${s.deliveryId}/${s.productName}`, s.qty, s.amount, s.qty, s.status])
  const csv = '\uFEFF' + rows.map(row => row.map(esc).join(',')).join('\r\n')
  const aTag = document.createElement('a')
  aTag.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  aTag.download = `星河科普ERP销售分析_${new Date().toISOString().slice(0, 10)}.csv`
  aTag.click()
  URL.revokeObjectURL(aTag.href)
  store.addLog('success', `导出 CSV 报表（${rows.length - 1} 行）`)
  ElMessage.success('CSV 报表已下载')
}
function downloadCsv(filename, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = '\uFEFF' + rows.map(row => row.map(esc).join(',')).join('\r\n')
  const aTag = document.createElement('a')
  aTag.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  aTag.download = filename
  aTag.click()
  URL.revokeObjectURL(aTag.href)
}
// 客户对账单导出：按当前筛选范围逐客户列出订单交付、退货红冲与净额，并附客户合计
function exportStatement() {
  const rows = [['客户', '订单号', '订单日期', '承诺日期', '订单量', '已交付', '欠货', '已退数量', '已交金额', '红冲金额', '净额', '订单终态', '路线']]
  const custMap = {}
  for (const s of filteredOrders.value) {
    const x = st(s.id)
    const name = store.customerMap[s.customerId]?.name || s.customerId
    const term = store.saleStatus(s.id)
    rows.push([name, s.id, s.date, s.promiseDate, x.orderQty, x.deliveredQty, x.outstandingQty, x.returnedQty,
      x.deliveredAmount.toFixed(2), x.returnAmount.toFixed(2), x.netAmount.toFixed(2), term, x.routeSummary])
    const c = custMap[s.customerId] || (custMap[s.customerId] = { name, delivered: 0, returned: 0, net: 0, orders: 0 })
    c.delivered += x.deliveredAmount; c.returned += x.returnAmount; c.net += x.netAmount; c.orders++
  }
  for (const c of Object.values(custMap)) {
    rows.push([`【合计】${c.name}`, `${c.orders} 张订单`, dateFrom.value || '不限', dateTo.value || '不限', '', '', '', '',
      c.delivered.toFixed(2), c.returned.toFixed(2), c.net.toFixed(2), '', ''])
  }
  downloadCsv(`星河科普ERP客户对账单_${dateFrom.value || '全部'}_${dateTo.value || '全部'}.csv`, rows)
  store.addLog('success', `导出客户对账单（${filteredOrders.value.length} 张订单）`)
  ElMessage.success('客户对账单已下载')
}
function printReport() { printMode.value = 'report'; nextTick(() => window.print()) }
function printReturns() { printMode.value = 'returns'; nextTick(() => window.print()) }
</script>

<style scoped>
.progress-row { display: flex; align-items: center; gap: 14px; margin-bottom: 18px; font-size: 13px; color: #606266; }
.bar-row { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; font-size: 12px; }
.bar-index { width: 18px; color: #a0aec0; }
.bar-name { width: 120px; color: #606266; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bar-track { flex: 1; height: 10px; background: #f0f2f5; border-radius: 5px; overflow: hidden; }
.bar-fill { height: 100%; background: #1677ff; border-radius: 5px; }
.bar-value { width: 110px; text-align: right; color: #303133; }
.sub-title { font-size:13px; font-weight:600; color:#303133; margin:6px 0 10px; }
.hint { font-size:12px; color:#909399; }
</style>
