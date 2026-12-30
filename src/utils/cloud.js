import { createWorkBuddyCloud } from '@tencent-ai/workbuddy-cloud-sdk'

// 来自 workbuddy_cloud_service 的 publicConfig（公开配置，可随前端发布；非密钥）
const publicConfig = {
  endpoint: 'https://xinghe-erp-inventory.app.workbuddy.host',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: 'wbpk_Tlsb0Vx5aYvaeeh8UjNt2b_ZwNeVd7VqOctQzG4xIO07XY47cZ6ekWM'
}

export const cloud = createWorkBuddyCloud(publicConfig)
export const STATE_TABLE = 'erp_state'
export const STATE_ROW_ID = 1
