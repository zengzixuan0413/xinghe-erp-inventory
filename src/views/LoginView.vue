<template>
  <div class="login-page">
    <div class="login-panel">
      <div class="brand">
        <div class="brand-mark">星</div>
        <div>
          <div class="brand-title">星河科普 · 多仓多步 ERP</div>
          <div class="brand-sub">星河科普 · 科普器材与科普活动物资 ERP</div>
        </div>
      </div>

      <div class="feature-list">
        <div class="feature"><span class="dot"></span>3 仓库（BJ / SH / GZ）+ 库位层级（区→货位）</div>
        <div class="feature"><span class="dot"></span>两步收货（收货→上架）、三步发货（拣货→打包→发货）</div>
        <div class="feature"><span class="dot"></span>上架规则 · 下架策略 · 预留策略 · 调拨六态</div>
        <div class="feature"><span class="dot"></span>跨仓补给 · 内部调拨 · 退货流向 · 库存报表</div>
        <div class="feature"><span class="dot"></span>多账号登录 · 按角色授权 · 页面权限隔离</div>
      </div>

      <div class="panel-foot">Vue 3 + Vite + Element Plus + Pinia</div>
    </div>

    <div class="login-right">
      <div class="login-card">
        <h2 class="login-title">账号登录</h2>
        <p class="login-desc">请使用演示账号登录，或点击下方账号一键进入。</p>

        <el-form :model="form" label-width="0" @keyup.enter="submit">
          <el-form-item>
            <el-input v-model="form.username" placeholder="账号（stock / purchase / sale / test）" size="large" clearable>
              <template #prefix><el-icon><User /></el-icon></template>
            </el-input>
          </el-form-item>
          <el-form-item>
            <el-input v-model="form.password" type="password" placeholder="密码：123456" size="large" show-password clearable>
              <template #prefix><el-icon><Lock /></el-icon></template>
            </el-input>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" size="large" style="width:100%" :loading="loading" @click="submit">登录系统</el-button>
          </el-form-item>
        </el-form>

        <el-alert
          :type="store.cloudSession ? 'success' : 'warning'"
          :closable="false"
          show-icon
          style="margin-bottom:18px"
        >
          <template #title>
            {{ store.cloudSession ? '云端协同已连接 · 支持多人多机实时同步' : '当前为本地模式 · 各人电脑数据不会同步' }}
          </template>
          <template #default>
            <div v-if="store.cloudSession" style="font-size:12px">
              已通过 WorkBuddy 账号登录云端（版本 {{ store.cloudRev }}），与同组同学共享同一份业务数据，操作后约 5 秒自动同步。
            </div>
            <div v-else style="font-size:12px">
              数据仅保存在当前浏览器。要实现多人各自电脑操作同步，请先点击下方按钮完成云端登录。
            </div>
          </template>
        </el-alert>
        <el-button
          v-if="!store.cloudSession"
          type="success" plain size="large" style="width:100%;margin-bottom:16px"
          :loading="cloudLoading" @click="onCloudLogin"
        >
          使用 WorkBuddy 登录 · 开启多人同步
        </el-button>
        <div v-else class="cloud-ok">
          <el-tag type="success" size="small" effect="plain">云端共享已就绪</el-tag>
          <el-button link type="primary" size="small" @click="onCloudLogout">退出云端登录</el-button>
        </div>

        <div class="divider"><span>演示账号快捷登录（分工角色）</span></div>
        <div class="quick-grid">
          <button
            v-for="a in store.accounts" :key="a.username"
            class="quick-btn"
            @click="quickLogin(a)"
          >
            <span class="quick-icon">
              <el-icon :size="18"><User /></el-icon>
            </span>
            <span class="quick-text">
              <b>{{ a.username }}</b>
              <small>密码 {{ a.password }}</small>
            </span>
          </button>
        </div>

        <div class="login-tip">提示：云端登录后四人共用同一份数据，自动同步；本地模式可用「测试与部署」页导出 JSON 备份。</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { User, Lock } from '@element-plus/icons-vue'
import { useErpStore } from '@/stores/erp'

const store = useErpStore()
const router = useRouter()
const loading = ref(false)
const cloudLoading = ref(false)
const form = reactive({ username: '', password: '' })

function goHome(home) {
  router.push(home || '/dashboard')
}

function submit() {
  if (!form.username || !form.password) {
    ElMessage.warning('请输入账号和密码')
    return
  }
  loading.value = true
  const res = store.login(form.username, form.password)
  loading.value = false
  if (res.ok) {
    ElMessage.success(res.msg)
    goHome(res.home)
  } else {
    ElMessage.error(res.msg)
  }
}

function quickLogin(acc) {
  const res = store.login(acc.username, acc.password)
  if (res.ok) {
    ElMessage.success(`已登录账号 ${acc.username}`)
    goHome(res.home)
  }
}

async function onCloudLogin() {
  cloudLoading.value = true
  try {
    await store.cloudSignIn()
  } catch (e) {
    ElMessage.error(e?.message || '云端登录失败，请重试')
  } finally {
    cloudLoading.value = false
  }
}

async function onCloudLogout() {
  await store.cloudSignOut()
  ElMessage.info('已退出云端登录，当前回到本地模式')
}
</script>

<style scoped>
.login-page { display: flex; min-height: 100vh; background: #f0f2f5; }
.login-panel {
  width: 44%; background: #1e293b; color: #fff; padding: 64px 56px;
  display: flex; flex-direction: column; justify-content: center;
}
.brand { display: flex; align-items: center; gap: 14px; margin-bottom: 44px; }
.brand-mark {
  width: 56px; height: 56px; border-radius: 14px; background: #1677ff;
  display: flex; align-items: center; justify-content: center; font-size: 26px; font-weight: 800;
}
.brand-title { font-size: 22px; font-weight: 700; }
.brand-sub { font-size: 13px; color: #94a3b8; margin-top: 6px; }
.feature-list { display: flex; flex-direction: column; gap: 18px; }
.feature { font-size: 14px; color: #cbd5e1; display: flex; align-items: center; gap: 10px; }
.dot { width: 6px; height: 6px; border-radius: 50%; background: #36cfc9; flex-shrink: 0; }
.panel-foot { margin-top: 60px; font-size: 12px; color: #64748b; }

.login-right { flex: 1; display: flex; align-items: center; justify-content: center; padding: 40px 24px; }
.login-card { width: 100%; max-width: 460px; background: #fff; border-radius: 16px; padding: 40px; box-shadow: 0 8px 30px rgba(15,23,42,.08); }
.login-title { font-size: 24px; font-weight: 700; margin: 0 0 8px; color: #1f2937; }
.login-desc { font-size: 13px; color: #8a94a6; margin: 0 0 28px; }
.divider { text-align: center; position: relative; margin: 8px 0 20px; color: #a0aec0; font-size: 12px; }
.divider::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; border-top: 1px solid #eef1f5; }
.divider span { position: relative; background: #fff; padding: 0 12px; }
.quick-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.quick-btn {
  display: flex; align-items: center; gap: 10px; text-align: left;
  padding: 10px; border: 1px solid #dcdfe6; border-radius: 10px; background: #fff; cursor: pointer;
}
.quick-btn:hover { background: #f8fafc; }
.quick-icon { width: 34px; height: 34px; border-radius: 9px; background: #1e293b; color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.quick-text { display: flex; flex-direction: column; min-width: 0; }
.quick-text b { font-size: 13px; color: #303133; }
.quick-text small { font-size: 11px; color: #a0aec0; margin-top: 2px; }
.login-tip { margin-top: 22px; font-size: 12px; color: #a0aec0; line-height: 1.6; }
.cloud-ok { display:flex; align-items:center; justify-content:space-between; margin-bottom:16px; }
</style>
