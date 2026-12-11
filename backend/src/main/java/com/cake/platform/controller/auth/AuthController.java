package com.cake.platform.controller.auth;

import java.util.Set;
import com.cake.platform.common.ApiResponse;
import com.cake.platform.docs.schemas.LoginRequest;
import com.cake.platform.docs.schemas.RegisterRequest;
import com.cake.platform.dto.AuthRequests;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.auth.AuthenticationService;
import com.cake.platform.vo.UserView;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@Tag(name = "1. 用户认证与个人资料")
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthenticationService service;
    public AuthController(AuthenticationService service) { this.service = service; }

    @Operation(operationId = "API-10", summary = "公开注册顾客账号",
            description = "鉴权：公开接口，无需 JWT。注册角色固定为 CUSTOMER，请求体只接受 phone、nickname、password；"
                    + "出现 role、status、merchantId 等受保护字段返回 40302。成功返回 HTTP 201 与用户公开资料。"
                    + "业务错误码：40001 参数错误、40901 手机号已注册、40302 提交受保护字段、50001 系统错误。")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "201",
            description = "注册成功（HTTP 201），data 为顾客公开资料")
    @SecurityRequirements
    @PostMapping("/register")
    public ResponseEntity<ApiResponse<UserView>> register(
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "公开注册请求体：固定注册为 CUSTOMER",
                    required = true, content = @Content(schema = @Schema(implementation = RegisterRequest.class)))
            @RequestBody JsonNode body, HttpServletRequest request) {
        noParameters(request);
        var input = AuthRequests.registration(body);
        var user = service.register(input.phone(), input.nickname(), input.password());
        return ResponseEntity.status(201).body(ApiResponse.success(user));
    }

    @Operation(operationId = "API-01", summary = "三角色统一登录",
            description = "鉴权：公开接口，无需 JWT。username 为 11 位手机号；成功返回 data.token（JWT，访问有效期 2 小时）、"
                    + "tokenType=Bearer、expiresAt 与 user 公开资料。业务错误码：40001 参数错误、40101 账号或密码错误、"
                    + "40301 账号已禁用、42301 连续失败第 5 次临时锁定 10 分钟、40302 提交受保护字段、50001 系统错误。")
    @SecurityRequirements
    @PostMapping("/login")
    public ApiResponse<AuthenticationService.LoginView> login(
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "登录请求体：username 为 11 位手机号",
                    required = true, content = @Content(schema = @Schema(implementation = LoginRequest.class)))
            @RequestBody JsonNode body, HttpServletRequest request) {
        noParameters(request);
        var input = AuthRequests.login(body);
        return ApiResponse.success(service.login(input.username(), input.password()));
    }

    @Operation(operationId = "API-11", summary = "退出登录并注销旧令牌",
            description = "鉴权：需要 bearerAuth（CUSTOMER/MERCHANT/ADMIN）。成功后该账号 token_version 递增，"
                    + "全部旧 JWT 立即失效，data 为 null。业务错误码：40102 登录已失效、40301 账号已禁用、"
                    + "40302 无权执行、50001 系统错误。")
    @PostMapping("/logout")
    public ApiResponse<Void> logout(@AuthenticationPrincipal AuthPrincipal principal,
                                   @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        noParameters(request);
        if (body != null) { AuthRequests.fields(body, Set.of()); AuthRequests.invalid(); }
        service.logout(principal);
        return ApiResponse.success(null);
    }
    public static void noParameters(HttpServletRequest request) {
        var probe = com.fasterxml.jackson.databind.node.JsonNodeFactory.instance.objectNode();
        for (String key : request.getParameterMap().keySet()) {
            probe.putNull(key);
        }
        AuthRequests.fields(probe, Set.of());
    }
}
