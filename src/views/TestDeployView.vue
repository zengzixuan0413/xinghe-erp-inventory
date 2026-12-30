<template>
  <div>
    <h2 class="page-title">应用部署与测试</h2>
    <p class="page-desc">对进销存全流程进行自检，验证采购→入库→库存→销售→出库及退货、调拨、备份各环节，并查看操作日志。对应分工：应用部署 1 人。</p>

    <el-row :gutter="16">
      <el-col :md="16">
        <el-card shadow="never">
          <template #header>
            <div class="toolbar" style="margin:0">
              <span style="font-weight:600">进销存流程自检</span>
              <div class="spacer"></div>
              <el-button type="primary" :icon="Refresh" @click="runTest">一键跑通自检</el-button>
            </div>
          </template>

          <el-result v-if="!testResult" icon="info" title="尚未执行自检" sub-title="点击右上角「一键跑通自检」验证完整业务流程">
          </el-result>

          <template v-else>
            <el-alert
              :title="`自检结果：${testResult.passed} / ${testResult.total} 项通过`"
              :type="testResult.allPass ? 'success' : 'error'"
              :closable="false" show-icon style="margin-bottom:16px"
            />
            <el-steps :active="testResult.passed" direction="vertical" finish-status="success">
              <el-step
                v-for="(r, i) in testResult.results" :key="i"
                :title="r.step"
                :description="r.detail"
                :status="r.ok ? 'finish' : 'error'"
              />
            </el-steps>
          </template>
        </el-card>
      </el-col>

      <el-col :md="8">
        <el-card shadow="never" style="margin-bottom:16px">
          <template #header>部署信息</template>
          <el-descriptions :column="1" border size="small">
            <el-descriptions-item label="系统名称">星河科普 · 多仓多步 ERP</el-descriptions-item>
            <el-descriptions-item label="技术路线">Vue 3 + Vite + Element Plus + Pinia</el-descriptions-item>
            <el-descriptions-item label="数据存储">云端共享快照（WorkBuddy 云数据库）+ 本地 localStorage 缓存</el-descriptions-item>
            <el-descriptions-item label="权限控制">4 个演示账号，登录后按角色授权</el-descriptions-item>
            <el-descriptions-item label="构建方式">npm run build → dist 静态部署</el-descriptions-item>
          </el-descriptions>
          <div style="margin-top:16px">
            <el-button type="danger" plain :icon="Delete" @click="reset" style="width:100%">重置演示数据</el-button>
          </div>
        </el-card>

        <el-card shadow="never">
          <template #header>数据备份与恢复</template>
          <el-alert type="info" :closable="false" show-icon style="margin-bottom:14px"
            title="点击登录页或顶栏「使用 WorkBuddy 登录」开启云端同步后，四人各自电脑共用同一份数据；未登录云端时仅本机保存，可用 JSON 导出/导入临时交换数据。" />
          <el-button type="primary" plain :icon="Download" @click="exportJson" style="width:100%;margin-bottom:10px">导出数据（JSON）</el-button>
          <el-upload
            class="upload-demo" accept=".json,application/json" :show-file-list="false"
            :auto-upload="false" :on-change="onFileChange"
          >
            <el-button type="success" plain :icon="Upload" style="width:100%">导入数据（JSON）</el-button>
          </el-upload>
          <div class="backup-tip">备份内容：物料/供应商/客户档案 + 库存 + 采购单 + 销售单 + 退货 + 调拨 + 流水</div>
        </el-card>
      </el-col>
    </el-row>

    <el-card shadow="never" class="mt16">
      <template #header>
        <div class="toolbar" style="margin:0">
          <span style="font-weight:600">操作日志</span>
          <div class="spacer"></div>
          <el-tag type="info" size="small" effect="plain">{{ filteredLogs.length }} / {{ store.logs.length }} 条</el-tag>
          <el-button size="small" link @click="store.logs = []">清空</el-button>
        </div>
      </template>

      <div class="toolbar">
        <el-input v-model="logFilters.keyword" placeholder="搜索日志内容" clearable style="width:240px" />
        <el-select v-model="logFilters.level" placeholder="全部类型" clearable style="width:140px">
          <el-option label="成功 success" value="success" />
          <el-option label="提示 info" value="info" />
          <el-option label="警告 warning" value="warning" />
          <el-option label="错误 error" value="error" />
        </el-select>
        <el-date-picker v-model="logFilters.date" type="date" value-format="YYYY-MM-DD" placeholder="按日期筛选" style="width:180px" />
        <el-button link @click="resetLogFilters">重置筛选</el-button>
      </div>

      <div class="log-box">
        <div v-if="!filteredLogs.length" style="color:#c0c4cc;font-size:13px">暂无符合条件的日志</div>
        <div v-for="(l, i) in filteredLogs" :key="i" class="log-line">
          <span class="log-time">{{ l.date }} {{ l.time }}</span>
          <el-tag :type="levelType(l.level)" size="small" effect="plain">{{ l.level }}</el-tag>
          <span>{{ l.text }}</span>
        </div>
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh, Delete, Download, Upload } from '@element-plus/icons-vue'
import { useErpStore } from '@/stores/erp'

const store = useErpStore()
const testResult = ref(null)

function runTest() {
  testResult.value = store.runFlowTest()
  if (testResult.value.allPass) {
    ElMessage.success('流程自检全部通过，进销存流程可跑通！')
  } else {
    ElMessage.warning('存在未通过项，请检查')
  }
}

function levelType(level) {
  return { success: 'success', error: 'danger', warning: 'warning', info: 'info' }[level] || 'info'
}

const logFilters = reactive({ keyword: '', level: '', date: '' })
const filteredLogs = computed(() => store.logs.filter(l => {
  const kw = logFilters.keyword.trim()
  return (!kw || l.text.includes(kw)) &&
    (!logFilters.level || l.level === logFilters.level) &&
    (!logFilters.date || l.date === logFilters.date)
}))
function resetLogFilters() {
  Object.assign(logFilters, { keyword: '', level: '', date: '' })
}

function exportJson() {
  const text = store.exportData()
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `星河科普ERP数据备份_${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
  store.addLog('success', '导出 JSON 数据备份')
  ElMessage.success('数据备份已下载')
}

async function onFileChange(uploadFile) {
  const file = uploadFile.raw
  if (!file) return
  try {
    const text = await file.text()
    const res = store.importData(text)
    if (res.ok) {
      ElMessage.success(res.msg)
      testResult.value = null
    } else {
      ElMessage.error(res.msg)
    }
  } catch (e) {
    ElMessage.error('读取文件失败：' + e.message)
  }
}

async function reset() {
  try {
    await ElMessageBox.confirm('确定重置所有演示数据到初始状态吗？此操作不可撤销。', '提示', { type: 'warning' })
    store.resetData()
    testResult.value = null
    ElMessage.success('已重置')
  } catch (e) { /* 取消 */ }
}
</script>

<style scoped>
.log-box { max-height: 360px; overflow-y: auto; font-size: 12px; }
.log-line { display: flex; align-items: flex-start; gap: 8px; padding: 7px 0; border-bottom: 1px solid #f5f7fa; line-height: 1.5; }
.log-time { color: #a0aec0; white-space: nowrap; font-family: monospace; }
.backup-tip { margin-top: 12px; font-size: 11px; color: #a0aec0; line-height: 1.6; }
</style>
