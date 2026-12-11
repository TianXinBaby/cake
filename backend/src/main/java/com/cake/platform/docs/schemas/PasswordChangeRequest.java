package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-14 documentation-only request body; mirrors the AuthRequests.passwordChange allowlist. */
@Schema(name = "PasswordChangeRequest", description = "修改本人密码请求体：成功后该账号全部旧 JWT 失效",
        example = "{\"oldPassword\":\"Customer#2026\",\"newPassword\":\"Customer#2027\"}")
public record PasswordChangeRequest(
        @Schema(description = "原密码：不能为空，长度不超过 100", example = "Customer#2026",
                requiredMode = Schema.RequiredMode.REQUIRED) String oldPassword,
        @Schema(description = "新密码：6-20 个字符，不能包含空白或不可见字符，且不能与原密码相同",
                example = "Customer#2027", requiredMode = Schema.RequiredMode.REQUIRED) String newPassword) {
}
