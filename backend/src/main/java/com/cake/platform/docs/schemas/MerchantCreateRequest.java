package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-36 documentation-only request body; mirrors the AdminRequests.creation allowlist. */
@Schema(name = "MerchantCreateRequest", description = "平台创建商家请求体：同一事务创建 MERCHANT 账号与绑定店铺",
        example = "{\"accountPhone\":\"13900000002\",\"nickname\":\"商家账号\",\"password\":\"Merchant#2026\","
                + "\"name\":\"奶油星球\",\"phone\":\"13900000002\",\"address\":\"北京市海淀区示例路 2 号\","
                + "\"description\":\"主营生日蛋糕\"}")
public record MerchantCreateRequest(
        @Schema(description = "商家账号手机号：11 位，1 开头且第二位 3-9，全平台唯一", example = "13900000002",
                requiredMode = Schema.RequiredMode.REQUIRED) String accountPhone,
        @Schema(description = "商家账号昵称：去除首尾空白后 1-30 个字符", example = "商家账号",
                requiredMode = Schema.RequiredMode.REQUIRED) String nickname,
        @Schema(description = "商家账号初始密码：6-20 个字符，不能包含空白或不可见字符", example = "Merchant#2026",
                requiredMode = Schema.RequiredMode.REQUIRED) String password,
        @Schema(description = "店铺名称：去除首尾空白后 1-60 个字符", example = "奶油星球",
                requiredMode = Schema.RequiredMode.REQUIRED) String name,
        @Schema(description = "店铺联系电话：11 位手机号", example = "13900000002",
                requiredMode = Schema.RequiredMode.REQUIRED) String phone,
        @Schema(description = "店铺地址：去除首尾空白后 1-120 个字符", example = "北京市海淀区示例路 2 号",
                requiredMode = Schema.RequiredMode.REQUIRED) String address,
        @Schema(description = "店铺简介：最长 500 个字符；可省略", example = "主营生日蛋糕") String description) {
}
