<script setup>
import { computed } from 'vue'
import Button from './Button.vue'

const props = defineProps({
  error: { type: [Object, String], default: null },
  retryable: Boolean,
  retrying: Boolean,
})
defineEmits(['retry'])
const feedback = computed(() => {
  const code = Number(props.error?.code)
  const status = Number(props.error?.status) || (code >= 40000 && code <= 59999 ? Math.floor(code / 100) : code >= 400 && code <= 599 ? code : 0)
  const messages = {
    401: ['登录已失效', '请重新登录后继续操作。'],
    403: ['无权限访问', '当前账号无权执行此操作。'],
    404: ['内容不存在', '内容可能已移除，请返回列表查看。'],
    409: ['数据已变化', '请刷新最新数据后重新操作。'],
    423: ['当前操作暂不可用', '请确认账号或店铺状态后再试。'],
  }
  const [title, description] = messages[status] || ['操作失败', status >= 500 ? '操作失败，请稍后重试' : '暂时无法完成请求，请检查网络后重试。']
  return { title, description }
})
</script>

<template><div class="cake-state cake-error-state" role="alert"><span class="cake-state-mark" aria-hidden="true">!</span><p class="cake-state-title">{{ feedback.title }}</p><p class="cake-state-description">{{ feedback.description }}</p><div v-if="retryable || $slots.default" class="cake-state-actions"><Button v-if="retryable" :loading="retrying" loading-label="正在重试…" @click="$emit('retry')">重新加载</Button><slot /></div></div></template>
