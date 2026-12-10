package com.cake.platform.service.order;

import java.math.BigInteger;
import java.util.List;
import com.cake.platform.dto.AdminOrderRequests;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.exception.OrderErrorCode;
import com.cake.platform.mapper.OrderMapper;
import com.cake.platform.security.AuthErrorCode;
import com.cake.platform.security.AuthFailure;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.vo.MerchantOrderDetailView;
import com.cake.platform.vo.MerchantOrderSummaryView;
import com.cake.platform.vo.OrderItemView;
import com.cake.platform.vo.PageView;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/** Platform order reads reuse the safe owner-aware order views and expose no operating actions. */
@Service
@Profile({"dev", "prod", "mysql-test"})
public class AdminOrderService {
    private final OrderMapper mapper;
    private final TransactionTemplate reads;

    public AdminOrderService(OrderMapper mapper, PlatformTransactionManager manager) {
        this.mapper = mapper;
        this.reads = new TransactionTemplate(manager);
        this.reads.setReadOnly(true);
        this.reads.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
    }

    public PageView<MerchantOrderSummaryView> list(AuthPrincipal principal, AdminOrderRequests.Query query) {
        requireAdmin(principal);
        return reads.execute(transaction -> {
            var filters = query.filters();
            Long offset = filters.offset();
            List<MerchantOrderSummaryView> records = offset == null ? List.of()
                    : mapper.adminOrders(query.merchantId(), query.userId(), filters, offset).stream()
                            .map(row -> MerchantOrderSummaryView.from(row, List.of())).toList();
            return new PageView<>(records,
                    mapper.adminOrderCount(query.merchantId(), query.userId(), filters), filters.page(), filters.size());
        });
    }

    public MerchantOrderDetailView detail(AuthPrincipal principal, BigInteger id) {
        requireAdmin(principal);
        return reads.execute(transaction -> {
            var row = mapper.adminOrder(id);
            if (row == null) { throw new BusinessException(OrderErrorCode.ORDER_NOT_FOUND); }
            var items = mapper.orderItems(id).stream().map(OrderItemView::from).toList();
            return MerchantOrderDetailView.from(row, items, List.of());
        });
    }

    private static void requireAdmin(AuthPrincipal principal) {
        // JwtAuthenticationFilter has already reloaded role, status and tokenVersion for this request.
        if (principal == null) { throw new AuthFailure(AuthErrorCode.UNAUTHENTICATED); }
        if (!"ADMIN".equals(principal.role())) { throw new AuthFailure(AuthErrorCode.FORBIDDEN); }
    }
}
