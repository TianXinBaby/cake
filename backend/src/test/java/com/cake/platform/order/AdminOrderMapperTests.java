package com.cake.platform.order;

import java.math.BigInteger;
import java.util.HashMap;
import java.util.Map;
import com.cake.platform.dto.AdminOrderRequests;
import com.cake.platform.mapper.OrderMapper;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.ParameterMapping;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** Parses actual MyBatis statements without a datasource; this does not claim live SQL execution. */
class AdminOrderMapperTests {
    private final Configuration configuration = configuration();

    @Test void allFiltersAreBoundAndCombinedWithAndUsingCreationHalfOpenRange() {
        var query = AdminOrderRequests.list(Map.of("merchantId", new String[]{"8"}, "userId", new String[]{"9"},
                "orderNo", new String[]{"' OR 1=1 --"}, "status", new String[]{"7"}, "orderType", new String[]{"2"},
                "startTime", new String[]{"2026-12-01T00:00:00+08:00"},
                "endTime", new String[]{"2026-12-02T00:00:00+08:00"}));
        Map<String, Object> parameters = parameters(query);
        BoundSql records = sql("adminOrders", parameters);
        String text = records.getSql().replaceAll("\\s+", " ").trim();
        assertThat(text).contains("WHERE 1=1 AND o.merchant_id=? AND o.user_id=? AND o.order_no=?",
                "AND o.status=? AND o.order_type=? AND o.create_time >= ? AND o.create_time < ?",
                "ORDER BY o.create_time DESC,o.id DESC LIMIT ? OFFSET ?")
                .doesNotContain(" OR 1=1", " LIKE ", "o.complete_time >=", "m.status=1", "mu.status=1");
        assertThat(records.getParameterMappings()).extracting(ParameterMapping::getProperty).containsExactly(
                "merchantId", "userId", "q.orderNo", "q.status", "q.orderType", "q.startTime", "q.endTime", "q.size", "offset");
        assertThat(sql("adminOrderCount", parameters).getParameterMappings()).extracting(ParameterMapping::getProperty)
                .containsExactly("merchantId", "userId", "q.orderNo", "q.status", "q.orderType", "q.startTime", "q.endTime");
    }

    @Test void unfilteredQueryIncludesAllStoresAndStatusesAndUsesStableSort() {
        var query = AdminOrderRequests.list(Map.of());
        String records = sql("adminOrders", parameters(query)).getSql().replaceAll("\\s+", " ").trim();
        assertThat(records).contains("o.merchant_name", "o.user_id", "WHERE 1=1 ORDER BY o.create_time DESC,o.id DESC")
                .doesNotContain("AND o.merchant_id", "AND o.user_id", "AND o.status", "m.name AS merchant_name");
        assertThat(sql("adminOrderCount", parameters(query)).getSql().replaceAll("\\s+", " ").trim())
                .isEqualTo("SELECT COUNT(*) FROM cake_order o WHERE 1=1");
    }

    @Test void detailSelectsHistoricalOrderAndItemsWithoutOwnershipOrStateFilter() {
        BoundSql detail = sql("adminOrder", Map.of("id", new BigInteger("18446744073709551614")));
        assertThat(detail.getSql()).contains("o.merchant_name", "o.user_id", "o.accept_time", "o.cancel_reason", "o.update_time")
                .endsWith("WHERE o.id=?").doesNotContain("FOR UPDATE", "m.status=1", "mu.status=1");
        assertThat(detail.getParameterMappings()).extracting(ParameterMapping::getProperty).containsExactly("id");
        String items = sql("orderItems", Map.of("orderId", BigInteger.TEN)).getSql();
        assertThat(items).contains("product_name,product_spec,price,quantity,subtotal", "ORDER BY id")
                .doesNotContain("cake_product", "FOR UPDATE");
    }

    private BoundSql sql(String method, Map<String, Object> parameters) {
        return configuration.getMappedStatement(OrderMapper.class.getName() + "." + method).getBoundSql(parameters);
    }

    private static Map<String, Object> parameters(AdminOrderRequests.Query query) {
        Map<String, Object> values = new HashMap<>();
        values.put("merchantId", query.merchantId());
        values.put("userId", query.userId());
        values.put("q", query.filters());
        values.put("offset", 0L);
        return values;
    }

    private static Configuration configuration() {
        Configuration configuration = new Configuration();
        configuration.addMapper(OrderMapper.class);
        return configuration;
    }
}
