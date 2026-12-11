<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getCurrentUser, updateNickname, updatePassword } from '../../api/users.js'
import { useAuthStore } from '../../stores/auth.js'
import { fieldErrorsFrom } from '../../admin/validation.js'
import { nicknameErrors, passwordChangeInput } from '../auth/validation.js'
import AdminLayout from '../../layouts/AdminLayout.vue'
import MerchantLayout from '../../layouts/MerchantLayout.vue'
import CustomerLayout from '../../layouts/CustomerLayout.vue'
import PageHeader from '../../layouts/PageHeader.vue'
import Card from '../../components/ui/Card.vue'
import Form from '../../components/ui/Form.vue'
import Input from '../../components/ui/Input.vue'
import Button from '../../components/ui/Button.vue'
import LoadingState from '../../components/ui/LoadingState.vue'
import ErrorState from '../../components/ui/ErrorState.vue'

const router = useRouter()
const store = useAuthStore()
const layout = computed(() => store.user?.role === 'ADMIN' ? AdminLayout : store.user?.role === 'MERCHANT' ? MerchantLayout : CustomerLayout)
const roleName = computed(() => ({ ADMIN: '平台管理员', MERCHANT: '商家', CUSTOMER: '顾客' })[profile.value?.role] || '—')
const profile = ref(null)
const loading = ref(false)
const loadError = ref(null)
const nickname = ref('')
const nicknameBusy = ref(false)
const nicknameError = ref('')
const nicknameFieldErrors = ref({})
const nicknameSuccess = ref('')
const password = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' })
const passwordBusy = ref(false)
const passwordError = ref('')
const passwordFieldErrors = ref({})
let active = true
let loadVersion = 0
const currentSession = (token) => active && store.isAuthenticated && store.token === token

async function recoverAuthentication(reason, token) {
  if (active && token === store.token && reason.code === 40102) store.clearAuthentication()
  if (active && !store.isAuthenticated) await router.replace({ path: '/login', query: { redirect: '/profile' } })
}

async function load() {
  if (loading.value) return
  const version = ++loadVersion
  const token = store.token
  loading.value = true
  loadError.value = null
  try {
    const user = await getCurrentUser()
    if (!currentSession(token) || version !== loadVersion) return
    profile.value = user
    nickname.value = user.nickname
  } catch (reason) {
    if (currentSession(token) && version === loadVersion) loadError.value = reason
    await recoverAuthentication(reason, token)
  } finally {
    if (active && version === loadVersion) loading.value = false
  }
}

async function saveNickname() {
  if (nicknameBusy.value || passwordBusy.value) return
  const errors = nicknameErrors(nickname.value)
  nicknameFieldErrors.value = errors ? { nickname: errors } : {}
  nicknameError.value = ''
  nicknameSuccess.value = ''
  if (errors) return
  const token = store.token
  nicknameBusy.value = true
  try {
    const user = await updateNickname(nickname.value.trim())
    if (!currentSession(token)) return
    profile.value = user
    nickname.value = user.nickname
    nicknameSuccess.value = '昵称已保存'
  } catch (reason) {
    if (currentSession(token)) {
      nicknameError.value = reason.message
      nicknameFieldErrors.value = fieldErrorsFrom(reason, ['nickname'])
    }
    await recoverAuthentication(reason, token)
  } finally {
    if (active) nicknameBusy.value = false
  }
}

async function savePassword() {
  if (passwordBusy.value || nicknameBusy.value) return
  const checked = passwordChangeInput(password)
  passwordFieldErrors.value = checked.errors
  passwordError.value = ''
  if (Object.keys(checked.errors).length) return
  const token = store.token
  passwordBusy.value = true
  try {
    await updatePassword(checked.payload)
    password.oldPassword = ''
    password.newPassword = ''
    password.confirmPassword = ''
    // API 层只清理发起改密的会话；迟到响应不能跳走后来登录的新会话。
    if (active && !store.isAuthenticated && store.token === null) await router.replace({ path: '/login', query: { passwordChanged: '1' } })
  } catch (reason) {
    if (currentSession(token)) {
      passwordError.value = reason.message
      passwordFieldErrors.value = fieldErrorsFrom(reason, ['oldPassword', 'newPassword'])
    }
    await recoverAuthentication(reason, token)
  } finally {
    if (active) passwordBusy.value = false
  }
}

onMounted(load)
onBeforeUnmount(() => { active = false; loadVersion += 1 })
</script>

<template>
  <component :is="layout">
    <PageHeader title="个人中心" description="管理本人的昵称和登录密码。账号及手机号由系统维护。" />
    <LoadingState v-if="loading" label="正在读取本人资料…" />
    <ErrorState v-else-if="loadError" :error="loadError" retryable @retry="load" />
    <div v-else-if="profile" class="profile-grid">
      <Card title="账号资料">
        <dl class="profile-details">
          <div><dt>账号</dt><dd data-testid="profile-username">{{ profile.username }}</dd></div>
          <div><dt>手机号</dt><dd data-testid="profile-phone">{{ profile.phone }}</dd></div>
          <div><dt>角色</dt><dd>{{ roleName }}</dd></div>
          <div v-if="profile.role === 'MERCHANT'"><dt>只读绑定店铺</dt><dd data-testid="profile-merchant">店铺 ID：{{ profile.merchantId || '未绑定' }}</dd></div>
        </dl>
        <Form class="profile-nickname-form" label="修改本人昵称" :field-errors="nicknameFieldErrors" :error="nicknameError" :busy="nicknameBusy" :disabled="passwordBusy" @submit="saveNickname">
          <Input id="profile-nickname" v-model="nickname" name="nickname" label="昵称" autocomplete="nickname" required hint="1～30个字符。" />
          <p v-if="nicknameSuccess" role="status">{{ nicknameSuccess }}</p>
          <template #actions><Button type="submit" variant="primary" :loading="nicknameBusy" :disabled="passwordBusy" loading-label="正在保存…">保存昵称</Button></template>
        </Form>
      </Card>
      <Card title="修改密码">
        <p class="profile-help">验证原密码后设置新密码，成功后需要重新登录。</p>
        <Form class="profile-password-form" label="修改本人密码" :field-errors="passwordFieldErrors" :error="passwordError" :busy="passwordBusy" :disabled="nicknameBusy" @submit="savePassword">
          <Input id="profile-old-password" v-model="password.oldPassword" name="oldPassword" label="原密码" type="password" autocomplete="current-password" required />
          <Input id="profile-new-password" v-model="password.newPassword" name="newPassword" label="新密码" type="password" autocomplete="new-password" required hint="6～20位可见字符，不能包含空白，且与原密码不同。" />
          <Input id="profile-confirm-password" v-model="password.confirmPassword" name="confirmPassword" label="确认新密码" type="password" autocomplete="new-password" required />
          <template #actions><Button type="submit" variant="primary" :loading="passwordBusy" :disabled="nicknameBusy" loading-label="正在修改…">修改密码并重新登录</Button></template>
        </Form>
      </Card>
    </div>
  </component>
</template>

<style scoped>
.profile-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--cake-space-6); align-items: start; }
.profile-details { margin: 0 0 var(--cake-space-6); }
.profile-details > div { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: var(--cake-space-3); padding: var(--cake-space-3) 0; border-bottom: 1px solid var(--cake-color-border-soft); }
.profile-details dt, .profile-help { color: var(--cake-color-text-muted); }
.profile-details dd { margin: 0; overflow-wrap: anywhere; }
.profile-help { margin: 0 0 var(--cake-space-5); }
.profile-nickname-form, .profile-password-form { display: grid; gap: var(--cake-space-4); }
@media (max-width: 900px) { .profile-grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 600px) { .profile-details > div { grid-template-columns: 88px minmax(0, 1fr); } }
</style>
