<template>
  <el-container class="layout">
    <el-aside width="230px" class="aside">
      <div class="logo">
        <div class="logo-mark">星</div>
        <div>
          <div class="logo-title">星河科普</div>
          <div class="logo-sub">多仓多步 ERP 进销存</div>
        </div>
      </div>

      <div class="role-box">
        <div class="role-box-label">当前账号（分工角色）</div>
        <el-select v-model="roleKey" @change="onRoleChange" size="default" style="width:100%">
          <el-option v-for="r in store.roles" :key="r.key" :label="r.name" :value="r.key">
            <span>{{ r.name }}</span>
          </el-option>
        </el-select>
        <div class="role-desc">{{ currentRoleInfo?.desc }}</div>
        <div class="role-hint">科普物资保障项目组分工 · 切换即登录（密码 123456）</div>
      </div>

      <el-menu
        :default-active="route.path"
        router
        class="menu"
        background-color="#1e293b"
        text-color="#cbd5e1"
        active-text-color="#ffffff"
      >
        <el-menu-item v-for="m in menus" :key="m.path" :index="m.path">
          <el-icon><component :is="m.icon" /></el-icon>
          <span>{{ m.title }}</span>
          <el-tag v-if="m.path === roleHome[store.currentRole]" size="small" type="primary" effect="dark" style="margin-left:auto">主</el-tag>
        </el-menu-item>
      </el-menu>

    </el-aside>

    <el-container>
      <el-header class="header">
        <div class="header-left">
          <el-breadcrumb separator="/">
            <el-breadcrumb-item>星河科普 ERP</el-breadcrumb-item>
            <el-breadcrumb-item>{{ route.meta.title }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>
        <div class="header-right">
          <el-tooltip :content="store.syncMessage || syncTip" placement="bottom">
            <div class="sync-chip">
              <el-tag size="small" :type="syncTagType" effect="light" round>
                {{ syncLabel }}
              </el-tag>
              <el-button v-if="store.cloudSession" size="small" link type="primary" :icon="Refresh" @click="store.manualSync()" />
              <el-button v-else size="small" link type="success" @click="onCloudLogin">开启同步</el-button>
            </div>
          </el-tooltip>
          <el-tooltip content="业务日期固定，新建单据不再自动顺延；如需演示跨日可手动推进一天" placement="bottom">
            <div class="date-chip">
              <el-tag size="small" type="info" effect="plain">当前业务日期：{{ store.today() }}</el-tag>
              <el-button size="small" link type="primary" :icon="ArrowRight" @click="advanceDate">推进 1 天</el-button>
            </div>
          </el-tooltip>
          <span class="user-name">{{ store.currentAccount?.name }}</span>
          <el-tag :type="tagType" effect="light" round>
            <el-icon style="vertical-align:middle;margin-right:4px"><UserFilled /></el-icon>
            {{ currentRoleInfo?.name }}
          </el-tag>
          <el-button size="small" plain @click="onLogout">退出登录</el-button>
        </div>
      </el-header>

      <el-main class="main">
        <!-- 角色横幅：让不同角色的页面一眼可区分 -->
        <div class="role-banner" :style="{ borderLeftColor: currentRoleInfo?.color, background: bannerBg }">
          <div class="rb-icon" :style="{ background: currentRoleInfo?.color }">
            <el-icon :size="24"><component :is="currentRoleInfo?.icon" /></el-icon>
          </div>
          <div class="rb-text">
            <div class="rb-title">当前身份：{{ currentRoleInfo?.name }} <el-tag size="small" effect="plain">分工角色</el-tag></div>
            <div class="rb-desc">{{ currentRoleInfo?.desc }}</div>
          </div>
          <div class="rb-modules">
            <span class="rb-label">负责模块</span>
            <el-tag v-for="m in roleModules" :key="m.path" size="small" effect="plain" style="margin:2px 4px 2px 0">{{ m.title }}</el-tag>
          </div>
        </div>

        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { computed, ref, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowRight, Refresh } from '@element-plus/icons-vue'
import { useErpStore } from '@/stores/erp'

const store = useErpStore()
const route = useRoute()
const router = useRouter()

const roleKey = ref(store.currentRole)

// 每个角色切换后进入的主页 —— 保证切角色页面内容明显不同
const roleHome = store.roleHome

const currentRoleInfo = computed(() => store.roles.find(r => r.key === store.currentRole))
const tagType = computed(() => ({ stock: 'primary', purchase: 'success', sale: 'warning', test: 'danger' }[store.currentRole]))
const bannerBg = computed(() => {
  const map = { stock: '#eaf3ff', purchase: '#f0f9eb', sale: '#fff7e6', test: '#f9f0ff' }
  return map[store.currentRole] || '#f5f7fa'
})

const allMenus = router.getRoutes()
  .find(r => r.path === '/')?.children
  .map(r => ({ path: '/' + r.path, title: r.meta.title, icon: r.meta.icon, roles: r.meta.roles || [] })) || []

const menus = computed(() => allMenus.filter(m => m.roles.includes(store.currentRole)))
// 横幅中突出显示该角色的"主责模块"（不含看板/系统说明等公共页）
const roleModules = computed(() => menus.value.filter(m => !['/dashboard', '/about', '/agent'].includes(m.path)))

function onRoleChange(key) {
  const res = store.switchAccount(key)
  // 切账号后强制跳到该角色主页，页面内容随之改变
  router.push(res.home || '/dashboard')
}

const syncLabel = computed(() => ({
  cloud: `云端已同步 · v${store.cloudRev}`,
  syncing: '同步中…',
  local: '本地模式',
  error: '同步异常'
}[store.syncStatus] || '本地模式'))
const syncTagType = computed(() => ({
  cloud: 'success', syncing: 'warning', local: 'info', error: 'danger'
}[store.syncStatus] || 'info'))
const syncTip = computed(() => store.cloudSession
  ? '四人共用同一份云端数据，操作后自动同步；点击刷新可立即拉取'
  : '当前数据仅保存在本浏览器，点击「开启同步」用 WorkBuddy 登录后可多人共享')

async function onCloudLogin() {
  try {
    await store.cloudSignIn()
  } catch (e) {
    ElMessage.error(e?.message || '云端登录失败，请重试')
  }
}

function advanceDate() {
  const d = store.advanceBusinessDate()
  store.persist()
  ElMessage.success(`业务日期已手动推进至 ${d}`)
}
function onLogout() {
  store.logout()
  router.push('/login')
}

watch(() => store.currentRole, (v) => { roleKey.value = v })
// 登录跳转由 LoginView 按 roleHome 完成；数据看板作为公共页允许各角色主动访问
</script>

<style scoped>
.layout { height: 100vh; }
.aside {
  background: #1e293b;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.logo {
  display: flex; align-items: center; gap: 12px;
  padding: 20px 18px; color: #fff;
  border-bottom: 1px solid rgba(255,255,255,.08);
}
.logo-mark {
  width: 40px; height: 40px; border-radius: 10px; flex-shrink: 0;
  background: linear-gradient(135deg,#1677ff,#36cfc9);
  display: flex; align-items: center; justify-content: center;
  font-size: 20px; font-weight: 800;
}
.logo-title { font-size: 16px; font-weight: 700; }
.logo-sub { font-size: 11px; color: #94a3b8; margin-top: 2px; }

.role-box { padding: 16px 14px; border-bottom: 1px solid rgba(255,255,255,.08); }
.role-box-label { font-size: 11px; color: #94a3b8; margin-bottom: 8px; }
.role-desc { font-size: 11px; color: #64748b; margin-top: 8px; line-height: 1.5; }
.role-hint { font-size: 10px; color: #475569; margin-top: 6px; line-height: 1.4; }
.user-name { font-size: 13px; color: #606266; }
:deep(.role-box .el-select__wrapper) { background: #334155; box-shadow: none; }
:deep(.role-box .el-select__wrapper.is-focused) { box-shadow: 0 0 0 1px #1677ff inset; }
:deep(.role-box .el-select__placeholder),
:deep(.role-box .el-select__selected-item) { color: #e2e8f0 !important; }
:deep(.role-box .el-select__caret) { color: #94a3b8 !important; }

.menu { flex: 1; border: none; background: #1e293b !important; }
.menu .el-menu-item { height: 48px; }
.menu .el-menu-item.is-active { background: #1677ff !important; }

.aside-footer { padding: 16px 18px; border-top: 1px solid rgba(255,255,255,.08); }
.footer-line { font-size: 11px; color: #64748b; }
.footer-line.sub { margin-top: 4px; }

.header {
  background: #fff; display: flex; align-items: center;
  justify-content: space-between; padding: 0 24px;
  border-bottom: 1px solid #eef1f5; height: 60px;
}
.header-left { display: flex; align-items: center; }
.header-right { display: flex; align-items: center; gap: 12px; }
.date-chip { display:flex; align-items:center; gap:4px; }
.sync-chip { display:flex; align-items:center; gap:2px; }
.main { padding: 24px; overflow-y: auto; }

.role-banner {
  display: flex; align-items: center; gap: 16px;
  padding: 14px 18px; margin-bottom: 20px;
  border-left: 5px solid #1677ff; border-radius: 10px;
}
.rb-icon {
  width: 52px; height: 52px; border-radius: 12px; color: #fff;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.rb-text { min-width: 260px; }
.rb-title { font-size: 16px; font-weight: 700; color: #1f2937; }
.rb-desc { font-size: 12px; color: #6b7280; margin-top: 4px; }
.rb-modules { margin-left: auto; text-align: right; }
.rb-label { font-size: 11px; color: #909399; display: block; margin-bottom: 4px; }
</style>
