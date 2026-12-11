package com.cake.platform.controller.stats;

import com.cake.platform.common.ApiResponse;
import com.cake.platform.dto.OrderRequests;
import com.cake.platform.dto.StatisticsRequests;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.stats.StatisticsService;
import com.cake.platform.vo.HotProductsView;
import com.cake.platform.vo.SalesView;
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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** API-44/45: platform-wide or one existing merchant, including disabled stores. */
@Tag(name = "10. 平台销售统计")
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/admin/stats")
@PreAuthorize("hasRole('ADMIN')")
public class AdminStatisticsController {
    private final StatisticsService service;
    public AdminStatisticsController(StatisticsService service) { this.service = service; }

    @Operation(operationId = "API-44", summary = "平台销售统计（全平台或指定商家）",
            description = "鉴权：需要 bearerAuth，仅 ADMIN。granularity 必填（day/month）；startDate、endDate 必填且为 "
                    + "YYYY-MM-DD，结束日期须晚于开始日期，跨度不超过 366 天；按月统计时起止日期须为每月 1 日且跨度不超过 12 个月。"
                    + "merchantId 可省略，省略时统计全平台；指定商家时包含停用店历史数据。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40302 无权执行、40404 商家不存在或不可用、50001 系统错误。")
    @Parameters({
            @Parameter(name = "granularity", in = ParameterIn.QUERY, required = true,
                    description = "统计粒度：day 或 month；按月时起止日期须为每月 1 日", example = "day",
                    schema = @Schema(type = "string", allowableValues = {"day", "month"})),
            @Parameter(name = "startDate", in = ParameterIn.QUERY, required = true,
                    description = "开始日期：YYYY-MM-DD", example = "2026-12-01",
                    schema = @Schema(type = "string", format = "date")),
            @Parameter(name = "endDate", in = ParameterIn.QUERY, required = true,
                    description = "结束日期：YYYY-MM-DD，须晚于开始日期且跨度不超过 366 天", example = "2026-12-31",
                    schema = @Schema(type = "string", format = "date")),
            @Parameter(name = "merchantId", in = ParameterIn.QUERY,
                    description = "商家 ID：十进制字符串，可省略；省略时统计全平台", example = "1",
                    schema = @Schema(type = "string", pattern = "[1-9][0-9]{0,19}"))
    })
    @GetMapping("/sales")
    public ApiResponse<SalesView> sales(@AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        return ApiResponse.success(service.adminSales(principal,
                StatisticsRequests.adminSales(request.getParameterMap())));
    }

    @Operation(operationId = "API-45", summary = "平台热销商品前十（全平台或指定商家）",
            description = "鉴权：需要 bearerAuth，仅 ADMIN。startDate、endDate 必填且为 YYYY-MM-DD，结束日期须晚于开始日期，"
                    + "跨度不超过 366 天；merchantId 可省略，省略时统计全平台，指定商家时包含停用店历史数据；"
                    + "统计已完成订单明细，最多返回 10 项，无数据时 items 为空数组。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40302 无权执行、40404 商家不存在或不可用、50001 系统错误。")
    @Parameters({
            @Parameter(name = "startDate", in = ParameterIn.QUERY, required = true,
                    description = "开始日期：YYYY-MM-DD", example = "2026-12-01",
                    schema = @Schema(type = "string", format = "date")),
            @Parameter(name = "endDate", in = ParameterIn.QUERY, required = true,
                    description = "结束日期：YYYY-MM-DD，须晚于开始日期且跨度不超过 366 天", example = "2026-12-31",
                    schema = @Schema(type = "string", format = "date")),
            @Parameter(name = "merchantId", in = ParameterIn.QUERY,
                    description = "商家 ID：十进制字符串，可省略；省略时统计全平台", example = "1",
                    schema = @Schema(type = "string", pattern = "[1-9][0-9]{0,19}"))
    })
    @GetMapping("/hot-products")
    public ApiResponse<HotProductsView> hotProducts(@AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        return ApiResponse.success(service.adminHotProducts(principal,
                StatisticsRequests.adminHotProducts(request.getParameterMap())));
    }
}
