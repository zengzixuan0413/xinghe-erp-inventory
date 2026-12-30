<template>
  <div>
    <h2 class="page-title">业务智能体助手</h2>
    <p class="page-desc">嵌入系统的 AI 研判助手：直接读取 Pinia 实时业务数据，支持库存预警与补货建议、六项口径问答、逾期与异常单据排查、部署自检说明；云端大模型不可用时自动切换本地规则研判，演示不中断。</p>

    <el-row :gutter="16">
      <el-col :md="16">
        <el-card shadow="never">
          <template #header>
            <div class="toolbar" style="margin:0">
              <span class="card-title"><el-icon style="vertical-align:-2px;margin-right:6px"><MagicStick /></el-icon>智能体对话</span>
              <div class="spacer"></div>
              <el-radio-group v-model="mode" size="small" :disabled="generating">
                <el-radio-button value="cloud">云端大模型</el-radio-button>
                <el-radio-button value="local">本地规则</el-radio-button>
              </el-radio-group>
              <el-tag size="small" :type="mode === 'cloud' ? 'success' : 'info'" effect="plain">
                {{ mode === 'cloud' ? '流式研判 · 免密钥' : '离线兜底 · 零依赖' }}
              </el-tag>
              <el-button size="small" plain :icon="Delete" :disabled="generating" @click="clearChat">清空</el-button>
            </div>
          </template>

          <div ref="chatBox" class="chat-box">
            <div v-for="(m, i) in messages" :key="m.id" class="msg-row" :class="m.role === 'user' ? 'is-user' : 'is-assistant'">
              <div class="msg-bubble">
                <div class="msg-meta">
                  <span>{{ m.role === 'user' ? store.currentOperator : '星河业务智能体' }}</span>
                  <el-tag v-if="m.role === 'assistant'" size="small" :type="m.source === 'cloud' ? 'success' : 'info'" effect="plain">
                    {{ m.source === 'cloud' ? '云端大模型' : m.source === 'welcome' ? '系统' : '本地规则' }}
                  </el-tag>
                </div>
                <div class="msg-text">{{ m.content }}</div>
                <div v-if="m.suggestions && m.suggestions.length" class="msg-actions">
                  <el-button
                    v-for="s in m.suggestions.filter(x => canVisit(x.path))" :key="s.path"
                    size="small" link type="primary" @click="goTo(s.path)"
                  >→ {{ s.label }}</el-button>
                </div>
              </div>
            </div>
            <div v-if="generating && !messages[messages.length - 1]?.content" class="msg-row is-assistant">
              <div class="msg-bubble"><div class="msg-text typing">正在读取实时业务数据并研判（模型含推理过程，约 3～8 秒）…</div></div>
            </div>
          </div>

          <el-alert v-if="notice" :title="notice" type="warning" :closable="false" show-icon style="margin-bottom:10px" />

          <div class="quick-prompts">
            <span class="quick-label">快捷提问</span>
            <el-tag
              v-for="q in quickPrompts" :key="q"
              size="small" effect="plain" class="quick-chip" :class="{ 'is-disabled': generating }" @click="send(q)"
            >{{ q }}</el-tag>
          </div>

          <div class="composer">
            <el-input
              v-model="input" type="textarea" :rows="2" resize="none"
              placeholder="例如：哪些产品需要补货？当前可用库存和预留库存各是多少？"
              :disabled="generating"
              @keydown.enter.exact.prevent="send()"
            />
            <div class="composer-bar">
              <span class="composer-hint">只做数据研判与建议，不自动修改业务数据 · Enter 发送</span>
              <el-button v-if="generating" type="warning" plain size="small" @click="stop">停止生成</el-button>
              <el-button v-else type="primary" :icon="Promotion" size="small" :disabled="!input.trim()" @click="send()">发送</el-button>
            </div>
          </div>
        </el-card>
      </el-col>

      <el-col :md="8">
        <el-card shadow="never" style="margin-bottom:16px">
          <template #header>
            <div class="toolbar" style="margin:0">
              <span class="card-title">实时数据快照</span>
              <el-button size="small" link type="primary" :icon="Refresh" @click="refreshSnapshot">刷新</el-button>
            </div>
          </template>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="业务日期">{{ snap.businessDate }}</el-descriptions-item>
            <el-descriptions-item label="同步状态">{{ syncLabel }}</el-descriptions-item>
            <el-descriptions-item label="在手库存">{{ snap.onHandQty }} 件</el-descriptions-item>
            <el-descriptions-item label="可用库存">{{ snap.availableQty }} 件</el-descriptions-item>
            <el-descriptions-item label="预留库存">{{ snap.reservedQty }} 件</el-descriptions-item>
            <el-descriptions-item label="库存预警">{{ snap.warningCount }} 项</el-descriptions-item>
            <el-descriptions-item label="未结采购">{{ snap.pendingPurchase }} 张</el-descriptions-item>
            <el-descriptions-item label="逾期采购">{{ snap.purchaseOverdue }} 张</el-descriptions-item>
            <el-descriptions-item label="未结销售">{{ snap.pendingSale }} 张</el-descriptions-item>
            <el-descriptions-item label="待办单据">{{ snap.pendingTransfers }} 张</el-descriptions-item>
          </el-descriptions>
          <div class="snapshot-foot">数据源：Pinia 业务引擎实时计算，与库存口径表、报表完全同源</div>
        </el-card>

        <el-card shadow="never">
          <template #header>智能体能力边界</template>
          <ul class="ability-list">
            <li><b>预警研判</b>：按「安全库存 − 可用 − 在途采购」给出补货建议</li>
            <li><b>口径问答</b>：六项库存口径、采购五项口径与界面定义一致</li>
            <li><b>异常排查</b>：定位逾期采购、待办单据、超期销售与退货红冲</li>
            <li><b>部署说明</b>：解释自动化自检、权限守卫与云端同步机制</li>
          </ul>
          <el-alert type="info" :closable="false" show-icon
            title="安全约束：只读建议，不执行写操作；断网或模型限流自动切本地规则研判。" />
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { MagicStick, Promotion, Refresh, Delete } from '@element-plus/icons-vue'
import { useErpStore } from '@/stores/erp'
import { askErpAgent, localDiagnose, loadAgentModels } from '@/utils/erpAgent'

const store = useErpStore()
const router = useRouter()

const mode = ref('cloud')
const input = ref('')
const generating = ref(false)
const notice = ref('')
const chatBox = ref(null)
const modelLabel = ref('')
const conversationId = ref('')
const messages = ref([])
let controller = null
let lastRequestAt = 0

const quickPrompts = [
  '当前有哪些库存预警？给出补货建议',
  '解释一下库存六项口径',
  '排查逾期采购单和跟催状态',
  '销售履约与退货红冲情况如何',
  '现在有哪些待办单据和上架规则',
  '系统自动化、数字化与部署自检情况'
]

const syncLabel = computed(() => ({
  cloud: `云端已同步 · v${store.cloudRev}`,
  syncing: '同步中…',
  local: '本地模式',
  error: '同步异常'
}[store.syncStatus] || '本地模式'))

const snap = computed(() => {
  const s = store.stockSummary
  const report = store.reportSummary
  return {
    businessDate: store.today(),
    onHandQty: store.totalSkuQty,
    availableQty: s.reduce((a, r) => a + r.available, 0),
    reservedQty: store.totalReservedQty,
    warningCount: store.warningCount,
    pendingPurchase: store.pendingPurchase.length,
    purchaseOverdue: store.purchaseOrderLedger.filter(p => p.overdueDays > 0).length,
    pendingSale: store.pendingSale.length,
    pendingTransfers: store.pendingTransfers.length,
    report
  }
})

function newConversation() {
  conversationId.value = typeof crypto !== 'undefined' && crypto.randomUUID
    ? `erp-agent-${crypto.randomUUID()}`
    : `erp-agent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function initChat() {
  newConversation()
  const welcome = localDiagnose(store, '概览')
  messages.value = [{
    id: Date.now(),
    role: 'assistant',
    source: 'welcome',
    content: `你好，我是星河 ERP 业务智能体。我已接入当前系统的实时业务数据。\n\n${welcome.text}`,
    suggestions: welcome.suggestions
  }]
  notice.value = ''
}

function canVisit(path) {
  const route = router.getRoutes().find(r => r.path === path)
  return !!route && (!route.meta?.roles || route.meta.roles.includes(store.currentRole))
}

function goTo(path) {
  router.push(path)
}

async function scrollBottom() {
  await nextTick()
  if (chatBox.value) chatBox.value.scrollTop = chatBox.value.scrollHeight
}

function refreshSnapshot() {
  store.persist()
  ElMessage.success('业务快照已刷新')
}

function stop() {
  if (controller) controller.abort()
}

async function send(preset) {
  const text = String((preset ?? input.value) || '').trim()
  if (!text || generating.value) return
  if (Date.now() - lastRequestAt < 1200) {
    ElMessage.warning('请稍候再发起下一次提问')
    return
  }
  lastRequestAt = Date.now()
  notice.value = ''
  input.value = ''
  messages.value.push({ id: Date.now() + 1, role: 'user', content: text })
  const reply = { id: Date.now() + 2, role: 'assistant', source: mode.value, content: '', suggestions: [] }
  messages.value.push(reply)
  generating.value = true
  controller = new AbortController()
  await scrollBottom()

  try {
    const result = await askErpAgent({
      store,
      question: text,
      history: messages.value.slice(-7, -2),
      signal: controller.signal,
      mode: mode.value,
      conversationId: conversationId.value,
      onDelta: (delta) => {
        reply.content += delta
        scrollBottom()
      }
    })
    if (result.aborted) {
      reply.content = reply.content || '已停止生成。'
      return
    }
    reply.content = result.text || '未返回研判内容，请重试。'
    reply.source = result.mode === 'cloud' ? 'cloud' : 'local'
    reply.suggestions = result.suggestions || []
    if (result.fallbackReason) notice.value = result.fallbackReason
    if (result.modelName) modelLabel.value = result.modelName
  } catch (err) {
    reply.content = '研判过程中出现异常，请重试或切换「本地规则」模式。'
    notice.value = err?.message || ''
  } finally {
    generating.value = false
    controller = null
    await scrollBottom()
  }
}

function clearChat() {
  if (generating.value) return
  initChat()
  lastRequestAt = 0
}

onMounted(async () => {
  initChat()
  try {
    const models = await loadAgentModels()
    modelLabel.value = models[0]?.name || models[0]?.id || ''
  } catch (e) {
    modelLabel.value = ''
  }
})
</script>

<style scoped>
.card-title { font-weight: 600; }
.toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.spacer { flex: 1; }
.chat-box {
  height: 420px; overflow-y: auto; padding: 14px 16px;
  background: #f8fafc; border: 1px solid #eef1f5; border-radius: 8px;
}
.msg-row { display: flex; margin-bottom: 14px; }
.msg-row.is-user { justify-content: flex-end; }
.msg-bubble {
  max-width: 86%; background: #fff; border: 1px solid #e5e7eb;
  border-radius: 10px; padding: 10px 14px; box-shadow: 0 1px 2px rgba(15,23,42,.03);
}
.msg-row.is-user .msg-bubble { background: #1677ff; border-color: #1677ff; color: #fff; }
.msg-meta {
  display: flex; align-items: center; gap: 8px;
  font-size: 11px; color: #909399; margin-bottom: 6px;
}
.msg-row.is-user .msg-meta { color: rgba(255,255,255,.82); }
.msg-text { font-size: 13px; line-height: 1.75; white-space: pre-wrap; word-break: break-word; }
.typing { color: #909399; }
.msg-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; border-top: 1px dashed #eef1f5; padding-top: 6px; }
.quick-prompts { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 12px 0 10px; }
.quick-label { font-size: 12px; color: #909399; }
.quick-chip { cursor: pointer; }
.quick-chip.is-disabled { cursor: not-allowed; opacity: .6; }
.composer { border-top: 1px solid #eef1f5; padding-top: 10px; }
.composer-bar { display: flex; align-items: center; justify-content: space-between; margin-top: 8px; }
.composer-hint { font-size: 11px; color: #909399; }
.snapshot-foot { font-size: 11px; color: #909399; margin-top: 10px; line-height: 1.5; }
.ability-list { margin: 0 0 14px; padding-left: 18px; font-size: 12px; color: #4b5563; line-height: 1.9; }
</style>
