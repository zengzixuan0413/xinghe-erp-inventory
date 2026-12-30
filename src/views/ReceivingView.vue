<template>
  <div>
    <el-alert type="info" :closable="false" show-icon style="margin-bottom:16px"
      :title="isStock ? '库存工作台 · 收货验收与上架作业' : '采购工作台 · 两步收货'"
      :description="isStock
        ? '库存负责验证到货进入收货质检区、客户退货收货与质检、按上架规则把合格品上架到货位（BJ/STOR/），并配合采购完成质检退货出库；采购单由采购角色创建，客户退货申请由销售在「三步发货」页发起，本页不提供新建采购单或客户退货创建表单。'
        : '采购确认采购单 → 生成收货单(BJ/IN/) → 录入实收量进货检区（不进可售库存）→ 质检不合格由采购发起退货、库存配合出库 → 合格品由库存上架(BJ/STOR/)按规则进货位。'" />

    <el-tabs v-model="activeTab" style="margin-bottom:12px">
      <el-tab-pane label="两步收货作业" name="work" />
      <el-tab-pane label="采购订单台账" name="ledger" />
    </el-tabs>

    <!-- 采购订单台账 -->
    <el-card v-if="activeTab === 'ledger'" shadow="never">
      <template #header>
        <div class="card-head">
          <span><b>采购订单台账（PO 回写：已收 / 已退 / 未清 / 净额）</b></span>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <el-input v-model="poKw" size="small" clearable placeholder="PO号 / 供应商" style="width:160px" />
            <el-select v-model="poStatusFilter" size="small" clearable placeholder="全部状态" style="width:125px">
              <el-option v-for="(label, key) in PURCHASE_STATUS" :key="key" :label="label" :value="key" />
            </el-select>
            <el-select v-model="arrivalProgressFilter" size="small" clearable placeholder="到货进度" style="width:120px">
              <el-option v-for="p in ['未到货', '部分到货', '逾期', '已到齐']" :key="p" :label="p" :value="p" />
            </el-select>
            <el-tag size="small">{{ filteredLedger.length }} 张</el-tag>
          </div>
        </div>
      </template>
      <el-table :data="filteredLedger" border size="small" max-height="620">
        <el-table-column prop="id" label="PO 号" width="85" />
        <el-table-column label="供应商" min-width="130"><template #default="{row}">{{ store.supplierMap[row.supplierId]?.name }}</template></el-table-column>
        <el-table-column prop="supplierDoc" label="供应商单号" width="110" />
        <el-table-column prop="date" label="日期" width="95" />
        <el-table-column prop="expectedDate" label="预计货日" width="95" />
        <el-table-column label="逾期天数" width="85">
          <template #default="{row}">
            <el-tag v-if="row.overdueDays > 0" size="small" type="danger" effect="dark">{{ row.overdueDays }} 天</el-tag>
            <span v-else class="readonly-cell">—</span>
          </template>
        </el-table-column>
        <el-table-column label="跟催状态" width="105">
          <template #default="{row}">
            <el-tag size="small" :type="row.followStatus==='已确认延期'?'warning':row.followStatus==='已跟催'?'success':'info'" effect="plain"
              class="clickable-tag" @click="openFollowLog(row)">{{ row.followStatus }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="lastFollowDate" label="最近跟催日期" width="110">
          <template #default="{row}">{{ row.lastFollowDate || '—' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="85">
          <template #default="{row}"><el-tag size="small" :type="statusType(row.status)">{{ PURCHASE_STATUS[row.status] || row.status }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="orderQty" label="订单量" width="65" />
        <el-table-column prop="receivedQty" label="已收" width="60" />
        <el-table-column prop="returnedQty" label="已退" width="60" />
        <el-table-column prop="openQty" label="未清" width="60">
          <template #default="{row}"><b :class="{ 'c-red': row.openQty > 0 }">{{ row.openQty }}</b></template>
        </el-table-column>
        <el-table-column label="订单金额" width="100"><template #default="{row}">{{ money(row.grossAmount) }}</template></el-table-column>
        <el-table-column label="退货冲减" width="95"><template #default="{row}">{{ money(row.returnAmount) }}</template></el-table-column>
        <el-table-column label="净入库额" width="100"><template #default="{row}">{{ money(row.netAmount) }}</template></el-table-column>
        <el-table-column label="操作" width="215" fixed="right">
          <template #default="{row}">
            <el-button v-if="canPurchase && !['cancel','done','closed'].includes(row.status)" link size="small" type="primary" @click="openFollow(row)">标记已跟催</el-button>
            <el-button v-if="canPurchase && !['cancel','done','closed'].includes(row.status)" link size="small" type="warning" @click="openExpectedDate(row)">改预计日</el-button>
            <el-button v-if="canPurchase && !['cancel','done','closed'].includes(row.status)" link size="small" type="danger" @click="cancelPo(row)">取消 PO</el-button>
            <span v-else class="readonly-cell">—</span>
          </template>
        </el-table-column>
      </el-table>
      <div class="hint">「日期」为下单日期，「预计货日」为供应商承诺到货日；逾期天数按「当前业务日期 − 预计货日」自动计算，仅有未清量时显示。点击「跟催状态」标签可展开沟通日志。采购单状态按「已收 − 已退 vs 订单量」判定；金额均按 PO 行成交价快照计算。</div>
    </el-card>

    <!-- 两步收货作业 -->
    <el-row v-else :gutter="16">
      <!-- 左侧：采购建单 / 库存上架作业面板 -->
      <el-col :span="9">
        <el-card v-if="!isStock">
          <template #header><b>新建采购单（确认即生成收货单）</b></template>
          <el-form label-width="90px" size="small">
            <el-form-item label="供应商">
              <el-select v-model="form.supplierId" style="width:100%" filterable>
                <el-option v-for="s in store.suppliers" :key="s.id" :label="s.name" :value="s.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="收货仓库">
              <el-select v-model="form.warehouse" style="width:100%">
                <el-option v-for="w in store.warehouses" :key="w.code" :label="w.name" :value="w.code" />
              </el-select>
            </el-form-item>
            <el-form-item label="供应商单号"><el-input v-model="form.supplierDoc" placeholder="如 AJ-2610-077" /></el-form-item>
            <el-form-item label="预计到货日"><el-date-picker v-model="form.expectedDate" type="date" value-format="YYYY-MM-DD" style="width:100%" /></el-form-item>
            <el-form-item label="采购明细">
              <div class="line-head">
                <span style="flex:1;min-width:120px">产品</span>
                <span style="width:84px">数量</span>
                <span style="width:88px">单价</span>
                <span class="line-amt">金额</span>
                <span style="width:32px"></span>
              </div>
              <div v-for="(l,i) in form.lines" :key="i" class="line-row">
                <el-select v-model="l.productId" filterable placeholder="产品" style="flex:1;min-width:120px" @change="onProduct(l)">
                  <el-option v-for="p in store.products" :key="p.id" :label="p.name" :value="p.id" />
                </el-select>
                <el-input-number v-model="l.qty" :min="1" :max="9999" size="small" controls-position="right" style="width:84px" />
                <el-input-number v-model="l.price" :min="0" :precision="2" :step="10" size="small" controls-position="right" style="width:88px" />
                <span class="line-amt">{{ money(l.qty * (l.price || 0)) }}</span>
                <el-button :icon="Delete" size="small" @click="form.lines.splice(i,1)" />
              </div>
              <el-button size="small" :icon="Plus" @click="form.lines.push({productId:'',qty:1,price:0})">添加一行</el-button>
              <div class="total-line">采购合计：<b>{{ money(formTotal) }}</b></div>
            </el-form-item>
            <el-form-item label="备注"><el-input v-model="form.note" /></el-form-item>
            <el-form-item v-if="canPurchase">
              <el-button type="primary" @click="submitPurchase">确认采购单</el-button>
              <el-button @click="resetForm">重置</el-button>
            </el-form-item>
            <el-alert v-else type="info" :closable="false" show-icon title="当前角色仅可查看采购单；新建与确认由采购角色负责。" />
          </el-form>
          <el-alert type="warning" :closable="false" show-icon title="确认同时系统自动按「购买」路线生成收货单，目的位置是收货质检区，不是库存。" />
        </el-card>

        <el-card v-else>
          <template #header><b>库存上架作业（不建采购单）</b></template>
          <el-alert type="info" :closable="false" show-icon style="margin-bottom:12px"
            title="采购单由采购角色创建；库存只负责收货验收、按规则上架与配合退货出库。" />
          <el-descriptions :column="1" border size="small">
            <el-descriptions-item label="待验证收货单">{{ pendingReceiptCount }} 张</el-descriptions-item>
            <el-descriptions-item label="待验证上架单">{{ pendingPutawayCount }} 张</el-descriptions-item>
            <el-descriptions-item label="收货质检区在手">{{ qaQty }} 件</el-descriptions-item>
            <el-descriptions-item label="待处理采购退货 / 质量异常单">{{ pendingReturnCount }} 张</el-descriptions-item>
          </el-descriptions>
          <div class="sub-title">上架规则（按产品类别自动推荐货位）</div>
          <el-table :data="store.putawayRules" border size="small">
            <el-table-column prop="category" label="产品类别" min-width="150" />
            <el-table-column prop="storageTo" label="目标区域" min-width="180" />
            <el-table-column prop="subLocation" label="子位置" width="90" />
          </el-table>
          <div class="hint">在右侧对「上架」单点「验证」，系统按规则计算上架建议并进货位；质检不合格由采购发起退货，库存配合出库。</div>
        </el-card>
      </el-col>

      <!-- 右：收货 / 上架 / 采购退货单 -->
      <el-col :span="15">
        <el-card>
          <template #header>
            <div class="card-head"><span><b>收货 / 上架 / 采购退货单</b></span><el-tag size="small">{{ pendingReceiptCount + pendingPutawayCount }} 张待处理</el-tag></div>
          </template>
          <el-table :data="receivingList" border size="small" max-height="560">
            <el-table-column type="expand" width="36">
              <template #default="{row}">
                <div class="expand-box">
                  <div class="expand-meta">
                    <span>关联 PO：<b>{{ poOf(row) || '—' }}</b></span>
                    <span>源单据：<b>{{ row.sourceDoc || '—' }}</b></span>
                    <span>底层作业类型：<b>{{ row.opType }}</b><template v-if="opLabel(row) !== row.opType">（界面显示：{{ opLabel(row) }}）</template></span>
                    <span v-if="row.note">备注 / 退货原因：<b>{{ row.note }}</b></span>
                    <span v-if="row.qcResult">质检结论：<b>{{ row.qcResult }}</b></span>
                  </div>
                  <el-table :data="detailRows(row)" border size="small">
                    <el-table-column label="产品" min-width="130">
                      <template #default="{row:d}">{{ store.productMap[d.productId]?.name || d.productId }}</template>
                    </el-table-column>
                    <el-table-column prop="orderedQty" label="订单量" width="60" align="right" />
                    <el-table-column prop="receivedQty" label="实收/作业量" width="78" align="right" />
                    <el-table-column label="单价" width="80" align="right">
                      <template #default="{row:d}">{{ money(d.price) }}</template>
                    </el-table-column>
                    <el-table-column label="小计" width="90" align="right">
                      <template #default="{row:d}">{{ money(d.subtotal) }}</template>
                    </el-table-column>
                    <el-table-column label="建议货位" width="150">
                      <template #default="{row:d}">
                        <span>{{ d.suggestedLocation }}</span>
                        <div v-if="d.suggestedReason" class="expand-sub">{{ d.suggestedReason }}</div>
                      </template>
                    </el-table-column>
                    <el-table-column label="退货原因 / 说明" min-width="115">
                      <template #default="{row:d}">{{ d.returnReason }}</template>
                    </el-table-column>
                  </el-table>
                </div>
              </template>
            </el-table-column>
            <el-table-column prop="id" label="单号" width="105" />
            <el-table-column label="作业" width="78">
              <template #default="{row}"><el-tag size="small" :color="opColor(opLabel(row))" style="color:#fff;border:none">{{ opLabel(row) }}</el-tag></template>
            </el-table-column>
            <el-table-column label="从 → 到" min-width="125">
              <template #default="{row}">{{ short(row.from) }} → {{ short(row.to) }}</template>
            </el-table-column>
            <el-table-column label="明细（点左侧展开）" min-width="165">
              <template #default="{row}">
                <span class="detail-cell">{{ lineText(row) }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="status" label="状态" width="80">
              <template #default="{row}"><el-tag size="small" :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag></template>
            </el-table-column>
            <el-table-column label="操作" width="175">
              <template #default="{row}">
                <el-button v-if="row.opType==='收货' && row.from!=='客户' && row.status==='ready' && canOperate(row)" link size="small" type="primary" @click="openReceipt(row)">录入实收</el-button>
                <el-button v-else-if="row.from==='客户' && row.opType==='收货' && row.status==='ready' && canPutaway" link size="small" type="primary" @click="openQc(row)">退货验货</el-button>
                <el-button v-else-if="row.status==='ready' && canOperate(row)" link size="small" type="primary" @click="validatePutawayRow(row)">验证上架</el-button>
                <el-tooltip v-if="canReturn && returnableRows(row).length" :content="returnDisabledHint(row)" placement="top">
                  <span>
                    <el-button link size="small" type="warning" :disabled="canReturnQty(row) <= 0" @click="openReturn(row)">质检退回</el-button>
                  </span>
                </el-tooltip>
                <el-button v-if="row.status!=='done' && canOperate(row)" link size="small" type="danger" @click="cancel(row)">取消</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>

    <!-- 实收数量录入与欠单/差异处理 -->
    <el-dialog v-model="receiptDialog" :title="`收货验收 · 录入实收数量（${receiptDoc?.id}）`" width="660px">
      <el-alert type="info" :closable="false" show-icon style="margin-bottom:12px"
        :title="`采购单 ${receiptDoc?.sourceDoc}：实收数量默认带出订单量，可修改；短收差额留在 PO 未清量，多发需差异确认或退货。`" />
      <el-table :data="receiptLines" border size="small">
        <el-table-column label="产品" min-width="180"><template #default="{row}">{{ store.productMap[row.productId]?.name }}</template></el-table-column>
        <el-table-column label="订单量" width="90"><template #default="{row}">{{ row.orderedQty }}</template></el-table-column>
        <el-table-column label="实收量" width="170">
          <template #default="{row}"><el-input-number v-model="row.receivedQty" :min="0" :max="9999" size="small" controls-position="right" style="width:88px" /></template>
        </el-table-column>
        <el-table-column label="差额" width="100">
          <template #default="{row}"><span :class="row.receivedQty < row.orderedQty ? 'c-red' : row.receivedQty > row.orderedQty ? 'c-orange' : ''">{{ row.receivedQty - row.orderedQty }}</span></template>
        </el-table-column>
      </el-table>
      <div class="hint">实收量进入收货质检区并自动生成上架单，同时回写采购单已收数量；若实收少于订单量，验证后可选择创建欠单 / 保持未清 / 关闭剩余。</div>
      <template #footer><el-button @click="receiptDialog=false">取消</el-button><el-button type="primary" @click="submitReceipt">确认收货</el-button></template>
    </el-dialog>

    <!-- 欠单处理 -->
    <el-dialog v-model="shortDialog" title="收货存在差额 · 欠单处理" width="480px">
      <el-alert type="warning" :closable="false" show-icon style="margin-bottom:12px"
        :title="`收货单 ${lastReceiptId} 欠收 ${lastDiffQty} 件，差额留在采购单未清量，请处理方式：`" />
      <el-radio-group v-model="shortMode">
        <el-radio value="reopen">创建欠单（生成补收收货单，后续可继续补收）</el-radio>
        <el-radio value="keep">保持未清（不新建单据，留在 PO 未清量）</el-radio>
        <el-radio value="close">关闭剩余（不再补收，PO 直接关闭）</el-radio>
      </el-radio-group>
      <template #footer><el-button @click="shortDialog=false">关闭</el-button><el-button type="primary" @click="submitShort">确认</el-button></template>
    </el-dialog>

    <!-- 质检退回弹窗 -->
    <el-dialog v-model="returnDialog" title="质检不合格 → 退回供应商" width="720px">
      <el-alert type="warning" :closable="false" show-icon style="margin-bottom:12px"
        :title="returnHint" />
      <el-table :data="returnLines" border size="small">
        <el-table-column label="产品" min-width="150">
          <template #default="{row}">{{ store.productMap[row.productId]?.name }}</template>
        </el-table-column>
        <el-table-column label="实收" width="75"><template #default="{row}">{{ row.received }}</template></el-table-column>
        <el-table-column label="已退" width="75"><template #default="{row}">{{ row.alreadyReturned }}</template></el-table-column>
        <el-table-column label="质检区余量" width="95"><template #default="{row}">{{ row.qaQty }}</template></el-table-column>
        <el-table-column label="可退上限" width="90"><template #default="{row}">{{ row.max }}</template></el-table-column>
        <el-table-column label="退回数量" width="155">
          <template #default="{row}"><el-input-number v-model="row.qty" :min="0" :max="row.max" size="small" controls-position="right" style="width:88px" /></template>
        </el-table-column>
      </el-table>
      <div style="margin-top:12px"><el-input v-model="returnReason" placeholder="退货原因，如：2 台显微镜镜头破损" /></div>
      <template #footer><el-button @click="returnDialog=false">取消</el-button><el-button type="warning" @click="submitReturn">确认退回</el-button></template>
    </el-dialog>

    <!-- 客户退货验货与质检结论 -->
    <el-dialog v-model="qcDialog" title="客户退货验货 · 质检结论" width="560px">
      <el-alert type="info" :closable="false" show-icon style="margin-bottom:12px"
        :title="`退货收货单 ${qcDoc?.id}：${lineText(qcDoc || {})}`" />
      <el-form label-width="100px" size="small">
        <el-form-item label="质检结论">
          <el-radio-group v-model="qc.qcResult">
            <el-radio-button value="良品上架">良品上架</el-radio-button>
            <el-radio-button value="不良品报废">不良品报废</el-radio-button>
            <el-radio-button value="退供应商">退供应商</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="验收责任人（库存）"><el-input v-model="qc.responsible" placeholder="默认当前登录人" /></el-form-item>
        <el-form-item label="质检备注"><el-input v-model="qc.qcNote" type="textarea" :rows="2" placeholder="如：外观完好可重新上架 / 镜头破损报废" /></el-form-item>
      </el-form>
      <div class="hint">良品上架：进货检区并生成上架单；不良品报废：记入「库存损失」不进可售库存；退供应商：进货检区后由采购退回供应商，记为客户退货后续处理，不计入采购退货冲减与 PO 回写。</div>
      <template #footer><el-button @click="qcDialog=false">取消</el-button><el-button type="primary" @click="submitQc">确认验货</el-button></template>
    </el-dialog>

    <!-- 台账：标记已跟催 / 沟通日志 -->
    <el-dialog v-model="followDialog" title="标记已跟催 · 沟通日志" width="520px">
      <el-descriptions :column="2" border size="small" style="margin-bottom:12px">
        <el-descriptions-item label="PO 号">{{ followPo?.id }}</el-descriptions-item>
        <el-descriptions-item label="供应商">{{ store.supplierMap[followPo?.supplierId]?.name }}</el-descriptions-item>
        <el-descriptions-item label="下单日期">{{ followPo?.date }}</el-descriptions-item>
        <el-descriptions-item label="预计货日">{{ followPo?.expectedDate }}</el-descriptions-item>
        <el-descriptions-item label="未清量">{{ followPo?.openQty }} 件</el-descriptions-item>
        <el-descriptions-item label="当前跟催状态">{{ followPo?.followStatus }}</el-descriptions-item>
      </el-descriptions>
      <el-form label-width="100px" size="small">
        <el-form-item label="跟催状态">
          <el-select v-model="followForm.status" style="width:100%">
            <el-option label="已跟催" value="已跟催" />
            <el-option label="已确认延期" value="已确认延期" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注 / 沟通日志">
          <el-input v-model="followForm.note" type="textarea" :rows="3" placeholder="如：已电话联系供应商，承诺本周五补齐 6 件" />
        </el-form-item>
      </el-form>
      <template #footer><el-button @click="followDialog=false">取消</el-button><el-button type="primary" @click="submitFollow">保存跟催</el-button></template>
    </el-dialog>

    <!-- 台账：修改预计到货日 -->
    <el-dialog v-model="expectedDateDialog" title="修改预计到货日" width="460px">
      <el-alert type="info" :closable="false" show-icon style="margin-bottom:12px"
        :title="`${expectedPo?.id || ''}：下单日期 ${expectedPo?.date || ''} 保持不变，仅调整预计货日并记入沟通日志。`" />
      <el-form label-width="100px" size="small">
        <el-form-item label="预计到货日">
          <el-date-picker v-model="expectedForm.date" type="date" value-format="YYYY-MM-DD" style="width:100%" />
        </el-form-item>
        <el-form-item label="变更说明">
          <el-input v-model="expectedForm.note" type="textarea" :rows="2" placeholder="如：供应商确认延期到货" />
        </el-form-item>
      </el-form>
      <template #footer><el-button @click="expectedDateDialog=false">取消</el-button><el-button type="primary" @click="submitExpectedDate">保存预计货日</el-button></template>
    </el-dialog>

    <!-- 台账：回看跟催沟通日志 -->
    <el-dialog v-model="followLogDialog" :title="`跟催沟通日志 · ${followPo?.id || ''}`" width="620px">
      <el-table :data="followPo?.followLogs || []" border size="small" empty-text="暂无跟催记录">
        <el-table-column prop="date" label="日期" width="105" />
        <el-table-column prop="status" label="跟催状态" width="110" />
        <el-table-column prop="note" label="备注 / 沟通日志" min-width="200" />
        <el-table-column prop="operator" label="操作人" width="100" />
      </el-table>
      <template #footer><el-button @click="followLogDialog=false">关闭</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Delete } from '@element-plus/icons-vue'
import { useErpStore, PURCHASE_STATUS } from '@/stores/erp'
import { statusLabel, statusType, opTypeColor, today, money } from '@/utils/format'
const store = useErpStore()
const route = useRoute()

// 角色操作边界：采购下单与发起退货申请，库存执行收货验收/上架与退货出库，test 保留全部演示权限
const isStock = computed(() => store.currentRole === 'stock')
const canPurchase = computed(() => ['purchase', 'test'].includes(store.currentRole))
const canReceive = computed(() => ['purchase', 'stock', 'test'].includes(store.currentRole))
const canPutaway = computed(() => ['stock', 'test'].includes(store.currentRole))
const canReturn = computed(() => ['purchase', 'test'].includes(store.currentRole))
const canOperate = (row) => row.opType === '上架' ? canPutaway.value : canReceive.value

const activeTab = ref('work')
const poStatusFilter = ref('')
const arrivalProgressFilter = ref('')
const poKw = ref('')
const filteredLedger = computed(() => store.purchaseOrderLedger.filter(p => {
  if (poStatusFilter.value && p.status !== poStatusFilter.value) return false
  if (arrivalProgressFilter.value && p.arrivalProgress !== arrivalProgressFilter.value) return false
  if (poKw.value) {
    const kw = String(poKw.value).trim().toLowerCase()
    const supplier = (store.supplierMap[p.supplierId]?.name || '').toLowerCase()
    if (!`${p.id} ${p.supplierDoc || ''} ${supplier}`.toLowerCase().includes(kw)) return false
  }
  return true
}))
const isReturnDoc = (t) => t.to === '供应商' && (t.opType === '交货单' || t.opType === '采购退货单')
const receivingList = computed(() => store.db.transfers.filter(t =>
  ['收货', '上架', '质量异常单'].includes(t.opType) || isReturnDoc(t)))
const pendingReceiptCount = computed(() => store.db.transfers.filter(t => t.opType === '收货' && !['done', 'cancel'].includes(t.status)).length)
const pendingPutawayCount = computed(() => store.db.transfers.filter(t => t.opType === '上架' && !['done', 'cancel'].includes(t.status)).length)
const pendingReturnCount = computed(() => store.db.transfers.filter(t => (isReturnDoc(t) || t.opType === '质量异常单') && !['done', 'cancel'].includes(t.status)).length)
const qaQty = computed(() => store.db.stocks
  .filter(s => ['收货质检', '进货'].includes(store.locationMap[s.locationId]?.type))
  .reduce((sum, s) => sum + s.qty, 0))
const short = (id) => id.includes('/') ? id.split('/').pop() : id
const opColor = (op) => opTypeColor(op)
// 底层保留 P3 手册「交货单」类型与 OUT/ 前缀，仅界面「作业」列显示为「采购退货」
const opLabel = (row) => store.opLabel(row)
const lineText = (t) => (t.lines || []).map(l => {
  const name = store.productMap[l.productId]?.name || l.productId
  return l.orderedQty !== undefined
    ? `${name}×${l.receivedQty ?? l.qty}（订单${l.orderedQty}）`
    : `${name}×${l.qty}`
}).join('、')

// 反查关联采购单号：收货单直接带 PO；上架单经收货单反查；退货单经「退回BJ/IN/」反查
const poOf = (row) => {
  if (!row) return ''
  if (/^P\d+/.test(row.sourceDoc || '')) return row.sourceDoc
  const parent = store.db.transfers.find(t => t.id === row.sourceDoc)
  if (parent && /^P\d+/.test(parent.sourceDoc || '')) return parent.sourceDoc
  const m = /^退回(.+)$/.exec(row.sourceDoc || '')
  if (m) {
    const src = store.db.transfers.find(t => t.id === m[1])
    return src?.sourceDoc || ''
  }
  return ''
}
// 可展开子表：PO 号、订单量/实收量、单价、小计、建议货位、退货原因
const detailRows = (row) => {
  const po = poOf(row)
  const poLines = store.db.purchases.find(p => p.id === po)?.lines || []
  const suggestions = row.suggestions || []
  const returns = store.db.purchaseReturns.filter(r => r.transferId === row.id || r.id === row.id)
  return (row.lines || []).map(l => {
    const orderedQty = Number(l.orderedQty ?? l.qty)
    const receivedQty = Number(l.receivedQty ?? l.qty)
    const price = Number(l.price ?? poLines.find(x => x.productId === l.productId)?.price ?? store.productMap[l.productId]?.price ?? 0)
    const sug = suggestions.find(s => s.productId === l.productId)
      || (['上架', '收货'].includes(row.opType) && !isReturnDoc(row) ? store.suggestPutaway(l.productId, receivedQty) : null)
    const reason = (isReturnDoc(row) && (row.note || returns.find(r => r.productId === l.productId)?.reason))
      || (row.opType === '质量异常单' && row.note) || ''
    return {
      productId: l.productId, orderedQty, receivedQty, price,
      subtotal: Number((receivedQty * price).toFixed(2)),
      suggestedLocation: sug?.locationId || '—',
      suggestedReason: sug?.reason || '',
      returnReason: reason || '—'
    }
  })
}
const makeForm = () => ({ supplierId: 'S001', warehouse: 'BJ', supplierDoc: '', expectedDate: today(), note: '', lines: [{ productId: 'KP-C01', qty: 10, price: store.productMap['KP-C01']?.price || 0 }] })
const form = ref(makeForm())
const formTotal = computed(() => (form.value.lines || []).reduce((s, l) => s + Number(l.qty || 0) * Number(l.price || 0), 0))
function onProduct(l) { l.price = store.productMap[l.productId]?.price || 0 }
function resetForm() { form.value = makeForm() }
onMounted(() => {
  if (route.query.tab === 'ledger') activeTab.value = 'ledger'
  const pid = route.query.productId
  const qty = Number(route.query.qty)
  if (pid && store.productMap[pid] && qty > 0) {
    form.value.lines = [{ productId: pid, qty, price: store.productMap[pid].price || 0 }]
    if (!canPurchase.value) ElMessage.info('已带入采购建议；新建采购单由采购角色负责')
  }
})
function submitPurchase() {
  if (!canPurchase.value) return ElMessage.warning('仅采购角色可新建/确认采购单')
  const r0 = store.createPurchase(form.value)
  ElMessage[r0.ok ? 'success' : 'error'](r0.msg)
  if (r0.ok) resetForm()
}
function cancelPo(row) {
  ElMessageBox.confirm(`确认取消采购单「${row.id}」及其未完成收货/上架单？`, '提示', { type: 'warning' }).then(() => {
    const r0 = store.cancelPurchase(row.id); ElMessage[r0.ok ? 'success' : 'error'](r0.msg)
  }).catch(() => {})
}

// 台账跟催：标记已跟催 / 修改预计到货日 / 回看沟通日志
const followDialog = ref(false), followPo = ref(null)
const followForm = ref({ status: '已跟催', note: '' })
const expectedDateDialog = ref(false), expectedPo = ref(null)
const expectedForm = ref({ date: '', note: '' })
const followLogDialog = ref(false)
function openFollow(row) {
  followPo.value = row
  followForm.value = { status: '已跟催', note: '' }
  followDialog.value = true
}
function submitFollow() {
  const r = store.markPurchaseFollowed(followPo.value.id, followForm.value)
  ElMessage[r.ok ? 'success' : 'error'](r.msg)
  if (r.ok) followDialog.value = false
}
function openExpectedDate(row) {
  expectedPo.value = row
  expectedForm.value = { date: row.expectedDate || today(), note: '' }
  expectedDateDialog.value = true
}
function submitExpectedDate() {
  const r = store.updatePurchaseExpectedDate(expectedPo.value.id, expectedForm.value.date, expectedForm.value.note)
  ElMessage[r.ok ? 'success' : 'error'](r.msg)
  if (r.ok) expectedDateDialog.value = false
}
function openFollowLog(row) {
  followPo.value = row
  followLogDialog.value = true
}

// 实收录入与欠单/差异处理
const receiptDialog = ref(false), receiptDoc = ref(null), receiptLines = ref([])
const shortDialog = ref(false), shortMode = ref('reopen'), lastReceiptId = ref(''), lastDiffQty = ref(0)
function openReceipt(row) {
  receiptDoc.value = row
  receiptLines.value = (row.lines || []).map(l => ({
    productId: l.productId,
    orderedQty: Number(l.orderedQty ?? l.qty),
    receivedQty: Number(l.receivedQty ?? l.qty)
  }))
  receiptDialog.value = true
}
function submitReceipt() {
  if (!canOperate(receiptDoc.value)) return ElMessage.warning('当前角色无权执行该库存作业')
  const inputLines = receiptLines.value.map(l => ({ productId: l.productId, receivedQty: Number(l.receivedQty) }))
  const r0 = store.validateReceipt(receiptDoc.value.id, undefined, undefined, undefined, { inputLines })
  if (!r0.ok) {
    if (r0.msg.includes('超过订单量')) {
      ElMessageBox.confirm(`${r0.msg}\n\n如确属多发，请点击「差异确认」按实收量入库并记入采购单已收，或取消后走退货。`, '实收差异确认', { type: 'warning', confirmButtonText: '差异确认', cancelButtonText: '返回修改' })
        .then(() => {
          const r2 = store.validateReceipt(receiptDoc.value.id, undefined, undefined, undefined, { confirmExcess: true, inputLines })
          ElMessage[r2.ok ? 'success' : 'error'](r2.msg)
          if (r2.ok) { receiptDialog.value = false; handleReceiptResult(receiptDoc.value.id, r2) }
        }).catch(() => {})
    } else ElMessage.error(r0.msg)
    return
  }
  receiptDialog.value = false
  handleReceiptResult(receiptDoc.value.id, r0)
}
function handleReceiptResult(id, res) {
  ElMessage.success(res.msg)
  if (res.diffQty > 0) {
    lastReceiptId.value = id
    lastDiffQty.value = res.diffQty
    shortMode.value = 'reopen'
    shortDialog.value = true
  }
}
function submitShort() {
  const res = store.createShortReceipt(lastReceiptId.value, { mode: shortMode.value })
  ElMessage[res.ok ? 'success' : 'error'](res.msg)
  if (res.ok) shortDialog.value = false
}

function validatePutawayRow(row) {
  if (!canOperate(row)) return ElMessage.warning('当前角色无权执行该库存作业')
  const r0 = store.validatePutaway(row.id)
  ElMessage[r0.ok ? 'success' : 'error'](r0.msg)
  if (r0.ok && r0.suggestions) {
    const txt = r0.suggestions.map(s => `${store.productMap[s.productId]?.name} → ${s.locationId.split('/').pop()}`).join('\n')
    ElMessageBox.alert(txt, '上架建议（按规则计算）', { confirmButtonText: '知道了' }).catch(() => {})
  }
}
function cancel(row) {
  ElMessageBox.confirm(`确认取消「${row.id}」？`, '提示', { type: 'warning' }).then(() => {
    const r0 = store.cancelTransfer(row.id); ElMessage[r0.ok ? 'success' : 'error'](r0.msg)
  }).catch(() => {})
}

// 质检退回：按「该收货单对应、未上架的质检区余量」判断资格与上限
const returnableRows = (row) => ['收货', '质量异常单'].includes(row.opType)
  ? store.purchaseReturnableOf(row.id)
  : []
const canReturnQty = (row) => {
  if (!canReturn.value || row.status !== 'done') return 0
  return returnableRows(row).reduce((s, x) => s + x.remaining, 0)
}
const returnDisabledHint = (row) => {
  if (!canReturn.value) return '仅采购 / 应用部署角色可发起质检退回'
  if (row.status !== 'done') return '请先完成「录入实收」验证，货物进入收货质检区后才可质检退回'
  const q = canReturnQty(row)
  if (q <= 0) return '该单在收货质检区已无可退余量（已上架或已退完）；已上架货物请在库存页发起质量异常单'
  return `该单质检区可退 ${q} 件，点击发起质检退回`
}
const returnDialog = ref(false), returnDoc = ref(null), returnLines = ref([]), returnReason = ref('')
const returnHint = computed(() => {
  const total = returnLines.value.reduce((s, l) => s + l.max, 0)
  if (returnDoc.value?.from === '客户') {
    return `基于客户退货收货单 ${returnDoc.value?.id}：可退余量 ${total} 件，退回供应商将记为「客户退货转退供应商」，不计入采购退货冲减与 PO 回写`
  }
  return `基于单据 ${returnDoc.value?.id}：该单在质检区尚未上架的可退余量 ${total} 件（按来源单/批次追踪），确认后生成采购退货单退回供应商并按 PO 行成交价冲减`
})
function openReturn(row) {
  returnDoc.value = row
  returnLines.value = returnableRows(row).map(x => ({
    productId: x.productId, received: x.received, alreadyReturned: x.alreadyReturned,
    qaQty: x.qaQty, max: x.remaining, qty: 0, poLineIndex: x.poLineIndex
  }))
  returnReason.value = ''
  returnDialog.value = true
}
function submitReturn() {
  if (!canReturn.value) return ElMessage.warning('当前角色无权发起退货')
  const lines = returnLines.value.map(l => ({ productId: l.productId, qty: Number(l.qty), poLineIndex: l.poLineIndex }))
  const r0 = store.supplierReturn({ transferId: returnDoc.value.id, lines, date: today(), reason: returnReason.value })
  ElMessage[r0.ok ? 'success' : 'error'](r0.msg)
  if (r0.ok) returnDialog.value = false
}

const qcDialog = ref(false), qcDoc = ref(null)
const qc = ref({ qcResult: '良品上架', responsible: '', qcNote: '' })
function openQc(row) {
  qcDoc.value = row
  qc.value = { qcResult: row.qcResult || '良品上架', responsible: store.currentOperator, qcNote: '' }
  qcDialog.value = true
}
function submitQc() {
  if (!canPutaway.value) return ElMessage.warning('仅库存角色可执行退货验货')
  const r0 = store.validateReceipt(qcDoc.value.id, qc.value.qcResult, qc.value.responsible, qc.value.qcNote)
  ElMessage[r0.ok ? 'success' : 'error'](r0.msg)
  if (r0.ok) qcDialog.value = false
}
</script>

<style scoped>
.card-head { display:flex; justify-content:space-between; align-items:center; }
.line-row { display:flex; gap:6px; margin-bottom:6px; width:100%; align-items:center; }
:deep(.line-row .el-input-number), .line-amt, .line-row .el-button { flex-shrink:0; }
.line-head { display:flex; gap:6px; margin-bottom:4px; width:100%; font-size:11px; color:#909399; text-align:center; }
.sub-title { font-size:13px; font-weight:600; color:#303133; margin:14px 0 8px; }
.hint { margin-top:10px; font-size:12px; color:#909399; }
.line-amt { min-width:58px; text-align:right; font-size:12px; color:#606266; }
.total-line { margin-top:8px; text-align:right; font-size:13px; color:#303133; }
.readonly-cell { color:#909399; font-size:12px; }
.c-red { color:#f56c6c; font-weight:600; }
.c-orange { color:#fa8c16; font-weight:600; }
.clickable-tag { cursor:pointer; }
.clickable-tag:hover { text-decoration:underline; }
.detail-cell { display:inline-block; line-height:1.5; cursor:default; }
.expand-box { padding:8px 12px 12px 28px; background:#fafcff; }
.expand-meta { display:flex; flex-wrap:wrap; gap:8px 18px; font-size:12px; color:#606266; margin-bottom:8px; }
.expand-meta b { color:#303133; font-weight:600; }
.expand-sub { font-size:11px; color:#909399; line-height:1.4; }
</style>
