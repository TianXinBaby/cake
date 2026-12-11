package com.cake.platform.stats;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.List;
import com.cake.platform.dto.StatisticsRequests;
import com.cake.platform.entity.MerchantRecord;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.mapper.AdminMapper;
import com.cake.platform.mapper.OrderMapper;
import com.cake.platform.mapper.StatisticsMapper;
import com.cake.platform.security.AuthFailure;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.stats.StatisticsService;
import com.cake.platform.vo.HotProductsView;
import com.cake.platform.vo.SalesView;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class StatisticsServiceTests {
    private static final BigInteger STORE = BigInteger.valueOf(5);
    private static final AuthPrincipal MERCHANT = new AuthPrincipal(BigInteger.valueOf(11), "MERCHANT", 2, STORE);
    private static final AuthPrincipal ADMIN = new AuthPrincipal(BigInteger.ONE, "ADMIN", 0, null);
    private final StatisticsMapper mapper = mock(StatisticsMapper.class);
    private final OrderMapper orders = mock(OrderMapper.class);
    private final AdminMapper admins = mock(AdminMapper.class);
    private final PlatformTransactionManager manager = mock(PlatformTransactionManager.class);
    private StatisticsService service;

    @BeforeEach void setup() {
        when(manager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        when(orders.merchantIdOfUser(MERCHANT.userId())).thenReturn(STORE);
        service = new StatisticsService(mapper, orders, admins, manager);
    }

    @Test void dailySeriesHasAllAscendingBucketsAndExactTotalsFromSingleRead() {
        var query = StatisticsRequests.merchantSales(StatisticsRequestsTests.sales("day", "2026-11-01", "2026-11-04"));
        when(mapper.sales(STORE, "day", query.range())).thenReturn(List.of(
                new StatisticsMapper.SalesBucket("2026-11-03", new BigDecimal("999999999999.98"), 2),
                new StatisticsMapper.SalesBucket("2026-11-01", new BigDecimal("0.02"), 1)));

        var view = service.merchantSales(MERCHANT, query);
        assertThat(view.merchantId()).isEqualTo("5");
        assertThat(view.totals()).isEqualTo(new SalesView.Totals("1000000000000.00", 3));
        assertThat(view.series()).containsExactly(new SalesView.Period("2026-11-01", "0.02", 1),
                new SalesView.Period("2026-11-02", "0.00", 0),
                new SalesView.Period("2026-11-03", "999999999999.98", 2));
        verify(mapper, times(1)).sales(STORE, "day", query.range());
        verifyNoMoreInteractions(mapper);
        assertReadOnlySnapshot();
    }

    @Test void monthlySeriesFillsMissingMonthsAndNoDataKeepsAllBuckets() {
        var query = StatisticsRequests.adminSales(StatisticsRequestsTests.sales("month", "2026-10-01", "2027-01-01"));
        when(mapper.sales(null, "month", query.range())).thenReturn(List.of(
                new StatisticsMapper.SalesBucket("2026-11", new BigDecimal("1.10"), 1)));
        var first = service.adminSales(ADMIN, query);
        assertThat(first.merchantId()).isNull();
        assertThat(first.series()).containsExactly(new SalesView.Period("2026-10", "0.00", 0),
                new SalesView.Period("2026-11", "1.10", 1), new SalesView.Period("2026-12", "0.00", 0));
        assertThat(first.totals()).isEqualTo(new SalesView.Totals("1.10", 1));
        when(mapper.sales(null, "month", query.range())).thenReturn(List.of());
        var empty = service.adminSales(ADMIN, query);
        assertThat(empty.totals()).isEqualTo(new SalesView.Totals("0.00", 0));
        assertThat(empty.series()).hasSize(3).allSatisfy(period -> {
            assertThat(period.salesAmount()).isEqualTo("0.00");
            assertThat(period.orderCount()).isZero();
        });
        verifyNoInteractions(admins);
    }

    @Test void dailyNoDataHasZeroTotalsAndLeapDayBucket() {
        var query = StatisticsRequests.merchantSales(StatisticsRequestsTests.sales("day", "2024-02-28", "2024-03-02"));
        when(mapper.sales(STORE, "day", query.range())).thenReturn(List.of());
        var view = service.merchantSales(MERCHANT, query);
        assertThat(view.totals()).isEqualTo(new SalesView.Totals("0.00", 0));
        assertThat(view.series()).extracting(SalesView.Period::period)
                .containsExactly("2024-02-28", "2024-02-29", "2024-03-01");
        assertThat(view.series()).allSatisfy(period -> assertThat(period.salesAmount()).isEqualTo("0.00"));
    }

    @Test void merchantUsesCurrentBindingAndCannotSelectAnotherStoreInServiceCalls() {
        var query = StatisticsRequests.merchantSales(StatisticsRequestsTests.sales("day", "2026-11-01", "2026-11-02"));
        when(orders.merchantIdOfUser(MERCHANT.userId())).thenReturn(BigInteger.valueOf(6));
        var bindingFailure = catchThrowableOfType(() -> service.merchantSales(MERCHANT, query), AuthFailure.class);
        assertThat(bindingFailure.errorCode().code()).isEqualTo(40302);
        var selected = new StatisticsRequests.SalesQuery(query.granularity(), query.range(), BigInteger.valueOf(6));
        assertThatThrownBy(() -> service.merchantSales(MERCHANT, selected)).isInstanceOf(AuthFailure.class);
        assertThatThrownBy(() -> service.merchantHotProducts(MERCHANT,
                new StatisticsRequests.HotQuery(query.range(), STORE))).isInstanceOf(AuthFailure.class);
        verifyNoInteractions(mapper);
    }

    @Test void allFourEntryPointsRejectWrongRolesBeforeQuerying() {
        var sales = StatisticsRequests.merchantSales(StatisticsRequestsTests.sales("day", "2026-11-01", "2026-11-02"));
        var hot = new StatisticsRequests.HotQuery(sales.range(), null);
        var customer = new AuthPrincipal(BigInteger.TEN, "CUSTOMER", 0, null);
        for (var wrong : List.of(ADMIN, customer)) {
            assertForbidden(() -> service.merchantSales(wrong, sales));
            assertForbidden(() -> service.merchantHotProducts(wrong, hot));
        }
        for (var wrong : List.of(MERCHANT, customer)) {
            assertForbidden(() -> service.adminSales(wrong, sales));
            assertForbidden(() -> service.adminHotProducts(wrong, hot));
        }
        assertThatThrownBy(() -> service.adminSales(null, sales)).isInstanceOf(AuthFailure.class);
        verifyNoInteractions(mapper, orders, admins, manager);
    }

    @Test void specifiedDisabledMerchantRemainsQueryableAndMissingMerchantIs40404() {
        var parameters = StatisticsRequestsTests.sales("day", "2026-11-01", "2026-11-02");
        parameters.put("merchantId", new String[]{STORE.toString()});
        var query = StatisticsRequests.adminSales(parameters);
        when(admins.merchant(STORE)).thenReturn(new MerchantRecord(STORE, MERCHANT.userId(), "shop", "停用商家",
                "13800138000", "地址", null, 0, null, null));
        when(mapper.sales(STORE, "day", query.range())).thenReturn(List.of(
                new StatisticsMapper.SalesBucket("2026-11-01", new BigDecimal("10.20"), 1)));
        assertThat(service.adminSales(ADMIN, query).totals()).isEqualTo(new SalesView.Totals("10.20", 1));
        when(mapper.hotProducts(STORE, query.range())).thenReturn(List.of());
        assertThat(service.adminHotProducts(ADMIN, new StatisticsRequests.HotQuery(query.range(), STORE)).items()).isEmpty();
        reset(mapper);
        when(admins.merchant(STORE)).thenReturn(null);
        var failure = catchThrowableOfType(() -> service.adminSales(ADMIN, query), BusinessException.class);
        assertThat(failure.errorCode().code()).isEqualTo(40404);
        var hotFailure = catchThrowableOfType(() -> service.adminHotProducts(ADMIN,
                new StatisticsRequests.HotQuery(query.range(), STORE)), BusinessException.class);
        assertThat(hotFailure.errorCode().code()).isEqualTo(40404);
        verifyNoInteractions(mapper);
    }

    @Test void hotProductsKeepsSqlRankingSnapshotsCurrentMerchantNameAndContinuousRanks() {
        var dates = StatisticsRequests.merchantSales(StatisticsRequestsTests.sales("day", "2026-11-01", "2026-11-02")).range();
        var query = new StatisticsRequests.HotQuery(dates, null);
        var rows = List.of(new StatisticsMapper.HotProduct(STORE, "当前店名", BigInteger.valueOf(21),
                "历史蛋糕", "历史8寸", 8, new BigDecimal("1000.50")),
                new StatisticsMapper.HotProduct(STORE, "当前店名", BigInteger.valueOf(20),
                        "另一历史蛋糕", "历史6寸", 8, new BigDecimal("999.99")));
        when(mapper.hotProducts(STORE, dates)).thenReturn(rows);
        var view = service.merchantHotProducts(MERCHANT, query);
        assertThat(view.merchantId()).isEqualTo("5");
        assertThat(view.items()).containsExactly(new HotProductsView.Item(1, "5", "当前店名", "21", "历史蛋糕",
                "历史8寸", 8, "1000.50"), new HotProductsView.Item(2, "5", "当前店名", "20", "另一历史蛋糕",
                "历史6寸", 8, "999.99"));
        when(mapper.hotProducts(STORE, dates)).thenReturn(List.of(new StatisticsMapper.HotProduct(STORE,
                "再次改名", BigInteger.valueOf(21), "历史蛋糕", "历史8寸", 8, new BigDecimal("1000.50"))));
        var renamed = service.merchantHotProducts(MERCHANT, query).items().get(0);
        assertThat(renamed.merchantName()).isEqualTo("再次改名");
        assertThat(renamed.quantity()).isEqualTo(8);
        assertThat(renamed.salesAmount()).isEqualTo("1000.50");
        assertThat(renamed.productName()).isEqualTo("历史蛋糕");
        when(mapper.hotProducts(null, dates)).thenReturn(List.of());
        assertThat(service.adminHotProducts(ADMIN, query).items()).isEmpty();
        assertThat(service.adminHotProducts(ADMIN, query).merchantId()).isNull();
    }

    private void assertReadOnlySnapshot() {
        var definition = ArgumentCaptor.forClass(TransactionDefinition.class);
        verify(manager).getTransaction(definition.capture());
        assertThat(definition.getValue().isReadOnly()).isTrue();
        assertThat(definition.getValue().getIsolationLevel()).isEqualTo(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        verify(manager).commit(any());
    }
    private static void assertForbidden(org.assertj.core.api.ThrowableAssert.ThrowingCallable action) {
        var failure = catchThrowableOfType(action, AuthFailure.class);
        assertThat(failure.errorCode().code()).isEqualTo(40302);
    }
}
