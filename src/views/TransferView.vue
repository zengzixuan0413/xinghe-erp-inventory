<template>
  <div>
    <el-alert type="info" :closable="false" show-icon style="margin-bottom:16px"
      title="调拨与退货任务中心"
      description="跨仓补给（补货自，经仓库间中转，4张单）/ 直接内部调拨（1张单，验证即到）；客户退货申请由销售在「三步发货」页根据交货单发起，库存在本页查看待处理退货任务，并在「两步收货」页执行退货收货、质检、重新上架或不合格品处理。调拨单六种状态：草稿→等待其他作业→正在等待→就绪→已完成/已取消。" />
    <el-alert v-if="!canStock" type="warning" :closable="false" show-icon style="margin-bottom:16px"
      title="销售角色可在本页查看客户退货处理进度；退货申请请在「三步发货」页发起，跨仓补给与内部调拨由库存角色执行。" />

    <el-row :gutter="16">
      <!-- 跨仓补给 -->
      <el-col :span="12" v-if="canStock">
        <el-card>
          <template #header><b>跨仓补给（补货自）</b></template>
          <el-form label-width="88px" size="small">
            <el-form-item label="产品">
              <el-select v-model="rep.productId" style="width:100%" filterable>
                <el-option v-for="p in store.products" :key="p.id" :label="`${p.name}（可用 ${store.availableOf(p.id)}）`" :value="p.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="源仓">
              <el-select v-model="rep.fromWarehouse" style="width:100%">
                <el-option v-for="w in store.warehouses" :key="w.code" :label="w.name" :value="w.code" />
              </el-select>
            </el-form-item>
            <el-form-item label="目标仓">
              <el-select v-model="rep.toWarehouse" style="width:100%">
                <el-option v-for="w in store.warehouses" :key="w.code" :label="w.name" :value="w.code" />
              </el-select>
            </el-form-item>
            <el-form-item label="数量"><el-input-number v-model="rep.qty" :min="1" style="width:100%" /></el-form-item>
            <el-form-item label="日期"><el-date-picker v-model="rep.date" type="date" value-format="YYYY-MM-DD" style="width:100%" /></el-form-item>
            <el-form-item><el-button type="primary" @click="doRep">执行补货</el-button></el-form-item>
          </el-form>
          <el-alert type="warning" :closable="false" show-icon title="广州科普基地仓已设置「补货自北京科普器材主仓」；在途货物记在「仓库间中转」库位。" />
        </el-card>
      </el-col>

      <!-- 内部调拨 -->
      <el-col :span="12" v-if="canStock">
        <el-card>
          <template #header><b>直接内部调拨（一张单）</b></template>
          <el-form label-width="88px" size="small">
            <el-form-item label="产品">
              <el-select v-model="it.productId" style="width:100%" filterable>
                <el-option v-for="p in store.products" :key="p.id" :label="p.name" :value="p.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="源库位">
              <el-select v-model="it.from" style="width:100%" filterable>
                <el-option v-for="l in store.internalLocations" :key="l.id" :label="`${l.name}（${store.qtyAt(it.productId,l.id)}）`" :value="l.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="目标库位">
              <el-select v-model="it.to" style="width:100%" filterable>
                <el-option v-for="l in store.internalLocations" :key="l.id" :label="l.name" :value="l.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="数量"><el-input-number v-model="it.qty" :min="1" style="width:100%" /></el-form-item>
            <el-form-item label="事由"><el-input v-model="it.note" placeholder="如：上海科普活动分仓借调控制盒" /></el-form-item>
            <el-form-item><el-button type="success" @click="doInternal">创建并验证调拨</el-button></el-form-item>
          </el-form>
          <el-alert type="info" :closable="false" show-icon title="适合同城、临时、少量借调：没有在途库存，验证即到达目标库位。" />
        </el-card>
      </el-col>
    </el-row>

    <!-- 客户退货待处理任务（销售在三步发货页申请；本题仅展示任务与进度） -->
    <el-card style="margin-top:16px">
      <template #header>
        <div class="card-head">
          <span><b>客户退货 · 待处理任务与进度</b></span>
          <div>
            <el-select v-model="stageFilter" size="small" style="width:145px">
              <el-option v-for="g in stageGroups" :key="g" :label="g" :value="g" />
            </el-select>
            <el-tag size="small" style="margin-left:8px">{{ filteredTasks.length }} 张</el-tag>
          </div>
        </div>
      </template>
      <div class="status-overview">
        <div v-for="g in stageGroups" :key="g" class="stat-chip" :class="'cg-'+g">
          <span class="stat-num">{{ taskCount(g) }}</span><span>{{ g }}</span>
        </div>
      </div>
      <el-alert type="success" :closable="false" show-icon style="margin-bottom:12px"
        title="职责分工：退货申请人与退货原因由销售在「三步发货」页填写；退货收货 / 质检 / 重新上架由库存负责；质检不合格需转采购退货时由库存发起、采购跟进供应商。" />
      <el-table :data="filteredTasks" border size="small" max-height="480">
        <el-table-column type="expand">
          <template #default="{row}">
            <div class="task-detail">
              <span>退货原因：{{ row.reason || '—' }}</span>
              <span>退货申请人（销售）：{{ row.applicant }}</span>
              <span>退货收货 / 验收责任人（库存）：{{ row.receiver || '待验收' }}</span>
              <span>红冲金额：{{ money(row.amount) }}</span>
              <span>明细：{{ row.lines.join('、') }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="id" label="退货收货单" width="140" />
        <el-table-column prop="deliveryId" label="原交货单" width="140" />
        <el-table-column label="客户" width="150"><template #default="{row}">{{ store.customerMap[row.customerId]?.name || '—' }}</template></el-table-column>
        <el-table-column prop="qty" label="退货数量" width="85" />
        <el-table-column label="退货申请人（销售）" width="135"><template #default="{row}">{{ row.applicant }}</template></el-table-column>
        <el-table-column label="验收责任人（库存）" width="135"><template #default="{row}">{{ row.receiver || '待验收' }}</template></el-table-column>
        <el-table-column label="当前阶段" width="185">
          <template #default="{row}"><el-tag size="small" :type="row.stageType">{{ row.stage }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="next" label="下一步处理" min-width="220" />
        <el-table-column label="操作" width="120">
          <template #default="{row}">
            <el-button v-if="canStock && row.stage !== '已重新上架'" link size="small" type="primary" @click="goReceiving">去两步收货处理</el-button>
            <span v-else class="hint">仅查看进度</span>
          </template>
        </el-table-column>
      </el-table>
      <div class="hint" style="margin-top:10px">本页不含客户退货创建表单；销售请到「三步发货」页选择交货单发起退货申请，库存按上表任务在「两步收货」页完成收货、质检、上架或不合格品处理。</div>
    </el-card>

    <!-- 全部调拨单 -->
    <el-card style="margin-top:16px">
      <template #header>
        <div class="card-head">
          <span><b>全部调拨单（按作业类型 / 状态）</b></span>
          <div>
            <el-select v-model="filterOp" clearable placeholder="作业类型" size="small" style="width:120px">
              <el-option v-for="op in allOps" :key="op" :label="op" :value="op" />
            </el-select>
            <el-select v-model="filterStatus" clearable placeholder="状态" size="small" style="width:130px;margin-left:8px">
              <el-option v-for="(label,key) in statusMap" :key="key" :label="label" :value="key" />
            </el-select>
          </div>
        </div>
      </template>
      <!-- 状态概览 -->
      <div class="status-overview">
        <div v-for="(label,key) in statusMap" :key="key" class="stat-chip" :class="'st-'+key">
          <span class="stat-num">{{ statusCount(key) }}</span><span>{{ label }}</span>
        </div>
      </div>
      <el-table :data="filteredTransfers" border size="small" max-height="480">
        <el-table-column prop="id" label="单号" width="140" />
        <el-table-column prop="opType" label="作业" width="86">
          <template #default="{row}"><el-tag size="small" :color="opColor(store.opLabel(row))" style="color:#fff;border:none">{{ store.opLabel(row) }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="warehouse" label="仓库" width="70" />
        <el-table-column label="从 → 到" min-width="180">
          <template #default="{row}">{{ short(row.from) }} → {{ short(row.to) }}</template>
        </el-table-column>
        <el-table-column label="明细" min-width="170">
          <template #default="{row}">{{ lineText(row) }}</template>
        </el-table-column>
        <el-table-column prop="sourceDoc" label="源单据" width="130" />
        <el-table-column prop="date" label="日期" width="100" />
        <el-table-column prop="status" label="状态" width="110">
          <template #default="{row}"><el-tag size="small" :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag></template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 在途库存 -->
    <el-card style="margin-top:16px" v-if="store.inTransit.length">
      <template #header><b>在途库存（仓库间中转）</b></template>
      <el-table :data="store.inTransit" border size="small">
        <el-table-column label="产品"><template #default="{row}">{{ row.productName }}</template></el-table-column>
        <el-table-column prop="qty" label="在途数量" width="100" />
        <el-table-column prop="batch" label="批次" width="120" />
      </el-table>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useErpStore } from '@/stores/erp'
import { statusLabel, statusType, opTypeColor, today, money } from '@/utils/format'
const store = useErpStore()
const router = useRouter()

// 调拨与退货任务由库存角色执行；客户退货申请统一在「三步发货」页由销售发起
const canStock = computed(() => ['stock', 'test'].includes(store.currentRole))
const goReceiving = () => router.push('/receiving')

const statusMap = { draft: '草稿', waiting: '等待其他作业', pending: '正在等待', ready: '就绪', done: '已完成', cancel: '已取消' }
const allOps = computed(() => [...new Set(store.db.transfers.map(t => store.opLabel(t)))])
const short = (id) => id.includes('/') ? id.split('/').pop() : id
const opColor = (op) => opTypeColor(op)
const lineText = (t) => (t.lines || []).map(l => `${store.productMap[l.productId]?.name || l.productId}×${l.qty}`).join('、')
const statusCount = (k) => store.db.transfers.filter(t => t.status === k).length

const rep = ref({ productId: 'KP-C01', fromWarehouse: 'BJ', toWarehouse: 'GZ', qty: 6, date: today() })
function doRep() { if (!canStock.value) return ElMessage.warning('仅库存角色可执行调拨'); const r = store.replenish(rep.value); ElMessage[r.ok ? 'success' : 'error'](r.msg) }

const it = ref({ productId: 'KP-A02', from: 'BJ/库存/D区-配件耗材', to: 'SH/库存', qty: 10, note: '上海科普活动分仓借调控制盒' })
function doInternal() {
  if (!canStock.value) return ElMessage.warning('仅库存角色可执行调拨')
  const r = store.internalTransfer(it.value)
  ElMessage[r.ok ? 'success' : 'error'](r.msg)
}

// 客户退货任务：按退货单号汇总行，映射收货 → 质检 → 上架 / 不合格处理各阶段
const stageGroups = ['全部', '待收货', '待上架', '质检不合格', '已完成']
const stageFilter = ref('全部')
const stageGroupOf = (stage) => {
  if (stage === '待收货退货单') return '待收货'
  if (stage === '质检合格 · 待重新上架') return '待上架'
  if (stage.includes('质检不合格')) return '质检不合格'
  return '已完成'
}
const returnTasks = computed(() => {
  const groups = {}
  for (const r of store.db.saleReturns || []) {
    if (!groups[r.id]) groups[r.id] = {
      id: r.id, deliveryId: r.deliveryId, saleId: r.saleId, customerId: r.customerId,
      date: r.date, reason: r.reason || '', applicant: r.applicant || r.responsible || '—',
      receiver: r.receiver || '', qty: 0, amount: 0, lines: [], status: r.status
    }
    const g = groups[r.id]
    g.qty += Number(r.qty || 0)
    g.amount += Number(r.amount || 0)
    g.lines.push(`${store.productMap[r.productId]?.name || r.productId}×${r.qty}`)
    if (r.reason && !g.reason) g.reason = r.reason
    if (r.receiver) g.receiver = r.receiver
  }
  return Object.values(groups).map(g => {
    const rc = store.db.transfers.find(t => t.id === g.id)
    const putaway = store.db.transfers.find(t => t.opType === '上架' && t.sourceDoc === g.id)
    let stage, next, stageType
    if (rc && rc.status !== 'done') {
      stage = '待收货退货单'; next = '库存到「两步收货」验证退货收货并质检'; stageType = 'warning'
    } else if (rc?.qcResult === '不良品报废' || g.status === '已报废') {
      stage = '质检不合格 · 已报废'; next = '已记入库存损失，不进可售库存'; stageType = 'danger'
    } else if (rc?.qcResult === '退供应商' || g.status === '待退供应商') {
      stage = '质检不合格 · 待转采购退货'; next = '库存发起退供应商 → 采购跟进供应商退货'; stageType = 'danger'
    } else if (putaway?.status === 'done' || g.status === '已上架') {
      stage = '已重新上架'; next = '流程结束，可售库存已恢复'; stageType = 'success'
    } else {
      stage = '质检合格 · 待重新上架'; next = '库存到「两步收货」验证上架单重新上架'; stageType = 'primary'
    }
    return { ...g, stage, next, stageType, group: stageGroupOf(stage) }
  }).sort((a, b) => (b.date || '').localeCompare(a.date || ''))
})
const taskCount = (g) => g === '全部' ? returnTasks.value.length : returnTasks.value.filter(t => t.group === g).length
const filteredTasks = computed(() => stageFilter.value === '全部' ? returnTasks.value : returnTasks.value.filter(t => t.group === stageFilter.value))

const filterOp = ref(''), filterStatus = ref('')
const filteredTransfers = computed(() => store.db.transfers.filter(t =>
  (!filterOp.value || store.opLabel(t) === filterOp.value) && (!filterStatus.value || t.status === filterStatus.value)
))
</script>

<style scoped>
.card-head { display:flex; justify-content:space-between; align-items:center; }
.status-overview { display:flex; gap:10px; margin-bottom:14px; flex-wrap:wrap; }
.stat-chip { display:flex; flex-direction:column; align-items:center; padding:8px 16px; border-radius:8px; background:#f8fafc; font-size:11px; color:#64748b; }
.stat-num { font-size:20px; font-weight:800; color:#1f2937; }
.st-ready { background:#e6f4ff; } .st-pending,.st-waiting { background:#fff7e6; }
.st-done { background:#f6ffed; } .st-cancel { background:#fff1f0; }
.cg-待收货 { background:#fff7e6; } .cg-待上架 { background:#e6f4ff; }
.cg-质检不合格 { background:#fff1f0; } .cg-已完成 { background:#f6ffed; }
.hint { font-size:12px; color:#909399; }
.task-detail { display:flex; flex-wrap:wrap; gap:18px; padding:6px 12px; font-size:12px; color:#606266; }
</style>
