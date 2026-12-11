package com.cake.platform.service.order;

import java.math.BigInteger;
import java.util.List;
import com.cake.platform.entity.RestockRecord;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.mapper.OrderMapper;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static org.mockito.Mockito.*;

/** Arithmetic and defensive duplicate-line cases; real transactions are covered by MySQL tests. */
class OrderInventoryRestorerTests {
    private static final BigInteger ORDER = BigInteger.TEN;
    private static final BigInteger FIRST = BigInteger.ONE;
    private static final BigInteger SECOND = BigInteger.TWO;

    @Test void duplicateLinesAreAggregatedBeforeCapacityCheckAndProductsLockInAscendingOrder() {
        OrderMapper mapper = mock(OrderMapper.class);
        when(mapper.restockItems(ORDER)).thenReturn(List.of(new RestockRecord(SECOND, 1),
                new RestockRecord(FIRST, 2), new RestockRecord(FIRST, 1)));
        when(mapper.lockStockForRestoration(FIRST)).thenReturn(Integer.MAX_VALUE - 3);
        when(mapper.lockStockForRestoration(SECOND)).thenReturn(0);
        when(mapper.restock(FIRST, 3L)).thenReturn(1);
        when(mapper.restock(SECOND, 1L)).thenReturn(1);
        OrderInventoryRestorer.restore(mapper, ORDER);
        var sequence = inOrder(mapper);
        sequence.verify(mapper).restockItems(ORDER);
        sequence.verify(mapper).lockStockForRestoration(FIRST);
        sequence.verify(mapper).restock(FIRST, 3L);
        sequence.verify(mapper).lockStockForRestoration(SECOND);
        sequence.verify(mapper).restock(SECOND, 1L);
        sequence.verifyNoMoreInteractions();
    }

    @Test void individuallyFittingDuplicateLinesCannotBypassCombinedOverflowCheck() {
        OrderMapper mapper = mock(OrderMapper.class);
        when(mapper.restockItems(ORDER)).thenReturn(List.of(new RestockRecord(FIRST, 2), new RestockRecord(FIRST, 1)));
        when(mapper.lockStockForRestoration(FIRST)).thenReturn(Integer.MAX_VALUE - 2);
        BusinessException failure = catchThrowableOfType(() -> OrderInventoryRestorer.restore(mapper, ORDER), BusinessException.class);
        assertThat(failure.errorCode().code()).isEqualTo(50001);
        assertThat(failure.errorCode().message()).contains("库存回补超出系统允许范围");
        verify(mapper, never()).restock(any(), anyLong());
    }

    @Test void summingIntQuantitiesUsesLongAndRejectsCapacityOverflow() {
        OrderMapper mapper = mock(OrderMapper.class);
        when(mapper.restockItems(ORDER)).thenReturn(List.of(new RestockRecord(FIRST, Integer.MAX_VALUE),
                new RestockRecord(FIRST, Integer.MAX_VALUE)));
        when(mapper.lockStockForRestoration(FIRST)).thenReturn(0);
        BusinessException failure = catchThrowableOfType(() -> OrderInventoryRestorer.restore(mapper, ORDER), BusinessException.class);
        assertThat(failure.errorCode().code()).isEqualTo(50001);
        assertThat(failure.errorCode().message()).contains("库存回补超出系统允许范围");
        verify(mapper, never()).restock(any(), anyLong());
    }

    @Test void failedAtomicUpdateKeepsGenericFailureRatherThanClaimingOverflow() {
        OrderMapper mapper = mock(OrderMapper.class);
        when(mapper.restockItems(ORDER)).thenReturn(List.of(new RestockRecord(FIRST, 1)));
        when(mapper.lockStockForRestoration(FIRST)).thenReturn(10);
        when(mapper.restock(FIRST, 1L)).thenReturn(0);
        BusinessException failure = catchThrowableOfType(() -> OrderInventoryRestorer.restore(mapper, ORDER), BusinessException.class);
        assertThat(failure.errorCode().code()).isEqualTo(50001);
        assertThat(failure.errorCode().message()).isEqualTo("操作失败，请稍后重试");
    }
}
