package com.cake.platform.order;

import java.math.BigInteger;
import java.util.List;
import java.util.Map;
import com.cake.platform.dto.AdminOrderRequests;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.mapper.OrderMapper;
import com.cake.platform.security.AuthFailure;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.order.AdminOrderService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AdminOrderServiceTests {
    private final OrderMapper mapper = mock(OrderMapper.class);
    private final PlatformTransactionManager manager = mock(PlatformTransactionManager.class);
    private final AdminOrderService service = new AdminOrderService(mapper, manager);
    private final AuthPrincipal admin = new AuthPrincipal(BigInteger.ONE, "ADMIN", 0, null);

    @BeforeEach void transaction() {
        when(manager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
    }

    @Test void listPassesEveryFilterAndReturnsExistingOwnerAwareSummaryWithoutActions() {
        var query = AdminOrderRequests.list(Map.of("merchantId", new String[]{"8"},
                "userId", new String[]{AdminOrderTestData.USER_ID.toString()}, "page", new String[]{"2"},
                "size", new String[]{"10"}, "orderNo", new String[]{"exact-order-number"},
                "status", new String[]{"7"}, "orderType", new String[]{"1"},
                "startTime", new String[]{"2026-12-01T00:00:00+08:00"},
                "endTime", new String[]{"2026-12-02T00:00:00+08:00"}));
        when(mapper.adminOrders(query.merchantId(), query.userId(), query.filters(), 10))
                .thenReturn(List.of(AdminOrderTestData.order(7, 1)));
        when(mapper.adminOrderCount(query.merchantId(), query.userId(), query.filters())).thenReturn(11L);
        var page = service.list(admin, query);
        assertThat(page.page()).isEqualTo(2);
        assertThat(page.size()).isEqualTo(10);
        assertThat(page.total()).isEqualTo(11);
        assertThat(page.records()).singleElement().satisfies(row -> {
            assertThat(row.id()).isEqualTo(AdminOrderTestData.ORDER_ID.toString());
            assertThat(row.userId()).isEqualTo(AdminOrderTestData.USER_ID.toString());
            assertThat(row.merchantName()).isEqualTo("下单时的商家名称");
            assertThat(row.totalAmount()).isEqualTo("130.50");
            assertThat(row.allowedActions()).isEmpty();
        });
        verify(mapper).adminOrders(query.merchantId(), query.userId(), query.filters(), 10);
        verify(mapper).adminOrderCount(query.merchantId(), query.userId(), query.filters());
        verifyNoMoreInteractions(mapper);
        verify(manager).getTransaction(argThat(definition -> definition.isReadOnly()
                && definition.getIsolationLevel() == TransactionDefinition.ISOLATION_REPEATABLE_READ));
    }

    @Test void allPlatformStatusesAndBothFulfilmentTypesAlwaysHaveEmptyActions() {
        var query = AdminOrderRequests.list(Map.of());
        for (int status = 0; status <= 7; status++) {
            for (int type = 1; type <= 2; type++) {
                when(mapper.adminOrders(null, null, query.filters(), 0))
                        .thenReturn(List.of(AdminOrderTestData.order(status, type)));
                assertThat(service.list(admin, query).records().get(0).allowedActions()).isEmpty();
                when(mapper.adminOrder(AdminOrderTestData.ORDER_ID)).thenReturn(AdminOrderTestData.order(status, type));
                when(mapper.orderItems(AdminOrderTestData.ORDER_ID)).thenReturn(List.of(AdminOrderTestData.item()));
                assertThat(service.detail(admin, AdminOrderTestData.ORDER_ID).allowedActions()).isEmpty();
            }
        }
    }

    @Test void detailPreservesHistoryContactAmountsAndEveryEventForDisabledStore() {
        var original = AdminOrderTestData.order(4, 1);
        when(mapper.adminOrder(AdminOrderTestData.ORDER_ID)).thenReturn(original);
        when(mapper.orderItems(AdminOrderTestData.ORDER_ID)).thenReturn(List.of(AdminOrderTestData.item()));
        var detail = service.detail(admin, AdminOrderTestData.ORDER_ID);
        assertThat(detail.userId()).isEqualTo(AdminOrderTestData.USER_ID.toString());
        assertThat(detail.merchantId()).isEqualTo("8");
        assertThat(detail.merchantName()).isEqualTo("下单时的商家名称");
        assertThat(detail.receiver()).isEqualTo(original.receiver());
        assertThat(detail.phone()).isEqualTo(original.phone());
        assertThat(detail.address()).isEqualTo(original.address());
        assertThat(detail.remark()).isEqualTo(original.remark());
        assertThat(detail.status()).isEqualTo(4);
        assertThat(detail.totalAmount()).isEqualTo("130.50");
        assertThat(detail.createTime()).isEqualTo(original.createTime());
        assertThat(detail.expireTime()).isEqualTo(original.expireTime());
        assertThat(detail.payTime()).isEqualTo(original.payTime());
        assertThat(detail.acceptTime()).isEqualTo(original.acceptTime());
        assertThat(detail.startTime()).isEqualTo(original.startTime());
        assertThat(detail.deliveryTime()).isEqualTo(original.deliveryTime());
        assertThat(detail.readyTime()).isEqualTo(original.readyTime());
        assertThat(detail.completeTime()).isEqualTo(original.completeTime());
        assertThat(detail.cancelTime()).isEqualTo(original.cancelTime());
        assertThat(detail.cancelReason()).isEqualTo(original.cancelReason());
        assertThat(detail.updateTime()).isEqualTo(original.updateTime());
        assertThat(detail.items()).singleElement().satisfies(item -> {
            assertThat(item.productName()).isEqualTo("下单时蛋糕名称");
            assertThat(item.productSpec()).isEqualTo("下单时规格");
            assertThat(item.price()).isEqualTo("43.50");
            assertThat(item.quantity()).isEqualTo(3);
            assertThat(item.subtotal()).isEqualTo("130.50");
        });
        assertThat(detail.allowedActions()).isEmpty();
        verify(mapper).adminOrder(AdminOrderTestData.ORDER_ID);
        verify(mapper).orderItems(AdminOrderTestData.ORDER_ID);
        verifyNoMoreInteractions(mapper);
    }

    @Test void missingOrderIs40402AndDoesNotReadItems() {
        var error = catchThrowableOfType(() -> service.detail(admin, BigInteger.TEN), BusinessException.class);
        assertThat(error.errorCode().code()).isEqualTo(40402);
        verify(mapper).adminOrder(BigInteger.TEN);
        verifyNoMoreInteractions(mapper);
    }

    @Test void outOfRangeAndOverflowPagesReturnEmptyRecordsWithTrueTotal() {
        var beyond = AdminOrderRequests.list(Map.of("page", new String[]{"500"}));
        when(mapper.adminOrders(null, null, beyond.filters(), 4990)).thenReturn(List.of());
        when(mapper.adminOrderCount(null, null, beyond.filters())).thenReturn(1L);
        assertThat(service.list(admin, beyond).records()).isEmpty();

        var overflow = AdminOrderRequests.list(Map.of("page", new String[]{Long.toString(Long.MAX_VALUE)},
                "size", new String[]{"100"}));
        when(mapper.adminOrderCount(null, null, overflow.filters())).thenReturn(1L);
        var result = service.list(admin, overflow);
        assertThat(result.records()).isEmpty();
        assertThat(result.total()).isEqualTo(1);
        verify(mapper, never()).adminOrders(isNull(), isNull(), eq(overflow.filters()), anyLong());
    }

    @ParameterizedTest
    @ValueSource(strings = {"MERCHANT", "CUSTOMER"})
    void nonAdminCannotReadListOrDetailAndNeverTouchesPersistence(String role) {
        var principal = new AuthPrincipal(BigInteger.TWO, role, 0, BigInteger.valueOf(8));
        var list = catchThrowableOfType(() -> service.list(principal, AdminOrderRequests.list(Map.of())), AuthFailure.class);
        var detail = catchThrowableOfType(() -> service.detail(principal, BigInteger.TEN), AuthFailure.class);
        assertThat(list.errorCode().code()).isEqualTo(40302);
        assertThat(detail.errorCode().code()).isEqualTo(40302);
        verifyNoInteractions(mapper, manager);
    }

    @Test void anonymousServiceCallsAre40102() {
        var error = catchThrowableOfType(() -> service.list(null, AdminOrderRequests.list(Map.of())), AuthFailure.class);
        assertThat(error.errorCode().code()).isEqualTo(40102);
        verifyNoInteractions(mapper, manager);
    }
}
