import { cloud, STATE_TABLE, STATE_ROW_ID } from './cloud'

// 云端协同：四人共用同一份 erp_state 快照（id=1），带版本号做乐观并发控制

export async function getCloudSession() {
  const { data: session, error } = await cloud.auth.getSession()
  if (error || !session) return null
  return session
}

export async function handleCloudCallback() {
  const url = new URL(window.location.href)
  if (!url.searchParams.has('code') && !url.searchParams.has('error')) return null
  const provider = url.searchParams.get('provider')
  if (provider !== 'workbuddy') {
    throw new Error('授权回调缺少有效的登录方式，请重新登录。')
  }
  const { data: session, error } = await cloud.auth.handleWorkBuddyCallback()
  if (error) throw new Error(error.message || '云端登录失败，请重试')
  // 清除一次性回调参数，保留分享码等业务参数
  for (const key of ['code', 'state', 'provider']) url.searchParams.delete(key)
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  return session
}

export async function signInWithWorkBuddy() {
  const back = new URL(window.location.href)
  back.pathname = '/'
  for (const key of ['code', 'state', 'provider']) back.searchParams.delete(key)
  const { data, error } = await cloud.auth.signInWithOAuth({
    provider: 'workbuddy',
    redirectTo: back.toString()
  })
  if (error) throw new Error(error.message || '无法发起 WorkBuddy 登录')
  window.location.assign(data.url)
}

export async function signOutCloud() {
  await cloud.auth.signOut()
}

export async function readCloudState() {
  const { data, error } = await cloud.database
    .from(STATE_TABLE)
    .select('*')
    .eq('id', STATE_ROW_ID)
    .maybeSingle()
  if (error) throw new Error(error.message || '云端数据读取失败')
  return data
}

// 乐观锁写入：仅当云端 rev 与本地已知 rev 一致才更新成功；返回 null 表示并发冲突
export async function writeCloudState({ snapshot, rev, updatedBy }) {
  const nextRev = Number(rev || 0) + 1
  const now = new Date().toISOString()
  const { data, error } = await cloud.database
    .from(STATE_TABLE)
    .update({ snapshot, rev: nextRev, updated_by: updatedBy || null, updated_at: now })
    .eq('id', STATE_ROW_ID)
    .eq('rev', rev)
    .select()
  if (error) throw new Error(error.message || '云端写入失败')
  if (Array.isArray(data) && data.length > 0) return data[0]

  // 无匹配行：可能云端尚未初始化，或已被他人抢先写入
  const current = await readCloudState()
  if (!current) {
    const inserted = await cloud.database
      .from(STATE_TABLE)
      .insert({ id: STATE_ROW_ID, snapshot, rev: nextRev, updated_by: updatedBy || null, updated_at: now })
      .select()
    if (inserted.error) throw new Error(inserted.error.message || '云端初始化失败')
    return inserted.data?.[0] || { id: STATE_ROW_ID, rev: nextRev, snapshot }
  }
  return null
}
