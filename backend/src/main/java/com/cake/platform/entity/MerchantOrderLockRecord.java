package com.cake.platform.entity;

import java.math.BigInteger;

/** The merchant row lock includes the fulfilment branch; customer lock projections stay unchanged. */
public record MerchantOrderLockRecord(BigInteger id, BigInteger merchantId, int status, int orderType) { }
