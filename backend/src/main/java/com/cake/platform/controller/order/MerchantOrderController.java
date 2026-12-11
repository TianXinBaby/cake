package com.cake.platform.controller.order;

import com.cake.platform.common.ApiResponse;
import com.cake.platform.dto.MerchantOrderRequests;
import com.cake.platform.dto.OrderRequests;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.order.MerchantOrderService;
import com.cake.platform.vo.MerchantOrderDetailView;
import com.cake.platform.vo.MerchantOrderSummaryView;
import com.cake.platform.vo.PageView;
import com.fasterxml.jackson.databind.JsonNode;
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
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/merchant/orders")
@PreAuthorize("hasRole('MERCHANT')")
public class MerchantOrderController {
    private final MerchantOrderService service;

    public MerchantOrderController(MerchantOrderService service) { this.service = service; }

    @GetMapping
    public ApiResponse<PageView<MerchantOrderSummaryView>> list(@AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        return ApiResponse.success(service.list(principal, MerchantOrderRequests.list(request.getParameterMap())));
    }

    @GetMapping("/{id}")
    public ApiResponse<MerchantOrderDetailView> detail(@AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable String id, @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.detail(principal, OrderRequests.id(id)));
    }

    @PostMapping("/{id}/accept")
    public ApiResponse<MerchantOrderDetailView> accept(@AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable String id, @RequestBody JsonNode body, HttpServletRequest request) {
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.accept(principal, OrderRequests.id(id), MerchantOrderRequests.accept(body)));
    }

    @PostMapping("/{id}/cancel")
    public ApiResponse<MerchantOrderDetailView> cancel(@AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable String id, @RequestBody JsonNode body, HttpServletRequest request) {
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.cancel(principal, OrderRequests.id(id), OrderRequests.cancelReason(body)));
    }

    @PatchMapping("/{id}/status")
    public ApiResponse<MerchantOrderDetailView> advance(@AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable String id, @RequestBody JsonNode body, HttpServletRequest request) {
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.advance(principal, OrderRequests.id(id), MerchantOrderRequests.transition(body)));
    }
}
