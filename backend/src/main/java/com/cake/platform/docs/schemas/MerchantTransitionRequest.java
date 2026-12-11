package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-08 documentation-only request body; mirrors the MerchantOrderRequests.transition allowlist. */
@Schema(name = "MerchantTransitionRequest", description = "商家推进订单状态请求体：按原状态与履约方式做合法状态迁移",
        example = "{\"expectedStatus\":1,\"status\":5}")
public record MerchantTransitionRequest(
        @Schema(description = "期望的原状态：0-7 的整数；合法迁移 1→5、5→2（配送）/6（自提）、2/6→3",
                example = "1", allowableValues = {"0", "1", "2", "3", "4", "5", "6", "7"},
                requiredMode = Schema.RequiredMode.REQUIRED) Integer expectedStatus,
        @Schema(description = "目标状态：0-7 的整数；必须与期望原状态构成合法迁移，否则返回 40906",
                example = "5", allowableValues = {"0", "1", "2", "3", "4", "5", "6", "7"},
                requiredMode = Schema.RequiredMode.REQUIRED) Integer status) {
}
