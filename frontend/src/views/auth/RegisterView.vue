<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { register } from '../../api/auth.js'
import { fieldErrorsFrom } from '../../admin/validation.js'
import { registrationInput } from './validation.js'
import Form from '../../components/ui/Form.vue'
import Input from '../../components/ui/Input.vue'
import Button from '../../components/ui/Button.vue'

const router = useRouter()
const form = reactive({ phone: '', nickname: '', password: '', confirmPassword: '' })
const fieldErrors = ref({})
const error = ref('')
const submitting = ref(false)

async function submit() {
  if (submitting.value) return
  const checked = registrationInput(form)
  fieldErrors.value = checked.errors
  error.value = ''
  if (Object.keys(checked.errors).length) return
  submitting.value = true
  try {
    await register(checked.payload)
    form.password = ''
    form.confirmPassword = ''
    await router.replace({ path: '/login', query: { registered: '1' } })
  } catch (reason) {
    error.value = reason.message
    fieldErrors.value = fieldErrorsFrom(reason, ['phone', 'nickname', 'password'])
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="login-shell customer-shell">
    <section class="login-card" aria-labelledby="register-title">
      <header class="login-heading">
        <span class="brand-mark" aria-hidden="true">糕</span>
        <div><p class="login-eyebrow">蛋糕店订单管理系统</p><h1 id="register-title">顾客注册</h1></div>
      </header>
      <p class="login-intro">创建顾客账号，选一家喜欢的蛋糕店。商家账号由平台创建。</p>
      <Form class="register-form" label="顾客注册" :field-errors="fieldErrors" :error="error" :busy="submitting" @submit="submit">
        <Input id="register-phone" v-model="form.phone" name="phone" label="手机号" type="tel" autocomplete="username" inputmode="tel" required hint="注册手机号将作为登录账号，注册后不可修改。" />
        <Input id="register-nickname" v-model="form.nickname" name="nickname" label="用户昵称" autocomplete="nickname" required hint="1～30个字符。" />
        <Input id="register-password" v-model="form.password" name="password" label="密码" type="password" autocomplete="new-password" required hint="6～20位可见字符，不能包含空白。" />
        <Input id="register-confirm-password" v-model="form.confirmPassword" name="confirmPassword" label="确认密码" type="password" autocomplete="new-password" required />
        <template #actions><Button class="register-submit" type="submit" variant="primary" :loading="submitting" loading-label="正在注册…">注册顾客账号</Button></template>
      </Form>
      <p class="login-intro">已有账号？<RouterLink to="/login">返回登录</RouterLink></p>
      <p class="login-note">公开注册固定为顾客账号。注册成功后请登录，密码不会保存在浏览器中。</p>
    </section>
  </main>
</template>

<style scoped>
.register-form { display: grid; gap: var(--cake-space-4); }
.register-submit { width: 100%; }
</style>
