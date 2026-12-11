import { defineStore } from 'pinia'

// 选购内容只用于确认订单页；金额和库存仍以后端下单结果为准。
export const useCartStore = defineStore('cart', {
  state: () => ({
    merchantId: null,
    merchantName: '',
    items: [],
    checkoutAttempt: null,
  }),
  getters: {
    count: (state) => state.items.reduce((sum, item) => sum + item.quantity, 0),
    totalAmount: (state) => {
      const cents = state.items.reduce((sum, item) => {
        const match = String(item.price).match(/^(\d+)\.(\d{2})$/)
        return match ? sum + (BigInt(match[1]) * 100n + BigInt(match[2])) * BigInt(item.quantity) : sum
      }, 0n)
      return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`
    },
    hasItems: (state) => state.items.length > 0,
  },
  actions: {
    add(product, quantity = 1) {
      if (!product || !/^\d+$/.test(String(product.id)) || !/^\d+$/.test(String(product.merchantId))
        || !Number.isInteger(product.stock) || product.stock <= 0) return false
      // 清空必须由切店确认的调用方显式执行；store 本身拒绝混店。
      if (this.merchantId && this.merchantId !== String(product.merchantId)) return false
      this.merchantId = String(product.merchantId)
      this.merchantName = product.merchantName || this.merchantName
      const found = this.items.find((item) => item.productId === String(product.id))
      const requested = Math.max(1, Math.min(99, Math.floor(Number(quantity) || 1)))
      if (!found && this.items.length >= 20) return false
      if (found) {
        Object.assign(found, { stock: product.stock, price: String(product.price), name: product.name, spec: product.spec, image: product.image || '' })
        found.quantity = Math.min(99, Number(product.stock), found.quantity + requested)
      } else {
        this.items.push({
          productId: String(product.id),
          merchantId: String(product.merchantId),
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
      found.quantity = Math.max(1, Math.min(99, Number(found.stock), Math.floor(Number(quantity) || 1)))
    },
    remove(productId) {
      this.items = this.items.filter((item) => item.productId !== String(productId))
      if (!this.items.length) this.clear()
    },
    clear() {
      this.merchantId = null
      this.merchantName = ''
      this.items = []
      this.checkoutAttempt = null
    },
  },
})
