import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'
import * as ElementPlusIconsVue from '@element-plus/icons-vue'

import App from './App.vue'
import router from './router'
import { handleCloudCallback } from './utils/cloudSync'
import { useErpStore } from './stores/erp'
import './styles.css'

async function bootstrap() {
  // 云端登录回调须在路由守卫之前处理，且保留 ?sharecode= 等业务参数
  try {
    await handleCloudCallback()
  } catch (e) {
    console.error('[cloud] callback failed:', e?.message || e)
  }

  const pinia = createPinia()
  const app = createApp(App)

  for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
    app.component(key, component)
  }

  app.use(pinia)
  app.use(router)
  app.use(ElementPlus, { locale: zhCn })
  app.mount('#app')

  useErpStore(pinia).initCloudSync()
}

bootstrap()
