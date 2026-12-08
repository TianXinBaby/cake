package com.cake.platform.service.order;

import java.math.BigInteger;
import java.util.List;
import com.cake.platform.dto.MerchantOrderRequests;
import com.cake.platform.entity.MerchantOrderLockRecord;
import com.cake.platform.entity.OrderRecord;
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
import org.springframework.transaction.support.TransactionTemplate;

/** Store-scoped acceptance, cancellation and fulfilment. Store status never blocks paid orders. */
@Service
@Profile({"dev", "prod", "mysql-test"})
public class MerchantOrderService {
    private final OrderMapper mapper;
    private final TransactionTemplate writes;
    private final TransactionTemplate reads;

    public MerchantOrderService(OrderMapper mapper, PlatformTransactionManager manager) {
        this.mapper = mapper;
        this.writes = new TransactionTemplate(manager);
        this.reads = new TransactionTemplate(manager);
        this.reads.setReadOnly(true);
    }

    public PageView<MerchantOrderSummaryView> list(AuthPrincipal principal, MerchantOrderRequests.Query query) {
        return reads.execute(transaction -> {
            BigInteger merchantId = boundMerchant(principal);
            var filters = query.filters();
            Long offset = filters.offset();
            List<MerchantOrderSummaryView> records = offset == null ? List.of()
                    : mapper.merchantOrders(merchantId, query.userId(), filters, offset).stream()
                            .map(row -> MerchantOrderSummaryView.from(row, actions(row.status(), row.orderType())))
                            .toList();
            return new PageView<>(records, mapper.merchantOrderCount(merchantId, query.userId(), filters),
                    filters.page(), filters.size());
        });
    }

    public MerchantOrderDetailView detail(AuthPrincipal principal, BigInteger id) {
        return reads.execute(transaction -> detail(boundMerchant(principal), id));
    }

    public MerchantOrderDetailView accept(AuthPrincipal principal, BigInteger id, int expectedStatus) {
        BigInteger merchantId = trustedMerchant(principal);
        return writes.execute(transaction -> {
            MerchantOrderLockRecord order = lock(id, merchantId);
            requireActiveMerchant(principal, merchantId);
            if (expectedStatus != 7 || order.status() != 7 || mapper.acceptForMerchant(id, merchantId) != 1) {
                throw new BusinessException(OrderErrorCode.STATUS_NOT_ALLOWED);
            }
            return detail(merchantId, id);
        });
    }

    public MerchantOrderDetailView cancel(AuthPrincipal principal, BigInteger id, String reason) {
        BigInteger merchantId = trustedMerchant(principal);
        return writes.execute(transaction -> {
            // Capture this request's observed state before waiting for the row lock. A competing
            // acceptance/start must not silently turn a cancellation of the old state into a new one.
            OrderRecord observed = mapper.merchantOrder(id, merchantId);
            if (observed == null) { throw new BusinessException(OrderErrorCode.ORDER_NOT_FOUND); }
            MerchantOrderLockRecord order = lock(id, merchantId);
            requireActiveMerchant(principal, merchantId);
            if (order.status() == 4) { throw new BusinessException(OrderErrorCode.ALREADY_CANCELLED); }
            if (order.status() != observed.status() || !List.of(0, 7, 1).contains(order.status())) {
                throw new BusinessException(OrderErrorCode.STATUS_NOT_ALLOWED);
            }
            if (mapper.cancelForMerchant(id, merchantId, observed.status(), reason) != 1) {
                throw new BusinessException(OrderErrorCode.STATUS_NOT_ALLOWED);
            }
            OrderInventoryRestorer.restore(mapper, id);
            return detail(merchantId, id);
        });
    }

    public MerchantOrderDetailView advance(AuthPrincipal principal, BigInteger id,
                                            MerchantOrderRequests.Transition transition) {
        BigInteger merchantId = trustedMerchant(principal);
        return writes.execute(transaction -> {
            MerchantOrderLockRecord order = lock(id, merchantId);
            requireActiveMerchant(principal, merchantId);
            if (order.status() != transition.expectedStatus()
                    || !legalTransition(order.status(), transition.status(), order.orderType())
                    || mapper.advanceForMerchant(id, merchantId, transition.expectedStatus(), transition.status()) != 1) {
                throw new BusinessException(OrderErrorCode.STATUS_NOT_ALLOWED);
            }
            return detail(merchantId, id);
        });
    }

    private MerchantOrderLockRecord lock(BigInteger id, BigInteger merchantId) {
        MerchantOrderLockRecord row = mapper.lockOrderForMerchant(id, merchantId);
        if (row == null) { throw new BusinessException(OrderErrorCode.ORDER_NOT_FOUND); }
        return row;
    }

    private MerchantOrderDetailView detail(BigInteger merchantId, BigInteger id) {
        OrderRecord row = mapper.merchantOrder(id, merchantId);
        if (row == null) { throw new BusinessException(OrderErrorCode.ORDER_NOT_FOUND); }
        List<OrderItemView> items = mapper.orderItems(id).stream().map(OrderItemView::from).toList();
        return MerchantOrderDetailView.from(row, items, actions(row.status(), row.orderType()));
    }

    private BigInteger trustedMerchant(AuthPrincipal principal) {
        if (principal == null) { throw new AuthFailure(AuthErrorCode.UNAUTHENTICATED); }
        if (!"MERCHANT".equals(principal.role()) || principal.merchantId() == null) {
            throw new AuthFailure(AuthErrorCode.FORBIDDEN);
        }
        return principal.merchantId();
    }

    private BigInteger boundMerchant(AuthPrincipal principal) {
        BigInteger merchantId = trustedMerchant(principal);
        if (!merchantId.equals(mapper.merchantIdOfUser(principal.userId()))) {
            throw new AuthFailure(AuthErrorCode.FORBIDDEN);
        }
        return merchantId;
    }

    private void requireActiveMerchant(AuthPrincipal principal, BigInteger merchantId) {
        var current = mapper.lockUser(principal.userId());
        if (current == null) { throw new AuthFailure(AuthErrorCode.UNAUTHENTICATED); }
        if (current.status() != 1) { throw new AuthFailure(AuthErrorCode.DISABLED); }
        if (current.tokenVersion() != principal.tokenVersion()) {
            throw new AuthFailure(AuthErrorCode.UNAUTHENTICATED);
        }
        if (!"MERCHANT".equals(current.role())
                || !merchantId.equals(mapper.merchantIdOfUser(current.id()))) {
            throw new AuthFailure(AuthErrorCode.FORBIDDEN);
        }
    }

    static boolean legalTransition(int current, int target, int orderType) {
        return switch (current) {
            case 1 -> target == 5;
            case 5 -> (target == 2 && orderType == 1) || (target == 6 && orderType == 2);
            case 2 -> target == 3 && orderType == 1;
            case 6 -> target == 3 && orderType == 2;
            default -> false;
        };
    }

    private static List<String> actions(int status, int orderType) {
        return switch (status) {
            case 0 -> List.of("cancel");
            case 7 -> List.of("accept", "cancel");
            case 1 -> List.of("start", "cancel");
            case 5 -> orderType == 1 ? List.of("dispatch") : List.of("ready");
            case 2, 6 -> List.of("complete");
            default -> List.of();
        };
    }
}
