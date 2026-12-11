import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { logout } from '../api/auth.js'
import { RequestError } from '../api/http.js'
import { useAuthStore } from '../stores/auth.js'

// 同一个会话的多个退出入口共享请求状态，避免重复提交 API-11。
const sessions = new WeakMap()

export function useSignOut() {
  const store = useAuthStore()
  const router = useRouter()
  if (!sessions.has(store)) sessions.set(store, { leaving: ref(false), error: ref('') })
  const state = sessions.get(store)
  watch(() => store.token, () => { state.error.value = '' })

  async function signOut() {
    if (state.leaving.value) return
    const token = store.token
    state.leaving.value = true
    state.error.value = ''
    try {
      // API 模块及 HTTP 拦截器按请求会话快照处理认证，旧响应不清除新登录。
      await logout()
    } catch (reason) {
      if (store.token === token && store.isAuthenticated) {
        state.error.value = reason instanceof RequestError ? reason.message : '退出失败，请稍后重试'
      }
    } finally {
      state.leaving.value = false
    }
    // 失败时保留仍有效的会话；401 由原请求层清理后仍可返回登录页。
    if (!store.isAuthenticated) await router.replace('/login')
  }

  return { leaving: state.leaving, signOutError: state.error, signOut }
}
