package com.cake.platform.controller.user;

import java.util.Set;
import com.cake.platform.common.ApiResponse;
import com.cake.platform.controller.auth.AuthController;
import com.cake.platform.docs.schemas.NicknameUpdateRequest;
import com.cake.platform.docs.schemas.PasswordChangeRequest;
import com.cake.platform.dto.AuthRequests;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.auth.AuthenticationService;
import com.cake.platform.vo.UserView;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@Tag(name = "1. 用户认证与个人资料")
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/users/me")
public class UserController {
    private final AuthenticationService service;
    public UserController(AuthenticationService service) { this.service = service; }

    @Operation(operationId = "API-12", summary = "查询本人公开资料",
            description = "鉴权：需要 bearerAuth，CUSTOMER/MERCHANT/ADMIN 均可查询本人资料。"
                    + "业务错误码：40102 登录已失效、40301 账号已禁用、50001 系统错误。")
    @GetMapping
    public ApiResponse<UserView> me(@AuthenticationPrincipal AuthPrincipal principal,
                                   @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        AuthController.noParameters(request);
        if (body != null) { AuthRequests.fields(body, Set.of()); AuthRequests.invalid(); }
        return ApiResponse.success(service.me(principal));
    }

    @Operation(operationId = "API-13", summary = "修改本人昵称",
            description = "鉴权：需要 bearerAuth，三角色均可修改本人昵称。请求体只接受 nickname，"
                    + "受保护字段出现时返回 40302。业务错误码：40001 参数错误（昵称长度 1-30 个字符）、"
                    + "40102 登录已失效、40301 账号已禁用、40302 无权执行、50001 系统错误。")
    @PatchMapping
    public ApiResponse<UserView> nickname(@AuthenticationPrincipal AuthPrincipal principal,
                                         @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                 description = "修改本人昵称请求体", required = true,
                                                 content = @Content(schema = @Schema(implementation = NicknameUpdateRequest.class)))
                                         @RequestBody JsonNode body, HttpServletRequest request) {
        AuthController.noParameters(request);
        return ApiResponse.success(service.nickname(principal, AuthRequests.nickname(body)));
    }

    @Operation(operationId = "API-14", summary = "修改本人密码并注销旧令牌",
            description = "鉴权：需要 bearerAuth。校验原密码后修改密码并递增 token_version，使该账号全部旧 JWT 失效。"
                    + "业务错误码：40001 参数错误（新密码长度 6-20 个字符、不能与原密码相同）、"
                    + "40101 原密码错误、40102 登录已失效、40301 账号已禁用、50001 系统错误。")
    @PatchMapping("/password")
    public ApiResponse<Void> password(@AuthenticationPrincipal AuthPrincipal principal,
                                     @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                             description = "修改本人密码请求体", required = true,
                                             content = @Content(schema = @Schema(implementation = PasswordChangeRequest.class)))
                                     @RequestBody JsonNode body, HttpServletRequest request) {
        AuthController.noParameters(request);
        var input = AuthRequests.passwordChange(body);
        service.password(principal, input.oldPassword(), input.newPassword());
        return ApiResponse.success(null);
    }
}
