import http from './http.js'

function query(params, names) {
  return Object.fromEntries(names.flatMap((name) => {
    const value = params?.[name]
    return value === undefined || value === null || value === '' ? [] : [[name, value]]
  }))
}

export function createOrder(input) {
  // 请求契约白名单，展示价格与服务器管理字段不进入请求。
  const { requestId, merchantId, orderType, receiver, phone, address, remark } = input
  return http.post('/orders', {
    requestId, merchantId, orderType, receiver, phone, address, remark,
    items: input.items.map(({ productId, quantity }) => ({ productId, quantity })),
  })
}

export function listMyOrders(params = {}, { signal, silentError = false } = {}) {
  return http.get('/orders', {
    signal, silentError,
    params: query(params, ['page', 'size', 'orderNo', 'status', 'orderType', 'startTime', 'endTime']),
  })
}

export function getMyOrder(id, { signal, silentError = false } = {}) {
  return http.get(`/orders/${encodeURIComponent(id)}`, { signal, silentError })
}

export function payMyOrder(id, result = 'success') {
  return http.post(`/orders/${encodeURIComponent(id)}/payment`, { result })
}

export function cancelMyOrder(id, reason) {
  return http.post(`/orders/${encodeURIComponent(id)}/cancel`, { reason })
}

export function listMerchantOrders(params = {}, { signal, silentError = false } = {}) {
  return http.get('/merchant/orders', {
    signal, silentError,
    params: query(params, ['page', 'size', 'orderNo', 'status', 'orderType', 'startTime', 'endTime', 'userId']),
  })
}

export function getMerchantOrder(id, { signal, silentError = false } = {}) {
  return http.get(`/merchant/orders/${encodeURIComponent(id)}`, { signal, silentError })
}

export function acceptMerchantOrder(id, expectedStatus) {
  return http.post(`/merchant/orders/${encodeURIComponent(id)}/accept`, { expectedStatus })
}

export function cancelMerchantOrder(id, reason) {
  return http.post(`/merchant/orders/${encodeURIComponent(id)}/cancel`, { reason })
}

export function updateMerchantOrderStatus(id, { expectedStatus, status }) {
  return http.patch(`/merchant/orders/${encodeURIComponent(id)}/status`, { expectedStatus, status })
}
