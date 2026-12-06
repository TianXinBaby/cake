package com.cake.platform.controller.order;

import com.cake.platform.common.ApiResponse;
import com.cake.platform.dto.OrderRequests;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.order.OrderService;
import com.cake.platform.vo.OrderDetailView;
import com.cake.platform.vo.OrderSummaryView;
import com.cake.platform.vo.PageView;
import com.fasterxml.jackson.databind.JsonNode;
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
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/orders")
@PreAuthorize("hasRole('CUSTOMER')")
public class CustomerOrderController {
    private final OrderService service;

    public CustomerOrderController(OrderService service) { this.service = service; }

    @PostMapping
    public ResponseEntity<ApiResponse<OrderDetailView>> create(
            @AuthenticationPrincipal AuthPrincipal principal, @RequestBody JsonNode body,
            HttpServletRequest request) {
        OrderRequests.noQuery(request.getParameterMap());
        OrderService.CreateResult created = service.create(principal, OrderRequests.create(body));
        return ResponseEntity.status(created.replayed() ? HttpStatus.OK : HttpStatus.CREATED)
                .body(ApiResponse.success(created.order()));
    }

    @GetMapping
    public ApiResponse<PageView<OrderSummaryView>> list(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        OrderRequests.noBody(body);
        return ApiResponse.success(service.list(principal, OrderRequests.list(request.getParameterMap())));
    }

    @GetMapping("/{id}")
    public ApiResponse<OrderDetailView> detail(@AuthenticationPrincipal AuthPrincipal principal,
                                               @PathVariable String id,
                                               @RequestBody(required = false) JsonNode body,
                                               HttpServletRequest request) {
        OrderRequests.noBody(body);
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.detail(principal, OrderRequests.id(id)));
    }

    @PostMapping("/{id}/payment")
    public ApiResponse<OrderDetailView> payment(@AuthenticationPrincipal AuthPrincipal principal,
                                                @PathVariable String id, @RequestBody JsonNode body,
                                                HttpServletRequest request) {
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.pay(principal, OrderRequests.id(id),
                OrderRequests.paymentResult(body)));
    }

    @PostMapping("/{id}/cancel")
    public ApiResponse<OrderDetailView> cancel(@AuthenticationPrincipal AuthPrincipal principal,
                                               @PathVariable String id, @RequestBody JsonNode body,
                                               HttpServletRequest request) {
        OrderRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.cancel(principal, OrderRequests.id(id),
                OrderRequests.cancelReason(body)));
    }
}
