<template>
  <div>
    <h2 class="page-title">数据看板</h2>
    <p class="page-desc">星河科普 · 科普器材与科普活动物资，3 仓多步进销存全景概览，数据实时汇总自收货、上架、拣货、发货、调拨与退货。</p>

    <!-- 仓库概览 -->
    <el-row :gutter="12" style="margin-bottom:16px">
      <el-col :span="8" v-for="w in store.warehouses" :key="w.code">
        <el-card shadow="hover" class="wh-mini">
          <div class="wh-mini-head"><span class="wh-code" :style="{background:w.color}">{{ w.code }}</span><b>{{ w.name }}</b></div>
          <div class="wh-mini-body">
            <div><span>库存</span><b>{{ whQty(w.code) }}</b></div>
            <div><span>库位</span><b>{{ store.locations.filter(l=>l.warehouse===w.code).length }}</b></div>
            <div><span>收发</span><b>{{ w.inboundSteps }}收/{{ w.outboundSteps }}发</b></div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16">
      <el-col :xs="24" :sm="12" :md="6" v-for="c in cards" :key="c.label">
        <el-card shadow="hover">
          <div class="stat-card">
            <div class="stat-icon" :style="{ background: c.color }"><el-icon :size="26"><component :is="c.icon" /></el-icon></div>
            <div><div class="stat-value">{{ c.value }}</div><div class="stat-label">{{ c.label }}</div></div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 作业看板：按作业类型待处理 -->
    <el-card shadow="never" class="mt16">
      <template #header><span>作业看板（按作业类型 · 待处理）</span><el-tag size="small" type="info" style="margin-left:8px">{{ store.pendingTransfers.length }} 张</el-tag></template>
      <div class="op-board">
        <div v-for="o in store.transferByOpType" :key="o.opType" class="op-card">
          <div class="op-head"><el-tag size="small" :color="opColor(o.opType)" style="color:#fff;border:none">{{ o.opType }}</el-tag><b>{{ o.total }}</b></div>
          <div class="op-line"><span>就绪</span><b class="c-blue">{{ o.ready }}</b></div>
          <div class="op-line"><span>等待</span><b class="c-orange">{{ o.pending + o.waiting }}</b></div>
          <div class="op-line" v-if="o.starred"><span>加星</span><b class="c-red">{{ o.starred }}</b></div>
        </div>
        <el-empty v-if="!store.transferByOpType.length" description="暂无待处理作业" :image-size="60" />
      </div>
    </el-card>

    <el-row :gutter="16" class="mt16">
      <el-col :md="14">
        <el-card shadow="never">
          <template #header>各产品库存 vs 安全库存</template>
          <div ref="barEl" style="height:300px"></div>
        </el-card>
      </el-col>
      <el-col :md="10">
        <el-card shadow="never">
          <template #header>库存金额按仓库构成</template>
          <div ref="pieEl" style="height:300px"></div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16" class="mt16">
      <el-col :md="12">
        <el-card shadow="never">
          <template #header>
            <span>库存预警 → 采购建议</span>
            <el-tag :type="store.purchaseSuggestions.length ? 'danger' : 'success'" size="small" style="margin-left:8px">{{ store.purchaseSuggestions.length }} 项</el-tag>
          </template>
          <el-alert v-if="!store.purchaseSuggestions.length" title="可用库存 + 在途采购均满足安全库存，无需补货" type="success" :closable="false" show-icon />
          <div v-for="w in store.purchaseSuggestions" :key="w.productId" class="warn-row">
            <el-icon color="#f56c6c"><WarningFilled /></el-icon>
            <span>{{ w.name }}</span>
            <span class="safe">可用 {{ w.available }} / 安全 {{ w.safety }} / 在途 {{ w.inTransitPurchase }}</span>
            <el-tag type="danger" size="small">建议采购 {{ w.suggestQty }} {{ w.unit }}</el-tag>
            <el-button v-if="canPurchase" size="small" type="primary" link @click="bringToPurchase(w)">带入采购单</el-button>
          </div>
          <div class="hint">建议采购量 = 安全库存 − 可售可用库存 − 在途采购（已确认尚未收货的 PO 数量，不含退货未清量）。</div>
        </el-card>
      </el-col>
      <el-col :md="12">
        <el-card shadow="never">
          <template #header>最近库存动态</template>
          <el-timeline>
            <el-timeline-item v-for="m in recentMoves" :key="m.id" :timestamp="m.date" :color="m.type === 'in' ? '#52c41a' : '#fa8c16'">
              {{ store.opLabel(m) || (m.type === 'in' ? '入库' : '出库') }}：{{ store.productMap[m.productId]?.name }} ×{{ m.qty }}
              <span class="ref">（{{ m.ref }}）</span>
            </el-timeline-item>
          </el-timeline>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import * as echarts from 'echarts'
import { useErpStore } from '@/stores/erp'
import { money, opTypeColor } from '@/utils/format'

const store = useErpStore()
const router = useRouter()
const barEl = ref()
const pieEl = ref()
const opColor = (op) => opTypeColor(op)
const canPurchase = computed(() => ['purchase', 'test'].includes(store.currentRole))
function bringToPurchase(item) {
  router.push({ path: '/receiving', query: { productId: item.productId, qty: item.suggestQty } })
}

function whQty(code) {
  const locs = store.locations.filter(l => l.warehouse === code).map(l => l.id)
  return store.db.stocks.filter(s => locs.includes(s.locationId)).reduce((a, s) => a + s.qty, 0)
}

const cards = computed(() => [
  { label: '在手库存', value: store.totalSkuQty, icon: 'Box', color: '#1677ff' },
  { label: '库存总金额', value: money(store.totalStockAmount), icon: 'Wallet', color: '#52c41a' },
  { label: '待处理作业', value: store.pendingTransfers.length, icon: 'Tickets', color: '#faad14' },
  { label: '仓库间中转', value: store.inTransit.reduce((s,x)=>s+x.qty,0), icon: 'Van', color: '#722ed1' }
])
const warnList = computed(() => store.stockSummary.filter(r => r.warning))
const recentMoves = computed(() => store.db.moves.slice(0, 6))

onMounted(async () => {
  await nextTick()
  const names = store.stockSummary.map(r => r.name)
  const bar = echarts.init(barEl.value)
  bar.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['当前库存', '安全库存'] },
    grid: { left: 10, right: 16, bottom: 30, top: 40, containLabel: true },
    xAxis: { type: 'category', data: names, axisLabel: { rotate: 25, fontSize: 11 } },
    yAxis: { type: 'value' },
    series: [
      { name: '当前库存', type: 'bar', data: store.stockSummary.map(r => r.qty), itemStyle: { color: '#1677ff', borderRadius: [4,4,0,0] } },
      { name: '安全库存', type: 'bar', data: store.stockSummary.map(r => r.safety), itemStyle: { color: '#ffc069', borderRadius: [4,4,0,0] } }
    ]
  })
  const pie = echarts.init(pieEl.value)
  pie.setOption({
    tooltip: { trigger: 'item', formatter: p => `${p.name}<br/>${money(p.value)} (${p.percent}%)` },
    legend: { type: 'scroll', bottom: 0, textStyle: { fontSize: 11 } },
    series: [{ type: 'pie', radius: ['40%', '68%'], center: ['50%', '44%'], data: store.warehouseAmount, label: { show: false } }]
  })
  window.addEventListener('resize', () => { bar.resize(); pie.resize() })
})
</script>

<style scoped>
.warn-row { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid #f0f2f5; font-size: 13px; }
.warn-row .safe { color: #909399; font-size: 12px; }
.ref { color: #a0aec0; font-size: 12px; }
.wh-mini-head { display:flex; align-items:center; gap:8px; margin-bottom:10px; }
.wh-code { color:#fff; font-weight:700; padding:3px 9px; border-radius:6px; font-size:12px; }
.wh-mini-body { display:flex; justify-content:space-between; font-size:12px; color:#606266; }
.wh-mini-body div { display:flex; flex-direction:column; align-items:center; }
.wh-mini-body b { font-size:16px; color:#1f2937; margin-top:3px; }
.op-board { display:flex; gap:12px; flex-wrap:wrap; }
.op-card { border:1px solid #eef1f5; border-radius:8px; padding:10px 14px; min-width:110px; }
.op-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:8px; }
.op-line { display:flex; justify-content:space-between; font-size:12px; color:#909399; padding:2px 0; }
.c-blue { color:#1677ff; } .c-orange { color:#fa8c16; } .c-red { color:#f56c6c; }
.hint { margin-top:8px; font-size:12px; color:#909399; }
</style>
