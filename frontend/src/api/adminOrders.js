import http from './http.js'

const fields = ['page', 'size', 'orderNo', 'merchantId', 'userId', 'status', 'orderType', 'startTime', 'endTime']
const readOnly = (order) => ({ ...order, allowedActions: [] })

// API-42/43 are deliberately separate from the merchant fulfilment wrappers.
export async function listAdminOrders(params = {}, { signal } = {}) {
  const query = Object.fromEntries(fields.flatMap((name) => {
    const value = params[name]
    return value === undefined || value === null || value === '' ? [] : [[name, value]]
  }))
  const page = await http.get('/admin/orders', { params: query, signal })
  return { ...page, records: page.records.map(readOnly) }
}

export async function getAdminOrder(id, { signal } = {}) {
  return readOnly(await http.get(`/admin/orders/${encodeURIComponent(id)}`, { signal }))
}
