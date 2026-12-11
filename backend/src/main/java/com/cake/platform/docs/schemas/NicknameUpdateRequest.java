package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-13 documentation-only request body; mirrors the AuthRequests.nickname allowlist. */
@Schema(name = "NicknameUpdateRequest", description = "修改本人昵称请求体",
        example = "{\"nickname\":\"新的昵称\"}")
public record NicknameUpdateRequest(
        @Schema(description = "昵称：去除首尾空白后 1-30 个字符，不能包含控制字符", example = "新的昵称",
                requiredMode = Schema.RequiredMode.REQUIRED) String nickname) {
}
