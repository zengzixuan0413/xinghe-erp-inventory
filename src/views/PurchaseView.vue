<template>
  <div>
    <h2 class="page-title">采购管理</h2>
    <p class="page-desc">创建采购订单，审核确认后办理入库，入库后自动增加库存；支持采购退货、单据筛选与打印。对应分工：采购 1 人。</p>

    <el-card shadow="never" style="margin-bottom:16px">
      <template #header>
        <div class="toolbar" style="margin:0">
          <span style="font-weight:600">新建采购订单</span>
          <div class="spacer"></div>
          <el-button type="primary" :icon="Plus" @click="dialog = true">新建采购单</el-button>
        </div>
      </template>
      <div class="flow-step">
        <div class="num">1</div><span>创建采购单（草稿）</span>
        <el-icon style="color:#94a3b8"><Right /></el-icon>
        <div class="num">2</div><span>确认入库</span>
        <el-icon style="color:#94a3b8"><Right /></el-icon>
        <div class="num">3</div><span>库存自动增加 + 生成流水</span>
        <el-icon style="color:#94a3b8"><Right /></el-icon>
        <div class="num">4</div><span>采购退货（可选）</span>
      </div>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="toolbar" style="margin:0">
          <span style="font-weight:600">采购订单列表</span>
          <div class="spacer"></div>
          <el-tag type="info" size="small" effect="plain">共 {{ filtered.length }} / {{ store.db.purchases.length }} 张</el-tag>
        </div>
      </template>

      <div class="toolbar">
        <el-input v-model="filters.keyword" placeholder="搜索单号 / 物料 / 备注" clearable style="width:240px" />
        <el-select v-model="filters.status" placeholder="状态" clearable style="width:130px">
          <el-option label="待入库" value="draft" />
          <el-option label="已入库" value="done" />
        </el-select>
        <el-select v-model="filters.supplierId" placeholder="供应商" clearable filterable style="width:200px">
          <el-option v-for="s in store.suppliers" :key="s.id" :label="s.name" :value="s.id" />
        </el-select>
        <el-select v-model="filters.productId" placeholder="物料" clearable filterable style="width:180px">
          <el-option v-for="p in store.products" :key="p.id" :label="p.name" :value="p.id" />
        </el-select>
        <el-button link @click="resetFilters">重置筛选</el-button>
      </div>

      <el-table :data="filtered" border stripe style="width:100%">
        <el-table-column prop="id" label="采购单号" width="110" />
        <el-table-column label="供应商" min-width="150">
          <template #default="{ row }">{{ store.supplierMap[row.supplierId]?.name || '-' }}</template>
        </el-table-column>
        <el-table-column label="物料" min-width="130">
          <template #default="{ row }">
            <span style="margin-right:4px">{{ store.productMap[row.productId]?.image }}</span>
            {{ store.productMap[row.productId]?.name }}
          </template>
        </el-table-column>
        <el-table-column prop="qty" label="数量" width="80" />
        <el-table-column label="金额" width="110">
          <template #default="{ row }">{{ money(store.productMap[row.productId]?.price * row.qty) }}</template>
        </el-table-column>
        <el-table-column prop="date" label="下单日期" width="110" />
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag :type="row.status === 'done' ? 'success' : 'warning'" size="small">
              {{ row.status === 'done' ? '已入库' : '待入库' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="退货" width="90">
          <template #default="{ row }">
            <el-tag v-if="store.returnedPurchaseQty(row.id)" type="danger" size="small" effect="plain">
              退 {{ store.returnedPurchaseQty(row.id) }}
            </el-tag>
            <span v-else style="color:#c0c4cc">-</span>
          </template>
        </el-table-column>
        <el-table-column prop="note" label="备注" min-width="140" show-overflow-tooltip />
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button v-if="row.status === 'draft'" type="primary" size="small" link @click="doInbound(row)">确认入库</el-button>
            <el-button v-else-if="store.returnedPurchaseQty(row.id) < row.qty" type="danger" size="small" link @click="openReturn(row)">退货</el-button>
            <el-button size="small" link @click="printRow(row)">打印</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialog" title="新建采购订单" width="520px" @closed="resetForm">
      <el-form :model="form" label-width="90px">
        <el-form-item label="供应商">
          <el-select v-model="form.supplierId" placeholder="请选择供应商" style="width:100%" filterable>
            <el-option v-for="s in store.suppliers" :key="s.id" :label="s.name" :value="s.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="采购物料">
          <el-select v-model="form.productId" placeholder="请选择物料" style="width:100%" filterable>
            <el-option v-for="p in store.products" :key="p.id" :label="`${p.name}（${money(p.price)}/${p.unit}）`" :value="p.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="数量"><el-input-number v-model="form.qty" :min="1" style="width:100%" /></el-form-item>
        <el-form-item label="下单日期">
          <el-date-picker v-model="form.date" type="date" value-format="YYYY-MM-DD" style="width:100%" />
        </el-form-item>
        <el-form-item label="备注"><el-input v-model="form.note" type="textarea" :rows="2" placeholder="选填" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" @click="submit">确定创建</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="returnDialog" title="采购退货" width="480px" @closed="resetReturn">
      <el-alert type="warning" :closable="false" show-icon style="margin-bottom:14px"
        title="退货后库存将减少并生成退货流水；累计退货数量不能超过原采购数量。" />
      <el-form :model="returnForm" label-width="90px">
        <el-form-item label="采购单"><el-input :model-value="returnForm.purchaseId" disabled /></el-form-item>
        <el-form-item label="可退数量">
          <el-input :model-value="returnForm.maxQty" disabled />
        </el-form-item>
        <el-form-item label="退货数量"><el-input-number v-model="returnForm.qty" :min="1" :max="returnForm.maxQty" style="width:100%" /></el-form-item>
        <el-form-item label="退货日期">
          <el-date-picker v-model="returnForm.date" type="date" value-format="YYYY-MM-DD" style="width:100%" />
        </el-form-item>
        <el-form-item label="退货原因"><el-input v-model="returnForm.reason" placeholder="如：质量不合格 / 发了错货" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="returnDialog = false">取消</el-button>
        <el-button type="danger" @click="submitReturn">确认退货</el-button>
      </template>
    </el-dialog>

    <div v-if="printOrder" class="print-only">
      <h1>采购订单</h1>
      <div class="print-meta">
        <span>单号：{{ printOrder.id }}</span>
        <span>状态：{{ printOrder.status === 'done' ? '已入库' : '待入库' }}</span>
        <span>打印时间：{{ new Date().toLocaleString('zh-CN') }}</span>
      </div>
      <table class="print-table">
        <tr><th>供应商</th><td>{{ store.supplierMap[printOrder.supplierId]?.name }}</td><th>下单日期</th><td>{{ printOrder.date }}</td></tr>
        <tr><th>物料</th><td>{{ store.productMap[printOrder.productId]?.name }}</td><th>数量</th><td>{{ printOrder.qty }} {{ store.productMap[printOrder.productId]?.unit }}</td></tr>
        <tr><th>单价</th><td>{{ money(store.productMap[printOrder.productId]?.price) }}</td><th>金额</th><td>{{ money(store.productMap[printOrder.productId]?.price * printOrder.qty) }}</td></tr>
        <tr><th>备注</th><td colspan="3">{{ printOrder.note || '—' }}</td></tr>
      </table>
      <div class="print-sign">采购人：____________　　供应商确认：____________　　日期：____________</div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus, Right } from '@element-plus/icons-vue'
import { useErpStore } from '@/stores/erp'
import { money, today } from '@/utils/format'

const store = useErpStore()
const dialog = ref(false)
const form = reactive({ supplierId: '', productId: '', qty: 1, date: today(), note: '' })

const filters = reactive({ keyword: '', status: '', supplierId: '', productId: '' })
const filtered = computed(() => store.db.purchases.filter(p => {
  const kw = filters.keyword.trim()
  const hitKw = !kw || [p.id, p.note, store.productMap[p.productId]?.name, store.supplierMap[p.supplierId]?.name]
    .some(v => String(v || '').includes(kw))
  return hitKw && (!filters.status || p.status === filters.status) &&
    (!filters.supplierId || p.supplierId === filters.supplierId) &&
    (!filters.productId || p.productId === filters.productId)
}))
function resetFilters() {
  Object.assign(filters, { keyword: '', status: '', supplierId: '', productId: '' })
}

function resetForm() {
  Object.assign(form, { supplierId: '', productId: '', qty: 1, date: today(), note: '' })
}
function submit() {
  if (!form.supplierId || !form.productId) { ElMessage.warning('请选择供应商和物料'); return }
  const res = store.createPurchase({ ...form })
  if (res.ok) { ElMessage.success(res.msg); dialog.value = false } else ElMessage.error(res.msg)
}
function doInbound(row) {
  const res = store.inboundPurchase(row.id)
  res.ok ? ElMessage.success(res.msg) : ElMessage.error(res.msg)
}

const returnDialog = ref(false)
const returnForm = reactive({ purchaseId: '', maxQty: 0, qty: 1, date: today(), reason: '' })
function openReturn(row) {
  Object.assign(returnForm, {
    purchaseId: row.id, maxQty: row.qty - store.returnedPurchaseQty(row.id),
    qty: 1, date: today(), reason: ''
  })
  returnDialog.value = true
}
function resetReturn() {
  Object.assign(returnForm, { purchaseId: '', maxQty: 0, qty: 1, date: today(), reason: '' })
}
function submitReturn() {
  const res = store.purchaseReturn({ ...returnForm })
  if (res.ok) { ElMessage.success(res.msg); returnDialog.value = false } else ElMessage.error(res.msg)
}

const printOrder = ref(null)
async function printRow(row) {
  printOrder.value = row
  await nextTick()
  window.addEventListener('afterprint', () => { printOrder.value = null }, { once: true })
  window.print()
}
</script>
