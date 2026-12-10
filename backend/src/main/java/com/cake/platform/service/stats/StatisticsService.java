package com.cake.platform.service.stats;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import com.cake.platform.dto.StatisticsRequests;
import com.cake.platform.exception.AdminErrorCode;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.mapper.AdminMapper;
import com.cake.platform.mapper.OrderMapper;
import com.cake.platform.mapper.StatisticsMapper;
import com.cake.platform.security.AuthErrorCode;
import com.cake.platform.security.AuthFailure;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.vo.HotProductsView;
import com.cake.platform.vo.SalesView;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/** Shared STAT-R01~07 calculations with role/scope checks in each read-only consistency snapshot. */
@Service
@Profile({"dev", "prod", "mysql-test"})
public class StatisticsService {
    private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("uuuu-MM");
    private final StatisticsMapper mapper;
    private final OrderMapper orders;
    private final AdminMapper admins;
    private final TransactionTemplate reads;

    public StatisticsService(StatisticsMapper mapper, OrderMapper orders, AdminMapper admins,
                             PlatformTransactionManager manager) {
        this.mapper = mapper;
        this.orders = orders;
        this.admins = admins;
        this.reads = new TransactionTemplate(manager);
        this.reads.setReadOnly(true);
        this.reads.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
    }

    public SalesView merchantSales(AuthPrincipal principal, StatisticsRequests.SalesQuery query) {
        requireRole(principal, "MERCHANT");
        if (query.merchantId() != null) { throw new AuthFailure(AuthErrorCode.FORBIDDEN); }
        return reads.execute(transaction -> sales(boundMerchant(principal), query));
    }

    public HotProductsView merchantHotProducts(AuthPrincipal principal, StatisticsRequests.HotQuery query) {
        requireRole(principal, "MERCHANT");
        if (query.merchantId() != null) { throw new AuthFailure(AuthErrorCode.FORBIDDEN); }
        return reads.execute(transaction -> hotProducts(boundMerchant(principal), query));
    }

    public SalesView adminSales(AuthPrincipal principal, StatisticsRequests.SalesQuery query) {
        requireRole(principal, "ADMIN");
        return reads.execute(transaction -> sales(existingMerchant(query.merchantId()), query));
    }

    public HotProductsView adminHotProducts(AuthPrincipal principal, StatisticsRequests.HotQuery query) {
        requireRole(principal, "ADMIN");
        return reads.execute(transaction -> hotProducts(existingMerchant(query.merchantId()), query));
    }

    private SalesView sales(BigInteger merchantId, StatisticsRequests.SalesQuery query) {
        var buckets = new HashMap<String, StatisticsMapper.SalesBucket>();
        for (var row : mapper.sales(merchantId, query.granularity(), query.range())) {
            buckets.put(row.period(), row);
        }
        List<SalesView.Period> series = new ArrayList<>();
        BigDecimal amount = BigDecimal.ZERO;
        long count = 0;
        boolean monthly = "month".equals(query.granularity());
        for (LocalDate date = query.range().startDate(); date.isBefore(query.range().endDate());
             date = monthly ? date.plusMonths(1) : date.plusDays(1)) {
            String period = monthly ? date.format(MONTH) : date.toString();
            var bucket = buckets.get(period);
            BigDecimal sales = bucket == null ? BigDecimal.ZERO : bucket.salesAmount();
            long orders = bucket == null ? 0 : bucket.orderCount();
            series.add(new SalesView.Period(period, money(sales), orders));
            amount = amount.add(sales);
            count = Math.addExact(count, orders);
        }
        return new SalesView(id(merchantId), query.granularity(), query.range().startDate(), query.range().endDate(),
                new SalesView.Totals(money(amount), count), series);
    }

    private HotProductsView hotProducts(BigInteger merchantId, StatisticsRequests.HotQuery query) {
        List<HotProductsView.Item> items = new ArrayList<>();
        for (var row : mapper.hotProducts(merchantId, query.range())) {
            items.add(new HotProductsView.Item(items.size() + 1, id(row.merchantId()), row.merchantName(),
                    id(row.productId()), row.productName(), row.productSpec(), row.quantity(), money(row.salesAmount())));
        }
        return new HotProductsView(id(merchantId), query.range().startDate(), query.range().endDate(), items);
    }

    private BigInteger boundMerchant(AuthPrincipal principal) {
        BigInteger current = orders.merchantIdOfUser(principal.userId());
        if (current == null || !current.equals(principal.merchantId())) {
            throw new AuthFailure(AuthErrorCode.FORBIDDEN);
        }
        return current;
    }

    private BigInteger existingMerchant(BigInteger merchantId) {
        // AdminMapper.merchant includes disabled merchants; historical data remains queryable.
        if (merchantId != null && admins.merchant(merchantId) == null) {
            throw new BusinessException(AdminErrorCode.MERCHANT_NOT_FOUND);
        }
        return merchantId;
    }

    private static void requireRole(AuthPrincipal principal, String role) {
        if (principal == null) { throw new AuthFailure(AuthErrorCode.UNAUTHENTICATED); }
        if (!role.equals(principal.role())) { throw new AuthFailure(AuthErrorCode.FORBIDDEN); }
    }

    private static String money(BigDecimal value) { return value.setScale(2, RoundingMode.UNNECESSARY).toPlainString(); }
    private static String id(BigInteger value) { return value == null ? null : value.toString(); }
}
