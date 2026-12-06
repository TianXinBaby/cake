import http from './http.js'

function query(params, names) {
  return Object.fromEntries(names.flatMap((name) => {
    const value = params?.[name]
    return value === undefined || value === null || value === '' ? [] : [[name, value]]
  }))
}

export function createOrder(input) {
  return http.post('/orders', input)
}

export function listMyOrders(params = {}) {
  return http.get('/orders', {
    params: query(params, ['page', 'size', 'orderNo', 'status', 'orderType', 'startTime', 'endTime']),
  })
}

export function getMyOrder(id) {
  return http.get(`/orders/${encodeURIComponent(id)}`)
}

export function payMyOrder(id, result = 'success') {
  return http.post(`/orders/${encodeURIComponent(id)}/payment`, { result })
}

export function cancelMyOrder(id, reason) {
  return http.post(`/orders/${encodeURIComponent(id)}/cancel`, { reason })
}
