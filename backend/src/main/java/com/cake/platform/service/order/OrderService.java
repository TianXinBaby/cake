package com.cake.platform.service.order;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import com.cake.platform.dto.OrderRequests;
import com.cake.platform.entity.AccountState;
import com.cake.platform.entity.IdempotencyRecord;
import com.cake.platform.entity.MerchantOrderState;
import com.cake.platform.entity.OrderItemRecord;
import com.cake.platform.entity.OrderLockRecord;
import com.cake.platform.entity.OrderRecord;
import com.cake.platform.entity.ProductOrderRecord;
import com.cake.platform.entity.ProductSkeleton;
import com.cake.platform.entity.RestockRecord;
import com.cake.platform.exception.BusinessDataException;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.exception.CatalogErrorCode;
import com.cake.platform.exception.CommonErrorCode;
import com.cake.platform.exception.FieldValidationException;
import com.cake.platform.exception.OrderErrorCode;
import com.cake.platform.mapper.OrderMapper;
import com.cake.platform.security.AuthErrorCode;
import com.cake.platform.security.AuthFailure;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.vo.OrderDetailView;
import com.cake.platform.vo.OrderItemView;
import com.cake.platform.vo.OrderSummaryView;
import com.cake.platform.vo.PageView;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Customer order creation, own-order reads, simulated payment, cancellation and the timeout
 * cancellation transaction. Merchant acceptance/fulfilment and platform reads remain separate roles.
 */
@Service
@Profile({"dev", "prod", "mysql-test"})
public class OrderService {
    public static final String TIMEOUT_REASON = "UNPAID_TIMEOUT";
    public static final String MERCHANT_UNAVAILABLE_REASON = "MERCHANT_UNAVAILABLE";
    private static final BigDecimal MAX_AMOUNT = new BigDecimal("99999999.99");

    private final OrderMapper mapper;
    private final TransactionTemplate writes;
    private final TransactionTemplate reads;

    public OrderService(OrderMapper mapper, PlatformTransactionManager manager) {
        this.mapper = mapper;
        this.writes = new TransactionTemplate(manager);
        this.reads = new TransactionTemplate(manager);
        this.reads.setReadOnly(true);
    }

    public CreateResult create(AuthPrincipal principal, OrderRequests.OrderCreate input) {
        BigInteger userId = requireCustomer(principal);
        // A committed replay is resolved before acquiring merchant/product locks.
        IdempotencyRecord existing = reads.execute(status -> mapper.findByUserAndRequest(userId, input.requestId()));
        if (existing != null) { return replay(userId, existing, input); }
        try {
            BigInteger orderId = writes.execute(status -> createInTransaction(principal, userId, input));
            return new CreateResult(detail(userId, orderId).withReplay(input.requestId(), false), false);
        } catch (DuplicateKeyException duplicate) {
            // The unique key won the race: this transaction rolled back every stock deduction.
            IdempotencyRecord committed = reads.execute(status ->
                    mapper.findByUserAndRequest(userId, input.requestId()));
            if (committed == null) { throw new BusinessException(OrderErrorCode.REQUEST_PROCESSING); }
            return replay(userId, committed, input);
        }
    }

    public PageView<OrderSummaryView> list(AuthPrincipal principal, OrderRequests.OrderQuery query) {
        BigInteger userId = requireCustomer(principal);
        return reads.execute(status -> {
            Long offset = query.offset();
            LocalDateTime now = mapper.now();
            List<OrderSummaryView> records = offset == null ? List.of()
                    : mapper.customerOrders(userId, query, offset).stream()
                            .map(row -> OrderSummaryView.from(row, customerActions(row, now))).toList();
            return new PageView<>(records, mapper.customerOrderCount(userId, query), query.page(), query.size());
        });
    }

    public OrderDetailView detail(AuthPrincipal principal, BigInteger id) {
        return detail(requireCustomer(principal), id);
    }

    public OrderDetailView pay(AuthPrincipal principal, BigInteger id, String result) {
        BigInteger userId = requireCustomer(principal);
        PaymentOutcome outcome = writes.execute(status -> {
            OrderLockRecord locked = mapper.lockOrderForUser(id, userId);
            if (locked == null) { throw new BusinessException(OrderErrorCode.ORDER_NOT_FOUND); }
            if (locked.status() == 4) { throw new BusinessException(OrderErrorCode.STATUS_NOT_ALLOWED); }
            if (locked.status() != 0) { throw new BusinessException(OrderErrorCode.ALREADY_PAID); }
            // The database clock, not a client countdown, decides payment eligibility.
            if (!mapper.now().isBefore(locked.expireTime())) {
                cancelLocked(locked, TIMEOUT_REASON);
                return PaymentOutcome.TIMED_OUT;
            }
            MerchantOrderState shop = mapper.lockMerchant(locked.merchantId());
            if (shop == null || shop.status() != 1 || shop.accountStatus() != 1) {
                cancelLocked(locked, MERCHANT_UNAVAILABLE_REASON);
                return PaymentOutcome.MERCHANT_UNAVAILABLE;
            }
            if ("fail".equals(result)) { return PaymentOutcome.FAILED; }
            if (mapper.markPaid(id, userId) != 1) {
                throw new BusinessException(OrderErrorCode.STATUS_NOT_ALLOWED);
            }
            return PaymentOutcome.PAID;
        });
        if (outcome == PaymentOutcome.TIMED_OUT) { throw new BusinessException(OrderErrorCode.PAYMENT_TIMEOUT); }
        if (outcome == PaymentOutcome.MERCHANT_UNAVAILABLE) {
            throw new BusinessException(OrderErrorCode.MERCHANT_UNAVAILABLE);
        }
        if (outcome == PaymentOutcome.FAILED) { throw new BusinessException(OrderErrorCode.PAYMENT_FAILED); }
        return detail(userId, id);
    }

    public OrderDetailView cancel(AuthPrincipal principal, BigInteger id, String reason) {
        BigInteger userId = requireCustomer(principal);
        writes.execute(status -> {
            OrderLockRecord locked = mapper.lockOrderForUser(id, userId);
            if (locked == null) { throw new BusinessException(OrderErrorCode.ORDER_NOT_FOUND); }
            if (locked.status() == 4) { throw new BusinessException(OrderErrorCode.ALREADY_CANCELLED); }
            if (locked.status() != 0) { throw new BusinessException(OrderErrorCode.STATUS_NOT_ALLOWED); }
            cancelLocked(locked, reason);
            return null;
        });
        return detail(userId, id);
    }

    /**
     * The timeout task's unit of work. It re-locks the order, so a concurrent payment or manual
     * cancellation can win and this branch simply does nothing.
     */
    public boolean cancelTimeout(BigInteger orderId) {
        return Boolean.TRUE.equals(writes.execute(status -> {
            OrderLockRecord locked = mapper.lockOrderForTimeout(orderId);
            if (locked == null || locked.status() != 0) { return false; }
            if (mapper.now().isBefore(locked.expireTime())) { return false; }
            cancelLocked(locked, TIMEOUT_REASON);
            return true;
        }));
    }

    private BigInteger createInTransaction(AuthPrincipal principal, BigInteger userId,
                                           OrderRequests.OrderCreate input) {
        requireActiveCustomer(principal);
        MerchantOrderState merchant = mapper.lockMerchant(input.merchantId());
        if (merchant == null) { throw new BusinessException(CatalogErrorCode.MERCHANT_UNAVAILABLE); }
        if (merchant.status() != 1 || merchant.accountStatus() != 1) {
            throw new BusinessException(OrderErrorCode.MERCHANT_UNAVAILABLE);
        }

        List<BigInteger> ids = input.items().stream().map(OrderRequests.Item::productId).toList();
        List<ProductSkeleton> skeletons = mapper.productSkeletons(ids);
        if (skeletons.size() != ids.size()) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND);
        }
        for (ProductSkeleton skeleton : skeletons) {
            if (!skeleton.merchantId().equals(input.merchantId())) {
                throw FieldValidationException.forField("items", "同一订单只能购买同一家商家的商品");
            }
        }

        Map<BigInteger, Integer> quantities = new TreeMap<>();
        input.items().forEach(item -> quantities.put(item.productId(), item.quantity()));
        Map<BigInteger, List<ProductSkeleton>> byCategory = new TreeMap<>();
        for (ProductSkeleton skeleton : skeletons) {
            byCategory.computeIfAbsent(skeleton.categoryId(), ignored -> new ArrayList<>()).add(skeleton);
        }

        List<PreparedItem> prepared = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        for (Map.Entry<BigInteger, List<ProductSkeleton>> group : byCategory.entrySet()) {
            BigInteger categoryId = group.getKey();
            Integer categoryStatus = mapper.lockCategory(categoryId, input.merchantId());
            if (categoryStatus == null) { throw new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND); }
            if (categoryStatus != 1) { throw new BusinessException(CatalogErrorCode.CATEGORY_DISABLED); }
            for (ProductSkeleton skeleton : group.getValue()) {
                ProductOrderRecord product = mapper.lockProduct(skeleton.id(), input.merchantId());
                if (product == null) { throw new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND); }
                if (!product.categoryId().equals(categoryId)) {
                    throw new BusinessException(CatalogErrorCode.PRODUCT_CHANGED);
                }
                if (product.status() != 1) { throw new BusinessException(OrderErrorCode.PRODUCT_OFF_SHELF); }
                int quantity = quantities.get(product.id());
                if (product.stock() < quantity) { throw insufficient(product, quantity); }
                if (mapper.decreaseStock(product.id(), input.merchantId(), quantity) != 1) {
                    throw insufficient(product, quantity);
                }
                BigDecimal subtotal = product.price().multiply(BigDecimal.valueOf(quantity))
                        .setScale(2, java.math.RoundingMode.UNNECESSARY);
                total = total.add(subtotal);
                if (subtotal.compareTo(MAX_AMOUNT) > 0 || total.compareTo(MAX_AMOUNT) > 0) {
                    throw FieldValidationException.forField("items", "订单金额超出上限");
                }
                prepared.add(new PreparedItem(product, quantity, subtotal));
            }
        }

        String orderNo = UUID.randomUUID().toString().replace("-", "");
        mapper.insertOrder(input.merchantId(), merchant.name(), orderNo, userId, input.requestId(),
                input.requestHash(), total, input);
        BigInteger orderId = mapper.lastInsertId();
        for (PreparedItem item : prepared) {
            mapper.insertOrderItem(orderId, item.product().id(), item.product().name(), item.product().spec(),
                    item.product().price(), item.quantity(), item.subtotal());
        }
        return orderId;
    }

    private OrderDetailView detail(BigInteger userId, BigInteger id) {
        return reads.execute(status -> {
            OrderRecord row = mapper.customerOrder(id, userId);
            if (row == null) { throw new BusinessException(OrderErrorCode.ORDER_NOT_FOUND); }
            List<OrderItemView> items = mapper.orderItems(id).stream().map(OrderItemView::from).toList();
            return OrderDetailView.from(row, items, customerActions(row, mapper.now()), null, null);
        });
    }

    private CreateResult replay(BigInteger userId, IdempotencyRecord existing,
                                OrderRequests.OrderCreate input) {
        if (!existing.requestHash().equals(input.requestHash())) {
            throw new BusinessException(OrderErrorCode.REQUEST_CONFLICT);
        }
        return new CreateResult(detail(userId, existing.id())
                .withReplay(input.requestId(), true), true);
    }

    private void cancelLocked(OrderLockRecord order, String reason) {
        if (mapper.cancel(order.id(), reason) != 1) {
            throw new BusinessException(OrderErrorCode.STATUS_NOT_ALLOWED);
        }
        // Only the transaction that changed 0 to 4 reaches this restore; every original line is restored once.
        for (RestockRecord item : mapper.restockItems(order.id())) {
            if (mapper.restock(item.productId(), item.quantity()) != 1) {
                throw new BusinessException(CommonErrorCode.INTERNAL_ERROR);
            }
        }
    }

    private List<String> customerActions(OrderRecord row, LocalDateTime now) {
        if (row.status() != 0) { return List.of(); }
        boolean shopAvailable = Integer.valueOf(1).equals(row.merchantStatus())
                && Integer.valueOf(1).equals(row.merchantUserStatus());
        if (shopAvailable && now.isBefore(row.expireTime())) { return List.of("pay", "cancel"); }
        return List.of("cancel");
    }

    private BusinessDataException insufficient(ProductOrderRecord product, int requested) {
        return new BusinessDataException(OrderErrorCode.STOCK_INSUFFICIENT, Map.of(
                "productId", product.id().toString(),
                "productName", product.name(),
                "stock", product.stock(),
                "requested", requested));
    }

    private BigInteger requireCustomer(AuthPrincipal principal) {
        if (principal == null) { throw new AuthFailure(AuthErrorCode.UNAUTHENTICATED); }
        if (!"CUSTOMER".equals(principal.role())) { throw new AuthFailure(AuthErrorCode.FORBIDDEN); }
        return principal.userId();
    }

    private void requireActiveCustomer(AuthPrincipal principal) {
        if (principal == null) { throw new AuthFailure(AuthErrorCode.UNAUTHENTICATED); }
        AccountState current = mapper.lockUser(principal.userId());
        if (current == null) { throw new AuthFailure(AuthErrorCode.UNAUTHENTICATED); }
        if (current.status() != 1) { throw new AuthFailure(AuthErrorCode.DISABLED); }
        if (current.tokenVersion() != principal.tokenVersion()) {
            throw new AuthFailure(AuthErrorCode.UNAUTHENTICATED);
        }
        if (!"CUSTOMER".equals(current.role())) { throw new AuthFailure(AuthErrorCode.FORBIDDEN); }
    }

    public record CreateResult(OrderDetailView order, boolean replayed) { }

    private enum PaymentOutcome { PAID, FAILED, TIMED_OUT, MERCHANT_UNAVAILABLE }

    private record PreparedItem(ProductOrderRecord product, int quantity, BigDecimal subtotal) { }
}
