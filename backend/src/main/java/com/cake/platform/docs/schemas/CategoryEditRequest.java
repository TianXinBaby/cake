package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-21 documentation-only request body; mirrors the CatalogRequests.categoryEdit allowlist. */
@Schema(name = "CategoryEditRequest", description = "商家编辑本店分类名称与排序请求体",
        example = "{\"name\":\"生日蛋糕\",\"sort\":1}")
public record CategoryEditRequest(
        @Schema(description = "分类名称：去除首尾空白后 1-30 个字符，本店范围内唯一", example = "生日蛋糕",
                requiredMode = Schema.RequiredMode.REQUIRED) String name,
        @Schema(description = "排序值：非负整数", example = "1", requiredMode = Schema.RequiredMode.REQUIRED) Integer sort) {
}
