package com.cake.platform.controller.order;

import com.cake.platform.common.ApiResponse;
import com.cake.platform.docs.schemas.CancelOrderRequest;
import com.cake.platform.docs.schemas.OrderCreateRequest;
import com.cake.platform.docs.schemas.PaymentRequest;
import com.cake.platform.dto.OrderRequests;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.order.OrderService;
import com.cake.platform.vo.OrderDetailView;
import com.cake.platform.vo.OrderSummaryView;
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
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** API-06, 23~26: customer-owned order creation, reads, simulated payment and cancellation. */
@Tag(name = "3. 顾客订单及模拟支付")
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/orders")
@PreAuthorize("hasRole('CUSTOMER')")
public class CustomerOrderController {
    private final OrderService service;

    public CustomerOrderController(OrderService service) { this.service = service; }

    @Operation(operationId = "API-06", summary = "顾客本人下单（幂等重放）",
            description = "鉴权：需要 bearerAuth，仅 CUSTOMER 本人下单。请求体只接受 requestId、merchantId、items、"
                    + "orderType、receiver、phone、address、remark；价格、金额、状态与事件时间由服务端计算。items 为 1-20 项"
                    + "且同一订单只能购买同一商家；orderType=2 自提时不能填写 address。首次下单返回 HTTP 201，"
                    + "同 requestId 且内容一致重放原订单返回 HTTP 200 与 data.replayed=true。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40401 商品不存在或已下架、40404 商家不存在或不可用、40902 商品已下架、"
                    + "40903 库存不足（data 含 productId/productName/stock/requested）、40907 请求号已使用且内容不一致、"
                    + "40911 商品信息已变化、40912 请求处理中、40913 请先启用商品分类、40915 商家暂不可下单、50001 系统错误。")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "201",
            description = "首次下单成功，data.replayed=false；同请求号同内容重放返回 HTTP 200 与 data.replayed=true")
    @PostMapping
    public ResponseEntity<ApiResponse<OrderDetailView>> create(
            @AuthenticationPrincipal AuthPrincipal principal,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "顾客下单请求体",
                    required = true, content = @Content(schema = @Schema(implementation = OrderCreateRequest.class)))
            @RequestBody JsonNode body,
            HttpServletRequest request) {
        OrderRequests.noQuery(request.getParameterMap());
        OrderService.CreateResult created = service.create(principal, OrderRequests.create(body));
        return ResponseEntity.status(created.replayed() ? HttpStatus.OK : HttpStatus.CREATED)
                .body(ApiResponse.success(created.order()));
    }

    @Operation(operationId = "API-23", summary = "顾客分页查询本人订单",
            description = "鉴权：需要 bearerAuth，仅 CUSTOMER 本人订单。支持 page、size、orderNo、status、orderType、"
                    + "startTime、endTime 组合筛选，全部条件 AND；startTime 与 endTime 必须成对提供，结束时间须晚于开始时间"
                    + "且跨度不超过 366 天。业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、50001 系统错误。")
    @Parameters({
            @Parameter(name = "page", in = ParameterIn.QUERY, description = "页码：正整数，默认 1", example = "1",
                    schema = @Schema(type = "integer", format = "int64", minimum = "1")),
            @Parameter(name = "size", in = ParameterIn.QUERY, description = "每页条数：1-100 的整数，默认 10",
                    example = "10", schema = @Schema(type = "integer", minimum = "1", maximum = "100")),
            @Parameter(name = "orderNo", in = ParameterIn.QUERY, description = "订单号：最长 32 个字符，可省略",
                    example = "a1b2c3", schema = @Schema(type = "string", maxLength = 32)),
            @Parameter(name = "status", in = ParameterIn.QUERY,
                    description = "订单状态：0 待付款、7 待接单、1 待制作、5 制作中、2 配送中、6 待自提、3 已完成、4 已取消",
                    example = "0", schema = @Schema(type = "integer",
                            allowableValues = {"0", "1", "2", "3", "4", "5", "6", "7"})),
            @Parameter(name = "orderType", in = ParameterIn.QUERY, description = "履约方式：1 配送，2 自提", example = "1",
                    schema = @Schema(type = "integer", allowableValues = {"1", "2"})),
            @Parameter(name = "startTime", in = ParameterIn.QUERY,
                    description = "开始时间：带时区的 ISO 8601，须与 endTime 成对提供", example = "2026-12-01T00:00:00+08:00",
                    schema = @Schema(type = "string", format = "date-time")),
            @Parameter(name = "endTime", in = ParameterIn.QUERY,
                    description = "结束时间：带时区的 ISO 8601，须晚于 startTime 且跨度不超过 366 天",
                    example = "2026-12-31T23:59:59+08:00", schema = @Schema(type = "string", format = "date-time"))
    })
    @GetMapping
    public ApiResponse<PageView<OrderSummaryView>> list(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        return ApiResponse.success(service.list(principal, OrderRequests.list(request.getParameterMap())));
    }

    @Operation(operationId = "API-24", summary = "顾客查看本人订单详情",
            description = "鉴权：需要 bearerAuth，仅 CUSTOMER 本人订单。返回全部下单快照、明细项、生命周期时间与 allowedActions。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40402 订单不存在或无权访问、50001 系统错误。")
    @GetMapping("/{id}")
    public ApiResponse<OrderDetailView> detail(@AuthenticationPrincipal AuthPrincipal principal,
                                               @PathVariable String id,
                                               @RequestBody(required = false) JsonNode body,
                                               HttpServletRequest request) {
        OrderRequests.noBody(body);
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.detail(principal, OrderRequests.id(id)));
    }

    @Operation(operationId = "API-25", summary = "顾客模拟支付本人待付款订单",
            description = "鉴权：需要 bearerAuth，仅 CUSTOMER 本人订单。请求体只接受 result（success 或 fail）；"
                    + "success 时订单 0 待付款→7 待接单，fail 返回 40914 且订单仍待付款；是否超时以数据库时钟判定。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40402 订单不存在或无权访问、"
                    + "40904 订单已支付、40905 订单已取消、40906 当前状态不允许此操作、40908 订单已超时取消、"
                    + "40914 模拟支付失败、40915 商家暂不可下单、50001 系统错误。")
    @PostMapping("/{id}/payment")
    public ApiResponse<OrderDetailView> payment(@AuthenticationPrincipal AuthPrincipal principal,
                                                @PathVariable String id,
                                                @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                        description = "顾客模拟支付请求体", required = true,
                                                        content = @Content(schema = @Schema(implementation = PaymentRequest.class)))
                                                @RequestBody JsonNode body,
                                                HttpServletRequest request) {
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.pay(principal, OrderRequests.id(id),
                OrderRequests.paymentResult(body)));
    }

    @Operation(operationId = "API-26", summary = "顾客取消本人待付款订单",
            description = "鉴权：需要 bearerAuth，仅 CUSTOMER 本人订单。请求体只接受 reason（必填，最长 200 个字符）；"
                    + "仅待付款订单可取消，取消与库存全量回补在同一事务完成。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40402 订单不存在或无权访问、"
                    + "40905 订单已取消、40906 当前状态不允许此操作、50001 系统错误。")
    @PostMapping("/{id}/cancel")
    public ApiResponse<OrderDetailView> cancel(@AuthenticationPrincipal AuthPrincipal principal,
                                               @PathVariable String id,
                                               @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                       description = "顾客取消订单请求体", required = true,
                                                       content = @Content(schema = @Schema(implementation = CancelOrderRequest.class)))
                                               @RequestBody JsonNode body,
                                               HttpServletRequest request) {
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.cancel(principal, OrderRequests.id(id),
                OrderRequests.cancelReason(body)));
    }
}
