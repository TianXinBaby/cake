package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-20 documentation-only request body; mirrors the CatalogRequests.categoryCreation allowlist. */
@Schema(name = "CategoryCreateRequest", description = "商家新增本店分类请求体",
        example = "{\"name\":\"生日蛋糕\",\"sort\":0}")
public record CategoryCreateRequest(
        @Schema(description = "分类名称：去除首尾空白后 1-30 个字符，本店范围内唯一", example = "生日蛋糕",
                requiredMode = Schema.RequiredMode.REQUIRED) String name,
        @Schema(description = "排序值：非负整数，省略时默认 0，数值越小越靠前", example = "0") Integer sort) {
}
