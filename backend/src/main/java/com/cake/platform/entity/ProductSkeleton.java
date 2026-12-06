package com.cake.platform.entity;

import java.math.BigInteger;

/** Product ownership read before the category and product rows are locked in BR-11 order. */
public record ProductSkeleton(BigInteger id, BigInteger merchantId, BigInteger categoryId) { }
