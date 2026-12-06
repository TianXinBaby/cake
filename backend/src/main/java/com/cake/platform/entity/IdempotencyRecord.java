package com.cake.platform.entity;

import java.math.BigInteger;

/** Existing order selected by the unique (user_id, request_id) key. */
public record IdempotencyRecord(BigInteger id, String requestHash) { }
