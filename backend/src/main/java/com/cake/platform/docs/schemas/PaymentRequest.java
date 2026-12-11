package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-25 documentation-only request body; mirrors the OrderRequests.paymentResult allowlist. */
@Schema(name = "PaymentRequest", description = "顾客模拟支付请求体：result=success 支付成功，result=fail 模拟支付失败",
        example = "{\"result\":\"success\"}")
public record PaymentRequest(
        @Schema(description = "模拟支付结果：success 或 fail", example = "success",
                allowableValues = {"success", "fail"}, requiredMode = Schema.RequiredMode.REQUIRED) String result) {
}
