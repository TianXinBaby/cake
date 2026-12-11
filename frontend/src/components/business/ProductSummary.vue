<script setup>
import ProductImage from '../catalog/ProductImage.vue'
import Amount from './Amount.vue'
defineProps({ product: { type: Object, required: true }, quantity: { type: [Number, String], default: null } })
</script>

<template>
  <article class="cake-product-summary">
    <ProductImage :src="product.image || product.imageUrl || ''" :alt="product.productName || product.name || '商品'" ratio="1 / 1" />
    <div class="cake-product-copy"><h3>{{ product.productName || product.name || '未命名商品' }}</h3><p>{{ product.productSpec || product.spec || '—' }}</p><Amount :value="product.price" /><span v-if="quantity !== null"> × {{ quantity }}</span><p v-if="product.stock === 0" class="cake-product-soldout">已售罄</p><slot /></div>
  </article>
</template>
