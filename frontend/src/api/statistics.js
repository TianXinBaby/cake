import http from './http.js'

// API-09/32 始终由服务器识别当前绑定店铺；不读取 URL 或客户端 merchantId。
export function getMerchantSales({ granularity, startDate, endDate } = {}) {
  return http.get('/merchant/stats/sales', { params: { granularity, startDate, endDate } })
}

export function getMerchantHotProducts({ startDate, endDate } = {}) {
  return http.get('/merchant/stats/hot-products', { params: { startDate, endDate } })
}
