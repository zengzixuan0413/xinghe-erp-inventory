import { createRouter, createWebHistory } from 'vue-router'
import MainLayout from '@/layouts/MainLayout.vue'
import { useErpStore } from '@/stores/erp'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/LoginView.vue'),
    meta: { title: '登录', public: true }
  },
  {
    path: '/',
    component: MainLayout,
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/DashboardView.vue'),
        meta: { title: '数据看板', icon: 'Odometer', roles: ['stock', 'purchase', 'sale', 'test'] }
      },
      {
        path: 'agent',
        name: 'Agent',
        component: () => import('@/views/AgentView.vue'),
        meta: { title: '业务智能体', icon: 'MagicStick', roles: ['stock', 'purchase', 'sale', 'test'] }
      },
      {
        path: 'warehouse',
        name: 'Warehouse',
        component: () => import('@/views/WarehouseView.vue'),
        meta: { title: '仓库与库位', icon: 'HomeFilled', roles: ['stock', 'test'] }
      },
      {
        path: 'receiving',
        name: 'Receiving',
        component: () => import('@/views/ReceivingView.vue'),
        meta: { title: '两步收货', icon: 'Download', roles: ['purchase', 'stock', 'test'] }
      },
      {
        path: 'sales-workbench',
        name: 'SalesWorkbench',
        component: () => import('@/views/SalesWorkbenchView.vue'),
        meta: { title: '销售工作台', icon: 'TrendCharts', roles: ['sale', 'test'] }
      },
      {
        path: 'shipping',
        name: 'Shipping',
        component: () => import('@/views/ShippingView.vue'),
        meta: { title: '三步发货', icon: 'Truck', roles: ['stock', 'sale', 'test'] }
      },
      {
        path: 'transfer',
        name: 'Transfer',
        component: () => import('@/views/TransferView.vue'),
        meta: { title: '调拨与退货', icon: 'Sort', roles: ['stock', 'sale', 'test'] }
      },
      {
        path: 'inventory',
        name: 'Inventory',
        component: () => import('@/views/InventoryView.vue'),
        meta: { title: '库存管理', icon: 'Box', roles: ['stock', 'test'] }
      },
      {
        path: 'report',
        name: 'Report',
        component: () => import('@/views/ReportView.vue'),
        meta: { title: '报表分析', icon: 'DataAnalysis', roles: ['stock', 'purchase', 'sale', 'test'] }
      },
      {
        path: 'archive',
        name: 'Archive',
        component: () => import('@/views/ArchiveView.vue'),
        meta: { title: '基础档案', icon: 'Files', roles: ['stock', 'purchase', 'sale', 'test'] }
      },
      {
        path: 'testdeploy',
        name: 'TestDeploy',
        component: () => import('@/views/TestDeployView.vue'),
        meta: { title: '应用部署', icon: 'Monitor', roles: ['test'] }
      },
      {
        path: 'about',
        name: 'About',
        component: () => import('@/views/AboutView.vue'),
        meta: { title: '系统说明', icon: 'InfoFilled', roles: ['stock', 'purchase', 'sale', 'test'] }
      }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  document.title = to.meta.title ? `${to.meta.title} - 星河科普ERP` : '星河科普ERP'
  const store = useErpStore()

  if (to.path === '/login') {
    if (store.currentUser) return next(store.roleHome[store.currentRole] || '/dashboard')
    return next()
  }
  if (!store.currentUser) return next('/login')
  // 校验跳转目标路由存在（排除 catch-all 兜底）且当前角色有权访问，否则回退角色主页
  const exists = to.matched.length > 0 && !to.matched.some(r => r.path === '/:pathMatch(.*)*')
  const home = store.roleHome[store.currentRole] || '/dashboard'
  if (!exists || (to.meta.roles && !to.meta.roles.includes(store.currentRole))) {
    return next(home)
  }
  next()
})

export default router
