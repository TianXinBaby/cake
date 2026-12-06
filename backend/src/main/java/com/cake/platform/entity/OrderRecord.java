package com.cake.platform.entity;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.LocalDateTime;

/** Internal order projection. Request hash is never exposed by a response view. */
public record OrderRecord(BigInteger id, BigInteger merchantId, String merchantName, String orderNo,
        BigInteger userId, String requestId, String requestHash, BigDecimal totalAmount, int status,
        int orderType, String receiver, String phone, String address, String remark,
        LocalDateTime createTime, LocalDateTime expireTime, LocalDateTime payTime, LocalDateTime acceptTime,
        LocalDateTime startTime, LocalDateTime deliveryTime, LocalDateTime readyTime, LocalDateTime completeTime,
        LocalDateTime cancelTime, String cancelReason, LocalDateTime updateTime,
        Integer merchantStatus, Integer merchantUserStatus) { }
