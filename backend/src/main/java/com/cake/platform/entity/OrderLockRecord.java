package com.cake.platform.entity;

import java.math.BigInteger;
import java.time.LocalDateTime;

/** Minimal row locked by payment, customer cancellation and the timeout task. */
public record OrderLockRecord(BigInteger id, BigInteger merchantId, BigInteger userId, int status,
        LocalDateTime expireTime) { }
