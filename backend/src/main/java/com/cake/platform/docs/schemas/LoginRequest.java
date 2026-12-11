package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-01 documentation-only request body; mirrors the AuthRequests.login allowlist. */
@Schema(name = "LoginRequest", description = "登录请求体：三角色统一登录，账号为 11 位手机号",
        example = "{\"username\":\"13800000000\",\"password\":\"Admin#Cake2026\"}")
public record LoginRequest(
        @Schema(description = "登录账号：11 位手机号（1 开头，第二位 3-9）", example = "13800000000",
                requiredMode = Schema.RequiredMode.REQUIRED) String username,
        @Schema(description = "密码：不能为空，长度不超过 100", example = "Admin#Cake2026",
                requiredMode = Schema.RequiredMode.REQUIRED) String password) {
}
