<template>
  <div>
    <h2 class="page-title">销售管理</h2>
    <p class="page-desc">创建销售订单（自动校验库存），确认后办理出库并扣减库存；支持销售退货、单据筛选与打印。对应分工：销售 1 人。</p>

    <el-card shadow="never" style="margin-bottom:16px">
      <template #header>
        <div class="toolbar" style="margin:0">
          <span style="font-weight:600">新建销售订单</span>
          <div class="spacer"></div>
          <el-button type="primary" :icon="Plus" @click="dialog = true">新建销售单</el-button>
        </div>
      </template>
      <div class="flow-step">
        <div class="num">1</div><span>创建销售单（校验库存）</span>
        <el-icon style="color:#94a3b8"><Right /></el-icon>
        <div class="num">2</div><span>确认出库</span>
        <el-icon style="color:#94a3b8"><Right /></el-icon>
        <div class="num">3</div><span>库存自动扣减 + 生成流水</span>
        <el-icon style="color:#94a3b8"><Right /></el-icon>
        <div class="num">4</div><span>销售退货（可选）</span>
      </div>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="toolbar" style="margin:0">
          <span style="font-weight:600">销售订单列表</span>
          <div class="spacer"></div>
          <el-tag type="info" size="small" effect="plain">共 {{ filtered.length }} / {{ store.db.sales.length }} 张</el-tag>
        </div>
      </template>

      <div class="toolbar">
        <el-input v-model="filters.keyword" placeholder="搜索单号 / 物料 / 备注" clearable style="width:240px" />
        <el-select v-model="filters.status" placeholder="状态" clearable style="width:130px">
          <el-option label="待出库" value="draft" />
          <el-option label="已出库" value="done" />
        </el-select>
        <el-select v-model="filters.customerId" placeholder="客户" clearable filterable style="width:200px">
          <el-option v-for="c in store.customers" :key="c.id" :label="c.name" :value="c.id" />
        </el-select>
        <el-select v-model="filters.productId" placeholder="物料" clearable filterable style="width:180px">
          <el-option v-for="p in store.products" :key="p.id" :label="p.name" :value="p.id" />
        </el-select>
        <el-button link @click="resetFilters">重置筛选</el-button>
      </div>

      <el-table :data="filtered" border stripe style="width:100%">
        <el-table-column prop="id" label="销售单号" width="110" />
        <el-table-column label="客户" min-width="150">
          <template #default="{ row }">{{ store.customerMap[row.customerId]?.name || '-' }}</template>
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
              {{ row.status === 'done' ? '已出库' : '待出库' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="退货" width="90">
          <template #default="{ row }">
            <el-tag v-if="store.returnedSaleQty(row.id)" type="danger" size="small" effect="plain">
              退 {{ store.returnedSaleQty(row.id) }}
            </el-tag>
            <span v-else style="color:#c0c4cc">-</span>
          </template>
        </el-table-column>
        <el-table-column prop="note" label="备注" min-width="140" show-overflow-tooltip />
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button v-if="row.status === 'draft'" type="primary" size="small" link @click="doOutbound(row)">确认出库</el-button>
            <el-button v-else-if="store.returnedSaleQty(row.id) < row.qty" type="danger" size="small" link @click="openReturn(row)">退货</el-button>
            <el-button size="small" link @click="printRow(row)">打印</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialog" title="新建销售订单" width="520px" @closed="resetForm">
      <el-form :model="form" label-width="90px">
        <el-form-item label="客户">
          <el-select v-model="form.customerId" placeholder="请选择客户" style="width:100%" filterable>
            <el-option v-for="c in store.customers" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="销售物料">
          <el-select v-model="form.productId" placeholder="请选择物料" style="width:100%" filterable>
            <el-option v-for="p in store.products" :key="p.id" :label="`${p.name}（库存 ${store.qtyOf(p.id)} ${p.unit}）`" :value="p.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="数量">
          <el-input-number v-model="form.qty" :min="1" style="width:100%" />
          <div v-if="form.productId" style="font-size:12px;color:#909399;margin-top:4px">
            当前可用库存：{{ store.qtyOf(form.productId) }} {{ store.productMap[form.productId]?.unit }}
          </div>
        </el-form-item>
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

    <el-dialog v-model="returnDialog" title="销售退货" width="480px" @closed="resetReturn">
      <el-alert type="warning" :closable="false" show-icon style="margin-bottom:14px"
        title="退货后库存将增加并生成退货流水；累计退货数量不能超过原销售数量。" />
      <el-form :model="returnForm" label-width="90px">
        <el-form-item label="销售单"><el-input :model-value="returnForm.saleId" disabled /></el-form-item>
        <el-form-item label="可退数量"><el-input :model-value="returnForm.maxQty" disabled /></el-form-item>
        <el-form-item label="退货数量"><el-input-number v-model="returnForm.qty" :min="1" :max="returnForm.maxQty" style="width:100%" /></el-form-item>
        <el-form-item label="退货日期">
          <el-date-picker v-model="returnForm.date" type="date" value-format="YYYY-MM-DD" style="width:100%" />
        </el-form-item>
        <el-form-item label="退货原因"><el-input v-model="returnForm.reason" placeholder="如：客户少收 / 质量问题" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="returnDialog = false">取消</el-button>
        <el-button type="danger" @click="submitReturn">确认退货</el-button>
      </template>
    </el-dialog>

    <div v-if="printOrder" class="print-only">
      <h1>销售订单</h1>
      <div class="print-meta">
        <span>单号：{{ printOrder.id }}</span>
        <span>状态：{{ printOrder.status === 'done' ? '已出库' : '待出库' }}</span>
        <span>打印时间：{{ new Date().toLocaleString('zh-CN') }}</span>
      </div>
      <table class="print-table">
        <tr><th>客户</th><td>{{ store.customerMap[printOrder.customerId]?.name }}</td><th>下单日期</th><td>{{ printOrder.date }}</td></tr>
        <tr><th>物料</th><td>{{ store.productMap[printOrder.productId]?.name }}</td><th>数量</th><td>{{ printOrder.qty }} {{ store.productMap[printOrder.productId]?.unit }}</td></tr>
        <tr><th>单价</th><td>{{ money(store.productMap[printOrder.productId]?.price) }}</td><th>金额</th><td>{{ money(store.productMap[printOrder.productId]?.price * printOrder.qty) }}</td></tr>
        <tr><th>备注</th><td colspan="3">{{ printOrder.note || '—' }}</td></tr>
      </table>
      <div class="print-sign">销售员：____________　　客户签收：____________　　日期：____________</div>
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
const form = reactive({ customerId: '', productId: '', qty: 1, date: today(), note: '' })

const filters = reactive({ keyword: '', status: '', customerId: '', productId: '' })
const filtered = computed(() => store.db.sales.filter(s => {
  const kw = filters.keyword.trim()
  const hitKw = !kw || [s.id, s.note, store.productMap[s.productId]?.name, store.customerMap[s.customerId]?.name]
    .some(v => String(v || '').includes(kw))
  return hitKw && (!filters.status || s.status === filters.status) &&
    (!filters.customerId || s.customerId === filters.customerId) &&
    (!filters.productId || s.productId === filters.productId)
}))
function resetFilters() {
  Object.assign(filters, { keyword: '', status: '', customerId: '', productId: '' })
}

function resetForm() {
  Object.assign(form, { customerId: '', productId: '', qty: 1, date: today(), note: '' })
}
function submit() {
  if (!form.customerId || !form.productId) { ElMessage.warning('请选择客户和物料'); return }
  const res = store.createSale({ ...form })
  if (res.ok) { ElMessage.success(res.msg); dialog.value = false } else ElMessage.error(res.msg)
}
function doOutbound(row) {
  const res = store.outboundSale(row.id)
  res.ok ? ElMessage.success(res.msg) : ElMessage.error(res.msg)
}

const returnDialog = ref(false)
const returnForm = reactive({ saleId: '', maxQty: 0, qty: 1, date: today(), reason: '' })
function openReturn(row) {
  Object.assign(returnForm, {
    saleId: row.id, maxQty: row.qty - store.returnedSaleQty(row.id),
    qty: 1, date: today(), reason: ''
  })
  returnDialog.value = true
}
function resetReturn() {
  Object.assign(returnForm, { saleId: '', maxQty: 0, qty: 1, date: today(), reason: '' })
}
function submitReturn() {
  const res = store.saleReturn({ ...returnForm })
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
