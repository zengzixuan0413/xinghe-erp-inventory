<template>
  <div>
    <el-alert
      title="星河科普 · 北京科普器材主仓(BJ) / 上海科普活动分仓(SH) / 广州科普基地仓(GZ)"
      type="info" :closable="false" show-icon style="margin-bottom:16px"
      description="仓库简称即单号前缀（BJ/IN/、BJ/PICK/…）。北京科普器材主仓两步收货、三步发货；广州科普基地仓由北京科普器材主仓补给。"
    />

    <!-- 仓库卡片 -->
    <div class="wh-grid">
      <el-card v-for="w in store.warehouses" :key="w.code" class="wh-card" shadow="hover">
        <template #header>
          <div class="wh-head">
            <span class="wh-code" :style="{ background: w.color }">{{ w.code }}</span>
            <b>{{ w.name }}</b>
            <el-tag size="small" type="info" effect="plain">{{ w.code }}/ 单号前缀</el-tag>
          </div>
        </template>
        <div class="wh-line"><span>地址</span><span>{{ w.address }}</span></div>
        <div class="wh-line"><span>入库步骤</span><span>{{ w.inboundSteps === 2 ? '两步：收货 → 上架' : '一步：直接入库' }}</span></div>
        <div class="wh-line"><span>出库步骤</span><span>{{ w.outboundSteps === 3 ? '三步：拣货 → 打包 → 发货' : '一步：直接出货' }}</span></div>
        <div class="wh-line">
          <span>补货自</span>
          <span>{{ w.supplyFrom ? store.warehouseMap[w.supplyFrom]?.name : '—（向供应商采购）' }}</span>
        </div>
        <div class="wh-line"><span>库位数</span><span>{{ store.locations.filter(l => l.warehouse === w.code).length }} 个</span></div>
        <div class="wh-line"><span>当前库存</span><span>{{ whQty(w.code) }} 件</span></div>
      </el-card>
    </div>

    <el-row :gutter="16" style="margin-top:16px">
      <!-- 库位层级 -->
      <el-col :span="15">
        <el-card>
          <template #header>
            <div class="card-head">
              <span><b>库位层级（区 → 货位）</b></span>
              <el-button size="small" type="primary" :icon="Plus" @click="openLoc">新增库位</el-button>
            </div>
          </template>
          <el-table :data="locRows" row-key="id" default-expand-all border size="small" :tree-props="{children:'children'}">
            <el-table-column prop="name" label="库位完整名称" min-width="230" />
            <el-table-column prop="type" label="位置类型" width="110">
              <template #default="{row}"><el-tag size="small" :type="typeTag(row.type)">{{ row.type }}</el-tag></template>
            </el-table-column>
            <el-table-column prop="storageCategory" label="存储类别" width="120" />
            <el-table-column prop="barcode" label="条码" width="110" />
            <el-table-column label="库存" width="90">
              <template #default="{row}">{{ locQty(row.id) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="120">
              <template #default="{row}">
                <el-button link size="small" @click="editLoc(row)">编辑</el-button>
                <el-button link size="small" type="danger" @click="delLoc(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>

      <!-- 存储类别 -->
      <el-col :span="9">
        <el-card>
          <template #header><b>存储类别（承重 / 混放 / 容量）</b></template>
          <div v-for="sc in store.storageCategories" :key="sc.id" class="sc-item">
            <div class="sc-title"><b>{{ sc.name }}</b><el-tag size="small" effect="plain">{{ sc.id }}</el-tag></div>
            <div class="sc-line">最大承重：<b>{{ sc.maxWeight }} kg</b></div>
            <div class="sc-line">放入规则：{{ sc.allowNew }}</div>
            <div class="sc-line">按产品容量：{{ capText(sc) }}</div>
            <div class="sc-note">{{ sc.note }}</div>
          </div>
          <el-alert type="warning" :closable="false" show-icon style="margin-top:10px"
            title="坑：存储类别最大重量若留 0，系统认为一件都放不下，上架建议会全部回落到库存。" />
        </el-card>
      </el-col>
    </el-row>

    <!-- 上架规则 + 预留策略 -->
    <el-row :gutter="16" style="margin-top:16px">
      <el-col :span="16">
        <el-card>
          <template #header>
            <div class="card-head">
              <span><b>上架规则（产品类别 → 存储区）</b> <el-tag size="small" type="info">{{ store.putawayRules.length }} 条</el-tag></span>
              <el-button size="small" type="primary" :icon="Plus" @click="openRule">新增规则</el-button>
            </div>
          </template>
          <el-table :data="store.putawayRules" border size="small">
            <el-table-column prop="id" label="规则" width="60" />
            <el-table-column prop="priority" label="顺序" width="60" />
            <el-table-column prop="category" label="产品类别" min-width="150" />
            <el-table-column prop="storageTo" label="存储到" min-width="180" />
            <el-table-column prop="subLocation" label="子位置" width="100" />
            <el-table-column prop="storageCategory" label="存储类别" width="110" />
            <el-table-column label="操作" width="110">
              <template #default="{row}">
                <el-button link size="small" @click="editRule(row)">编辑</el-button>
                <el-button link size="small" type="danger" @click="delRule(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
          <el-alert type="success" :closable="false" show-icon style="margin-top:12px"
            title="上架逻辑：匹配产品类别 → 在存储区的子货位中按容量/承重/混放找位置；放不下则整行回落到目的位置（系统不自动拆行）。" />
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card>
          <template #header><b>预留策略（作业类型：拣货）</b></template>
          <el-radio-group v-model="mode" @change="changeMode" style="display:flex;flex-direction:column;gap:12px">
            <el-radio value="confirm" border>确认时预留<small>订单确认即占库存（默认）</small></el-radio>
            <el-radio value="manual" border>手动预留<small>必须点「预留」才占用</small></el-radio>
            <el-radio value="before" border>计划日期前 N 天<small>加星单据提前 5 天</small></el-radio>
          </el-radio-group>
          <div class="mode-note">当前：{{ modeLabel }}　·　已预留 {{ store.totalReservedQty }} 件</div>
          <el-alert type="info" :closable="false" show-icon style="margin-top:10px" title="留货太早会让当天要发的单拿不到货；可按计划日期前预留。" />
        </el-card>
      </el-col>
    </el-row>

    <!-- 库位弹窗 -->
    <el-dialog v-model="locDialog" :title="locEdit ? '编辑库位' : '新增库位'" width="520px">
      <el-form label-width="110px">
        <el-form-item label="库位编号"><el-input v-model="locForm.id" :disabled="!!locEdit" placeholder="如 BJ/库存/A区-光学仪器货架/A-04" /></el-form-item>
        <el-form-item label="显示名称"><el-input v-model="locForm.name" placeholder="如 BJ/库存/A-04" /></el-form-item>
        <el-form-item label="所属仓库">
          <el-select v-model="locForm.warehouse" style="width:100%">
            <el-option v-for="w in store.warehouses" :key="w.code" :label="w.name" :value="w.code" />
            <el-option label="（公共）" value="" />
          </el-select>
        </el-form-item>
        <el-form-item label="上级位置"><el-input v-model="locForm.parent" placeholder="父库位编号，留空为顶层" /></el-form-item>
        <el-form-item label="位置类型">
          <el-select v-model="locForm.type" style="width:100%">
            <el-option v-for="t in ['内部','虚拟','收货质检','打包','出货','中转','供应商','客户']" :key="t" :label="t" :value="t" />
          </el-select>
        </el-form-item>
        <el-form-item label="存储类别">
          <el-select v-model="locForm.storageCategory" clearable style="width:100%">
            <el-option v-for="sc in store.storageCategories" :key="sc.id" :label="sc.name" :value="sc.name" />
          </el-select>
        </el-form-item>
        <el-form-item label="条码"><el-input v-model="locForm.barcode" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="locDialog=false">取消</el-button><el-button type="primary" @click="saveLoc">保存</el-button></template>
    </el-dialog>

    <!-- 上架规则弹窗 -->
    <el-dialog v-model="ruleDialog" :title="ruleEdit ? '编辑上架规则' : '新增上架规则'" width="520px">
      <el-form label-width="100px">
        <el-form-item label="产品类别">
          <el-select v-model="ruleForm.category" style="width:100%">
            <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
          </el-select>
        </el-form-item>
        <el-form-item label="存储到"><el-input v-model="ruleForm.storageTo" /></el-form-item>
        <el-form-item label="子位置">
          <el-select v-model="ruleForm.subLocation" style="width:100%">
            <el-option v-for="s in ['否','上次使用','最近位置']" :key="s" :label="s" :value="s" />
          </el-select>
        </el-form-item>
        <el-form-item label="存储类别">
          <el-select v-model="ruleForm.storageCategory" clearable style="width:100%">
            <el-option v-for="sc in store.storageCategories" :key="sc.id" :label="sc.name" :value="sc.name" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer><el-button @click="ruleDialog=false">取消</el-button><el-button type="primary" @click="saveRule">保存</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { useErpStore } from '@/stores/erp'
const store = useErpStore()

const categories = computed(() => [...new Set(store.products.map(p => p.category))])
const mode = ref(store.db.reservationMode)
const modeLabel = computed(() => ({ confirm: '确认时', manual: '手动', before: '计划日期前' }[mode.value]))
function changeMode(v) { store.setReservationMode(v); ElMessage.success('预留方式已更新') }

function whQty(code) {
  const locs = store.locations.filter(l => l.warehouse === code).map(l => l.id)
  return store.db.stocks.filter(s => locs.includes(s.locationId)).reduce((a, s) => a + s.qty, 0)
}
function locQty(id) {
  const self = store.db.stocks.filter(s => s.locationId === id).reduce((a, s) => a + s.qty, 0)
  const children = store.locations.filter(l => l.parent === id).map(l => l.id)
  return self + store.db.stocks.filter(s => children.includes(s.locationId)).reduce((a, s) => a + s.qty, 0)
}
function typeTag(t) {
  return { '内部': 'success', '虚拟': 'info', '收货质检': 'warning', '中转': 'danger' }[t] || 'info'
}
function capText(sc) {
  return Object.entries(sc.capacity || {}).map(([k, v]) => `${store.productMap[k]?.name || k} ≤ ${v}`).join('，') || '—'
}

// 树形库位
const locRows = computed(() => {
  const all = store.locations.map(l => ({ ...l, children: [] }))
  const map = Object.fromEntries(all.map(l => [l.id, l]))
  const roots = []
  for (const l of all) {
    if (l.parent && map[l.parent]) map[l.parent].children.push(l)
    else roots.push(l)
  }
  return roots
})

const locDialog = ref(false), locEdit = ref(null)
const locForm = ref({ id: '', name: '', warehouse: 'BJ', parent: '', type: '内部', storageCategory: '', barcode: '' })
function openLoc() { locEdit.value = null; locForm.value = { id: '', name: '', warehouse: 'BJ', parent: '', type: '内部', storageCategory: '', barcode: '' }; locDialog.value = true }
function editLoc(row) { locEdit.value = row.id; locForm.value = { ...row }; locDialog.value = true }
function saveLoc() {
  if (!locForm.value.id || !locForm.value.name) return ElMessage.warning('请填写库位编号与名称')
  const r = locEdit.value ? store.updateLocation(locEdit.value, locForm.value) : store.addLocation(locForm.value)
  ElMessage[r.ok ? 'success' : 'error'](r.msg); if (r.ok) locDialog.value = false
}
function delLoc(row) {
  ElMessageBox.confirm(`确认删除库位「${row.name}」？`, '提示', { type: 'warning' }).then(() => {
    const r = store.deleteLocation(row.id); ElMessage[r.ok ? 'success' : 'error'](r.msg)
  }).catch(() => {})
}

const ruleDialog = ref(false), ruleEdit = ref(null)
const ruleForm = ref({ category: '', storageTo: '', subLocation: '最近位置', storageCategory: '' })
function openRule() { ruleEdit.value = null; ruleForm.value = { category: categories.value[0] || '', storageTo: 'BJ/库存', subLocation: '最近位置', storageCategory: '' }; ruleDialog.value = true }
function editRule(row) { ruleEdit.value = row.id; ruleForm.value = { ...row }; ruleDialog.value = true }
function saveRule() {
  const r = ruleEdit.value ? store.updatePutawayRule(ruleEdit.value, ruleForm.value) : store.addPutawayRule(ruleForm.value)
  ElMessage[r.ok ? 'success' : 'error'](r.msg); if (r.ok) ruleDialog.value = false
}
function delRule(row) {
  ElMessageBox.confirm(`确认删除规则 ${row.id}？`, '提示', { type: 'warning' }).then(() => {
    const r = store.deletePutawayRule(row.id); ElMessage[r.ok ? 'success' : 'error'](r.msg)
  }).catch(() => {})
}
</script>

<style scoped>
.wh-grid { display: grid; grid-template-columns: repeat(3,1fr); gap: 14px; }
.wh-head { display:flex; align-items:center; gap:8px; }
.wh-code { color:#fff; font-weight:700; padding:3px 9px; border-radius:6px; font-size:12px; }
.wh-line { display:flex; justify-content:space-between; gap:10px; font-size:12px; padding:5px 0; border-bottom:1px dashed #eef1f5; }
.wh-line span:first-child { color:#909399; flex-shrink:0; }
.wh-line span:last-child { text-align:right; }
.card-head { display:flex; align-items:center; justify-content:space-between; }
.sc-item { padding:10px 0; border-bottom:1px dashed #eef1f5; }
.sc-title { display:flex; align-items:center; gap:8px; margin-bottom:6px; }
.sc-line { font-size:12px; color:#606266; padding:2px 0; }
.sc-note { font-size:11px; color:#909399; margin-top:4px; }
.mode-note { margin-top:14px; font-size:12px; color:#606266; }
:deep(.el-radio) { margin-right:0; white-space:normal; height:auto; align-items:flex-start; }
:deep(.el-radio small) { display:block; color:#909399; font-weight:400; margin-top:2px; }
</style>
