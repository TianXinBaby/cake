package com.cake.platform.service.order;

import java.math.BigInteger;
import java.util.Map;
import java.util.TreeMap;
import com.cake.platform.entity.RestockRecord;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.exception.CommonErrorCode;
import com.cake.platform.exception.ErrorCode;
import com.cake.platform.mapper.OrderMapper;
import org.springframework.http.HttpStatus;

/** Must run in the transaction that exclusively changed a locked order to cancelled. */
final class OrderInventoryRestorer {
    // An approved, fixed public explanation within the existing 50001 failure contract.
    private static final ErrorCode OVERFLOW = new ErrorCode() {
        @Override public HttpStatus httpStatus() { return CommonErrorCode.INTERNAL_ERROR.httpStatus(); }
        @Override public int code() { return CommonErrorCode.INTERNAL_ERROR.code(); }
        @Override public String message() {
            return "库存回补超出系统允许范围，本次取消未执行，订单及库存均未发生变化，请核实实际库存后重新尝试。";
        }
    };

    private OrderInventoryRestorer() { }

    static void restore(OrderMapper mapper, BigInteger orderId) {
        // The unique order/product key already merges normal lines. Accumulate defensively in long
        // before checking capacity, while retaining the established ascending product lock order.
        Map<BigInteger, Long> quantities = new TreeMap<>();
        for (RestockRecord item : mapper.restockItems(orderId)) {
            if (item.quantity() <= 0) { throw new BusinessException(CommonErrorCode.INTERNAL_ERROR); }
            quantities.merge(item.productId(), (long) item.quantity(), Long::sum);
        }
        for (var item : quantities.entrySet()) {
            Integer currentStock = mapper.lockStockForRestoration(item.getKey());
            if (currentStock == null) { throw new BusinessException(CommonErrorCode.INTERNAL_ERROR); }
            long restoredStock = (long) currentStock + item.getValue();
            if (restoredStock < 0 || restoredStock > Integer.MAX_VALUE) {
                throw new BusinessException(OVERFLOW);
            }
            if (mapper.restock(item.getKey(), item.getValue()) != 1) {
                throw new BusinessException(CommonErrorCode.INTERNAL_ERROR);
            }
        }
    }
}
