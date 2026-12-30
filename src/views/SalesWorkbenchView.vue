<template>
  <div>
    <el-alert type="info" :closable="false" show-icon style="margin-bottom:16px"
      title="销售专属工作台"
      description="销售角色的首页：集中查看订单进度、承诺交期、本月销售额与退货情况，并提供新建销售单、登记客户退货与查看待发货的快捷入口。库存角色负责拣货、打包、交货与退货验收。" />

    <el-row :gutter="14">
      <el-col :xs="12" :sm="8" :md="6" v-for="k in kpis" :key="k.label">
        <el-card shadow="hover">
          <div class="kpi" :class="{ warn: k.warn }">
            <div class="kpi-label">{{ k.label }}</div>
            <div class="kpi-value">{{ k.value }}<span class="kpi-unit">{{ k.unit }}</span></div>
            <div class="kpi-sub">{{ k.sub }}</div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16" style="margin-top:16px">
      <el-col :md="16">
        <el-card>
          <template #header>
            <div class="toolbar" style="margin:0">
              <b>最近销售单（含履约与退货终态）</b>
              <div class="spacer"></div>
              <el-button size="small" type="primary" @click="go('/shipping?action=new')">新建销售单</el-button>
              <el-button size="small" type="warning" @click="go('/transfer')">登记客户退货</el-button>
              <el-button size="small" @click="go('/shipping?biz=待发货')">查看待发货</el-button>
            </div>
          </template>
          <el-table :data="recentSales" border size="small" :row-class-name="rowClass">
            <el-table-column prop="id" label="订单号" width="90" />
            <el-table-column label="客户" min-width="120"><template #default="{row}">{{ store.customerMap[row.customerId]?.name }}</template></el-table-column>
            <el-table-column label="承诺日期" width="100">
              <template #default="{row}"><span :class="{ overdue: isOverdue(row) }">{{ row.promiseDate || row.date || '—' }}</span></template>
            </el-table-column>
            <el-table-column label="订单/已交/欠货" width="105"><template #default="{row}">{{ st(row.id).orderQty }} / {{ st(row.id).deliveredQty }} / {{ st(row.id).outstandingQty }}</template></el-table-column>
            <el-table-column label="已退/红冲" width="110"><template #default="{row}">{{ st(row.id).returnedQty }} / {{ money(st(row.id).returnAmount) }}</template></el-table-column>
            <el-table-column label="订单终态" width="150">
              <template #default="{row}"><el-tag size="small" :type="tagOf(store.saleStatus(row.id))">{{ store.saleStatus(row.id) }}</el-tag></template>
            </el-table-column>
            <el-table-column label="操作" width="70" fixed="right">
              <template #default="{row}"><el-button link size="small" type="primary" @click="go(`/shipping?detail=${row.id}`)">详情</el-button></template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
      <el-col :md="8">
        <el-card>
          <template #header><b>最近客户退货</b></template>
          <el-table :data="recentReturns" border size="small">
            <el-table-column prop="id" label="退货单" width="125" />
            <el-table-column label="产品" min-width="130"><template #default="{row}">{{ store.productMap[row.productId]?.name }}</template></el-table-column>
            <el-table-column prop="qty" label="数量" width="70" />
            <el-table-column label="红冲" width="100"><template #default="{row}">{{ money(row.qty * (row.price || 0)) }}</template></el-table-column>
            <el-table-column prop="status" label="状态" width="95" />
          </el-table>
          <el-empty v-if="!recentReturns.length" description="暂无客户退货记录" :image-size="50" />
          <el-divider content-position="left">客户销售排行 TOP 5</el-divider>
          <div v-for="(c,i) in topCustomers" :key="c.customerId" class="bar-row">
            <span class="bar-index">{{ i + 1 }}</span>
            <span class="bar-name">{{ c.name }}</span>
            <div class="bar-track"><div class="bar-fill" :style="{ width: pct(c.amount) + '%' }"></div></div>
            <span class="bar-value">{{ money(c.amount) }}</span>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-card style="margin-top:16px">
      <template #header><b>待发货作业（三步发货进度）</b></template>
      <el-table :data="pendingDocs" border size="small">
        <el-table-column prop="id" label="单号" width="140" />
        <el-table-column prop="opType" label="作业" width="90" />
        <el-table-column label="路线" width="100"><template #default="{row}">{{ row.route==='bulk_direct'?'大件直发':row.route==='one_step'?'一步发货':row.directShip?'一步发货':'三步发货' }}</template></el-table-column>
        <el-table-column label="客户/订单" width="110"><template #default="{row}">{{ row.sourceDoc }}</template></el-table-column>
        <el-table-column label="明细" min-width="180"><template #default="{row}">{{ lineText(row) }}</template></el-table-column>
        <el-table-column prop="date" label="日期" width="105" />
        <el-table-column prop="status" label="状态" width="110">
          <template #default="{row}"><el-tag size="small" :type="row.status==='ready'?'success':'warning'">{{ statusLabel(row.status) }}</el-tag></template>
        </el-table-column>
      </el-table>
      <el-empty v-if="!pendingDocs.length" description="当前无待发货单据" :image-size="50" />
    </el-card>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useErpStore } from '@/stores/erp'
import { money, statusLabel } from '@/utils/format'
const store = useErpStore()
const router = useRouter()
const go = (path) => router.push(path)

const today = store.today()
const validSO = computed(() => store.db.sales.filter(s => s.status !== 'cancel'))
const isOverdue = (s) => !['done', 'delivered', 'returned', 'partial_return', 'cancel', 'draft'].includes(s.status) && (s.promiseDate || s.date) < today
const tagOf = (s) => ({ '已交付': 'success', '部分发货': 'warning', '已退货': 'danger', '已交付（部分退货）': 'danger', '部分发货（部分退货）': 'danger', '已取消': 'info', '订单草稿': 'info' }[s] || 'info')
const amountOf = (s) => (s.lines || []).reduce((a, l) => a + l.qty * Number(l.price ?? store.productMap[l.productId]?.price ?? 0), 0)
const st = (id) => store.saleOrderStats(id) || { orderQty: 0, deliveredQty: 0, outstandingQty: 0, returnedQty: 0, returnAmount: 0 }
const lineText = (t) => (t.lines || []).map(l => `${store.productMap[l.productId]?.name || l.productId}×${l.qty}`).join('、')
const rowClass = ({ row }) => ['已退货', '已交付（部分退货）', '部分发货（部分退货）'].includes(store.saleStatus(row.id))
  ? 'returned-row' : (isOverdue(row) ? 'overdue-row' : '')

const pendingDocs = computed(() => store.db.transfers
  .filter(t => ['拣货', '打包', '交货单'].includes(t.opType) && t.to !== '供应商' && !['done', 'cancel'].includes(t.status))
  .sort((a, b) => (a.date || '').localeCompare(b.date || '')))
const recentSales = computed(() => [...store.db.sales].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 8))
const recentReturns = computed(() => store.saleReturnList.slice(0, 8))
const topCustomers = computed(() => store.salesAnalysis.topCustomers)
const pct = (amount) => topCustomers.value[0]?.amount ? Math.max(4, Math.round(amount / topCustomers.value[0].amount * 100)) : 0

const countStatus = (status) => validSO.value.filter(s => store.saleStatus(s.id) === status).length
const kpis = computed(() => [
  { label: '待确认订单', value: countStatus('已确认'), unit: '张', sub: '尚未开始拣货' },
  { label: '待拣货', value: countStatus('拣货中'), unit: '张', sub: '库存执行 FIFO 拣货' },
  { label: '部分发货', value: countStatus('部分发货'), unit: '张', sub: '欠货已生成回补单' },
  { label: '待发货', value: countStatus('待发货'), unit: '张', sub: '已打包/直发待交货' },
  { label: '今日应发', value: validSO.value.filter(s => (s.promiseDate || s.date) === today && !['done', 'delivered', 'returned', 'partial_return', 'cancel', 'draft'].includes(s.status)).length, unit: '张', sub: '承诺日期为今日' },
  { label: '逾期承诺', value: store.salesAnalysis.overdueOrders.length, unit: '张', sub: '超出承诺日期未交付', warn: true },
  { label: '本月销售额', value: money(store.salesAnalysis.monthlySales), unit: '', sub: '按实际已交成交价' },
  { label: '本月退货 / 退单', value: `${store.salesAnalysis.monthlyReturnQty} 件 / ${countStatus('已退货')} 张`, unit: '', sub: `红冲 ${money(store.saleReturnStats.amount)}`, warn: true }
])
</script>

<style scoped>
.kpi-label { font-size:12px; color:#909399; }
.kpi-value { font-size:26px; font-weight:800; color:#1677ff; margin:6px 0 2px; }
.kpi-unit { font-size:12px; font-weight:400; color:#909399; margin-left:4px; }
.kpi-sub { font-size:11px; color:#a0aec0; }
.kpi.warn .kpi-value { color:#f56c6c; }
.overdue { color:#f56c6c; font-weight:600; }
:deep(.overdue-row) { background:#fff1f0; }
:deep(.returned-row) { background:#fff7e6; }
.bar-row { display:flex; align-items:center; gap:8px; margin-bottom:10px; font-size:12px; }
.bar-index { width:18px; color:#a0aec0; }
.bar-name { width:120px; color:#606266; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.bar-track { flex:1; height:10px; background:#f0f2f5; border-radius:5px; overflow:hidden; }
.bar-fill { height:100%; background:#fa8c16; border-radius:5px; }
.bar-value { width:105px; text-align:right; color:#303133; }
</style>
