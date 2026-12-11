import { createApp, watch } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import App from './App.vue'
import { createAppRouter } from './router/index.js'
import { useAuthStore } from './stores/auth.js'

export function createApplication({ history } = {}) {
  const app = createApp(App)
  const pinia = createPinia()
  const router = createAppRouter(history)

  app.use(ElementPlus, { locale: zhCn })
  app.use(pinia)
  app.use(router)
  const auth = useAuthStore(pinia)
  const stop = watch(() => auth.token, (token, previous) => {
    const route = router.currentRoute.value
    if (!token && previous && !['/login', '/register'].includes(route.path)) {
      router.replace({ path: '/login', query: { redirect: route.fullPath } })
    }
  })
  app.onUnmount(stop)

  return { app, pinia, router }
}
