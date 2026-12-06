package com.cake.platform.entity;

import java.math.BigDecimal;
import java.math.BigInteger;

/** Locked product row; price, name and spec are the only values allowed into an order snapshot. */
public record ProductOrderRecord(BigInteger id, BigInteger merchantId, BigInteger categoryId, String name,
        String spec, BigDecimal price, int stock, int status) { }
