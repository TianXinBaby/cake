package com.cake.platform.controller.order;

import com.cake.platform.common.ApiResponse;
import com.cake.platform.dto.AdminOrderRequests;
import com.cake.platform.dto.OrderRequests;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.order.AdminOrderService;
import com.cake.platform.vo.MerchantOrderDetailView;
import com.cake.platform.vo.MerchantOrderSummaryView;
import com.cake.platform.vo.PageView;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.Parameters;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** API-42/43: ADMIN platform order queries; deliberately only GET mappings. */
@Tag(name = "9. 平台订单查询")
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/admin/orders")
@PreAuthorize("hasRole('ADMIN')")
public class AdminOrderController {
    private final AdminOrderService service;

    public AdminOrderController(AdminOrderService service) { this.service = service; }

    @Operation(operationId = "API-42", summary = "平台分页查询全平台订单",
            description = "鉴权：需要 bearerAuth，仅 ADMIN，只读订单。支持 page、size、orderNo、status、orderType、"
                    + "startTime、endTime 与可选 merchantId、userId 组合筛选，全部条件 AND；返回的 allowedActions 恒为空。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40302 无权执行、50001 系统错误。")
    @Parameters({
            @Parameter(name = "page", in = ParameterIn.QUERY, description = "页码：正整数，默认 1", example = "1",
                    schema = @Schema(type = "integer", format = "int64", minimum = "1")),
            @Parameter(name = "size", in = ParameterIn.QUERY, description = "每页条数：1-100 的整数，默认 10",
                    example = "10", schema = @Schema(type = "integer", minimum = "1", maximum = "100")),
            @Parameter(name = "orderNo", in = ParameterIn.QUERY, description = "订单号：最长 32 个字符，可省略",
                    example = "a1b2c3", schema = @Schema(type = "string", maxLength = 32)),
            @Parameter(name = "status", in = ParameterIn.QUERY,
                    description = "订单状态：0 待付款、7 待接单、1 待制作、5 制作中、2 配送中、6 待自提、3 已完成、4 已取消",
                    example = "3", schema = @Schema(type = "integer",
                            allowableValues = {"0", "1", "2", "3", "4", "5", "6", "7"})),
            @Parameter(name = "orderType", in = ParameterIn.QUERY, description = "履约方式：1 配送，2 自提", example = "1",
                    schema = @Schema(type = "integer", allowableValues = {"1", "2"})),
            @Parameter(name = "startTime", in = ParameterIn.QUERY,
                    description = "开始时间：带时区的 ISO 8601，须与 endTime 成对提供", example = "2026-12-01T00:00:00+08:00",
                    schema = @Schema(type = "string", format = "date-time")),
            @Parameter(name = "endTime", in = ParameterIn.QUERY,
                    description = "结束时间：带时区的 ISO 8601，须晚于 startTime 且跨度不超过 366 天",
                    example = "2026-12-31T23:59:59+08:00", schema = @Schema(type = "string", format = "date-time")),
            @Parameter(name = "merchantId", in = ParameterIn.QUERY, description = "商家 ID：十进制字符串，可省略",
                    example = "1", schema = @Schema(type = "string", pattern = "[1-9][0-9]{0,19}")),
            @Parameter(name = "userId", in = ParameterIn.QUERY, description = "顾客用户 ID：十进制字符串，可省略",
                    example = "1", schema = @Schema(type = "string", pattern = "[1-9][0-9]{0,19}"))
    })
    @GetMapping
    public ApiResponse<PageView<MerchantOrderSummaryView>> list(@AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        return ApiResponse.success(service.list(principal, AdminOrderRequests.list(request.getParameterMap())));
    }

    @Operation(operationId = "API-43", summary = "平台查看订单详情（只读）",
            description = "鉴权：需要 bearerAuth，仅 ADMIN，只读订单。保留商家与商品历史快照及生命周期，allowedActions 恒为空。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40302 无权执行、40402 订单不存在或无权访问、50001 系统错误。")
    @GetMapping("/{id}")
    public ApiResponse<MerchantOrderDetailView> detail(@AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable String id, @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.detail(principal, OrderRequests.id(id)));
    }
}
