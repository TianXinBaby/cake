package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-29 documentation-only request body; mirrors the CatalogRequests.stockAdjustment allowlist. */
@Schema(name = "StockAdjustmentRequest", description = "商家条件调整本店库存请求体：stock = expectedStock + delta 的条件更新",
        example = "{\"delta\":5,\"expectedStock\":20}")
public record StockAdjustmentRequest(
        @Schema(description = "增减量：非 0 整数；调整后库存不能为负数或超过 2147483647", example = "5",
                requiredMode = Schema.RequiredMode.REQUIRED) Integer delta,
        @Schema(description = "原库存：0-2147483647 的整数，用于乐观并发校验，与数据库当前值不一致返回 40911",
                example = "20", requiredMode = Schema.RequiredMode.REQUIRED) Integer expectedStock) {
}
