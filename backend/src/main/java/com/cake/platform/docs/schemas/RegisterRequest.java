package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-10 documentation-only request body; mirrors the AuthRequests.registration allowlist. */
@Schema(name = "RegisterRequest", description = "公开注册请求体：角色固定为 CUSTOMER，不接受 role/status/merchantId 等受保护字段",
        example = "{\"phone\":\"13800000001\",\"nickname\":\"测试顾客\",\"password\":\"Customer#2026\"}")
public record RegisterRequest(
        @Schema(description = "手机号：11 位，1 开头且第二位 3-9", example = "13800000001",
                requiredMode = Schema.RequiredMode.REQUIRED) String phone,
        @Schema(description = "昵称：去除首尾空白后 1-30 个字符，不能包含控制字符", example = "测试顾客",
                requiredMode = Schema.RequiredMode.REQUIRED) String nickname,
        @Schema(description = "密码：6-20 个字符，不能包含空白字符或不可见字符", example = "Customer#2026",
                requiredMode = Schema.RequiredMode.REQUIRED) String password) {
}
