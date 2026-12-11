package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** Documentation-only request body shared by the status toggle operations (API-30/31/38/40). */
@Schema(name = "StatusUpdateRequest", description = "通用启停请求体：0 表示停用/下架/禁用，1 表示启用/上架",
        example = "{\"status\":1}")
public record StatusUpdateRequest(
        @Schema(description = "状态值：0 停用/下架/禁用，1 启用/上架", example = "1",
                allowableValues = {"0", "1"}, requiredMode = Schema.RequiredMode.REQUIRED) Integer status) {
}
