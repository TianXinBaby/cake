package com.cake.platform.controller.stats;

import com.cake.platform.common.ApiResponse;
import com.cake.platform.dto.OrderRequests;
import com.cake.platform.dto.StatisticsRequests;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.stats.StatisticsService;
import com.cake.platform.vo.HotProductsView;
import com.cake.platform.vo.SalesView;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** API-44/45: platform-wide or one existing merchant, including disabled stores. */
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/admin/stats")
@PreAuthorize("hasRole('ADMIN')")
public class AdminStatisticsController {
    private final StatisticsService service;
    public AdminStatisticsController(StatisticsService service) { this.service = service; }

    @GetMapping("/sales")
    public ApiResponse<SalesView> sales(@AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        return ApiResponse.success(service.adminSales(principal,
                StatisticsRequests.adminSales(request.getParameterMap())));
    }

    @GetMapping("/hot-products")
    public ApiResponse<HotProductsView> hotProducts(@AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        return ApiResponse.success(service.adminHotProducts(principal,
                StatisticsRequests.adminHotProducts(request.getParameterMap())));
    }
}
