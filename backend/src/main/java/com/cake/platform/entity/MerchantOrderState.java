package com.cake.platform.entity;

import java.math.BigInteger;

/** Locked shop and bound account state used when creating or paying an order. */
public record MerchantOrderState(BigInteger id, String name, int status, int accountStatus) { }
