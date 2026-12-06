package com.cake.platform.service.order;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** ORDER-06 background scan: a normal run may be delayed by at most 60 seconds. */
@Component
@Profile({"dev", "prod", "mysql-test"})
public class OrderTimeoutTask {
    private static final Logger LOG = LoggerFactory.getLogger(OrderTimeoutTask.class);
    private final OrderTimeoutService service;

    public OrderTimeoutTask(OrderTimeoutService service) { this.service = service; }

    @Scheduled(initialDelayString = "${cake.order.timeout-initial-delay-ms:60000}",
            fixedDelayString = "${cake.order.timeout-scan-ms:60000}")
    public void scan() {
        int cancelled = service.scan();
        if (cancelled > 0) { LOG.info("timeout scan outcome=CANCELLED count={}", cancelled); }
    }
}
