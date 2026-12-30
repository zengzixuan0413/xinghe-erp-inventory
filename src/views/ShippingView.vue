<template>
  <div>
    <el-alert type="info" :closable="false" show-icon style="margin-bottom:16px"
      title="销售工作台 · 路线发货 / 部分发货 / 售后闭环"
      description="按 P3 第 5 章路线优先级（订单行 › 产品 › 类别 › 仓库）生成单据：常规商品走拣货→打包→交货，大件设备走「大件直发」一步出库；拣货数量可改，欠货自动生成回补拣货单；客户退货由销售在「客户退货」入口按交货单申请并红冲，库存负责拣货、打包、交货及退货收货质检与重新上架。" />

    <el-row :gutter="16">
      <el-col :span="10">
        <el-card v-if="canSale">
          <template #header><b>新建销售订单（按路线生成首步单据）</b></template>
          <el-form label-width="90px" size="small">
            <el-form-item label="客户">
              <el-select v-model="form.customerId" style="width:100%" filterable>
                <el-option v-for="c in store.customers" :key="c.id" :label="c.name" :value="c.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="发货仓库">
              <el-select v-model="form.warehouse" style="width:100%">
                <el-option v-for="w in store.warehouses" :key="w.code"
                  :label="`${w.name}（${stockText(w.code)}）`" :value="w.code" />
              </el-select>
            </el-form-item>
            <el-form-item label="发货路线">
              <el-select v-model="form.route" style="width:100%">
                <el-option label="自动（按路线规则优先级）" value="auto" />
                <el-option v-for="r in store.deliveryRoutes" :key="r.code" :label="`${r.name} · ${r.steps} 步`" :value="r.code" />
              </el-select>
            </el-form-item>
            <el-form-item label="客户单号"><el-input v-model="form.customerDoc" placeholder="如 HC-PO-26102" /></el-form-item>
            <el-form-item label="订单日期"><el-date-picker v-model="form.date" type="date" value-format="YYYY-MM-DD" style="width:100%" /></el-form-item>
            <el-form-item label="承诺日期"><el-date-picker v-model="form.promiseDate" type="date" value-format="YYYY-MM-DD" style="width:100%" /></el-form-item>
            <el-form-item label="销售明细">
              <div class="line-head">
                <span style="flex:1;min-width:110px">产品</span>
                <span style="width:74px">数量</span>
                <span style="width:80px">单价</span>
                <span class="line-amt">金额</span>
                <span style="width:32px"></span>
              </div>
              <div v-for="(l,i) in form.lines" :key="i" class="line-block">
                <div class="line-row">
                  <el-select v-model="l.productId" filterable placeholder="产品" style="flex:1;min-width:110px" @change="onLineProduct(l)">
                    <el-option v-for="p in store.products" :key="p.id" :label="`${p.name}（可用 ${store.availableOf(p.id, form.warehouse)}）`" :value="p.id" />
                  </el-select>
                  <el-input-number v-model="l.qty" :min="1" :max="9999" size="small" controls-position="right" style="width:74px" />
                  <el-input-number v-model="l.price" :min="0" :precision="2" :step="10" size="small" controls-position="right" style="width:80px" />
                  <span class="line-amt">{{ money(l.qty * (l.price || 0)) }}</span>
                  <el-button :icon="Delete" size="small" @click="form.lines.splice(i,1)" />
                </div>
                <div class="line-sub">
                  <el-select v-model="l.route" size="small" style="width:126px">
                    <el-option label="自动（按规则）" value="auto" />
                    <el-option v-for="r in store.deliveryRoutes" :key="r.code" :label="r.name" :value="r.code" />
                  </el-select>
                  <span class="hint" style="margin:0">→ {{ resolvedRouteText(l) }}</span>
                </div>
              </div>
              <el-button size="small" :icon="Plus" @click="form.lines.push({productId:'',qty:1,price:0,route:'auto'})">添加一行</el-button>
              <div class="total-line">订单合计：<b>{{ money(formTotal) }}</b></div>
            </el-form-item>
            <el-form-item label="收货联系人"><el-input v-model="form.shipContact" :placeholder="defaultContact" /></el-form-item>
            <el-form-item label="收货地址"><el-input v-model="form.shipAddress" :placeholder="defaultAddress" /></el-form-item>
            <el-form-item label="联系电话"><el-input v-model="form.shipPhone" :placeholder="defaultPhone" /></el-form-item>
            <el-form-item label="备注"><el-input v-model="form.note" /></el-form-item>
            <el-form-item v-if="canSale">
              <el-button type="primary" @click="submitSale(false)">确认销售单</el-button>
              <el-button @click="submitSale(true)">保存草稿</el-button>
              <el-button @click="resetForm">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card v-else>
          <template #header><b>库存发货作业（不建销售单）</b></template>
          <el-alert type="info" :closable="false" show-icon style="margin-bottom:12px"
            title="销售订单由销售角色创建；库存只负责按路线拣货、打包、交货与预留，并配合退货收货质检、重新上架。" />
          <el-descriptions :column="1" border size="small">
            <el-descriptions-item label="待验证拣货单">{{ pendingPickCount }} 张</el-descriptions-item>
            <el-descriptions-item label="待验证打包单">{{ pendingPackCount }} 张</el-descriptions-item>
            <el-descriptions-item label="待验证交货单">{{ pendingDeliveryCount }} 张</el-descriptions-item>
            <el-descriptions-item label="待处理客户退货收货">{{ pendingCustReturnCount }} 张</el-descriptions-item>
          </el-descriptions>
          <div class="sub-title">发货路线（按订单行 › 产品 › 类别 › 仓库默认优先级）</div>
          <el-table :data="store.deliveryRoutes" border size="small">
            <el-table-column label="路线" width="92">
              <template #default="{row}">{{ routeShort(row.code) }}</template>
            </el-table-column>
            <el-table-column prop="desc" label="作业说明" min-width="170" />
          </el-table>
          <div class="hint">在右侧对「拣货 / 打包 / 交货单」单点「验证」；拣货可点「改拣货量」只拣一部分，欠货自动生成回补拣货单；大件直发单直接从库存出库，不走打包区。客户退货由销售申请、库存验收。</div>
        </el-card>
        <el-alert type="success" :closable="false" show-icon style="margin-top:12px" :title="'当前预留方式：' + modeLabel" />
      </el-col>

      <el-col :span="14">
        <el-card>
          <template #header>
            <div class="card-head">
              <span><b>业务单据（含路线与欠货回补）</b></span>
              <div style="display:flex;align-items:center;gap:8px">
                <el-select v-model="bizFilter" size="small" style="width:125px">
                  <el-option v-for="b in bizOptions" :key="b" :label="b" :value="b" />
                </el-select>
                <el-tag size="small">{{ shippingList.filter(t=>!['done','cancel'].includes(t.status)).length }} 张待处理</el-tag>
              </div>
            </div>
          </template>
          <el-table :data="shippingList" border size="small" max-height="560">
            <el-table-column prop="id" label="单号" width="128" />
            <el-table-column label="作业" width="78">
              <template #default="{row}"><el-tag size="small" :color="opColor(store.opLabel(row))" style="color:#fff;border:none">{{ store.opLabel(row) }}</el-tag></template>
            </el-table-column>
            <el-table-column label="路线" width="105">
              <template #default="{row}">
                <el-tag v-if="row.route==='bulk_direct'" size="small" type="warning" effect="plain">大件直发</el-tag>
                <el-tag v-else-if="row.route==='one_step'" size="small" type="info" effect="plain">一步发货</el-tag>
                <span v-else class="readonly-cell">三步发货</span>
              </template>
            </el-table-column>
            <el-table-column label="从 → 到" min-width="140">
              <template #default="{row}">{{ short(row.from) }} → {{ short(row.to) }}</template>
            </el-table-column>
            <el-table-column label="明细" min-width="220">
              <template #default="{row}">{{ lineShort(row) }}</template>
            </el-table-column>
            <el-table-column prop="status" label="状态" width="95">
              <template #default="{row}"><el-tag size="small" :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag></template>
            </el-table-column>
            <el-table-column label="操作" width="195" fixed="right">
              <template #default="{row}">
                <el-button v-if="row.status==='ready' && row.opType==='拣货' && canValidate(row)" link size="small" type="warning" @click="openSplit(row)">改拣货量</el-button>
                <el-button v-if="row.status==='ready' && canValidate(row)" link size="small" type="primary" @click="validate(row,false)">验证</el-button>
                <el-button v-if="row.status==='ready' && canValidate(row)" link size="small" @click="validate(row,true)">验证并打印</el-button>
                <el-button v-if="row.status==='pending' && canValidate(row)" link size="small" type="warning" @click="reserve(row)">预留</el-button>
                <el-button v-if="row.status==='ready' && canValidate(row)" link size="small" @click="unreserve(row)">取消预留</el-button>
                <el-button v-if="(row.status==='pending'||row.status==='ready') && canValidate(row)" link size="small" :type="store.db.starred.includes(row.id)?'warning':''" @click="star(row)">{{ store.db.starred.includes(row.id)?'★':'☆' }}</el-button>
                <el-button v-if="!['done','cancel'].includes(row.status) && canValidate(row)" link size="small" type="danger" @click="cancel(row)">取消</el-button>
              </template>
            </el-table-column>
          </el-table>
          <div class="hint">提示：拣货可点「改拣货量」只拣一部分，欠货自动生成回补拣货单；大件直发单直接从库存出库，不走打包区。</div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 销售订单列表：路线、已交/欠货、已退/红冲、终态、草稿确认与变更 -->
    <el-card style="margin-top:16px">
      <template #header>
        <div class="card-head">
          <span><b>销售订单列表（含路线、欠货与退货终态）</b></span>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <el-select v-model="orderStatusFilter" size="small" clearable placeholder="全部状态" style="width:165px">
              <el-option v-for="s in orderStatuses" :key="s" :label="s" :value="s" />
            </el-select>
            <el-button v-if="canSale" size="small" :disabled="!selectedOrders.length" :icon="Printer" @click="batchPrint">批量打印（{{ selectedOrders.length }}）</el-button>
            <el-button v-if="canSale" size="small" type="warning" :icon="RefreshLeft" @click="openReturnDialog">客户退货</el-button>
            <span class="hint" style="margin:0">交货验证仅表示货物已出库，不代表客户签收</span>
          </div>
        </div>
      </template>
      <el-table :data="filteredSales" border size="small" max-height="380" :row-class-name="orderRowClass" @selection-change="v => selectedOrders = v">
        <el-table-column v-if="canSale" type="selection" width="38" />
        <el-table-column prop="id" label="订单号" width="100" />
        <el-table-column label="客户" min-width="135">
          <template #default="{row}">{{ store.customerMap[row.customerId]?.name }}</template>
        </el-table-column>
        <el-table-column label="仓库" width="60"><template #default="{row}">{{ row.warehouse }}</template></el-table-column>
        <el-table-column label="路线" min-width="125">
          <template #default="{row}">
            <el-tag v-if="(row.routeSummary||'').includes('大件直发')" size="small" type="warning" effect="plain">大件直发</el-tag>
            <el-tag v-else-if="(row.routeSummary||'').includes('一步发货')" size="small" type="info" effect="plain">一步发货</el-tag>
            <span v-else class="readonly-cell">三步发货</span>
            <span v-if="(row.routeSummary||'').includes('混合路线')" class="hint" style="margin-left:4px">混合</span>
          </template>
        </el-table-column>
        <el-table-column prop="date" label="订单日期" width="100" />
        <el-table-column label="承诺日期" width="105">
          <template #default="{row}">
            <span :class="{ overdue: isOverdue(row) }">{{ row.promiseDate || row.date || '—' }}{{ isOverdue(row) ? ' ⚠' : '' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="明细" min-width="145"><template #default="{row}">{{ lineText(row) }}</template></el-table-column>
        <el-table-column label="订单/已交/欠货" width="125">
          <template #default="{row}">
            <span>{{ statsOf(row).orderQty }} / </span><b>{{ statsOf(row).deliveredQty }}</b>
            <span v-if="statsOf(row).outstandingQty > 0" class="c-orange"> / 欠{{ statsOf(row).outstandingQty }}</span>
          </template>
        </el-table-column>
        <el-table-column label="已退 / 红冲" width="125">
          <template #default="{row}">
            <span :class="{ 'c-red': statsOf(row).returnedQty > 0 }">{{ statsOf(row).returnedQty }} 件 / {{ money(statsOf(row).returnAmount) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="关联单据" min-width="170">
          <template #default="{row}">
            <div v-for="d in store.saleDocs(row.id)" :key="d.id" class="doc-chip">{{ store.opLabel(d) }} {{ d.id }}<span v-if="d.backorder"> · 欠货回补</span></div>
          </template>
        </el-table-column>
        <el-table-column label="订单终态" width="145">
          <template #default="{row}"><el-tag size="small" :type="deliveryTag(store.saleStatus(row.id))">{{ store.saleStatus(row.id) }}</el-tag></template>
        </el-table-column>
        <el-table-column label="操作" width="185" fixed="right">
          <template #default="{row}">
            <el-button v-if="canSale && row.status==='draft'" link size="small" type="success" @click="confirmDraft(row)">确认订单</el-button>
            <el-button v-if="canSale && !['cancel','draft'].includes(row.status)" link size="small" @click="openChange(row)">变更</el-button>
            <el-button link size="small" type="primary" @click="openDetail(row)">详情</el-button>
            <el-button link size="small" @click="printSale(row)">打印</el-button>
            <el-button v-if="canSale && canCancelSale(row)" link size="small" type="danger" @click="cancelSale(row)">取消</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 销售订单详情：路线、履约/红冲、明细路线、关联单据与售后记录 -->
    <el-dialog v-model="detailDialog" :title="`销售订单详情 · ${detailDoc?.id}`" width="900px">
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="订单号">{{ detailDoc?.id }}</el-descriptions-item>
        <el-descriptions-item label="客户">{{ store.customerMap[detailDoc?.customerId]?.name }}</el-descriptions-item>
        <el-descriptions-item label="发货仓库">{{ store.warehouseMap[detailDoc?.warehouse]?.name }}</el-descriptions-item>
        <el-descriptions-item label="订单日期">{{ detailDoc?.date }}</el-descriptions-item>
        <el-descriptions-item label="承诺日期">
          <span :class="{ overdue: detailDoc && isOverdue(detailDoc) }">{{ detailDoc?.promiseDate || detailDoc?.date || '—' }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="实际交货日期">{{ detailDoc?.actualDeliveryDate || '—' }}</el-descriptions-item>
        <el-descriptions-item label="客户单号">{{ detailDoc?.customerDoc || '—' }}</el-descriptions-item>
        <el-descriptions-item label="订单终态">
          <el-tag v-if="detailDoc" size="small" :type="deliveryTag(store.saleStatus(detailDoc.id))">{{ store.saleStatus(detailDoc.id) }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="制单人">{{ detailDoc?.createdBy || '—' }}</el-descriptions-item>
        <el-descriptions-item label="本单路线" :span="3">
          <b>{{ detailDoc?.routeSummary || '三步发货（拣货→打包→交货）' }}</b>
          <span class="hint" style="margin-left:8px">P3 优先级：订单行 › 产品 › 类别 › 仓库</span>
        </el-descriptions-item>
        <el-descriptions-item label="收货联系人">{{ detailDoc?.shipContact || store.customerMap[detailDoc?.customerId]?.contact || '—' }}</el-descriptions-item>
        <el-descriptions-item label="联系电话">{{ detailDoc?.shipPhone || store.customerMap[detailDoc?.customerId]?.phone || '—' }}</el-descriptions-item>
        <el-descriptions-item label="收货地址">{{ detailDoc?.shipAddress || store.customerMap[detailDoc?.customerId]?.address || '—' }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ detailDoc?.note || '—' }}</el-descriptions-item>
      </el-descriptions>
      <div class="sub-title">订单明细（按行路线与成交价）</div>
      <el-table :data="detailDoc?.lines || []" border size="small">
        <el-table-column label="产品" min-width="150"><template #default="{row}">{{ store.productMap[row.productId]?.name || row.productId }}</template></el-table-column>
        <el-table-column prop="qty" label="订单量" width="75" />
        <el-table-column label="已交" width="65"><template #default="{row}">{{ statsOf(detailDoc || {}).delivered[row.productId] || 0 }}</template></el-table-column>
        <el-table-column label="已退" width="65"><template #default="{row}">{{ statsOf(detailDoc || {}).returned[row.productId] || 0 }}</template></el-table-column>
        <el-table-column label="行路线" width="165">
          <template #default="{row}">
            <el-tag size="small" :type="row.route==='bulk_direct'?'warning':row.route==='one_step'?'info':'primary'" effect="plain">{{ row.routeName || '三步发货（拣货→打包→交货）' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="成交单价" width="90"><template #default="{row}">{{ money(linePrice(row)) }}</template></el-table-column>
        <el-table-column label="行金额" width="105"><template #default="{row}">{{ money(row.qty * linePrice(row)) }}</template></el-table-column>
      </el-table>
      <div class="total-line">
        订单金额：<b>{{ money(statsOf(detailDoc || {}).orderAmount) }}</b>　已交金额：<b>{{ money(statsOf(detailDoc || {}).deliveredAmount) }}</b>　退货红冲：<b class="c-red">{{ money(statsOf(detailDoc || {}).returnAmount) }}</b>　净额：<b>{{ money(statsOf(detailDoc || {}).netAmount) }}</b>
      </div>
      <div class="sub-title">关联发货单据（含欠货回补）</div>
      <el-table :data="detailDocs" border size="small">
        <el-table-column prop="id" label="单号" width="140" />
        <el-table-column label="作业" width="80"><template #default="{row}">{{ store.opLabel(row) }}</template></el-table-column>
        <el-table-column label="路线" width="100"><template #default="{row}">{{ row.route==='bulk_direct'?'大件直发':row.route==='one_step'?'一步发货':'三步发货' }}</template></el-table-column>
        <el-table-column label="从 → 到" min-width="135"><template #default="{row}">{{ short(row.from) }} → {{ short(row.to) }}</template></el-table-column>
        <el-table-column label="明细" min-width="145"><template #default="{row}">{{ lineText(row) }}</template></el-table-column>
        <el-table-column prop="status" label="状态" width="80"><template #default="{row}">{{ statusLabel(row.status) }}</template></el-table-column>
      </el-table>
      <div v-if="detailReturns.length" class="sub-title">售后退货记录</div>
      <el-table v-if="detailReturns.length" :data="detailReturns" border size="small">
        <el-table-column prop="id" label="退货单" width="125" />
        <el-table-column label="产品" min-width="130"><template #default="{row}">{{ store.productMap[row.productId]?.name }}</template></el-table-column>
        <el-table-column prop="qty" label="退货量" width="75" />
        <el-table-column label="红冲金额" width="105"><template #default="{row}">{{ money(row.qty * (row.price || 0)) }}</template></el-table-column>
        <el-table-column prop="status" label="退货状态" width="95" />
        <el-table-column prop="orderStatus" label="订单终态" width="140" />
        <el-table-column prop="reason" label="原因" min-width="120" />
      </el-table>
      <div class="sub-title">操作时间线（持久化记录）</div>
      <el-timeline v-if="detailDoc?.timeline?.length" style="padding-left:6px">
        <el-timeline-item v-for="(e,i) in detailDoc.timeline" :key="i" :timestamp="formatTime(e.at)" placement="top">
          <b>{{ e.action }}</b> · {{ e.by }}<span class="hint" style="margin-left:8px">{{ e.detail }}</span>
        </el-timeline-item>
      </el-timeline>
      <el-empty v-else description="种子数据尚无时间线记录，新建订单后自动留痕" :image-size="40" />
      <template #footer><el-button @click="detailDialog=false">关闭</el-button></template>
    </el-dialog>

    <!-- 拣货数量修改 / 部分发货拆单 -->
    <el-dialog v-model="splitDialog" :title="`改拣货量 · 部分发货与欠货回补（${splitDoc?.id}）`" width="680px">
      <el-alert type="warning" :closable="false" show-icon style="margin-bottom:12px"
        title="本次拣货数量少于单据需求时，未拣部分自动生成欠货/回补拣货单；补发完成后销售订单自动转为「已交付」。" />
      <el-table :data="splitLines" border size="small">
        <el-table-column label="产品" min-width="160"><template #default="{row}">{{ store.productMap[row.productId]?.name }}</template></el-table-column>
        <el-table-column prop="demand" label="单据需求" width="95" />
        <el-table-column label="本次拣货" width="160">
          <template #default="{row}"><el-input-number v-model="row.qty" :min="0" :max="row.demand" size="small" controls-position="right" style="width:100px" /></template>
        </el-table-column>
        <el-table-column label="生成欠货" width="95">
          <template #default="{row}"><span :class="row.demand - row.qty > 0 ? 'c-orange' : ''">{{ row.demand - row.qty }}</span></template>
        </el-table-column>
      </el-table>
      <div class="total-line">本次拣货：<b>{{ splitPickedQty }} 件</b>　欠货回补：<b class="c-orange">{{ splitBackQty }} 件</b></div>
      <template #footer>
        <el-button @click="splitDialog=false">取消</el-button>
        <el-button type="primary" :disabled="!splitPickedQty" @click="submitSplit">确认拣货并生成欠货单</el-button>
      </template>
    </el-dialog>

    <!-- 订单变更（改交期 / 备注 / 客户单号，全程留痕） -->
    <el-dialog v-model="changeDialog" :title="`订单变更 · ${changeDoc?.id}`" width="480px">
      <el-form label-width="90px" size="small">
        <el-form-item label="承诺日期"><el-date-picker v-model="changeForm.promiseDate" type="date" value-format="YYYY-MM-DD" style="width:100%" /></el-form-item>
        <el-form-item label="客户单号"><el-input v-model="changeForm.customerDoc" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="changeForm.note" type="textarea" :rows="2" /></el-form-item>
      </el-form>
      <div class="hint">变更后自动写入订单操作时间线；若需修改明细数量或路线，请先取消未验证的下游单据。</div>
      <template #footer><el-button @click="changeDialog=false">取消</el-button><el-button type="primary" @click="submitChange">保存变更</el-button></template>
    </el-dialog>

    <!-- 客户退货申请：仅销售发起；退货收货/质检/上架由库存执行 -->
    <el-dialog v-model="returnDialog" title="客户退货申请（销售发起 → 库存验收）" width="820px">
      <el-alert type="warning" :closable="false" show-icon style="margin-bottom:12px"
        title="从已完成的客户交货单发起，支持多行退货；累计退货不得超过「已交付 − 已退」。退货申请确认后红冲并同步订单终态（部分退货 / 已退货），后续退货收货、质检与重新上架由库存角色执行。" />
      <el-form label-width="100px" size="small">
        <el-form-item label="交货单">
          <el-select v-model="ret.deliveryId" style="width:100%" filterable @change="onDeliveryChange">
            <el-option v-for="d in doneDeliveries" :key="d.id" :label="`${d.id} · ${d.sourceDoc}`" :value="d.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="退货申请人"><el-input :model-value="store.currentOperator" readonly /><span class="hint">销售角色填写退货原因与本次退回数量</span></el-form-item>
        <el-form-item label="退货原因"><el-input v-model="ret.reason" placeholder="如：客户多订了 / 展架破损" /></el-form-item>
      </el-form>
      <el-table :data="retLines" border size="small">
        <el-table-column label="产品" min-width="150"><template #default="{row}">{{ store.productMap[row.productId]?.name }}</template></el-table-column>
        <el-table-column prop="delivered" label="已交付" width="80" />
        <el-table-column prop="returned" label="已退" width="75" />
        <el-table-column prop="remaining" label="剩余可退" width="90" />
        <el-table-column label="本次退回" width="130">
          <template #default="{row}"><el-input-number v-model="row.qty" :min="0" :max="row.remaining" size="small" controls-position="right" style="width:88px" :disabled="!row.remaining" /></template>
        </el-table-column>
        <el-table-column label="红冲金额" width="105"><template #default="{row}">{{ money(row.qty * row.price) }}</template></el-table-column>
      </el-table>
      <div class="total-line">本次退货合计：<b>{{ retTotalQty }} 件 / {{ money(retTotalAmount) }}</b></div>

      <div class="sub-title" style="margin:14px 0 8px">该交货单的退货进度（库存验收后自动更新）</div>
      <el-table :data="returnProgress" border size="small" max-height="180" empty-text="该交货单暂无退货记录">
        <el-table-column prop="id" label="退货收货单" width="140" />
        <el-table-column label="产品 / 数量" min-width="170"><template #default="{row}">{{ store.productMap[row.productId]?.name }}×{{ row.qty }}</template></el-table-column>
        <el-table-column label="红冲金额" width="105"><template #default="{row}">{{ money(row.amount) }}</template></el-table-column>
        <el-table-column label="退货申请人" width="100"><template #default="{row}">{{ row.applicant || row.responsible || '—' }}</template></el-table-column>
        <el-table-column label="验收责任人" width="100"><template #default="{row}">{{ row.receiver || '待库存验收' }}</template></el-table-column>
        <el-table-column label="进度" width="175"><template #default="{row}"><el-tag size="small" :type="returnStageType(row)">{{ returnStageText(row) }}</el-tag></template></el-table-column>
        <el-table-column prop="reason" label="原因" min-width="120" />
      </el-table>
      <template #footer>
        <el-button @click="returnDialog=false">关闭</el-button>
        <el-button type="warning" :disabled="!doneDeliveries.length || !retTotalQty" @click="submitReturn">确认退货申请</el-button>
      </template>
    </el-dialog>

    <!-- 单张销售订单 / 作业单打印件 -->
    <div v-if="!printBatchDocs.length" class="print-only" id="printArea">
      <h1>{{ printSaleDoc ? '销售订单' : (printDoc?.opType + '单') }} · {{ printSaleDoc?.id || printDoc?.id }}</h1>
      <div class="print-meta">
        <span>客户：{{ printSaleDoc ? store.customerMap[printSaleDoc.customerId]?.name : store.warehouseMap[printDoc?.warehouse]?.name }}</span>
        <span>仓库：{{ store.warehouseMap[printSaleDoc?.warehouse || printDoc?.warehouse]?.name }}</span>
        <span>路线：{{ printSaleDoc?.routeSummary || printDoc?.routeName || '三步发货' }}</span>
        <span>订单日期：{{ printSaleDoc?.date || printDoc?.date }}</span>
      </div>
      <table class="print-table">
        <tr><th>客户单号</th><td>{{ printSaleDoc?.customerDoc || '—' }}</td><th>承诺日期</th><td>{{ printSaleDoc?.promiseDate || printSaleDoc?.date || '—' }}</td></tr>
        <tr><th>收货联系人</th><td>{{ printSaleDoc?.shipContact || '—' }}</td><th>联系电话</th><td>{{ printSaleDoc?.shipPhone || '—' }}</td></tr>
        <tr><th>收货地址</th><td colspan="3">{{ printSaleDoc?.shipAddress || '—' }}</td></tr>
        <tr v-if="!printSaleDoc"><th>源位置</th><td>{{ printDoc?.from }}</td><th>目的位置</th><td>{{ printDoc?.to }}</td></tr>
        <tr v-if="!printSaleDoc"><th>关联单据</th><td colspan="3">{{ printDoc?.sourceDoc }}</td></tr>
      </table>
      <table class="print-table" style="margin-top:14px">
        <thead><tr><th>产品</th><th>数量</th><th>成交单价</th><th>金额</th></tr></thead>
        <tbody>
          <tr v-for="(l,i) in (printSaleDoc?.lines || printDoc?.lines || [])" :key="i">
            <td>{{ store.productMap[l.productId]?.name }}</td><td>{{ l.qty }}</td>
            <td>{{ linePrice(l) }}</td><td>{{ l.qty * linePrice(l) }}</td>
          </tr>
        </tbody>
        <tfoot v-if="printSaleDoc"><tr><th colspan="3">订单金额 / 退货红冲 / 净额</th><th>{{ money(statsOf(printSaleDoc).orderAmount) }} / {{ money(statsOf(printSaleDoc).returnAmount) }} / {{ money(statsOf(printSaleDoc).netAmount) }}</th></tr></tfoot>
      </table>
      <div class="print-sign">制单人：____________　审核：____________　日期：____________</div>
    </div>

    <!-- 批量打印销售订单 -->
    <div class="print-only" id="batchPrintArea">
      <div v-for="(so,idx) in printBatchDocs" :key="so.id" style="page-break-after:always;margin-bottom:24px">
        <h1>销售订单 · {{ so.id }}</h1>
        <div class="print-meta">
          <span>客户：{{ store.customerMap[so.customerId]?.name }}</span>
          <span>仓库：{{ store.warehouseMap[so.warehouse]?.name }}</span>
          <span>路线：{{ so.routeSummary || '三步发货' }}</span>
          <span>终态：{{ store.saleStatus(so.id) }}</span>
          <span>订单日期：{{ so.date }}</span>
        </div>
        <table class="print-table">
          <thead><tr><th>产品</th><th>订单量</th><th>已交</th><th>已退</th><th>成交单价</th><th>金额</th></tr></thead>
          <tbody>
            <tr v-for="(l,i) in so.lines" :key="i">
              <td>{{ store.productMap[l.productId]?.name }}</td><td>{{ l.qty }}</td>
              <td>{{ statsOf(so).delivered[l.productId] || 0 }}</td><td>{{ statsOf(so).returned[l.productId] || 0 }}</td>
              <td>{{ linePrice(l) }}</td><td>{{ l.qty * linePrice(l) }}</td>
            </tr>
          </tbody>
          <tfoot><tr><th colspan="5">订单金额 / 退货红冲 / 净额</th><th>{{ money(statsOf(so).orderAmount) }} / {{ money(statsOf(so).returnAmount) }} / {{ money(statsOf(so).netAmount) }}</th></tr></tfoot>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Delete, RefreshLeft, Printer } from '@element-plus/icons-vue'
import { useErpStore } from '@/stores/erp'
import { statusLabel, statusType, opTypeColor, today, money } from '@/utils/format'
const store = useErpStore()
const route = useRoute()
const deliveryTag = (s) => ({
  '已交付': 'success', '部分发货': 'warning', '已退货': 'danger',
  '已交付（部分退货）': 'danger', '部分发货（部分退货）': 'danger',
  '已取消': 'info', '订单草稿': 'info'
}[s] || 'info')
const orderStatuses = ['订单草稿', '已确认', '拣货中', '待打包', '待发货', '部分发货', '已交付', '已交付（部分退货）', '部分发货（部分退货）', '已退货', '已取消']

const canSale = computed(() => ['sale', 'test'].includes(store.currentRole))
const canShip = computed(() => ['stock', 'test'].includes(store.currentRole))
const canValidate = (row) => canShip.value && ['拣货', '打包', '交货单'].includes(row.opType) && row.to !== '供应商'
const openOutbound = (t) => !['done', 'cancel'].includes(t.status)
const stockOutboundDocs = computed(() => store.db.transfers.filter(t =>
  ['拣货', '打包'].includes(t.opType) || (t.opType === '交货单' && t.to === '客户') || (t.opType === '收货' && t.from === '客户')))
const pendingPickCount = computed(() => stockOutboundDocs.value.filter(t => t.opType === '拣货' && openOutbound(t)).length)
const pendingPackCount = computed(() => stockOutboundDocs.value.filter(t => t.opType === '打包' && openOutbound(t)).length)
const pendingDeliveryCount = computed(() => stockOutboundDocs.value.filter(t => t.opType === '交货单' && t.to === '客户' && openOutbound(t)).length)
const pendingCustReturnCount = computed(() => stockOutboundDocs.value.filter(t => t.opType === '收货' && t.from === '客户' && openOutbound(t)).length)
const routeShort = (code) => ({ three_step: '三步发货', one_step: '一步发货', bulk_direct: '大件直发' }[code] || code)

const bizOptions = ['客户交货', '待发货', '大件直发', '客户退货', '采购退货', '全部']
const bizFilter = ref('客户交货')
const shippingList = computed(() => {
  const all = store.db.transfers
  const groups = {
    '客户交货': all.filter(t => ['拣货', '打包'].includes(t.opType) || (t.opType === '交货单' && t.to === '客户')),
    '待发货': all.filter(t => (['拣货', '打包'].includes(t.opType) || (t.opType === '交货单' && t.to === '客户')) && !['done', 'cancel'].includes(t.status)),
    '大件直发': all.filter(t => t.opType === '交货单' && t.to === '客户' && (t.directShip || ['bulk_direct', 'one_step'].includes(t.route))),
    '客户退货': all.filter(t => t.opType === '收货' && t.from === '客户'),
    '采购退货': all.filter(t => (t.opType === '交货单' && t.to === '供应商') || ['采购退货单', '质量异常单'].includes(t.opType))
  }
  if (bizFilter.value === '全部') {
    const ids = new Set()
    return [...groups['客户交货'], ...groups['客户退货'], ...groups['采购退货']].filter(t => !ids.has(t.id) && ids.add(t.id))
  }
  return groups[bizFilter.value] || []
})

const modeLabel = computed(() => ({ confirm: '确认时预留', manual: '手动预留', before: '计划日期前预留' }[store.db.reservationMode]))
const short = (id) => id.includes('/') ? id.split('/').pop() : id
const opColor = (op) => opTypeColor(op)
const lineText = (t) => (t.lines || []).map(l => `${store.productMap[l.productId]?.name || l.productId}×${l.qty}`).join('、')
const lineShort = (t) => (t.lines || []).map(l => `${(store.productMap[l.productId]?.name || l.productId).slice(0, 8)}×${l.qty}`).join('、')
const linePrice = (l) => Number(l.price ?? store.productMap[l.productId]?.price ?? 0)
const formatTime = (at) => at ? new Date(at).toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-') : '—'
const stockText = (code) => store.products.map(p => `${store.productMap[p.id]?.image || ''}${store.availableOf(p.id, code)}`).join(' ')
const statsOf = (s) => s?.id ? (store.saleOrderStats(s.id) || { orderQty: 0, deliveredQty: 0, returnedQty: 0, outstandingQty: 0, orderAmount: 0, deliveredAmount: 0, returnAmount: 0, netAmount: 0, delivered: {}, returned: {} }) : { orderQty: 0, deliveredQty: 0, returnedQty: 0, outstandingQty: 0, orderAmount: 0, deliveredAmount: 0, returnAmount: 0, netAmount: 0, delivered: {}, returned: {} }

const defaultCust = computed(() => store.customerMap[form.value.customerId])
const defaultContact = computed(() => defaultCust.value?.contact || '')
const defaultAddress = computed(() => defaultCust.value?.address || '')
const defaultPhone = computed(() => defaultCust.value?.phone || '')
const makeForm = () => ({
  customerId: 'C001', warehouse: 'BJ', customerDoc: '', date: today(), promiseDate: today(),
  route: 'auto', note: '', shipContact: '', shipAddress: '', shipPhone: '',
  lines: [{ productId: 'KP-C01', qty: 5, price: store.productMap['KP-C01']?.price || 0, route: 'auto' }]
})
const form = ref(makeForm())
const formTotal = computed(() => (form.value.lines || []).reduce((s, l) => s + Number(l.qty || 0) * Number(l.price || 0), 0))
function onLineProduct(l) { l.price = store.productMap[l.productId]?.price || 0 }
function resetForm() { form.value = makeForm() }
function resolvedRouteText(l) {
  if (!l.productId) return '请选择产品'
  const r = store.resolveLineRoute(l.productId, form.value.warehouse, l.route, form.value.route)
  return `${r.name}（${r.reason}）`
}
function submitSale(draft) {
  if (!canSale.value) return ElMessage.warning('仅销售角色可新建/确认销售订单')
  const r = store.createSale({
    ...form.value, draft,
    shipContact: form.value.shipContact || defaultContact.value,
    shipAddress: form.value.shipAddress || defaultAddress.value,
    shipPhone: form.value.shipPhone || defaultPhone.value
  })
  ElMessage[r.ok ? 'success' : 'error'](r.msg)
  if (r.ok) resetForm()
}

const printDoc = ref(null), printSaleDoc = ref(null), printBatchDocs = ref([])
function validate(row, doPrint) {
  const r = row.opType === '拣货' ? store.validatePick(row.id) : row.opType === '打包' ? store.validatePack(row.id) : store.validateDelivery(row.id)
  ElMessage[r.ok ? 'success' : 'error'](r.msg)
  if (r.ok && doPrint) { printSaleDoc.value = null; printBatchDocs.value = []; printDoc.value = row; nextTick(() => window.print()) }
}
function printSale(row) { printDoc.value = null; printBatchDocs.value = []; printSaleDoc.value = row; nextTick(() => window.print()) }
function batchPrint() {
  if (!selectedOrders.value.length) return
  printDoc.value = null; printSaleDoc.value = null; printBatchDocs.value = [...selectedOrders.value]
  nextTick(() => window.print())
}
function reserve(row) { const r = store.reserveTransfer(row.id); ElMessage[r.ok ? 'success' : 'error'](r.msg) }
function unreserve(row) { const r = store.unreserveTransfer(row.id); ElMessage[r.ok ? 'success' : 'error'](r.msg) }
function star(row) { store.toggleStar(row.id) }
function cancel(row) {
  ElMessageBox.confirm(`确认取消「${row.id}」？`, '提示', { type: 'warning' }).then(() => {
    const r = store.cancelTransfer(row.id); ElMessage[r.ok ? 'success' : 'error'](r.msg)
  }).catch(() => {})
}

// 部分拣货 / 欠货回补
const splitDialog = ref(false), splitDoc = ref(null), splitLines = ref([])
const splitPickedQty = computed(() => splitLines.value.reduce((s, l) => s + Number(l.qty || 0), 0))
const splitBackQty = computed(() => splitLines.value.reduce((s, l) => s + Math.max(0, Number(l.demand || 0) - Number(l.qty || 0)), 0))
function openSplit(row) {
  splitDoc.value = row
  splitLines.value = (row.lines || []).map(l => ({ productId: l.productId, demand: Number(l.qty), qty: Number(l.qty) }))
  splitDialog.value = true
}
function submitSplit() {
  const r = store.splitPick(splitDoc.value.id, splitLines.value.map(l => ({ productId: l.productId, qty: Number(l.qty) })))
  ElMessage[r.ok ? 'success' : 'error'](r.msg)
  if (r.ok) splitDialog.value = false
}

// 销售订单列表筛选、详情、草稿确认、变更与取消
const orderStatusFilter = ref('')
const selectedOrders = ref([])
const filteredSales = computed(() => store.db.sales.filter(s =>
  !orderStatusFilter.value || store.saleStatus(s.id) === orderStatusFilter.value))
const isOverdue = (s) => !['done', 'delivered', 'returned', 'partial_return', 'cancel', 'draft'].includes(s.status) && (s.promiseDate || s.date) < today()
const orderRowClass = ({ row }) => {
  if (['已退货', '已交付（部分退货）', '部分发货（部分退货）'].includes(store.saleStatus(row.id))) return 'returned-row'
  return isOverdue(row) ? 'overdue-row' : ''
}
const detailDialog = ref(false), detailDoc = ref(null)
const detailDocs = computed(() => detailDoc.value ? store.saleDocs(detailDoc.value.id) : [])
const detailReturns = computed(() => detailDoc.value ? store.db.saleReturns.filter(r => r.saleId === detailDoc.value.id) : [])
function openDetail(row) { detailDoc.value = row; detailDialog.value = true }
const canCancelSale = (row) => !['已交付', '部分发货', '已取消', '已退货', '已交付（部分退货）', '部分发货（部分退货）'].includes(store.saleStatus(row.id))
function confirmDraft(row) {
  const r = store.confirmSale(row.id); ElMessage[r.ok ? 'success' : 'error'](r.msg)
}
const changeDialog = ref(false), changeDoc = ref(null), changeForm = ref({ promiseDate: '', customerDoc: '', note: '' })
function openChange(row) {
  changeDoc.value = row
  changeForm.value = { promiseDate: row.promiseDate || '', customerDoc: row.customerDoc || '', note: row.note || '' }
  changeDialog.value = true
}
function submitChange() {
  const r = store.changeSale(changeDoc.value.id, changeForm.value)
  ElMessage[r.ok ? 'success' : 'error'](r.msg)
  if (r.ok) changeDialog.value = false
}
function cancelSale(row) {
  ElMessageBox.confirm(`确认取消销售订单「${row.id}」？未验证的拣货/打包/交货单将同步取消，预留库存会释放。`, '取消订单', { type: 'warning' }).then(() => {
    const r = store.cancelSale(row.id); ElMessage[r.ok ? 'success' : 'error'](r.msg)
  }).catch(() => {})
}

// 客户退货：多行 + 累计可退校验
const returnDialog = ref(false)
const doneDeliveries = computed(() => store.db.transfers.filter(t => t.opType === '交货单' && t.status === 'done' && t.to === '客户'))
const ret = ref({ deliveryId: '', reason: '' })
const retLines = ref([])
function buildRetLines(deliveryId) {
  const priceOf = (pid) => store.db.sales.find(s => store.saleDocs(s.id).some(x => x.id === deliveryId))?.lines?.find(l => l.productId === pid)?.price ?? store.productMap[pid]?.price ?? 0
  retLines.value = store.returnableOf(deliveryId).map(r => ({
    ...r, price: Number(priceOf(r.productId)), qty: 0
  }))
}
function openReturnDialog() {
  const first = doneDeliveries.value[0]
  ret.value = { deliveryId: first?.id || '', reason: '' }
  buildRetLines(first?.id || '')
  returnDialog.value = true
}
function onDeliveryChange() { buildRetLines(ret.value.deliveryId) }
const retTotalQty = computed(() => retLines.value.reduce((s, l) => s + Number(l.qty || 0), 0))
const retTotalAmount = computed(() => retLines.value.reduce((s, l) => s + Number(l.qty || 0) * l.price, 0))
// 退货进度：销售可按交货单查看库存收货、质检与上架状态
const returnProgress = computed(() => (store.db.saleReturns || []).filter(r => r.deliveryId === ret.value.deliveryId))
function returnStageText(row) {
  const rc = store.db.transfers.find(t => t.id === row.id)
  const putaway = store.db.transfers.find(t => t.opType === '上架' && t.sourceDoc === row.id)
  if (rc && rc.status !== 'done') return '待收货退货单'
  if (row.status === '已报废' || rc?.qcResult === '不良品报废') return '质检不合格 · 已报废'
  if (row.status === '待退供应商' || rc?.qcResult === '退供应商') return '质检不合格 · 待转采购退货'
  if (putaway?.status === 'done' || row.status === '已上架') return '已重新上架'
  return '质检合格 · 待重新上架'
}
function returnStageType(row) {
  const s = returnStageText(row)
  if (s.includes('不合格')) return 'danger'
  if (s === '已重新上架') return 'success'
  return 'warning'
}
function submitReturn() {
  if (!canSale.value) return ElMessage.warning('仅销售角色可发起客户退货')
  const lines = retLines.value.filter(l => l.qty > 0).map(l => ({ productId: l.productId, qty: Number(l.qty) }))
  const r = store.customerReturn({
    deliveryId: ret.value.deliveryId, lines, date: today(),
    reason: ret.value.reason, responsible: store.currentOperator
  })
  ElMessage[r.ok ? 'success' : 'error'](r.msg)
  if (r.ok) { ret.value.reason = ''; buildRetLines(ret.value.deliveryId) }
}

onMounted(() => {
  if (route.query.biz && bizOptions.includes(route.query.biz)) bizFilter.value = route.query.biz
  if (route.query.action === 'return' && canSale.value) openReturnDialog()
  if (route.query.detail) {
    const so = store.db.sales.find(s => s.id === route.query.detail)
    if (so) openDetail(so)
  }
})
</script>

<style scoped>
.card-head { display:flex; justify-content:space-between; align-items:center; gap:8px; }
.line-row { display:flex; gap:6px; margin-bottom:4px; width:100%; align-items:center; }
:deep(.line-row .el-input-number), .line-amt, .line-row .el-button { flex-shrink:0; }
.line-block { border:1px dashed #e2e8f0; border-radius:6px; padding:6px 8px; margin-bottom:8px; }
.line-sub { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.line-head { display:flex; gap:6px; margin-bottom:4px; width:100%; font-size:11px; color:#909399; text-align:center; }
.line-amt { min-width:58px; text-align:right; font-size:12px; color:#606266; }
.total-line { margin-top:8px; text-align:right; font-size:13px; color:#303133; }
.hint { margin-top:10px; font-size:12px; color:#909399; }
.sub-title { font-size:13px; font-weight:600; color:#303133; margin:14px 0 8px; }
.doc-chip { font-size:11px; color:#64748b; line-height:1.5; }
.overdue, .c-red { color:#f56c6c; font-weight:600; }
.c-orange { color:#fa8c16; font-weight:600; }
.readonly-cell { color:#909399; font-size:12px; }
:deep(.overdue-row) { background:#fff1f0; }
:deep(.returned-row) { background:#fff7e6; }
</style>
