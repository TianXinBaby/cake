package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-41 documentation-only request body; mirrors the MerchantOrderRequests.accept allowlist. */
@Schema(name = "MerchantAcceptRequest", description = "商家接单请求体：expectedStatus 必须为 7（待接单），接单后 7→1",
        example = "{\"expectedStatus\":7}")
public record MerchantAcceptRequest(
        @Schema(description = "期望的原状态：只能为 7（待接单）", example = "7", allowableValues = {"7"},
                requiredMode = Schema.RequiredMode.REQUIRED) Integer expectedStatus) {
}
