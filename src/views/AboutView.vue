<template>
  <div>
    <h2 class="page-title">系统说明</h2>
    <p class="page-desc">本系统为「AI 编程与 ERP 开发」课程设计，面向科普器材与科普活动物资的多仓多步进销存管理。</p>

    <el-row :gutter="16">
      <el-col :md="14">
        <el-card shadow="never" style="margin-bottom:16px">
          <template #header>任务与场景实现对照</template>
          <el-table :data="requirementRows" border size="small">
            <el-table-column prop="item" label="要求项" width="140" />
            <el-table-column prop="content" label="本系统实现" />
          </el-table>
        </el-card>

        <el-card shadow="never" style="margin-bottom:16px">
          <template #header>多步收发货流程</template>
          <div class="flow-step"><div class="num">1</div><span><b>采购确认</b>：按「购买」路线生成收货单 BJ/IN/，目的位置是收货质检区</span></div>
          <div class="flow-arrow"><el-icon><ArrowDown /></el-icon></div>
          <div class="flow-step"><div class="num">2</div><span><b>两步收货</b>：验证收货 → 货进质检区（不进库存）；不合格退回供应商 → 自动生成上架单 BJ/STOR/</span></div>
          <div class="flow-arrow"><el-icon><ArrowDown /></el-icon></div>
          <div class="flow-step"><div class="num">3</div><span><b>上架</b>：按上架规则（产品类别→存储区+容量/承重/混放）算出建议货位，放不下回落到库存</span></div>
          <div class="flow-arrow"><el-icon><ArrowDown /></el-icon></div>
          <div class="flow-step"><div class="num">4</div><span><b>按路线发货</b>：按「订单行 &gt; 产品 &gt; 产品类别 &gt; 仓库默认」解析路线；普通商品走三步发货 BJ/PICK/ → BJ/PACK/ → BJ/OUT/ → 客户；大件商品走「大件直发」一步出库（库存 → 客户，不进打包区）</span></div>
          <div class="flow-arrow"><el-icon><ArrowDown /></el-icon></div>
          <div class="flow-step"><div class="num">5</div><span><b>部分发货 / 欠货回补</b>：拣货数量可改，少于订单量时生成欠货回补拣货单，订单显示「部分发货」，补发完自动转「已交付」；退货按实际交付数量上限校验</span></div>
          <div class="flow-arrow"><el-icon><ArrowDown /></el-icon></div>
          <div class="flow-step"><div class="num">6</div><span><b>调拨与售后闭环</b>：跨仓补给（经中转，4张单）/ 内部调拨（1张单）；客户退货由销售按交货单申请（三步发货页），库存验收、质检、重新上架或不合格品处理（调拨与退货任务页 + 两步收货页），按成交价红冲并同步订单终态</span></div>
          <div class="flow-arrow"><el-icon><ArrowDown /></el-icon></div>
          <div class="flow-step"><div class="num">7</div><span><b>报表</b>：出入库趋势、销售分析（日期/终态筛选、销售趋势、客户对账单、退货明细打印）、库存资金构成与客户 360</span></div>
        </el-card>
      </el-col>

      <el-col :md="10">
        <el-card shadow="never">
          <template #header>四人分组分工（科普物资保障项目组）</template>
          <div v-for="r in store.roles" :key="r.key" class="role-card">
            <div class="role-icon" :style="{ background: r.color }"><el-icon :size="20"><component :is="r.icon" /></el-icon></div>
            <div>
              <div class="role-name">{{ r.name }} <el-tag size="small" effect="plain">{{ r.person }}</el-tag></div>
              <div class="role-desc">{{ r.desc }}</div>
            </div>
          </div>
          <el-alert title="演示账号登录（密码均 123456），左上角可切换；不同角色看到不同菜单与主页，体现分工与权限。多人各自电脑操作需先点击「使用 WorkBuddy 登录」开启云端同步。" type="info" :closable="false" show-icon style="margin-top:14px" />
        </el-card>

        <el-card shadow="never" style="margin-top:16px">
          <template #header>关键数字</template>
          <div class="key-nums">
            <div class="kn"><b>3</b><span>仓库</span></div>
            <div class="kn"><b>{{ store.locations.length }}</b><span>库位</span></div>
            <div class="kn"><b>{{ store.putawayRules.length }}</b><span>上架规则</span></div>
            <div class="kn"><b>6</b><span>调拨状态</span></div>
          </div>
          <div class="money-line">当前在手库存价值：<b>{{ money(store.totalStockAmount) }}</b></div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { useErpStore } from '@/stores/erp'
import { ArrowDown } from '@element-plus/icons-vue'
import { money } from '@/utils/format'
const store = useErpStore()
const requirementRows = [
  { item: '案例场景', content: '星河科普 · 科普器材与科普活动物资：北京科普器材主仓(BJ) / 上海科普活动分仓(SH) / 广州科普基地仓(GZ)，单号前缀 BJ/IN/、BJ/PICK/…' },
  { item: '库位与规则', content: '库位层级（A光学仪器/B活动物资/C大件设备/D配件耗材）、4 个存储类别（SC01~SC04，承重/混放/容量）、5 条上架规则全绑定' },
  { item: '多步收发货', content: '北京主仓两步收货（收货+上架）、三步发货（拣货+打包+交货）；上海/广州分仓一步收发；大件商品一步直发（库存→客户）' },
  { item: '路线与策略', content: '路线优先级：订单行/表头 > 产品 > 产品类别 > 仓库默认，共 3 条路线（三步/一步/大件直发）；下架策略（FIFO/LIFO/最近位置）、预留策略（确认时/手动/计划日期前）、上架规则（类别→货位+承重/混放/容量）' },
  { item: '部分发货与回补', content: '拣货数量可改，不足订单量自动生成欠货回补拣货单；订单从「部分发货」补发后转「已交付」，退货上限=实际交付−已退' },
  { item: '调拨与退货闭环', content: '跨仓补给（补货自+中转）/ 直接内部调拨 / 退供应商；客户退货申请由销售在「三步发货」页按交货单创建，库存负责退货收货、质检、重新上架或不合格品处理，采购跟进供应商退货；按成交价红冲，订单终态同步' },
  { item: '报表与客户 360', content: '出入库趋势、销售分析（日期范围/订单状态筛选、销售趋势、订单终态明细、退货明细打印、客户对账单导出）、库存与资金汇总、客户 360' },
  { item: '分工与权限', content: '库存（白璇）/ 采购（林慧仪）/ 销售（姚瑜巧）/ 应用部署（曾子萱），四账号登录；库存可在「三步发货」执行拣货、改拣货量、打包与交货，销售负责建单与售后，越权自动拦截' },
  { item: '多人协同', content: 'WorkBuddy 账号云端登录后，四人共用同一份云端业务快照（版本号乐观锁 + 5 秒自动同步），各自电脑操作实时共享；未登录云端时降级为本地演示模式' },
  { item: '库存口径', content: '「库存管理」页顶部集中定义：在手/可用/预留/在途/待检/退货六项指标及可售位置边界；采购建议与销售统一按可售货位算可用，在途采购只含已确认尚未收货部分' },
  { item: '采购台账跟催', content: '采购订单台账新增预计到货日、逾期天数、跟催状态与最近跟催日期，支持到货进度筛选、标记已跟催、修改预计到货日与沟通日志回看' },
  { item: '技术路线', content: 'Vue 3 + Vite + Element Plus + Pinia + localStorage 本地缓存 + WorkBuddy 云数据库同步' }
]
</script>

<style scoped>
.role-card { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid #f0f2f5; }
.role-icon { width: 40px; height: 40px; border-radius: 10px; color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.role-name { font-size: 14px; font-weight: 600; }
.role-desc { font-size: 12px; color: #909399; margin-top: 2px; }
.flow-arrow { text-align: center; color: #c0c4cc; padding: 4px 0; }
.key-nums { display:flex; justify-content:space-around; }
.kn { display:flex; flex-direction:column; align-items:center; }
.kn b { font-size:26px; color:#1677ff; }
.kn span { font-size:12px; color:#909399; }
.money-line { margin-top:14px; font-size:13px; color:#606266; text-align:center; }
.money-line b { color:#f56c6c; font-size:16px; }
</style>
