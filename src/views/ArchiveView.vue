<template>
  <div>
    <h2 class="page-title">基础档案</h2>
    <p class="page-desc">维护物料、供应商与客户三类基础档案。按分工角色维护各自档案：库存负责物料，采购负责供应商，销售负责客户；其他档案可查看但不可编辑，已被单据引用的档案不可删除。</p>

    <el-alert type="info" :closable="false" show-icon style="margin-bottom:16px"
      title="档案是采购单、销售单和库存台账的数据来源。新增档案后，可在对应业务页面直接选择使用。" />

    <el-card shadow="never">
      <el-tabs v-model="tab">
        <!-- 物料档案 -->
        <el-tab-pane label="物料档案" name="product">
          <div class="toolbar">
            <el-input v-model="kw.product" placeholder="搜索名称 / 编码 / 类别" clearable style="width:260px" />
            <div class="spacer"></div>
            <el-button v-if="canEdit('product')" type="primary" :icon="Plus" @click="openAdd('product')">新增物料</el-button>
            <el-tag v-else type="info" effect="plain">只读 · 由库存角色维护</el-tag>
          </div>
          <el-table :data="filteredProducts" border stripe size="small">
            <el-table-column prop="id" label="编码" width="110" />
            <el-table-column label="物料名称" min-width="160">
              <template #default="{ row }"><span style="margin-right:4px">{{ row.image }}</span>{{ row.name }}</template>
            </el-table-column>
            <el-table-column prop="category" label="类别" width="120" />
            <el-table-column label="单价" width="110">
              <template #default="{ row }">{{ money(row.price) }}</template>
            </el-table-column>
            <el-table-column prop="unit" label="单位" width="80" />
            <el-table-column prop="safety" label="安全库存" width="100" />
            <el-table-column label="当前库存" width="100">
              <template #default="{ row }">{{ store.qtyOf(row.id) }}</template>
            </el-table-column>
            <el-table-column :label="canEdit('product') ? '操作' : '权限'" width="140" fixed="right">
              <template #default="{ row }">
                <template v-if="canEdit('product')">
                  <el-button size="small" link type="primary" @click="openEdit('product', row)">编辑</el-button>
                  <el-button size="small" link type="danger" @click="doDelete('product', row)">删除</el-button>
                </template>
                <span v-else class="readonly-cell">仅查看</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- 供应商档案 -->
        <el-tab-pane label="供应商档案" name="supplier">
          <div class="toolbar">
            <el-input v-model="kw.supplier" placeholder="搜索名称 / 编码 / 联系人" clearable style="width:260px" />
            <div class="spacer"></div>
            <el-button v-if="canEdit('supplier')" type="primary" :icon="Plus" @click="openAdd('supplier')">新增供应商</el-button>
            <el-tag v-else type="info" effect="plain">只读 · 由采购角色维护</el-tag>
          </div>
          <el-table :data="filteredSuppliers" border stripe size="small">
            <el-table-column prop="id" label="编码" width="100" />
            <el-table-column prop="name" label="供应商名称" min-width="200" />
            <el-table-column prop="contact" label="联系人" width="120" />
            <el-table-column prop="phone" label="联系电话" min-width="160" />
            <el-table-column label="采购单数" width="90">
              <template #default="{ row }">{{ store.db.purchases.filter(p => p.supplierId === row.id).length }}</template>
            </el-table-column>
            <el-table-column label="供应商评分" width="170">
              <template #default="{ row }">
                <div class="score-cell">
                  <div class="score-line">
                    <b>{{ supplierScore(row).shown }}</b><span> 分</span>
                    <el-tag size="small" :type="supplierScore(row).type" effect="plain">{{ supplierScore(row).label }}</el-tag>
                  </div>
                  <div class="score-sub">质量 {{ supplierScore(row).quality }} · 到货 {{ supplierScore(row).onTime }}</div>
                </div>
              </template>
            </el-table-column>
            <el-table-column :label="canEdit('supplier') ? '操作' : '权限'" width="140" fixed="right">
              <template #default="{ row }">
                <template v-if="canEdit('supplier')">
                  <el-button size="small" link type="primary" @click="openEdit('supplier', row)">编辑</el-button>
                  <el-button size="small" link type="danger" @click="doDelete('supplier', row)">删除</el-button>
                </template>
                <span v-else class="readonly-cell">仅查看</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- 客户档案 -->
        <el-tab-pane label="客户档案" name="customer">
          <div class="toolbar">
            <el-input v-model="kw.customer" placeholder="搜索名称 / 编码 / 联系人" clearable style="width:260px" />
            <div class="spacer"></div>
            <el-button v-if="canEdit('customer')" type="primary" :icon="Plus" @click="openAdd('customer')">新增客户</el-button>
            <el-tag v-else type="info" effect="plain">只读 · 由销售角色维护</el-tag>
          </div>
          <el-table :data="filteredCustomers" border stripe size="small">
            <el-table-column prop="id" label="编码" width="90" />
            <el-table-column prop="name" label="客户名称" min-width="170" />
            <el-table-column prop="contact" label="联系人" width="110" />
            <el-table-column prop="phone" label="联系电话" width="140" />
            <el-table-column label="状态" width="85">
              <template #default="{ row }"><el-tag size="small" :type="row.status==='停用'?'danger':'success'">{{ row.status || '正常' }}</el-tag></template>
            </el-table-column>
            <el-table-column label="赊销额度" width="110">
              <template #default="{ row }">{{ row.creditLimit ? money(row.creditLimit) : '不限制' }}</template>
            </el-table-column>
            <el-table-column label="累计销量" width="90">
              <template #default="{ row }">{{ customerStat(row.id)?.qty || 0 }}</template>
            </el-table-column>
            <el-table-column label="累计金额" width="115">
              <template #default="{ row }">{{ money(customerStat(row.id)?.amount || 0) }}</template>
            </el-table-column>
            <el-table-column label="销售单数" width="85">
              <template #default="{ row }">{{ store.db.sales.filter(s => s.customerId === row.id).length }}</template>
            </el-table-column>
            <el-table-column label="操作" width="175" fixed="right">
              <template #default="{ row }">
                <el-button size="small" link type="primary" @click="open360(row)">客户360</el-button>
                <template v-if="canEdit('customer')">
                  <el-button size="small" link @click="openEdit('customer', row)">编辑</el-button>
                  <el-button size="small" link type="danger" @click="doDelete('customer', row)">删除</el-button>
                </template>
                <span v-else class="readonly-cell">仅查看</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <el-dialog v-model="dialog" :title="dialogTitle" width="480px" @closed="resetForm">
      <el-form :model="form" label-width="90px">
        <template v-if="kind === 'product'">
          <el-form-item label="物料名称"><el-input v-model="form.name" placeholder="如：学生生物显微镜" /></el-form-item>
          <el-form-item label="类别"><el-input v-model="form.category" placeholder="如：展示物料" /></el-form-item>
          <el-form-item label="单价"><el-input-number v-model="form.price" :min="0" style="width:100%" /></el-form-item>
          <el-form-item label="单位"><el-input v-model="form.unit" placeholder="如：套 / 台" /></el-form-item>
          <el-form-item label="安全库存"><el-input-number v-model="form.safety" :min="0" style="width:100%" /></el-form-item>
          <el-form-item label="图标"><el-input v-model="form.image" placeholder="一个 emoji，如 📦" /></el-form-item>
        </template>
        <template v-else>
          <el-form-item :label="kind === 'supplier' ? '供应商名称' : '客户名称'">
            <el-input v-model="form.name" />
          </el-form-item>
          <el-form-item label="联系人"><el-input v-model="form.contact" /></el-form-item>
          <el-form-item label="联系电话"><el-input v-model="form.phone" /></el-form-item>
          <template v-if="kind === 'supplier'">
            <el-form-item label="综合评分">
              <el-input-number v-model="form.score" :min="0" :max="100" :step="1" style="width:100%" />
              <div class="hint">按产品质量（60%）与到货期准时率（40%）综合评定，0–100 分；采购台账参考分 {{ supplierScore(form).suggested }}（质量 {{ supplierScore(form).quality }} / 到货 {{ supplierScore(form).onTime }}）</div>
            </el-form-item>
            <el-form-item label="评分依据">
              <el-input v-model="form.scoreNote" placeholder="如：镜片质量稳定、到货准时" />
            </el-form-item>
          </template>
          <template v-if="kind === 'customer'">
            <el-form-item label="收货地址"><el-input v-model="form.address" /></el-form-item>
            <el-form-item label="客户状态">
              <el-select v-model="form.status" style="width:100%">
                <el-option label="正常" value="正常" />
                <el-option label="停用" value="停用" />
              </el-select>
            </el-form-item>
            <el-form-item label="赊销额度">
              <el-input-number v-model="form.creditLimit" :min="0" :step="1000" style="width:100%" />
              <div class="hint">0 表示不限制；下单时校验「未完成订单金额 + 本次金额 ≤ 额度」</div>
            </el-form-item>
          </template>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" @click="submit">保存</el-button>
      </template>
    </el-dialog>

    <!-- 客户 360 视图 -->
    <el-drawer v-model="drawer" :title="`客户 360 · ${c360?.name || ''}`" size="960px">
      <el-descriptions :column="2" border size="small">
        <el-descriptions-item label="客户编码">{{ c360?.id }}</el-descriptions-item>
        <el-descriptions-item label="状态"><el-tag size="small" :type="c360?.status==='停用'?'danger':'success'">{{ c360?.status || '正常' }}</el-tag></el-descriptions-item>
        <el-descriptions-item label="联系人">{{ c360?.contact }}</el-descriptions-item>
        <el-descriptions-item label="联系电话">{{ c360?.phone }}</el-descriptions-item>
        <el-descriptions-item label="收货地址" :span="2">{{ c360?.address || '—' }}</el-descriptions-item>
        <el-descriptions-item label="赊销额度">{{ c360?.creditLimit ? money(c360.creditLimit) : '不限制' }}</el-descriptions-item>
        <el-descriptions-item label="未完成订单占用">{{ money(c360OpenAmount) }}</el-descriptions-item>
        <el-descriptions-item label="累计销量">{{ customerStat(c360?.id)?.qty || 0 }} 件</el-descriptions-item>
        <el-descriptions-item label="累计金额">{{ money(customerStat(c360?.id)?.amount || 0) }}</el-descriptions-item>
        <el-descriptions-item label="退货数量 / 红冲">{{ c360Returns.reduce((s,r)=>s+r.qty,0) }} 件 / {{ money(c360Returns.reduce((s,r)=>s+r.qty*(r.price||0),0)) }}</el-descriptions-item>
        <el-descriptions-item label="退货率">{{ customerStat(c360?.id)?.returnRate || 0 }}%</el-descriptions-item>
      </el-descriptions>
      <div class="sub-title">历史销售单（含已交 / 欠货 / 已退 / 红冲与订单终态）</div>
      <el-table :data="c360Orders" border size="small" :row-class-name="c360RowClass">
        <el-table-column prop="id" label="订单号" width="95" />
        <el-table-column prop="date" label="日期" width="100" />
        <el-table-column label="订单/已交/欠货" width="120"><template #default="{row}">{{ c360Stat(row.id).orderQty }} / {{ c360Stat(row.id).deliveredQty }} / {{ c360Stat(row.id).outstandingQty }}</template></el-table-column>
        <el-table-column label="已退数量" width="80"><template #default="{row}">{{ c360Stat(row.id).returnedQty }}</template></el-table-column>
        <el-table-column label="已交金额" width="110"><template #default="{row}">{{ money(c360Stat(row.id).deliveredAmount) }}</template></el-table-column>
        <el-table-column label="红冲金额" width="110"><template #default="{row}">{{ money(c360Stat(row.id).returnAmount) }}</template></el-table-column>
        <el-table-column label="净额" width="110"><template #default="{row}">{{ money(c360Stat(row.id).netAmount) }}</template></el-table-column>
        <el-table-column label="订单终态" width="165"><template #default="{row}"><el-tag size="small" :type="statusType(store.saleStatus(row.id))">{{ store.saleStatus(row.id) }}</el-tag></template></el-table-column>
      </el-table>
      <div class="sub-title">退货记录</div>
      <el-table :data="c360Returns" border size="small">
        <el-table-column prop="id" label="退货单" width="125" />
        <el-table-column prop="deliveryId" label="交货单" width="125" />
        <el-table-column label="产品"><template #default="{row}">{{ store.productMap[row.productId]?.name }}</template></el-table-column>
        <el-table-column prop="qty" label="数量" width="80" />
        <el-table-column label="红冲金额" width="110"><template #default="{row}">{{ money(row.amount) }}</template></el-table-column>
        <el-table-column label="订单终态" width="165"><template #default="{row}"><el-tag size="small" :type="statusType(row.orderStatus)">{{ row.orderStatus || '—' }}</el-tag></template></el-table-column>
        <el-table-column prop="status" label="状态" width="100" />
        <el-table-column label="退货申请人（销售）" width="125"><template #default="{row}">{{ row.applicant || row.responsible || '—' }}</template></el-table-column>
        <el-table-column label="验收责任人（库存）" width="125"><template #default="{row}">{{ row.receiver || '待验收' }}</template></el-table-column>
        <el-table-column prop="reason" label="原因" min-width="120" />
      </el-table>
    </el-drawer>
  </div>
</template>

<style scoped>
.readonly-cell { color: #909399; font-size: 12px; }
.hint { margin-top:6px; font-size:11px; color:#909399; line-height:1.4; }
.score-cell { line-height:1.35; }
.score-line { display:flex; align-items:center; gap:5px; font-size:13px; color:#303133; }
.score-line b { font-size:15px; color:#1677ff; }
.score-sub { font-size:11px; color:#909399; margin-top:2px; }
.sub-title { font-size:13px; font-weight:600; color:#303133; margin:16px 0 8px; }
:deep(.returned-row) { background:#fff7e6; }
</style>

<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { useErpStore } from '@/stores/erp'
import { money, statusType } from '@/utils/format'

const store = useErpStore()

// 按分工角色控制档案编辑权限：采购管供应商、销售管客户、库存管物料、测试只读
const ARCHIVE_OWNER = { product: 'stock', supplier: 'purchase', customer: 'sale' }
const ARCHIVE_LABEL = { product: '物料', supplier: '供应商', customer: '客户' }
const OWNER_LABEL = { product: '库存', supplier: '采购', customer: '销售' }
const canEdit = (k) => store.currentRole === ARCHIVE_OWNER[k]

const initialTab = new URLSearchParams(window.location.search).get('tab')
const tab = ref(['product', 'supplier', 'customer'].includes(initialTab)
  ? initialTab
  : (ARCHIVE_OWNER[store.currentRole] || 'product'))
watch(() => store.currentRole, r => { tab.value = ARCHIVE_OWNER[r] || 'product' })
const kw = reactive({ product: '', supplier: '', customer: '' })

const filteredProducts = computed(() => store.products.filter(p =>
  !kw.product || [p.id, p.name, p.category].some(v => String(v || '').includes(kw.product))))
const filteredSuppliers = computed(() => store.suppliers.filter(s =>
  !kw.supplier || [s.id, s.name, s.contact].some(v => String(v || '').includes(kw.supplier))))
const filteredCustomers = computed(() => store.customers.filter(c =>
  !kw.customer || [c.id, c.name, c.contact].some(v => String(v || '').includes(kw.customer))))

const dialog = ref(false)
const kind = ref('product')
const editingId = ref('')
const form = reactive({})

const dialogTitle = computed(() => `${editingId.value ? '编辑' : '新增'}${kind.value === 'product' ? '物料' : kind.value === 'supplier' ? '供应商' : '客户'}档案`)

function denyEdit(k) {
  ElMessage.warning(`当前角色仅可查看${ARCHIVE_LABEL[k]}档案，由${OWNER_LABEL[k]}角色维护`)
  return false
}

const customerStat = (id) => store.salesAnalysis.byCustomer.find(c => c.customerId === id)
const drawer = ref(false), c360 = ref(null)
const c360Orders = computed(() => c360.value ? store.db.sales.filter(s => s.customerId === c360.value.id) : [])
const c360OpenAmount = computed(() => c360Orders.value
  .filter(s => !['done', 'delivered', 'returned', 'partial_return', 'cancel', 'draft'].includes(s.status))
  .reduce((sum, s) => sum + (s.lines || []).reduce((a, l) => a + l.qty * Number(l.price ?? store.productMap[l.productId]?.price ?? 0), 0), 0))
const c360Returns = computed(() => c360.value ? store.db.saleReturns.filter(r => r.customerId === c360.value.id) : [])
const c360Stat = (id) => store.saleOrderStats(id) || { orderQty: 0, deliveredQty: 0, outstandingQty: 0, returnedQty: 0, deliveredAmount: 0, returnAmount: 0, netAmount: 0 }
const c360RowClass = ({ row }) => ['已退货', '已交付（部分退货）', '部分发货（部分退货）'].includes(store.saleStatus(row.id)) ? 'returned-row' : ''
function open360(row) { c360.value = row; drawer.value = true }

function openAdd(k) {
  if (!canEdit(k)) return denyEdit(k)
  kind.value = k
  editingId.value = ''
  Object.assign(form, k === 'product'
    ? { name: '', category: '', price: 0, unit: '', safety: 0, image: '📦' }
    : k === 'customer'
      ? { name: '', contact: '', phone: '', address: '', status: '正常', creditLimit: 0 }
      : { name: '', contact: '', phone: '', score: 90, scoreNote: '' })
  dialog.value = true
}

function openEdit(k, row) {
  if (!canEdit(k)) return denyEdit(k)
  kind.value = k
  editingId.value = row.id
  Object.assign(form, JSON.parse(JSON.stringify(row)))
  if (k === 'supplier' && (form.score == null || form.score === '')) {
    form.score = supplierScore(row).suggested
  }
  dialog.value = true
}

// 供应商评分：质量按采购质检退回比例、到货期按采购台账逾期比例计算参考分
function supplierScore(supplier) {
  const id = supplier?.id
  const ledger = id ? store.purchaseOrderLedger.filter(p => p.supplierId === id) : []
  const receivedQty = ledger.reduce((s, p) => s + p.lines.reduce((a, l) => a + Number(l.receivedQty || 0), 0), 0)
  const returnedQty = ledger.reduce((s, p) => s + p.lines.reduce((a, l) => a + Number(l.returnedQty || 0), 0), 0)
  const quality = receivedQty > 0
    ? Math.max(50, Math.round(100 - (returnedQty / receivedQty) * 100))
    : 90
  const late = ledger.filter(p => p.overdueDays > 0).length
  const onTime = ledger.length > 0 ? Math.max(50, 100 - late * 15) : 90
  const suggested = Math.round(quality * 0.6 + onTime * 0.4)
  const shown = supplier?.score != null && supplier.score !== '' ? Number(supplier.score) : suggested
  return {
    quality, onTime, suggested, shown,
    label: shown >= 90 ? '优秀' : shown >= 75 ? '良好' : '待改进',
    type: shown >= 90 ? 'success' : shown >= 75 ? 'warning' : 'danger'
  }
}

function resetForm() {
  Object.keys(form).forEach(key => delete form[key])
}

function submit() {
  if (!canEdit(kind.value)) return denyEdit(kind.value)
  if (!form.name) { ElMessage.warning('请填写名称'); return }
  let res
  const payload = { ...form }
  if (kind.value === 'product') {
    res = editingId.value ? store.updateProduct(editingId.value, payload) : store.addProduct(payload)
  } else if (kind.value === 'supplier') {
    res = editingId.value ? store.updateSupplier(editingId.value, payload) : store.addSupplier(payload)
  } else {
    res = editingId.value ? store.updateCustomer(editingId.value, payload) : store.addCustomer(payload)
  }
  res.ok ? ElMessage.success(res.msg) : ElMessage.error(res.msg)
  if (res.ok) dialog.value = false
}

async function doDelete(k, row) {
  if (!canEdit(k)) return denyEdit(k)
  try {
    await ElMessageBox.confirm(`确定删除「${row.name}」吗？`, '提示', { type: 'warning' })
    const res = k === 'product' ? store.deleteProduct(row.id)
      : k === 'supplier' ? store.deleteSupplier(row.id) : store.deleteCustomer(row.id)
    res.ok ? ElMessage.success(res.msg) : ElMessage.error(res.msg)
  } catch (e) { /* 取消 */ }
}
</script>
