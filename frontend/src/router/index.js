import { h } from 'vue'
import { createRouter, createWebHistory, useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import { getCurrentUser } from '../api/users.js'
import { getShopProduct } from '../api/catalog.js'
import { useCartStore } from '../stores/cart.js'
import { ElMessageBox } from 'element-plus'
import RegisterView from '../views/auth/RegisterView.vue'
import ProfileView from '../views/profile/ProfileView.vue'
import PublicMerchantsView from '../views/shop/MerchantsView.vue'
import MerchantDetailView from '../views/shop/MerchantDetailView.vue'
import AdminLayout from '../layouts/AdminLayout.vue'
import MerchantLayout from '../layouts/MerchantLayout.vue'
import CustomerLayout from '../layouts/CustomerLayout.vue'
import LoginView from '../views/auth/LoginView.vue'
import MerchantsView from '../views/admin/MerchantsView.vue'
import UsersView from '../views/admin/UsersView.vue'
import ShopProductsView from '../views/shop/ShopProductsView.vue'
import ProductDetailView from '../views/shop/ProductDetailView.vue'
import CheckoutView from '../views/shop/CheckoutView.vue'
import MyOrdersView from '../views/shop/MyOrdersView.vue'
import MerchantProductsView from '../views/merchant/ProductsView.vue'
import MerchantCategoriesView from '../views/merchant/CategoriesView.vue'
import MerchantOrdersView from '../views/merchant/OrdersView.vue'

const notices = {
  'admin-login': '请先使用管理员账号登录后访问后台管理。',
  'admin-forbidden': '无权限访问平台管理，请使用管理员账号。',
  'admin-unavailable': '暂时无法确认账号权限，请稍后重试。',
  'merchant-login': '请先使用商家账号登录后访问商家中心。',
  'merchant-forbidden': '无权限访问商家中心，请使用商家账号。',
  'merchant-unavailable': '暂时无法确认账号权限，请稍后重试。',
  'customer-login': '请先使用顾客账号登录后查看订单。',
  'customer-forbidden': '无权限访问顾客订单，请使用顾客账号。',
  'customer-unavailable': '暂时无法确认账号权限，请稍后重试。',
}

const FoundationOutlet = {
  name: 'FoundationOutlet',
  setup() {
    const route = useRoute()
    return () => notices[route.query.notice] ? h('p', { class: 'access-notice', role: 'alert' }, notices[route.query.notice]) : null
  },
}

// 现有顾客页保留自身 shop-header/main；布局仅补共用会话栏。
function customerPage(component) {
  return { name: `CustomerPage${component.name || ''}`, render: () => h(CustomerLayout, { embedded: true }, { default: () => h(component) }) }
}

export function createAppRouter(history = createWebHistory(import.meta.env.BASE_URL)) {
  let navigationVersion = 0
  const router = createRouter({
    history,
    routes: [
      {
        path: '/login',
        component: LoginView,
      },
      { path: '/register', component: RegisterView },
      { path: '/profile', component: ProfileView, meta: { requiresAuthentication: true } },
      { path: '/merchants', component: customerPage(PublicMerchantsView) },
      { path: '/merchants/:id', component: customerPage(MerchantDetailView) },
      {
        path: '/',
        // 已授权的管理页面退回此出口；登录页为 UI-01。
        component: FoundationOutlet,
      },
      {
        path: '/shop/:merchantId',
        component: customerPage(ShopProductsView),
      },
      {
        path: '/shop/products/:id',
        component: customerPage(ProductDetailView),
      },
      {
        path: '/checkout',
        component: customerPage(CheckoutView),
        meta: { requiresCustomer: true },
      },
      {
        path: '/orders/mine',
        component: customerPage(MyOrdersView),
        meta: { requiresCustomer: true },
      },
      {
        path: '/admin',
        component: AdminLayout,
        meta: { requiresAdmin: true },
        redirect: '/admin/merchants',
        children: [
          { path: 'merchants', component: MerchantsView },
          { path: 'users', component: UsersView },
          { path: 'orders', component: () => import('../views/admin/AdminOrdersView.vue') },
          { path: 'dashboard', component: () => import('../views/admin/AdminDashboardView.vue') },
        ],
      },
      {
        path: '/merchant',
        component: MerchantLayout,
        meta: { requiresMerchant: true },
        redirect: '/merchant/orders',
        children: [
          { path: 'products', component: MerchantProductsView },
          { path: 'categories', component: MerchantCategoriesView },
          { path: 'orders', component: MerchantOrdersView },
          { path: 'dashboard', component: () => import('../views/merchant/DashboardView.vue') },
        ],
      },
    ],
  })
  router.beforeEach(async (to, from) => {
    const version = ++navigationVersion
    const cart = useCartStore()
    if (cart.hasItems && to.fullPath !== from.fullPath) {
      const cartSnapshot = JSON.stringify(cart.$state)
      let destination = to.path.match(/^\/shop\/(\d+)$/)?.[1] || to.path.match(/^\/merchants\/(\d+)$/)?.[1]
      if (/^\/shop\/products\/\d+$/.test(to.path) && !cart.items.some((item) => item.productId === to.params.id)) {
        try { destination = String((await getShopProduct(to.params.id)).merchantId) } catch { /* 页面显示不可用错误。 */ }
      }
      if (destination && destination !== cart.merchantId) {
        try {
          await ElMessageBox.confirm('切换店铺会清空当前选购，是否继续？', '切换店铺', {
            confirmButtonText: '清空并切换', cancelButtonText: '保留原店铺', type: 'warning',
          })
        } catch { return false }
        if (version !== navigationVersion || JSON.stringify(cart.$state) !== cartSnapshot) return false
        cart.clear()
      }
    }
    if (version !== navigationVersion) return false
    const role = to.meta.requiresAdmin ? 'ADMIN'
      : to.meta.requiresMerchant ? 'MERCHANT' : to.meta.requiresCustomer ? 'CUSTOMER' : null
    if (!role && !to.meta.requiresAuthentication) return true
    const prefix = role === 'ADMIN' ? 'admin' : role === 'MERCHANT' ? 'merchant' : 'customer'
    const store = useAuthStore()
    const token = store.token
    const login = () => to.fullPath && to.fullPath !== '/'
      ? { path: '/login', query: { redirect: to.fullPath } } : { path: '/login' }
    if (!store.isAuthenticated) return login()
    try {
      // 每次进入保护路由都读取服务器当前账号，内存中的角色不能代替此校验。
      const user = await getCurrentUser()
      if (version !== navigationVersion) return false
      if (store.token !== token || !store.isAuthenticated) return login()
      if ((role && user.role !== role) || user.status !== 1) return { path: '/', query: { notice: `${prefix}-forbidden` } }
      return true
    } catch (error) {
      if ((error.status === 401 || error.code === 40102) && store.token === token) store.clearAuthentication()
      if (!store.isAuthenticated) return login()
      const notice = error.status === 403 ? `${prefix}-forbidden` : `${prefix}-unavailable`
      return { path: '/', query: { notice } }
    }
  })
  return router
}
