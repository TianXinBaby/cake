import { defineStore } from 'pinia'

// 选购内容只用于确认订单页；金额和库存仍以后端下单结果为准。
export const useCartStore = defineStore('cart', {
  state: () => ({
    merchantId: null,
    merchantName: '',
    items: [],
  }),
  getters: {
    count: (state) => state.items.reduce((sum, item) => sum + item.quantity, 0),
    totalAmount: (state) => state.items.reduce(
      (sum, item) => sum + Number(item.price) * item.quantity, 0,
    ),
    hasItems: (state) => state.items.length > 0,
  },
  actions: {
    add(product, quantity = 1) {
      if (!product || Number(product.stock) <= 0) return false
      if (this.merchantId && this.merchantId !== String(product.merchantId)) this.clear()
      this.merchantId = String(product.merchantId)
      this.merchantName = product.merchantName || this.merchantName
      const found = this.items.find((item) => item.productId === String(product.id))
      const requested = Math.max(1, Math.min(99, Number(quantity) || 1))
      if (found) {
        found.quantity = Math.min(99, Number(product.stock), found.quantity + requested)
      } else {
        this.items.push({
          productId: String(product.id),
          name: product.name,
          spec: product.spec,
          price: String(product.price),
          image: product.image || '',
          stock: Number(product.stock),
          quantity: Math.min(99, Number(product.stock), requested),
        })
      }
      return true
    },
    setQuantity(productId, quantity) {
      const found = this.items.find((item) => item.productId === String(productId))
      if (!found) return
      found.quantity = Math.max(1, Math.min(99, Number(found.stock), Number(quantity) || 1))
    },
    remove(productId) {
      this.items = this.items.filter((item) => item.productId !== String(productId))
      if (!this.items.length) this.clear()
    },
    clear() {
      this.merchantId = null
      this.merchantName = ''
      this.items = []
    },
  },
})
