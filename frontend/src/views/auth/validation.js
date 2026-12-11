const PHONE = /^1[3-9][0-9]{9}$/
const INVISIBLE = /[\s\p{Cc}\p{Cf}\p{Cs}\p{Cn}]/u
const CONTROL = /\p{Cc}/u

export function nicknameErrors(value) {
  const nickname = value.trim()
  if (!nickname) return ['请输入昵称']
  if (Array.from(nickname).length > 30) return ['昵称长度不能超过30个字符']
  if (CONTROL.test(nickname)) return ['昵称不能包含控制字符']
  return null
}

export function passwordErrors(value, label = '密码') {
  if (!value) return [`请输入${label}`]
  // 与既有后端 UTF-16 长度校验保持一致，不额外限制为 ASCII。
  if (value.length < 6 || value.length > 20 || INVISIBLE.test(value)) return [`${label}须为6～20位可见字符，不能包含空白`]
  return null
}

export function registrationInput(form) {
  const payload = { phone: form.phone.trim(), nickname: form.nickname.trim(), password: form.password }
  const errors = {}
  if (!PHONE.test(payload.phone)) errors.phone = ['请输入有效的大陆11位手机号']
  const nickname = nicknameErrors(payload.nickname)
  const password = passwordErrors(payload.password)
  if (nickname) errors.nickname = nickname
  if (password) errors.password = password
  if (!form.confirmPassword) errors.confirmPassword = ['请再次输入密码']
  else if (form.confirmPassword !== form.password) errors.confirmPassword = ['两次输入的密码不一致']
  return { payload, errors }
}

export function passwordChangeInput(form) {
  const payload = { oldPassword: form.oldPassword, newPassword: form.newPassword }
  const errors = {}
  if (!payload.oldPassword) errors.oldPassword = ['请输入原密码']
  const password = passwordErrors(payload.newPassword, '新密码')
  if (password) errors.newPassword = password
  else if (payload.oldPassword === payload.newPassword) errors.newPassword = ['新密码不能与原密码相同']
  if (!form.confirmPassword) errors.confirmPassword = ['请再次输入新密码']
  else if (form.confirmPassword !== payload.newPassword) errors.confirmPassword = ['两次输入的新密码不一致']
  return { payload, errors }
}
