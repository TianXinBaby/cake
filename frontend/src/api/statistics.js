import http from './http.js'

// API-09/32 始终由服务器识别当前绑定店铺；不读取 URL 或客户端 merchantId。
export function getMerchantSales({ granularity, startDate, endDate } = {}) {
  return http.get('/merchant/stats/sales', { params: { granularity, startDate, endDate } })
}

export function getMerchantHotProducts({ startDate, endDate } = {}) {
  return http.get('/merchant/stats/hot-products', { params: { startDate, endDate } })
}

// API-44/45：缺省 merchantId 查询全平台；仅传递已有统计契约字段。
function merchantScope(merchantId) {
  return merchantId === undefined || merchantId === null || merchantId === '' ? {} : { merchantId }
}

export function getAdminSales({ granularity, startDate, endDate, merchantId } = {}) {
  return http.get('/admin/stats/sales', { params: { granularity, startDate, endDate, ...merchantScope(merchantId) } })
}

export function getAdminHotProducts({ startDate, endDate, merchantId } = {}) {
  return http.get('/admin/stats/hot-products', { params: { startDate, endDate, ...merchantScope(merchantId) } })
}
