package com.cake.platform.controller.admin;

import com.cake.platform.common.ApiResponse;
import com.cake.platform.docs.schemas.MerchantCreateRequest;
import com.cake.platform.docs.schemas.MerchantEditRequest;
import com.cake.platform.docs.schemas.StatusUpdateRequest;
import com.cake.platform.dto.AdminRequests;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.admin.AdminService;
import com.cake.platform.vo.*;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.Parameters;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {
    private final AdminService service;
    public AdminController(AdminService service) { this.service = service; }

    @Tag(name = "7. 平台商家管理")
    @Operation(operationId = "API-35", summary = "平台分页查询商家",
            description = "鉴权：需要 bearerAuth，仅 ADMIN。支持 page、size、keyword、status 组合筛选；page 默认 1，"
                    + "size 默认 10 且最大 100，status 可省略（0 停用，1 启用）。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40302 无权执行、50001 系统错误。")
    @Parameters({
            @Parameter(name = "page", in = ParameterIn.QUERY, description = "页码：正整数，默认 1", example = "1",
                    schema = @Schema(type = "integer", format = "int64", minimum = "1")),
            @Parameter(name = "size", in = ParameterIn.QUERY, description = "每页条数：1-100 的整数，默认 10",
                    example = "10", schema = @Schema(type = "integer", minimum = "1", maximum = "100")),
            @Parameter(name = "keyword", in = ParameterIn.QUERY, description = "商家名称关键字：最长 60 个字符，可省略",
                    example = "奶油", schema = @Schema(type = "string", maxLength = 60)),
            @Parameter(name = "status", in = ParameterIn.QUERY, description = "状态：0 停用，1 启用，可省略", example = "1",
                    schema = @Schema(type = "integer", allowableValues = {"0", "1"}))
    })
    @GetMapping("/merchants")
    public ApiResponse<PageView<MerchantView>> merchants(@RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        AdminRequests.noBody(body);
        return ApiResponse.success(service.merchants(AdminRequests.list(request.getParameterMap())));
    }

    @Tag(name = "7. 平台商家管理")
    @Operation(operationId = "API-36", summary = "平台创建商家账号与店铺",
            description = "鉴权：需要 bearerAuth，仅 ADMIN。在同一事务创建 MERCHANT 账号和绑定店铺，账号手机号全平台唯一；"
                    + "请求体只接受 accountPhone、nickname、password、name、phone、address、description，成功返回 HTTP 201。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40302 无权执行、40901 手机号已注册、50001 系统错误。")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "201",
            description = "创建成功（HTTP 201），data 为商家与店铺对象")
    @PostMapping("/merchants")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<MerchantView> create(@AuthenticationPrincipal AuthPrincipal principal,
                                          @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                  description = "平台创建商家请求体", required = true,
                                                  content = @Content(schema = @Schema(implementation = MerchantCreateRequest.class)))
                                          @RequestBody JsonNode body,
                                          HttpServletRequest request) {
        AdminRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.create(principal, AdminRequests.creation(body)));
    }

    @Tag(name = "7. 平台商家管理")
    @Operation(operationId = "API-37", summary = "平台编辑商家店铺资料",
            description = "鉴权：需要 bearerAuth，仅 ADMIN。编辑店铺名称、电话、地址与简介，绑定账号不变；"
                    + "请求体只接受 name、phone、address、description。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40302 无权执行、40404 商家不存在或不可用、50001 系统错误。")
    @PutMapping("/merchants/{id}")
    public ApiResponse<MerchantView> edit(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable String id,
                                        @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                description = "平台编辑商家资料请求体", required = true,
                                                content = @Content(schema = @Schema(implementation = MerchantEditRequest.class)))
                                        @RequestBody JsonNode body, HttpServletRequest request) {
        AdminRequests.noQuery(request.getParameterMap());
        var input = AdminRequests.edit(body);
        return ApiResponse.success(service.edit(principal, AdminRequests.id(id), input));
    }

    @Tag(name = "7. 平台商家管理")
    @Operation(operationId = "API-38", summary = "平台启停商家店铺",
            description = "鉴权：需要 bearerAuth，仅 ADMIN。请求体只接受 status（0 停用，1 启用）；启停店铺不修改绑定商家账号状态。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40302 无权执行、40404 商家不存在或不可用、50001 系统错误。")
    @PatchMapping("/merchants/{id}/status")
    public ApiResponse<MerchantView> merchantStatus(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable String id,
                                                   @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                           description = "商家启停请求体", required = true,
                                                           content = @Content(schema = @Schema(implementation = StatusUpdateRequest.class)))
                                                   @RequestBody JsonNode body, HttpServletRequest request) {
        AdminRequests.noQuery(request.getParameterMap());
        int status = AdminRequests.status(body);
        return ApiResponse.success(service.merchantStatus(principal, AdminRequests.id(id), status));
    }

    @Tag(name = "8. 平台用户管理")
    @Operation(operationId = "API-39", summary = "平台分页查询顾客",
            description = "鉴权：需要 bearerAuth，仅 ADMIN。分页查询 CUSTOMER 账号，支持 page、size、keyword、status 组合筛选，"
                    + "status 可省略（0 禁用，1 启用）。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40302 无权执行、50001 系统错误。")
    @Parameters({
            @Parameter(name = "page", in = ParameterIn.QUERY, description = "页码：正整数，默认 1", example = "1",
                    schema = @Schema(type = "integer", format = "int64", minimum = "1")),
            @Parameter(name = "size", in = ParameterIn.QUERY, description = "每页条数：1-100 的整数，默认 10",
                    example = "10", schema = @Schema(type = "integer", minimum = "1", maximum = "100")),
            @Parameter(name = "keyword", in = ParameterIn.QUERY, description = "昵称或手机号关键字：最长 60 个字符，可省略",
                    example = "测试", schema = @Schema(type = "string", maxLength = 60)),
            @Parameter(name = "status", in = ParameterIn.QUERY, description = "状态：0 禁用，1 启用，可省略", example = "1",
                    schema = @Schema(type = "integer", allowableValues = {"0", "1"}))
    })
    @GetMapping("/users")
    public ApiResponse<PageView<UserView>> customers(@RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        AdminRequests.noBody(body);
        return ApiResponse.success(service.customers(AdminRequests.list(request.getParameterMap())));
    }

    @Tag(name = "8. 平台用户管理")
    @Operation(operationId = "API-40", summary = "平台启停顾客账号",
            description = "鉴权：需要 bearerAuth，仅 ADMIN。请求体只接受 status（0 禁用，1 启用）；状态变化时递增该账号 "
                    + "token_version，使旧 JWT 立即失效。业务错误码：40001 参数错误、40102 登录已失效、40302 无权执行、"
                    + "40405 用户不存在或不可管理、50001 系统错误。")
    @PatchMapping("/users/{id}/status")
    public ApiResponse<UserView> customerStatus(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable String id,
                                               @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                       description = "顾客账号启停请求体", required = true,
                                                       content = @Content(schema = @Schema(implementation = StatusUpdateRequest.class)))
                                               @RequestBody JsonNode body, HttpServletRequest request) {
        AdminRequests.noQuery(request.getParameterMap());
        int status = AdminRequests.status(body);
        return ApiResponse.success(service.customerStatus(principal, AdminRequests.id(id), status));
    }
}
