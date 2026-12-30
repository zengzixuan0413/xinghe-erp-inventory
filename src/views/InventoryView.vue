<template>
  <div>
    <el-alert type="info" :closable="false" show-icon style="margin-bottom:16px"
      title="库存管理（按位置统计库存 + 移动历史）"
      description="货位级库存台账，显示每个货位有什么、预留多少、批次；移动历史记录每次库存移动的来源与去向。" />

    <!-- 库存数量口径表（评审口径集中定义） -->
    <el-card class="caliber-card" style="margin-bottom:16px">
      <template #header>
        <div class="card-head">
          <span><b>库存数量口径表</b> <el-tag size="small" type="info" effect="plain">业务模型统一定义</el-tag></span>
        </div>
      </template>
      <el-table :data="stockCalibers" border size="small">
        <el-table-column prop="name" label="指标" width="110" />
        <el-table-column prop="definition" label="定义" min-width="420" />
        <el-table-column prop="current" label="当前数值" width="110" align="right" />
      </el-table>
      <div class="caliber-note">
        <b>特别说明：</b>收货质检区、打包区、出货区、仓库间中转、供应商、客户和库存损失位置不计入可售库存；内部、收货质检、打包、出货库位计入在手库存。
      </div>
    </el-card>

    <!-- 指标 -->
    <div class="kpi-row">
      <div class="kpi"><div class="kpi-label">在手库存</div><div class="kpi-value">{{ store.totalSkuQty }}</div><div class="kpi-unit">件</div></div>
      <div class="kpi"><div class="kpi-label">可用库存</div><div class="kpi-value">{{ totalAvailableQty }}</div><div class="kpi-unit">件</div></div>
      <div class="kpi"><div class="kpi-label">预留库存</div><div class="kpi-value warn">{{ store.totalReservedQty }}</div><div class="kpi-unit">件</div></div>
      <div class="kpi"><div class="kpi-label">在途库存</div><div class="kpi-value purple">{{ inTransitQty }}</div><div class="kpi-unit">件</div></div>
      <div class="kpi"><div class="kpi-label">库存金额</div><div class="kpi-value small">{{ money(store.totalStockAmount) }}</div></div>
      <div class="kpi"><div class="kpi-label">预警物料</div><div class="kpi-value danger">{{ store.warningCount }}</div><div class="kpi-unit">种</div></div>
    </div>

    <!-- 业务关联链 -->
    <el-card class="link-card">
      <template #header><b>采购 · 库存 · 销售 业务关联（多步流转）</b></template>
      <div class="flow">
        <div class="flow-step"><span class="fs-num">1</span><b>采购</b><small>生成收货单</small></div>
        <span class="arrow">→</span>
        <div class="flow-step"><span class="fs-num">2</span><b>收货质检区</b><small>验货 / 退回</small></div>
        <span class="arrow">→</span>
        <div class="flow-step"><span class="fs-num">3</span><b>上架货位</b><small>按规则入库</small></div>
        <span class="arrow">→</span>
        <div class="flow-step"><span class="fs-num">4</span><b>拣货打包</b><small>预留 / FIFO</small></div>
        <span class="arrow">→</span>
        <div class="flow-step"><span class="fs-num">5</span><b>发货客户</b><small>交货单</small></div>
      </div>
    </el-card>

    <el-row :gutter="16" style="margin-top:16px">
      <!-- 按位置统计库存 -->
      <el-col :span="14">
        <el-card>
          <template #header>
            <div class="card-head">
              <span><b>按位置统计库存</b> <el-tag size="small" type="info">{{ locationRows.length }} 行</el-tag></span>
              <div>
                <el-select v-model="whFilter" clearable placeholder="全部仓库" size="small" style="width:110px">
                  <el-option v-for="w in store.warehouses" :key="w.code" :label="w.code" :value="w.code" />
                </el-select>
                <el-button v-if="canStock" size="small" type="primary" :icon="Plus" style="margin-left:8px" @click="openAdd">新增库存</el-button>
              </div>
            </div>
          </template>
          <el-table :data="locationRows" border size="small" max-height="420">
            <el-table-column prop="locationName" label="货位" min-width="190" />
            <el-table-column prop="productName" label="产品" min-width="150" />
            <el-table-column prop="qty" label="库存" width="75" />
            <el-table-column prop="reserved" label="预留" width="75">
              <template #default="{row}"><span :class="{'txt-warn':row.reserved>0}">{{ row.reserved||0 }}</span></template>
            </el-table-column>
            <el-table-column prop="batch" label="批次" width="100" />
            <el-table-column label="金额" width="100">
              <template #default="{row}">{{ money(row.amount) }}</template>
            </el-table-column>
            <el-table-column :label="canStock ? '操作' : '权限'" width="175" fixed="right">
              <template #default="{row}">
                <template v-if="canStock">
                  <el-button link size="small" @click="openAdjust(row)">盘点</el-button>
                  <el-button link size="small" @click="openMove(row)">调拨</el-button>
                  <el-button v-if="isStockBin(row.locationId)" link size="small" type="warning" @click="openQa(row)">质量退货</el-button>
                </template>
                <span v-else class="readonly-cell">仅查看</span>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>

      <!-- 库存台账 + 预警 -->
      <el-col :span="10">
        <el-card>
          <template #header><b>库存台账（按产品汇总）</b></template>
          <el-table :data="store.stockSummary" border size="small" max-height="420">
            <el-table-column label="产品" min-width="140">
              <template #default="{row}">{{ row.image }} {{ row.name }}</template>
            </el-table-column>
            <el-table-column label="在手/可用" width="100">
              <template #default="{row}">{{ row.qty }} / <b>{{ row.available }}</b></template>
            </el-table-column>
            <el-table-column label="金额" width="95">
              <template #default="{row}">{{ money(row.amount) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="80">
              <template #default="{row}"><el-tag size="small" :type="row.warning?'danger':'success'">{{ row.warning?'预警':'正常' }}</el-tag></template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>

    <!-- 移动历史 -->
    <el-card style="margin-top:16px">
      <template #header>
        <div class="card-head">
          <span><b>移动历史（每一次移动一行）</b> <el-tag size="small" type="info">{{ filteredMoves.length }} 条</el-tag></span>
          <div>
            <el-select v-model="moveFilter.productId" clearable placeholder="全部产品" size="small" style="width:140px" filterable>
              <el-option v-for="p in store.products" :key="p.id" :label="p.name" :value="p.id" />
            </el-select>
            <el-select v-model="moveFilter.opType" clearable placeholder="全部作业" size="small" style="width:110px;margin-left:8px">
              <el-option v-for="op in moveOps" :key="op" :label="op" :value="op" />
            </el-select>
          </div>
        </div>
      </template>
      <el-table :data="filteredMoves" border size="small" max-height="400">
        <el-table-column prop="date" label="日期" width="100" />
        <el-table-column prop="id" label="流水号" width="90" />
        <el-table-column label="作业类型" width="90">
          <template #default="{row}"><el-tag size="small" :color="opColor(store.opLabel(row))" style="color:#fff;border:none">{{ store.opLabel(row) }}</el-tag></template>
        </el-table-column>
        <el-table-column label="产品"><template #default="{row}">{{ store.productMap[row.productId]?.name }}</template></el-table-column>
        <el-table-column label="从" min-width="150"><template #default="{row}">{{ short(row.from) }}</template></el-table-column>
        <el-table-column label="到" min-width="150"><template #default="{row}">{{ short(row.to) }}</template></el-table-column>
        <el-table-column prop="qty" label="数量" width="75" />
        <el-table-column prop="ref" label="关联单据" width="130" />
        <el-table-column prop="note" label="说明" min-width="150" />
      </el-table>
    </el-card>

    <!-- 新增库存 -->
    <el-dialog v-model="addDialog" title="新增库存（期初建账 / 直接入库）" width="480px">
      <el-form label-width="90px">
        <el-form-item label="产品"><el-select v-model="addForm.productId" style="width:100%" filterable><el-option v-for="p in store.products" :key="p.id" :label="p.name" :value="p.id" /></el-select></el-form-item>
        <el-form-item label="库位"><el-select v-model="addForm.locationId" style="width:100%" filterable><el-option v-for="l in store.internalLocations" :key="l.id" :label="l.name" :value="l.id" /></el-select></el-form-item>
        <el-form-item label="数量"><el-input-number v-model="addForm.qty" :min="1" style="width:100%" /></el-form-item>
        <el-form-item label="日期"><el-date-picker v-model="addForm.date" type="date" value-format="YYYY-MM-DD" style="width:100%" /></el-form-item>
        <el-form-item label="说明"><el-input v-model="addForm.note" placeholder="如：期初建账" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="addDialog=false">取消</el-button><el-button type="primary" @click="submitAdd">确定</el-button></template>
    </el-dialog>

    <!-- 盘点 -->
    <el-dialog v-model="adjustDialog" title="库存盘点调整" width="440px">
      <div class="dialog-info">{{ adjustRow?.productName }} @ {{ adjustRow?.locationName }}　当前 {{ adjustRow?.qty }}</div>
      <el-form label-width="90px" style="margin-top:12px">
        <el-form-item label="增减数量"><el-input-number v-model="adjustDelta" style="width:100%" /></el-form-item>
        <el-form-item label="原因"><el-input v-model="adjustReason" placeholder="如：盘盈 / 报废" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="adjustDialog=false">取消</el-button><el-button type="primary" @click="submitAdjust">确定</el-button></template>
    </el-dialog>

    <!-- 调拨 -->
    <el-dialog v-model="moveDialog" title="库位调拨（总量不变）" width="440px">
      <div class="dialog-info">{{ moveRow?.productName }} @ {{ moveRow?.locationName }}　当前 {{ moveRow?.qty }}</div>
      <el-form label-width="90px" style="margin-top:12px">
        <el-form-item label="目标库位"><el-select v-model="moveTo" style="width:100%" filterable><el-option v-for="l in store.internalLocations.filter(x=>x.id!==moveRow?.locationId)" :key="l.id" :label="l.name" :value="l.id" /></el-select></el-form-item>
        <el-form-item label="数量"><el-input-number v-model="moveQty" :min="1" :max="moveRow?.qty||1" style="width:100%" /></el-form-item>
        <el-form-item label="事由"><el-input v-model="moveNote" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="moveDialog=false">取消</el-button><el-button type="primary" @click="submitMove">确定</el-button></template>
    </el-dialog>

    <!-- 上架后质量异常 → 转收货质检区，再由采购发起采购退货 -->
    <el-dialog v-model="qaDialog" title="上架后质量异常 → 退回供应商" width="460px">
      <div class="dialog-info">{{ qaRow?.productName }} @ {{ qaRow?.locationName }}　当前 {{ qaRow?.qty }}，未预留 {{ Math.max(0, (qaRow?.qty||0) - (qaRow?.reserved||0)) }}</div>
      <el-form label-width="90px" style="margin-top:12px">
        <el-form-item label="退回数量"><el-input-number v-model="qaQty" :min="1" :max="Math.max(1, (qaRow?.qty||0) - (qaRow?.reserved||0))" style="width:100%" /></el-form-item>
        <el-form-item label="质量原因"><el-input v-model="qaReason" placeholder="如：上架后发现镜头破损" /></el-form-item>
      </el-form>
      <el-alert type="warning" :closable="false" show-icon title="先生成质量异常单把货转回收货质检区，再由采购在「两步收货」页发起采购退货单退回供应商。" />
      <template #footer><el-button @click="qaDialog=false">取消</el-button><el-button type="warning" @click="submitQa">转质检区</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { useErpStore } from '@/stores/erp'
import { money, today, opTypeColor } from '@/utils/format'
const store = useErpStore()
const canStock = computed(() => ['stock', 'test'].includes(store.currentRole))
const isStockBin = (id) => store.locationMap[id]?.type === '内部' && String(id || '').includes('/库存')

const whFilter = ref('')
const locationRows = computed(() => store.stockByLocation(whFilter.value))
const totalAvailableQty = computed(() => store.stockSummary.reduce((s, r) => s + r.available, 0))
const inTransitQty = computed(() => store.inTransit.reduce((s, x) => s + x.qty, 0))
const stockCalibers = computed(() => {
  const qcQty = store.db.stocks
    .filter(s => ['收货质检', '进货'].includes(store.locationMap[s.locationId]?.type))
    .reduce((s, x) => s + x.qty, 0)
  const returnQty = store.db.saleReturns
    .filter(r => r.status !== '已上架' && store.db.transfers.find(t => t.id === r.id)?.status !== 'cancel')
    .reduce((s, r) => s + Number(r.qty || 0), 0)
  return [
    { name: '在手库存', definition: '已进入内部、收货质检、打包、出货库位的实际库存，不含供应商、客户、仓库间中转与库存损失位置', current: `${store.totalSkuQty} 件` },
    { name: '可用库存', definition: '可售货位在手库存减去预留库存（不含收货质检区、打包区、出货区）', current: `${totalAvailableQty.value} 件` },
    { name: '预留库存', definition: '可售货位中已被销售订单或拣货单占用、但尚未出库的数量', current: `${store.totalReservedQty} 件` },
    { name: '在途库存', definition: '已从源仓发出但尚未到达目标仓、位于仓库间中转库位的货物（不含在途采购）', current: `${inTransitQty.value} 件` },
    { name: '待检库存', definition: '已收货但尚未完成质检和上架的数量', current: `${qcQty} 件` },
    { name: '退货库存', definition: '客户退回后位于质检区、尚未重新上架的数量', current: `${returnQty} 件` }
  ]
})
const short = (id) => id ? (id.includes('/') ? id.split('/').pop() : id) : '—'
const opColor = (op) => opTypeColor(op)

const moveFilter = ref({ productId: '', opType: '' })
const moveOps = computed(() => [...new Set(store.db.moves.map(m => store.opLabel(m)).filter(Boolean))])
const filteredMoves = computed(() => store.db.moves.filter(m =>
  (!moveFilter.value.productId || m.productId === moveFilter.value.productId) &&
  (!moveFilter.value.opType || store.opLabel(m) === moveFilter.value.opType)
))

const addDialog = ref(false)
const addForm = ref({ productId: 'KP-C01', locationId: 'BJ/库存', qty: 1, date: today(), note: '' })
function openAdd() { addForm.value = { productId: 'KP-C01', locationId: 'BJ/库存', qty: 1, date: today(), note: '' }; addDialog.value = true }
function submitAdd() {
  const r = store.directInbound(addForm.value); ElMessage[r.ok ? 'success' : 'error'](r.msg)
  if (r.ok) addDialog.value = false
}

const adjustDialog = ref(false), adjustRow = ref(null), adjustDelta = ref(0), adjustReason = ref('')
function openAdjust(row) { adjustRow.value = row; adjustDelta.value = 0; adjustReason.value = ''; adjustDialog.value = true }
function submitAdjust() {
  const r = store.adjustStock(adjustRow.value.productId, adjustRow.value.locationId, adjustDelta.value, adjustReason.value)
  ElMessage[r.ok ? 'success' : 'error'](r.msg); if (r.ok) adjustDialog.value = false
}

const moveDialog = ref(false), moveRow = ref(null), moveTo = ref(''), moveQty = ref(1), moveNote = ref('')
function openMove(row) { moveRow.value = row; moveTo.value = ''; moveQty.value = 1; moveNote.value = ''; moveDialog.value = true }
function submitMove() {
  const r = store.internalTransfer({ productId: moveRow.value.productId, from: moveRow.value.locationId, to: moveTo.value, qty: moveQty.value, note: moveNote.value })
  ElMessage[r.ok ? 'success' : 'error'](r.msg); if (r.ok) moveDialog.value = false
}

const qaDialog = ref(false), qaRow = ref(null), qaQty = ref(1), qaReason = ref('')
function openQa(row) { qaRow.value = row; qaQty.value = 1; qaReason.value = ''; qaDialog.value = true }
function submitQa() {
  const r = store.qualityReturnFromStock({
    productId: qaRow.value.productId, fromLocation: qaRow.value.locationId,
    qty: qaQty.value, reason: qaReason.value
  })
  ElMessage[r.ok ? 'success' : 'error'](r.msg); if (r.ok) qaDialog.value = false
}
</script>

<style scoped>
.kpi-row { display:grid; grid-template-columns:repeat(6,1fr); gap:12px; margin-bottom:16px; }
.kpi { background:#fff; border:1px solid #eef1f5; border-radius:10px; padding:14px; text-align:center; }
.kpi-label { font-size:12px; color:#909399; }
.kpi-value { font-size:26px; font-weight:800; color:#1677ff; margin-top:4px; }
.kpi-value.small { font-size:17px; }
.kpi-value.warn { color:#fa8c16; } .kpi-value.purple { color:#722ed1; } .kpi-value.danger { color:#f56c6c; }
.kpi-unit { font-size:11px; color:#c0c4cc; }
.link-card { margin-bottom:0; }
.flow { display:flex; align-items:center; justify-content:space-around; flex-wrap:wrap; gap:6px; }
.flow-step { display:flex; flex-direction:column; align-items:center; gap:3px; min-width:96px; }
.fs-num { width:22px; height:22px; border-radius:50%; background:#1677ff; color:#fff; font-size:12px; display:flex; align-items:center; justify-content:center; }
.flow-step b { font-size:13px; } .flow-step small { font-size:11px; color:#909399; }
.arrow { color:#c0c4cc; font-size:18px; }
.card-head { display:flex; justify-content:space-between; align-items:center; }
.txt-warn { color:#fa8c16; font-weight:700; }
.readonly-cell { color:#909399; font-size:12px; }
.dialog-info { font-size:13px; color:#606266; background:#f8fafc; padding:10px; border-radius:6px; }
.caliber-note { margin-top:10px; font-size:12px; color:#606266; background:#f8fafc; border-left:3px solid #1677ff; padding:9px 12px; border-radius:4px; line-height:1.6; }
</style>
