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
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/admin/orders")
@PreAuthorize("hasRole('ADMIN')")
public class AdminOrderController {
    private final AdminOrderService service;

    public AdminOrderController(AdminOrderService service) { this.service = service; }

    @GetMapping
    public ApiResponse<PageView<MerchantOrderSummaryView>> list(@AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        return ApiResponse.success(service.list(principal, AdminOrderRequests.list(request.getParameterMap())));
    }

    @GetMapping("/{id}")
    public ApiResponse<MerchantOrderDetailView> detail(@AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable String id, @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.detail(principal, OrderRequests.id(id)));
    }
}
