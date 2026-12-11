package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-37 documentation-only request body; mirrors the AdminRequests.edit allowlist. */
@Schema(name = "MerchantEditRequest", description = "平台编辑商家店铺资料请求体：绑定账号不变",
        example = "{\"name\":\"奶油星球\",\"phone\":\"13900000002\",\"address\":\"北京市海淀区示例路 2 号\","
                + "\"description\":\"主营生日蛋糕\"}")
public record MerchantEditRequest(
        @Schema(description = "店铺名称：去除首尾空白后 1-60 个字符", example = "奶油星球",
                requiredMode = Schema.RequiredMode.REQUIRED) String name,
        @Schema(description = "店铺联系电话：11 位手机号", example = "13900000002",
                requiredMode = Schema.RequiredMode.REQUIRED) String phone,
        @Schema(description = "店铺地址：去除首尾空白后 1-120 个字符", example = "北京市海淀区示例路 2 号",
                requiredMode = Schema.RequiredMode.REQUIRED) String address,
        @Schema(description = "店铺简介：最长 500 个字符；可省略", example = "主营生日蛋糕") String description) {
}
