package com.cake.platform.controller.order;

import com.cake.platform.common.ApiResponse;
import com.cake.platform.docs.schemas.CancelOrderRequest;
import com.cake.platform.docs.schemas.MerchantAcceptRequest;
import com.cake.platform.docs.schemas.MerchantTransitionRequest;
import com.cake.platform.dto.MerchantOrderRequests;
import com.cake.platform.dto.OrderRequests;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.order.MerchantOrderService;
import com.cake.platform.vo.MerchantOrderDetailView;
import com.cake.platform.vo.MerchantOrderSummaryView;
import com.cake.platform.vo.PageView;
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
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** API-07/27/41/28/08: current store's reads, acceptance, rejection and fulfilment. */
@Tag(name = "5. 商家订单履约")
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/merchant/orders")
@PreAuthorize("hasRole('MERCHANT')")
public class MerchantOrderController {
    private final MerchantOrderService service;

    public MerchantOrderController(MerchantOrderService service) { this.service = service; }

    @Operation(operationId = "API-07", summary = "商家分页查询本店订单",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT 本店订单。支持 page、size、orderNo、status、orderType、"
                    + "startTime、endTime 与可选 userId 组合筛选，全部条件 AND；startTime 与 endTime 必须成对提供，"
                    + "结束时间须晚于开始时间且跨度不超过 366 天。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、50001 系统错误。")
    @Parameters({
            @Parameter(name = "page", in = ParameterIn.QUERY, description = "页码：正整数，默认 1", example = "1",
                    schema = @Schema(type = "integer", format = "int64", minimum = "1")),
            @Parameter(name = "size", in = ParameterIn.QUERY, description = "每页条数：1-100 的整数，默认 10",
                    example = "10", schema = @Schema(type = "integer", minimum = "1", maximum = "100")),
            @Parameter(name = "orderNo", in = ParameterIn.QUERY, description = "订单号：最长 32 个字符，可省略",
                    example = "a1b2c3", schema = @Schema(type = "string", maxLength = 32)),
            @Parameter(name = "status", in = ParameterIn.QUERY,
                    description = "订单状态：0 待付款、7 待接单、1 待制作、5 制作中、2 配送中、6 待自提、3 已完成、4 已取消",
                    example = "7", schema = @Schema(type = "integer",
                            allowableValues = {"0", "1", "2", "3", "4", "5", "6", "7"})),
            @Parameter(name = "orderType", in = ParameterIn.QUERY, description = "履约方式：1 配送，2 自提", example = "1",
                    schema = @Schema(type = "integer", allowableValues = {"1", "2"})),
            @Parameter(name = "startTime", in = ParameterIn.QUERY,
                    description = "开始时间：带时区的 ISO 8601，须与 endTime 成对提供", example = "2026-12-01T00:00:00+08:00",
                    schema = @Schema(type = "string", format = "date-time")),
            @Parameter(name = "endTime", in = ParameterIn.QUERY,
                    description = "结束时间：带时区的 ISO 8601，须晚于 startTime 且跨度不超过 366 天",
                    example = "2026-12-31T23:59:59+08:00", schema = @Schema(type = "string", format = "date-time")),
            @Parameter(name = "userId", in = ParameterIn.QUERY, description = "顾客用户 ID：十进制字符串，可省略",
                    example = "1", schema = @Schema(type = "string", pattern = "[1-9][0-9]{0,19}"))
    })
    @GetMapping
    public ApiResponse<PageView<MerchantOrderSummaryView>> list(@AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        return ApiResponse.success(service.list(principal, MerchantOrderRequests.list(request.getParameterMap())));
    }

    @Operation(operationId = "API-27", summary = "商家查看本店订单详情",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT 本店订单。返回顾客 ID、全部下单快照、明细项、生命周期时间与 "
                    + "allowedActions。业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40402 订单不存在或无权访问、50001 系统错误。")
    @GetMapping("/{id}")
    public ApiResponse<MerchantOrderDetailView> detail(@AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable String id, @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.detail(principal, OrderRequests.id(id)));
    }

    @Operation(operationId = "API-41", summary = "商家接单",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT 本店订单。请求体只接受 expectedStatus，且必须为 7（待接单）；"
                    + "接单后订单 7 待接单→1 待制作。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40402 订单不存在或无权访问、40906 当前状态不允许此操作、50001 系统错误。")
    @PostMapping("/{id}/accept")
    public ApiResponse<MerchantOrderDetailView> accept(@AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable String id,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "商家接单请求体", required = true,
                    content = @Content(schema = @Schema(implementation = MerchantAcceptRequest.class)))
            @RequestBody JsonNode body, HttpServletRequest request) {
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.accept(principal, OrderRequests.id(id), MerchantOrderRequests.accept(body)));
    }

    @Operation(operationId = "API-28", summary = "商家取消本店订单",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT 本店订单。请求体只接受 reason（必填，最长 200 个字符）；"
                    + "可取消 0 待付款/7 待接单/1 待制作订单，取消与库存全量回补在同一事务完成。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40402 订单不存在或无权访问、40905 订单已取消、40906 当前状态不允许此操作、50001 系统错误。")
    @PostMapping("/{id}/cancel")
    public ApiResponse<MerchantOrderDetailView> cancel(@AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable String id,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "商家取消订单请求体", required = true,
                    content = @Content(schema = @Schema(implementation = CancelOrderRequest.class)))
            @RequestBody JsonNode body, HttpServletRequest request) {
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.cancel(principal, OrderRequests.id(id), OrderRequests.cancelReason(body)));
    }

    @Operation(operationId = "API-08", summary = "商家推进订单状态",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT 本店订单。请求体只接受 expectedStatus 与 status（均为 0-7 整数）；"
                    + "合法迁移：1 待制作→5 制作中，5 制作中→2 配送中（配送）或 6 待自提（自提），2/6→3 已完成。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40402 订单不存在或无权访问、40906 当前状态不允许此操作、50001 系统错误。")
    @PatchMapping("/{id}/status")
    public ApiResponse<MerchantOrderDetailView> advance(@AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable String id,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "商家推进订单状态请求体", required = true,
                    content = @Content(schema = @Schema(implementation = MerchantTransitionRequest.class)))
            @RequestBody JsonNode body, HttpServletRequest request) {
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.advance(principal, OrderRequests.id(id), MerchantOrderRequests.transition(body)));
    }
}
