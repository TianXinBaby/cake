<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { listShopMerchants } from '../../api/catalog.js'
import { keywordError } from '../../catalog/validation.js'
import { useAuthStore } from '../../stores/auth.js'
import { useSignOut } from '../../composables/useSignOut.js'
import MerchantCard from '../../components/business/MerchantCard.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import ErrorState from '../../components/ui/ErrorState.vue'
import LoadingState from '../../components/ui/LoadingState.vue'

// 与 router/index.js 的 notice 键一一对应：受保护路由越权/未确认权限时由守卫退回根路径。
const NOTICES = {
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

const ROLE_LABELS = { ADMIN: '平台管理员', MERCHANT: '商家', CUSTOMER: '顾客' }

// 真实蛋糕图片复用 frontend/public/images；以绑定字符串传入，避免被构建期当作模块资源解析。
const HERO_IMAGES = { main: '/images/cake-01.png', top: '/images/cake-03.png', bottom: '/images/cake-02.png' }

// 服务介绍只描述需求与实现中真实支持的能力，不虚构优惠、销量或用户规模。
const SERVICES = [
  {
    key: 'shops',
    title: '多家蛋糕店选择',
    description: '在同一平台浏览多家在营蛋糕店，按店铺分别选购；每笔订单只对应一家商家，结算更清楚。',
    icon: [
      'M4 9.2 5.6 4.8A1.4 1.4 0 0 1 6.9 4h10.2a1.4 1.4 0 0 1 1.3.8L20 9.2',
      'M4 9.2h16',
      'M5.4 9.2V19a1 1 0 0 0 1 1h11.2a1 1 0 0 0 1-1V9.2',
      'M9.6 20v-5.6h4.8V20',
    ],
  },
  {
    key: 'specs',
    title: '多种蛋糕规格',
    description: '同一款蛋糕可提供不同规格，价格与库存以店铺当前展示为准，挑选时一目了然。',
    icon: [
      'M12 3.4 3.8 8l8.2 4.6L20.2 8 12 3.4Z',
      'M3.8 12.6l8.2 4.6 8.2-4.6',
      'M3.8 16.8l8.2 4.6 8.2-4.6',
    ],
  },
  {
    key: 'fulfillment',
    title: '配送和到店自提',
    description: '结算时选择配送或到店自提，配送地址与自提信息随订单记录，商家按订单安排履约。',
    icon: [
      'M3.4 6.4h10v9.8h-10z',
      'M13.4 9.8h3.6l3 3.2v3.2h-6.6',
      'M7.4 19.4a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4Z',
      'M17 19.4a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4Z',
    ],
  },
  {
    key: 'progress',
    title: '订单进度查询',
    description: '在“我的订单”查看订单状态与履约进度，从提交订单到完成，每一步都有清晰记录。',
    icon: [
      'M12 20.6a8.6 8.6 0 1 0 0-17.2 8.6 8.6 0 0 0 0 17.2Z',
      'M12 7.4v4.8l3.2 2',
    ],
  },
]

const store = useAuthStore()
const route = useRoute()
const { leaving, signOutError, signOut } = useSignOut()

const isAuthenticated = computed(() => store.isAuthenticated)
const role = computed(() => (isAuthenticated.value ? store.user?.role : null))
const isAdmin = computed(() => role.value === 'ADMIN')
const isMerchant = computed(() => role.value === 'MERCHANT')
const isCustomer = computed(() => role.value === 'CUSTOMER')
const displayName = computed(() => store.user?.nickname || store.user?.username || '')
const avatarText = computed(() => Array.from(displayName.value.trim())[0] || '糕')
const roleLabel = computed(() => (role.value ? ROLE_LABELS[role.value] : ''))
const noticeText = computed(() => NOTICES[String(route.query.notice)] || '')

// 导航只指向已存在且当前角色可访问的路由；我的订单仅 CUSTOMER 可见。
const navItems = computed(() => {
  const items = [
    { to: '/', label: '首页', active: (path) => path === '/' },
    { to: '/merchants', label: '商家列表', active: (path) => path.startsWith('/merchants') || path.startsWith('/shop') },
  ]
  if (isCustomer.value) items.push({ to: '/orders/mine', label: '我的订单', active: (path) => path.startsWith('/orders') })
  if (isAdmin.value) items.push({ to: '/admin/merchants', label: '平台管理', active: (path) => path.startsWith('/admin') })
  if (isMerchant.value) items.push({ to: '/merchant/orders', label: '商家中心', active: (path) => path.startsWith('/merchant') })
  if (isAuthenticated.value) items.push({ to: '/profile', label: '个人中心', active: (path) => path.startsWith('/profile') })
  return items
})

const menuOpen = ref(false)
const menuToggle = ref(null)

function closeMenu() {
  menuOpen.value = false
}
function toggleMenu() {
  menuOpen.value = !menuOpen.value
}
function onWindowKeydown(event) {
  if (event.key !== 'Escape' || !menuOpen.value) return
  closeMenu()
  menuToggle.value?.focus()
}
// 切换路由后收起移动端折叠菜单。
watch(() => route.fullPath, closeMenu)

// 模块 D：真实公开店铺接口（API-33），最多展示 3 家，加载/空/错误/重试齐备。
const featured = reactive({ loading: true, error: null, records: [], total: 0 })
const featuredShops = computed(() => featured.records)
let featuredRequest = 0

async function loadFeatured() {
  const current = ++featuredRequest
  featured.loading = true
  featured.error = null
  try {
    const page = await listShopMerchants({ page: 1, size: 3 })
    if (current !== featuredRequest) return
    const records = Array.isArray(page?.records) ? page.records : []
    featured.records = records.filter((shop) => shop?.status === 1).slice(0, 3)
    featured.total = Number.isFinite(page?.total) ? page.total : featured.records.length
  } catch (reason) {
    if (current !== featuredRequest) return
    featured.records = []
    featured.total = 0
    featured.error = reason
  } finally {
    if (current === featuredRequest) featured.loading = false
  }
}

// 模块 E：复用 API-33 的 keyword 查询；请求序号保证只采纳最后一次查询结果。
const searchKeyword = ref('')
const searchFieldError = ref('')
const search = reactive({ loading: false, error: null, done: false, keyword: '', records: [] })
let searchRequest = 0

function shopInitial(name) {
  const text = typeof name === 'string' ? name.trim() : ''
  return text ? Array.from(text)[0] : '店'
}

async function runSearch(term) {
  const current = ++searchRequest
  search.loading = true
  search.error = null
  search.done = false
  search.keyword = term
  search.records = []
  try {
    const page = await listShopMerchants({ page: 1, size: 6, keyword: term })
    if (current !== searchRequest) return
    const records = Array.isArray(page?.records) ? page.records : []
    search.records = records.filter((shop) => shop?.status === 1)
    search.done = true
  } catch (reason) {
    if (current !== searchRequest) return
    search.error = reason
  } finally {
    if (current === searchRequest) search.loading = false
  }
}

function submitSearch() {
  const message = keywordError(searchKeyword.value)
  if (message) {
    searchFieldError.value = message
    return
  }
  const term = searchKeyword.value.trim()
  if (!term) {
    searchFieldError.value = '请输入店铺名称后再搜索'
    return
  }
  searchFieldError.value = ''
  runSearch(term)
}

function clearSearch() {
  searchRequest += 1 // 让仍在途的旧查询失效，避免响应回来后覆盖已清空的界面。
  searchKeyword.value = ''
  searchFieldError.value = ''
  search.loading = false
  search.error = null
  search.done = false
  search.keyword = ''
  search.records = []
}

function retrySearch() {
  if (!search.keyword) return
  runSearch(search.keyword)
}

let featuredTimer = null
onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown)
  // 主视觉优先绘制；店铺模块位于首屏以下，延后一个任务再请求公开店铺接口，避免与首屏渲染争用。
  featuredTimer = setTimeout(() => {
    featuredTimer = null
    loadFeatured()
  }, 0)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKeydown)
  if (featuredTimer) {
    clearTimeout(featuredTimer)
    featuredTimer = null
  }
  featuredRequest += 1
  searchRequest += 1
})
</script>

<template>
  <div class="customer-shell cake-home">
    <a class="cake-skip-link" href="#home-main">跳到主要内容</a>

    <!-- A 顶部导航 -->
    <header class="home-header">
      <div class="home-header-inner">
        <RouterLink class="home-brand" to="/" aria-label="蛋糕店订单管理系统首页">
          <span class="home-brand-mark brand-mark" aria-hidden="true">糕</span>
          <span class="home-brand-copy">
            <strong>蛋糕店订单管理系统</strong>
            <small>CAKE ORDER</small>
          </span>
        </RouterLink>

        <button
          ref="menuToggle"
          class="home-menu-toggle"
          type="button"
          aria-controls="home-menu"
          :aria-expanded="menuOpen ? 'true' : 'false'"
          @click="toggleMenu"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
          <span>菜单</span>
        </button>

        <div id="home-menu" class="home-menu" :class="{ 'is-open': menuOpen }">
          <nav class="home-nav" aria-label="首页导航">
            <RouterLink
              v-for="item in navItems"
              :key="item.to"
              :to="item.to"
              class="home-nav-link"
              :class="{ 'is-active': item.active(route.path) }"
              :aria-current="item.active(route.path) ? 'page' : undefined"
            >{{ item.label }}</RouterLink>
          </nav>

          <div class="home-account">
            <template v-if="isAuthenticated">
              <RouterLink class="home-user" to="/profile" :aria-label="`当前登录：${displayName}（${roleLabel}），进入个人中心`">
                <span class="home-avatar" aria-hidden="true">{{ avatarText }}</span>
                <span class="home-user-copy">
                  <strong>{{ displayName }}</strong>
                  <small>{{ roleLabel }}</small>
                </span>
              </RouterLink>
              <button class="home-signout" type="button" :disabled="leaving" :aria-busy="leaving" @click="signOut">{{ leaving ? '正在退出…' : '退出登录' }}</button>
            </template>
            <template v-else>
              <RouterLink class="home-login" to="/login">登录</RouterLink>
              <RouterLink class="home-register" to="/register">注册</RouterLink>
            </template>
          </div>
        </div>
      </div>

      <div v-if="noticeText || signOutError" class="home-alerts">
        <p v-if="noticeText" class="home-alert home-alert--notice" role="alert" data-home-notice>{{ noticeText }}</p>
        <p v-if="signOutError" class="home-alert home-alert--error" role="alert" data-home-signout-error>{{ signOutError }}</p>
      </div>
    </header>

    <main id="home-main" class="home-main" tabindex="-1">
      <!-- B 主视觉 Banner -->
      <section class="home-hero" data-home-section="hero" aria-labelledby="home-hero-title">
        <div class="home-hero-copy">
          <p class="home-eyebrow"><span class="home-eyebrow-dot" aria-hidden="true"></span>多商家蛋糕订购平台</p>
          <h1 id="home-hero-title" class="home-hero-title">把每一份甜蜜，<br /><em>送到重要的人身边</em></h1>
          <p class="home-hero-description">发现心仪的蛋糕店，挑选喜欢的口味，让每一个重要时刻都值得庆祝。</p>
          <div class="home-hero-actions">
            <RouterLink class="home-cta home-cta--primary" to="/merchants">浏览蛋糕店<span class="home-cta-arrow" aria-hidden="true">→</span></RouterLink>
            <RouterLink v-if="isCustomer" class="home-cta home-cta--ghost" to="/orders/mine">我的订单</RouterLink>
          </div>
          <ul class="home-hero-meta" aria-label="平台支持的服务">
            <li>多家蛋糕店</li>
            <li>多种规格</li>
            <li>配送 / 自提</li>
            <li>进度可查</li>
          </ul>
        </div>

        <div class="home-hero-visual" aria-hidden="true">
          <div class="home-hero-frame">
            <img :src="HERO_IMAGES.main" alt="" width="1224" height="918" decoding="async" />
          </div>
          <div class="home-hero-float home-hero-float--top">
            <img :src="HERO_IMAGES.top" alt="" width="1224" height="918" decoding="async" />
          </div>
          <div class="home-hero-float home-hero-float--bottom">
            <img :src="HERO_IMAGES.bottom" alt="" width="1220" height="915" decoding="async" />
          </div>
          <p class="home-hero-badge"><span class="home-hero-badge-dot" aria-hidden="true"></span>真实店铺 · 按店选购</p>
        </div>
      </section>

      <!-- C 平台服务 -->
      <section class="home-section home-services" data-home-section="services" aria-labelledby="home-services-title">
        <header class="home-section-head">
          <p class="home-section-eyebrow">平台服务</p>
          <h2 id="home-services-title">从选店到收货，每一步都清楚</h2>
          <p class="home-section-description">平台只提供真实支持的订购能力，按店铺选购、按订单履约。</p>
        </header>
        <ul class="home-service-grid">
          <li v-for="(service, index) in SERVICES" :key="service.key" class="home-service-card">
            <span class="home-service-index" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
            <span class="home-service-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" focusable="false">
                <path v-for="path in service.icon" :key="path" :d="path" />
              </svg>
            </span>
            <h3>{{ service.title }}</h3>
            <p>{{ service.description }}</p>
          </li>
        </ul>
      </section>

      <!-- D 店铺展示 -->
      <section class="home-section home-featured" data-home-section="featured" aria-labelledby="home-featured-title">
        <header class="home-section-head home-section-head--split">
          <div>
            <p class="home-section-eyebrow">店铺展示</p>
            <h2 id="home-featured-title">发现心仪的蛋糕店</h2>
            <p class="home-section-description">挑选一家喜欢的店铺，开启甜蜜体验。</p>
          </div>
          <RouterLink class="home-more-link" to="/merchants">查看更多店铺<span aria-hidden="true">→</span></RouterLink>
        </header>

        <LoadingState v-if="featured.loading" label="正在加载店铺…" />
        <ErrorState v-else-if="featured.error" :error="featured.error" retryable @retry="loadFeatured" />
        <EmptyState v-else-if="!featuredShops.length" title="暂无在营店铺" description="平台还没有可浏览的蛋糕店，请稍后再来看看。">
          <RouterLink class="home-cta home-cta--ghost" to="/merchants">查看商家列表</RouterLink>
        </EmptyState>
        <div v-else class="home-shop-grid" data-home-featured>
          <MerchantCard v-for="merchant in featuredShops" :key="merchant.id" :merchant="merchant">
            <template #actions>
              <RouterLink class="home-shop-link" :to="`/merchants/${encodeURIComponent(merchant.id)}`" :aria-label="`进入${merchant.name}的店铺`">进入店铺<span aria-hidden="true">→</span></RouterLink>
            </template>
          </MerchantCard>
        </div>
        <p v-if="!featured.loading && !featured.error && featured.total > featuredShops.length" class="home-list-note">
          平台共 {{ featured.total }} 家店铺，查看更多店铺可浏览完整列表。
        </p>
      </section>

      <!-- E 店铺搜索 -->
      <section class="home-section home-search" data-home-section="search" aria-labelledby="home-search-title">
        <header class="home-section-head">
          <p class="home-section-eyebrow">店铺搜索</p>
          <h2 id="home-search-title">按店名，找到想去的那一家</h2>
          <p class="home-section-description">输入店铺名称关键词，查询平台正在营业的蛋糕店。</p>
        </header>

        <div class="home-search-card">
          <form class="home-search-form" role="search" novalidate @submit.prevent="submitSearch">
            <label class="home-search-label" for="home-search-keyword">店铺名称</label>
            <div class="home-search-row">
              <input
                id="home-search-keyword"
                v-model="searchKeyword"
                class="home-search-input"
                type="search"
                name="keyword"
                maxlength="60"
                placeholder="例如：奶油星球"
                autocomplete="off"
                :aria-invalid="searchFieldError ? 'true' : undefined"
                :aria-describedby="searchFieldError ? 'home-search-hint home-search-error' : 'home-search-hint'"
              />
              <button class="home-search-submit" type="submit" :aria-busy="search.loading">{{ search.loading ? '查询中…' : '搜索' }}</button>
              <button class="home-search-clear" type="button" @click="clearSearch">清空</button>
            </div>
            <p id="home-search-hint" class="home-search-hint">支持店铺名称关键词，最多 60 个字符。</p>
            <p v-if="searchFieldError" id="home-search-error" class="home-search-error" role="alert">{{ searchFieldError }}</p>
          </form>

          <div class="home-search-results" aria-live="polite" data-home-search-results>
            <LoadingState v-if="search.loading" label="正在查询店铺…" />
            <ErrorState v-else-if="search.error" :error="search.error" retryable @retry="retrySearch" />
            <EmptyState v-else-if="search.done && !search.records.length" title="没有找到匹配的店铺" description="换个店铺名称试试，或浏览完整商家列表。">
              <RouterLink class="home-cta home-cta--ghost" to="/merchants">浏览全部店铺</RouterLink>
            </EmptyState>
            <template v-else-if="search.done">
              <p class="home-search-summary">找到 {{ search.records.length }} 家与“{{ search.keyword }}”相关的店铺</p>
              <ul class="home-search-list">
                <li v-for="merchant in search.records" :key="merchant.id">
                  <RouterLink class="home-search-item" :to="`/merchants/${encodeURIComponent(merchant.id)}`">
                    <span class="home-search-avatar" aria-hidden="true">{{ shopInitial(merchant.name) }}</span>
                    <span class="home-search-copy">
                      <strong>{{ merchant.name }}</strong>
                      <small>{{ merchant.description || '店铺暂无介绍' }}</small>
                      <em>{{ merchant.address || '地址待补充' }}</em>
                    </span>
                    <span class="home-search-arrow" aria-hidden="true">→</span>
                  </RouterLink>
                </li>
              </ul>
              <p class="home-search-more"><RouterLink to="/merchants">查看完整商家列表</RouterLink></p>
            </template>
            <p v-else class="home-search-idle">输入店铺名称，查询平台正在营业的店铺。</p>
          </div>
        </div>
      </section>
    </main>

    <!-- F 底部区域 -->
    <footer class="home-footer" data-home-section="footer">
      <div class="home-footer-inner">
        <div class="home-footer-brand">
          <RouterLink class="home-footer-logo" to="/">
            <span class="home-brand-mark brand-mark" aria-hidden="true">糕</span>
            <span>
              <strong>蛋糕店订单管理系统</strong>
              <small>多商家蛋糕订购平台</small>
            </span>
          </RouterLink>
          <p class="home-footer-description">按店铺选购蛋糕，支持配送或到店自提，订单进度随时可查。</p>
        </div>
        <nav class="home-footer-nav" aria-label="页脚导航">
          <RouterLink to="/merchants">商家列表</RouterLink>
          <RouterLink v-if="isCustomer" to="/orders/mine">我的订单</RouterLink>
          <RouterLink v-if="isAuthenticated" to="/profile">个人中心</RouterLink>
          <RouterLink v-if="!isAuthenticated" to="/login">登录</RouterLink>
          <RouterLink v-if="!isAuthenticated" to="/register">注册</RouterLink>
        </nav>
      </div>
      <p class="home-footer-copyright">© 2026 蛋糕店订单管理系统</p>
    </footer>
  </div>
</template>

<style scoped>
/* 首页沿用顾客端奶油底与莓红品牌色（--cake-*），在 foundation 之上补充营销页视觉层次。 */
.cake-home {
  min-height: 100vh;
  color: var(--cake-color-text);
  background:
    radial-gradient(1100px 560px at 6% -8%, #fdf2e7 0%, transparent 58%),
    radial-gradient(900px 480px at 98% 2%, #fbe9e5 0%, transparent 54%),
    var(--cake-color-bg);
}

/* ---------- A 顶部导航 ---------- */
.home-header {
  position: sticky;
  top: 0;
  z-index: var(--cake-z-sticky);
  background: color-mix(in srgb, #fffcfa 86%, transparent);
  border-bottom: 1px solid var(--cake-color-border-soft);
  backdrop-filter: blur(18px);
}
.home-header-inner {
  position: relative;
  display: flex;
  align-items: center;
  gap: clamp(12px, 2vw, 28px);
  width: 100%;
  max-width: var(--cake-content-max);
  margin: 0 auto;
  padding: 14px clamp(18px, 4vw, 32px);
}
.home-brand {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  flex: 0 0 auto;
  color: inherit;
  text-decoration: none;
}
.home-brand-mark {
  width: 42px;
  height: 42px;
  border-radius: 13px;
  background: linear-gradient(145deg, var(--cake-color-brand), #8f3e43);
  box-shadow: 0 8px 18px color-mix(in srgb, var(--cake-color-brand) 30%, transparent);
  font-size: 18px;
}
.home-brand-copy { display: grid; gap: 1px; min-width: 0; }
.home-brand-copy strong { font-size: var(--cake-font-size-lg); font-weight: var(--cake-font-weight-bold); letter-spacing: .02em; white-space: nowrap; }
.home-brand-copy small { color: var(--cake-color-text-subtle); font-size: 10px; letter-spacing: .22em; }

.home-menu { display: flex; flex: 1; align-items: center; gap: clamp(8px, 1.6vw, 22px); min-width: 0; }
.home-nav { display: flex; align-items: center; gap: 2px; }
.home-nav-link {
  display: inline-flex;
  align-items: center;
  min-height: 38px;
  padding: 7px 14px;
  border-radius: var(--cake-radius-pill);
  color: var(--cake-color-text-muted);
  font-size: var(--cake-font-size-md);
  text-decoration: none;
  white-space: nowrap;
  transition: color .18s ease, background .18s ease;
}
.home-nav-link:hover { color: var(--cake-color-primary); background: var(--cake-color-primary-soft); }
.home-nav-link.is-active { color: var(--cake-color-primary); background: var(--cake-color-primary-soft); font-weight: var(--cake-font-weight-medium); }

.home-account { display: flex; align-items: center; gap: 10px; margin-left: auto; }
.home-login {
  padding: 9px 14px;
  border-radius: var(--cake-radius-pill);
  color: var(--cake-color-text-muted);
  font-size: var(--cake-font-size-md);
  text-decoration: none;
  transition: color .18s ease, background .18s ease;
}
.home-login:hover { color: var(--cake-color-primary); background: var(--cake-color-primary-soft); }
.home-register {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 9px 22px;
  border-radius: var(--cake-radius-pill);
  background: var(--cake-color-primary);
  color: #fff;
  font-size: var(--cake-font-size-md);
  font-weight: var(--cake-font-weight-medium);
  text-decoration: none;
  box-shadow: 0 8px 20px color-mix(in srgb, var(--cake-color-primary) 26%, transparent);
  transition: background .18s ease, transform .18s ease;
}
.home-register:hover { background: var(--cake-color-primary-hover); transform: translateY(-1px); }

.home-user {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 42px;
  padding: 4px 14px 4px 4px;
  border: 1px solid var(--cake-color-border-soft);
  border-radius: var(--cake-radius-pill);
  background: #fff;
  color: inherit;
  text-decoration: none;
  transition: border-color .18s ease, box-shadow .18s ease;
}
.home-user:hover { border-color: color-mix(in srgb, var(--cake-color-primary) 45%, #fff); box-shadow: var(--cake-shadow-sm); }
.home-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--cake-color-primary-soft);
  color: var(--cake-color-primary);
  font-weight: var(--cake-font-weight-bold);
  font-size: var(--cake-font-size-md);
}
.home-user-copy { display: grid; gap: 1px; min-width: 0; max-width: 140px; }
.home-user-copy strong { font-size: var(--cake-font-size-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.home-user-copy small { color: var(--cake-color-text-subtle); font-size: var(--cake-font-size-xs); }
.home-signout {
  min-height: 40px;
  padding: 8px 16px;
  border: 1px solid var(--cake-color-border);
  border-radius: var(--cake-radius-pill);
  background: #fff;
  color: var(--cake-color-primary);
  font: inherit;
  font-size: var(--cake-font-size-sm);
  cursor: pointer;
  white-space: nowrap;
  transition: border-color .18s ease, background .18s ease;
}
.home-signout:hover:not(:disabled) { border-color: var(--cake-color-primary); background: var(--cake-color-primary-soft); }
.home-signout:disabled { opacity: .6; cursor: not-allowed; }

.home-menu-toggle {
  display: none;
  align-items: center;
  gap: 8px;
  min-height: 42px;
  margin-left: auto;
  padding: 8px 16px;
  border: 1px solid var(--cake-color-border);
  border-radius: var(--cake-radius-pill);
  background: #fff;
  color: var(--cake-color-text-muted);
  font: inherit;
  font-size: var(--cake-font-size-sm);
  cursor: pointer;
}

.home-alerts {
  width: min(calc(100% - clamp(36px, 8vw, 64px)), var(--cake-content-max));
  margin: 0 auto 12px;
  display: grid;
  gap: 8px;
}
.home-alert {
  margin: 0;
  padding: 11px 16px;
  border-radius: var(--cake-radius-md);
  font-size: var(--cake-font-size-sm);
  line-height: var(--cake-line-height);
  overflow-wrap: anywhere;
}
.home-alert--notice { border: 1px solid #ecd9b7; background: var(--cake-color-warning-soft); color: var(--cake-color-warning); }
.home-alert--error { border: 1px solid color-mix(in srgb, var(--cake-color-danger) 26%, #fff); background: var(--cake-color-danger-soft); color: var(--cake-color-danger); }

/* ---------- B 主视觉 Banner ---------- */
.home-main { display: block; }
.home-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.02fr) minmax(0, .98fr);
  align-items: center;
  gap: clamp(28px, 5vw, 64px);
  width: 100%;
  max-width: var(--cake-content-max);
  margin: 0 auto;
  padding: clamp(44px, 6.5vw, 88px) clamp(18px, 4vw, 32px) clamp(30px, 4vw, 48px);
}
.home-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 6px 14px;
  border: 1px solid var(--cake-color-border-soft);
  border-radius: var(--cake-radius-pill);
  background: #ffffffe0;
  color: var(--cake-color-text-muted);
  font-size: var(--cake-font-size-xs);
  letter-spacing: .14em;
}
.home-eyebrow-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--cake-color-primary);
  box-shadow: 0 0 0 4px var(--cake-color-primary-soft);
}
.home-hero-title {
  margin: 22px 0 0;
  font-size: clamp(34px, 4.6vw, 56px);
  line-height: 1.18;
  font-weight: var(--cake-font-weight-bold);
  letter-spacing: .01em;
}
.home-hero-title em {
  position: relative;
  font-style: normal;
  color: var(--cake-color-primary);
  background: linear-gradient(180deg, transparent 66%, #f2d3cc 66%);
}
.home-hero-description {
  max-width: 32em;
  margin: 20px 0 0;
  color: var(--cake-color-text-muted);
  font-size: clamp(15px, 1.4vw, 17px);
  line-height: 1.9;
}
.home-hero-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
.home-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 50px;
  padding: 13px 28px;
  border-radius: var(--cake-radius-pill);
  font-size: var(--cake-font-size-md);
  font-weight: var(--cake-font-weight-medium);
  text-decoration: none;
  transition: transform .18s ease, box-shadow .18s ease, background .18s ease, border-color .18s ease, color .18s ease;
}
.home-cta--primary {
  background: linear-gradient(135deg, var(--cake-color-primary), var(--cake-color-primary-hover));
  color: #fff;
  box-shadow: 0 14px 30px color-mix(in srgb, var(--cake-color-primary) 26%, transparent);
}
.home-cta--primary:hover { transform: translateY(-2px); box-shadow: 0 18px 36px color-mix(in srgb, var(--cake-color-primary) 32%, transparent); }
.home-cta--ghost {
  border: 1px solid var(--cake-color-border);
  background: #ffffffe6;
  color: var(--cake-color-text);
}
.home-cta--ghost:hover { border-color: var(--cake-color-primary); color: var(--cake-color-primary); transform: translateY(-2px); }
.home-cta-arrow { font-size: 16px; transition: transform .18s ease; }
.home-cta--primary:hover .home-cta-arrow { transform: translateX(3px); }

.home-hero-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 22px;
  margin: 30px 0 0;
  padding: 0;
  list-style: none;
  color: var(--cake-color-text-subtle);
  font-size: var(--cake-font-size-sm);
}
.home-hero-meta li { display: inline-flex; align-items: center; gap: 7px; }
.home-hero-meta li::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--cake-color-primary);
  opacity: .65;
}

.home-hero-visual { position: relative; min-width: 0; }
.home-hero-visual::before {
  content: '';
  position: absolute;
  inset: 6% 2% 4% 8%;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 40%, #f7e0d5 0%, #f5d9cd 48%, transparent 72%);
  filter: blur(26px);
  z-index: 0;
}
.home-hero-visual > * { position: relative; z-index: 1; }
.home-hero-frame {
  width: min(100%, 460px);
  margin-left: auto;
  overflow: hidden;
  border: 10px solid #fff;
  border-radius: 30px;
  box-shadow: 0 30px 66px #6b3d2a2b;
  transform: rotate(-2deg);
}
.home-hero-frame img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; object-fit: cover; }
.home-hero-float {
  overflow: hidden;
  border: 6px solid #fff;
  border-radius: 20px;
  box-shadow: var(--cake-shadow-md);
  background: #fff;
}
.home-hero-float img { display: block; width: 100%; height: auto; }
.home-hero-float--top { position: absolute; top: -26px; left: -14px; width: 35%; transform: rotate(-4deg); }
.home-hero-float--bottom { position: absolute; right: -12px; bottom: 34px; width: 30%; transform: rotate(3deg); }
.home-hero-badge {
  position: absolute;
  left: 2px;
  bottom: -18px;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 12px 20px;
  border: 1px solid #fff;
  border-radius: var(--cake-radius-pill);
  background: #fffffff2;
  box-shadow: var(--cake-shadow-md);
  color: var(--cake-color-text);
  font-size: var(--cake-font-size-sm);
  backdrop-filter: blur(8px);
}
.home-hero-badge-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--cake-color-primary);
  box-shadow: 0 0 0 4px var(--cake-color-primary-soft);
}

/* ---------- 通用区块 ---------- */
.home-section {
  width: 100%;
  max-width: var(--cake-content-max);
  margin: 0 auto;
  padding: clamp(48px, 6.5vw, 88px) clamp(18px, 4vw, 32px) 0;
}
.home-section-head { max-width: 760px; }
.home-section-head--split {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  max-width: none;
}
.home-section-head--split > div { max-width: 640px; }
.home-section-eyebrow {
  margin: 0 0 10px;
  color: var(--cake-color-primary);
  font-size: var(--cake-font-size-xs);
  font-weight: var(--cake-font-weight-medium);
  letter-spacing: .24em;
}
.home-section-head h2 {
  margin: 0;
  font-size: clamp(23px, 3vw, 32px);
  line-height: 1.3;
  letter-spacing: .01em;
}
.home-section-description { margin: 12px 0 0; color: var(--cake-color-text-muted); font-size: var(--cake-font-size-md); line-height: 1.85; }
.home-more-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  padding: 10px 20px;
  border: 1px solid var(--cake-color-border);
  border-radius: var(--cake-radius-pill);
  background: #ffffffe6;
  color: var(--cake-color-primary);
  font-size: var(--cake-font-size-sm);
  font-weight: var(--cake-font-weight-medium);
  text-decoration: none;
  white-space: nowrap;
  transition: border-color .18s ease, background .18s ease;
}
.home-more-link:hover { border-color: var(--cake-color-primary); background: var(--cake-color-primary-soft); }

/* ---------- C 平台服务 ---------- */
.home-service-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 232px), 1fr));
  gap: var(--cake-space-4);
  margin: clamp(24px, 3vw, 36px) 0 0;
  padding: 0;
  list-style: none;
}
.home-service-card {
  position: relative;
  padding: 28px 24px 26px;
  border: 1px solid var(--cake-color-border-soft);
  border-radius: var(--cake-radius-xl);
  background: var(--cake-color-surface);
  box-shadow: var(--cake-shadow-sm);
  transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease;
}
.home-service-card:hover {
  transform: translateY(-4px);
  border-color: color-mix(in srgb, var(--cake-color-primary) 26%, var(--cake-color-border-soft));
  box-shadow: var(--cake-shadow-md);
}
.home-service-index {
  position: absolute;
  top: 24px;
  right: 24px;
  color: color-mix(in srgb, var(--cake-color-primary) 28%, #fff);
  font-size: var(--cake-font-size-xs);
  font-weight: var(--cake-font-weight-bold);
  letter-spacing: .12em;
}
.home-service-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 50px;
  height: 50px;
  border-radius: 16px;
  background: var(--cake-color-primary-soft);
  color: var(--cake-color-primary);
}
.home-service-card h3 { margin: 20px 0 8px; font-size: var(--cake-font-size-lg); letter-spacing: .01em; }
.home-service-card p { margin: 0; color: var(--cake-color-text-muted); font-size: var(--cake-font-size-sm); line-height: 1.85; }

/* ---------- D 店铺展示 ---------- */
.home-shop-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  gap: var(--cake-space-5);
  margin: clamp(24px, 3vw, 36px) 0 0;
}
.home-shop-grid :deep(.cake-merchant-card) {
  height: 100%;
  overflow: hidden;
  transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease;
}
.home-shop-grid :deep(.cake-merchant-card:hover) {
  transform: translateY(-4px);
  border-color: color-mix(in srgb, var(--cake-color-primary) 30%, var(--cake-color-border-soft));
  box-shadow: var(--cake-shadow-md);
}
.home-shop-grid :deep(.el-card__body) { display: flex; flex-direction: column; height: 100%; padding: 26px 24px; }
.home-shop-grid :deep(.cake-merchant-card h3) { margin-bottom: 10px; font-size: 20px; letter-spacing: .01em; }
.home-shop-grid :deep(.cake-merchant-card > .el-card__body > p) { margin: 0; color: var(--cake-color-text-muted); font-size: var(--cake-font-size-sm); line-height: 1.8; }
.home-shop-grid :deep(.cake-merchant-card dl) { margin: 18px 0 22px; color: var(--cake-color-text-muted); }
.home-shop-link {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 44px;
  margin-top: auto;
  padding: 10px 18px;
  border: 1px solid color-mix(in srgb, var(--cake-color-primary) 32%, #fff);
  border-radius: var(--cake-radius-pill);
  background: var(--cake-color-primary-soft);
  color: var(--cake-color-primary);
  font-size: var(--cake-font-size-sm);
  font-weight: var(--cake-font-weight-medium);
  text-decoration: none;
  transition: background .18s ease, color .18s ease, border-color .18s ease;
}
.home-shop-link:hover { background: var(--cake-color-primary); border-color: var(--cake-color-primary); color: #fff; }
.home-list-note { margin: 18px 0 0; color: var(--cake-color-text-subtle); font-size: var(--cake-font-size-sm); }

/* ---------- E 店铺搜索 ---------- */
.home-search-card {
  position: relative;
  overflow: hidden;
  margin-top: clamp(24px, 3vw, 36px);
  padding: clamp(24px, 3.6vw, 42px);
  border: 1px solid #f0ddce;
  border-radius: 28px;
  background: linear-gradient(130deg, #fffaf6 0%, #fbeade 58%, #f8e1d6 100%);
  box-shadow: var(--cake-shadow-sm);
}
.home-search-card::after {
  content: '';
  position: absolute;
  top: -110px;
  right: -80px;
  width: 280px;
  height: 280px;
  border-radius: 50%;
  background: radial-gradient(circle, #a34a4f1c 0%, transparent 68%);
  pointer-events: none;
}
.home-search-form { position: relative; z-index: 1; max-width: 760px; }
.home-search-label { display: block; margin-bottom: 10px; color: var(--cake-color-text-muted); font-size: var(--cake-font-size-sm); }
.home-search-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px;
  border: 1px solid var(--cake-color-border);
  border-radius: var(--cake-radius-pill);
  background: #fff;
  box-shadow: var(--cake-shadow-sm);
  transition: border-color .18s ease, box-shadow .18s ease;
}
.home-search-row:focus-within {
  border-color: var(--cake-color-primary);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--cake-color-primary) 16%, transparent);
}
.home-search-input {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--cake-color-text);
  font: inherit;
  font-size: var(--cake-font-size-md);
}
.home-search-input::placeholder { color: var(--cake-color-text-subtle); }
.home-search-input:focus-visible { outline: 0; }
.home-search-submit {
  flex: 0 0 auto;
  min-height: 44px;
  padding: 10px 28px;
  border: 0;
  border-radius: var(--cake-radius-pill);
  background: var(--cake-color-primary);
  color: #fff;
  font: inherit;
  font-size: var(--cake-font-size-md);
  font-weight: var(--cake-font-weight-medium);
  cursor: pointer;
  transition: background .18s ease;
}
.home-search-submit:hover:not(:disabled) { background: var(--cake-color-primary-hover); }
.home-search-submit:disabled { opacity: .65; cursor: not-allowed; }
.home-search-clear {
  flex: 0 0 auto;
  min-height: 44px;
  padding: 10px 16px;
  border: 0;
  border-radius: var(--cake-radius-pill);
  background: transparent;
  color: var(--cake-color-text-muted);
  font: inherit;
  font-size: var(--cake-font-size-sm);
  cursor: pointer;
  transition: color .18s ease, background .18s ease;
}
.home-search-clear:hover { color: var(--cake-color-primary); background: var(--cake-color-primary-soft); }
.home-search-hint { margin: 10px 4px 0; color: var(--cake-color-text-subtle); font-size: var(--cake-font-size-xs); }
.home-search-error { margin: 8px 4px 0; color: var(--cake-color-danger); font-size: var(--cake-font-size-sm); }
.home-search-results { position: relative; z-index: 1; margin-top: 20px; }
.home-search-idle { margin: 0; padding: 6px 4px; color: var(--cake-color-text-muted); font-size: var(--cake-font-size-sm); }
.home-search-summary { margin: 0 0 12px; color: var(--cake-color-text-muted); font-size: var(--cake-font-size-sm); overflow-wrap: anywhere; }
.home-search-list { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.home-search-item {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 20px;
  border: 1px solid var(--cake-color-border-soft);
  border-radius: 18px;
  background: #fffffff0;
  color: inherit;
  text-decoration: none;
  transition: border-color .18s ease, transform .18s ease, box-shadow .18s ease;
}
.home-search-item:hover {
  border-color: color-mix(in srgb, var(--cake-color-primary) 40%, #fff);
  transform: translateY(-1px);
  box-shadow: var(--cake-shadow-sm);
}
.home-search-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: var(--cake-color-primary-soft);
  color: var(--cake-color-primary);
  font-weight: var(--cake-font-weight-bold);
}
.home-search-copy { display: grid; gap: 3px; min-width: 0; }
.home-search-copy strong { font-size: var(--cake-font-size-md); overflow-wrap: anywhere; }
.home-search-copy small,
.home-search-copy em { color: var(--cake-color-text-muted); font-size: var(--cake-font-size-xs); font-style: normal; line-height: 1.6; overflow-wrap: anywhere; }
.home-search-arrow { margin-left: auto; color: var(--cake-color-primary); font-size: 18px; }
.home-search-more { margin: 14px 0 0; font-size: var(--cake-font-size-sm); }
.home-search-more a { color: var(--cake-color-primary); text-underline-offset: 3px; }

/* ---------- F 底部 ---------- */
.home-footer {
  margin-top: clamp(56px, 8vw, 104px);
  background: linear-gradient(158deg, #3d2d27 0%, #2e211c 100%);
  color: #f4e6da;
}
.home-footer-inner {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 32px;
  width: 100%;
  max-width: var(--cake-content-max);
  margin: 0 auto;
  padding: clamp(36px, 5vw, 56px) clamp(18px, 4vw, 32px) 28px;
}
.home-footer-logo { display: inline-flex; align-items: center; gap: 12px; color: inherit; text-decoration: none; }
.home-footer-logo .brand-mark {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: var(--cake-color-brand);
}
.home-footer-logo span:last-child { display: grid; gap: 2px; }
.home-footer-logo strong { font-size: var(--cake-font-size-lg); letter-spacing: .02em; }
.home-footer-logo small { color: #c8ae9f; font-size: var(--cake-font-size-xs); letter-spacing: .12em; }
.home-footer-description { max-width: 320px; margin: 16px 0 0; color: #cbb3a4; font-size: var(--cake-font-size-sm); line-height: 1.9; }
.home-footer-nav { display: flex; flex-wrap: wrap; gap: 8px 24px; padding-top: 8px; }
.home-footer-nav a { color: #e5d1c2; font-size: var(--cake-font-size-sm); text-decoration: none; transition: color .18s ease; }
.home-footer-nav a:hover { color: #fff; text-decoration: underline; text-underline-offset: 4px; }
.home-footer-copyright {
  margin: 0;
  padding: 18px clamp(18px, 4vw, 32px) 22px;
  border-top: 1px solid #ffffff1f;
  color: #b99f90;
  font-size: var(--cake-font-size-xs);
  text-align: center;
}

/* ---------- 响应式 ---------- */
@media (max-width: 980px) {
  .home-menu-toggle { display: inline-flex; }
  .home-menu {
    position: absolute;
    top: calc(100% + 10px);
    left: clamp(18px, 4vw, 32px);
    right: clamp(18px, 4vw, 32px);
    display: none;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    padding: 16px;
    border: 1px solid var(--cake-color-border-soft);
    border-radius: var(--cake-radius-lg);
    background: #fff;
    box-shadow: var(--cake-shadow-lg);
  }
  .home-menu.is-open { display: flex; }
  .home-nav { flex-direction: column; align-items: stretch; gap: 2px; }
  .home-nav-link { min-height: 46px; border-radius: var(--cake-radius-md); }
  .home-account {
    flex-wrap: wrap;
    justify-content: flex-start;
    margin-left: 0;
    padding-top: 14px;
    border-top: 1px dashed var(--cake-color-border-soft);
  }
  .home-user { flex: 1 1 180px; }
  .home-signout { min-height: 44px; }
  .home-hero { grid-template-columns: minmax(0, 1fr); gap: clamp(40px, 7vw, 64px); }
  .home-hero-copy { max-width: 640px; }
  .home-hero-visual { width: min(100%, 540px); margin: 0 auto; }
  .home-hero-frame { margin: 0 auto; }
  .home-hero-float--top { left: -4px; }
  .home-hero-float--bottom { right: -4px; }
  .home-section-head--split { flex-direction: column; align-items: flex-start; gap: 16px; }
}

@media (max-width: 600px) {
  .home-header-inner { padding: 12px 16px; }
  .home-brand-mark { width: 38px; height: 38px; border-radius: 11px; }
  .home-brand-copy strong { font-size: var(--cake-font-size-md); }
  .home-brand-copy small { display: none; }
  .home-alerts { width: calc(100% - 32px); }
  .home-hero { padding-top: 34px; }
  .home-hero-title { font-size: clamp(30px, 9vw, 38px); }
  .home-hero-description { margin-top: 16px; }
  .home-hero-actions { margin-top: 26px; }
  .home-cta { flex: 1 1 100%; }
  .home-hero-meta { gap: 8px 16px; margin-top: 22px; }
  .home-hero-visual { width: 100%; }
  .home-hero-frame { width: 100%; border-width: 7px; border-radius: 24px; transform: none; }
  .home-hero-float--top { top: -14px; left: -2px; width: 32%; border-width: 4px; border-radius: 16px; }
  .home-hero-float--bottom { right: -2px; bottom: 16px; width: 27%; border-width: 4px; border-radius: 16px; }
  .home-hero-badge { left: 8px; bottom: -14px; padding: 10px 16px; font-size: var(--cake-font-size-xs); }
  .home-section { padding-top: 50px; }
  .home-section-head--split { gap: 14px; }
  .home-service-card { padding: 24px 20px; }
  .home-search-card { padding: 22px 18px; border-radius: 22px; }
  .home-search-row { flex-wrap: wrap; border-radius: 20px; }
  .home-search-input { flex: 1 1 100%; padding: 0 12px; }
  .home-search-submit { flex: 1 1 60%; }
  .home-search-clear { flex: 0 1 auto; }
  .home-search-item { padding: 13px 14px; gap: 12px; }
  .home-footer-inner { gap: 24px; }
  .home-footer-nav { gap: 8px 18px; }
}
</style>
