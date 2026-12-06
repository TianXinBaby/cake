package com.cake.platform.entity;

import java.math.BigDecimal;
import java.math.BigInteger;

/** Persisted order-line snapshot. */
public record OrderItemRecord(BigInteger id, BigInteger orderId, BigInteger productId, String productName,
        String productSpec, BigDecimal price, int quantity, BigDecimal subtotal) { }
