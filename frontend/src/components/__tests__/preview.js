// 仅开发服务器下的组件/现有页面回归夹具，不注册业务路由、不进入生产构建。
import 'element-plus/dist/index.css'
import '../../styles/base.css'
import '../../styles/catalog.css'
import '../../styles/login.css'
import { createApp } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { createApplication } from '../../application.js'
import { useAuthStore } from '../../stores/auth.js'
import http from '../../api/http.js'
import Phase9Preview from './Phase9Preview.vue'

if (!import.meta.env.DEV) throw new Error('Development preview only')
const params = new URLSearchParams(location.search)
const role = params.get('role')?.toUpperCase() || 'CUSTOMER'
const user = { id: '1', username: 'preview', nickname: '本地预览账号', role, status: 1, merchantId: '5' }
const merchant = { id: '5', name: '奶油星球 · 手作蛋糕工坊', phone: '13900000001', address: '校园生活区12号', description: '每天现做，将甜蜜送到身边。', status: 1, accountPhone: '13900000001', accountNickname: '店主' }
const category = { id: '7', name: '经典奶油', sort: 1, status: 1 }
const product = { id: '21', merchantId: '5', merchantName: merchant.name, categoryId: '7', categoryName: category.name, name: '草莓奶油蛋糕', spec: '6寸', price: '128.00', stock: 12, image: '/images/cake-01.png', description: '柔软蛋糕搭配新鲜草莓。', status: 1 }
const order = { id: '77', orderNo: 'PREVIEW202612100077', merchantId: '5', merchantName: merchant.name, userId: '3', orderType: 1, status: 7, statusName: '待接单', totalAmount: '128.00', receiver: '顾客', phone: '13900000003', address: '生活区12号', remark: '少糖', createTime: '2026-12-10T09:00:00+08:00', payTime: '2026-12-10T09:01:00+08:00', expireTime: '2026-12-10T09:30:00+08:00', allowedActions: role === 'MERCHANT' ? ['accept', 'cancel'] : [], items: [{ id: '8', productId: product.id, productName: product.name, productSpec: product.spec, quantity: 1, price: product.price, subtotal: product.price }] }
const seen = []
http.defaults.adapter = async (config) => {
  seen.push({ method: config.method, url: config.url })
  let data
  const page = (records) => ({ records, page: config.params?.page || 1, size: config.params?.size || 10, total: records.length })
  if (config.url === '/users/me') data = user
  else if (config.url === '/auth/logout') data = null
  else if (config.url === '/categories' || config.url === '/merchant/categories') data = [category]
  else if (config.url === '/products' || config.url === '/merchant/products') data = page([product])
  else if (/^\/(merchant\/)?products\//.test(config.url)) data = product
  else if (config.url === '/merchants/5') data = merchant
  else if (config.url === '/admin/merchants') data = page([merchant])
  else if (config.url === '/admin/users') data = page([{ id: '3', username: '13900000003', nickname: '顾客', phone: '13900000003', status: 1, createTime: order.createTime }])
  else if (config.url === '/merchant/orders' || config.url === '/orders') data = page([order])
  else if (/^\/(merchant\/)?orders\/77$/.test(config.url)) data = order
  else throw new Error(`Unmapped preview request ${config.url}`)
  return { data: JSON.stringify({ code: 200, msg: 'success', data }), status: 200, headers: {}, config }
}
const application = createApplication({ history: createMemoryHistory() })
if (params.get('path') !== '/login') useAuthStore(application.pinia).saveLogin({ token: 'local-preview-only', tokenType: 'Bearer', user })
await application.router.isReady()
if (params.has('path')) {
  await application.router.push(params.get('path'))
  application.app.mount('#app')
} else {
  const app = createApp(Phase9Preview, { initialRole: role.toLowerCase() })
  app.use(application.pinia)
  app.use(application.router)
  app.mount('#app')
}
window.phase9Preview = { application, seen }
