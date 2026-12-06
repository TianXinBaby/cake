package com.cake.platform.entity;

import java.math.BigInteger;

/** One original order line used for the single stock restore on cancellation. */
public record RestockRecord(BigInteger productId, int quantity) { }
