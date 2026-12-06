package com.cake.platform.service.order;

import java.math.BigInteger;
import java.util.List;
import com.cake.platform.mapper.OrderMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

/**
 * Scans committed pending-payment orders whose database deadline has passed. Each order is cancelled
 * in its own transaction, so one failure cannot block the rest of the batch.
 */
@Service
@Profile({"dev", "prod", "mysql-test"})
public class OrderTimeoutService {
    private static final Logger LOG = LoggerFactory.getLogger(OrderTimeoutService.class);
    private final OrderMapper mapper;
    private final OrderService orders;

    public OrderTimeoutService(OrderMapper mapper, OrderService orders) {
        this.mapper = mapper;
        this.orders = orders;
    }

    /** Returns how many orders this scan actually moved to cancelled. */
    public int scan() {
        List<BigInteger> candidates = mapper.timeoutCandidates();
        int cancelled = 0;
        for (BigInteger id : candidates) {
            try {
                if (orders.cancelTimeout(id)) { cancelled++; }
            } catch (RuntimeException failure) {
                // The next scan retries the still-pending row; no sensitive values are logged.
                LOG.warn("timeout scan orderId={} outcome=DEFERRED error={}", id,
                        failure.getClass().getSimpleName());
            }
        }
        return cancelled;
    }
}
