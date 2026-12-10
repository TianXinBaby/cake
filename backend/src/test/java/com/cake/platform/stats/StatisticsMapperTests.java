package com.cake.platform.stats;

import java.math.BigInteger;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import com.cake.platform.dto.StatisticsRequests;
import com.cake.platform.mapper.StatisticsMapper;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;

/** Real MyBatis parsing/binding without opening a database connection; MySQL results need integration tests. */
class StatisticsMapperTests {
    @Test void salesStatementReadsOnlyOrderHeadersAndUsesCompletedHalfOpenBeijingRange() {
        BoundSql query = sql("sales", "day", BigInteger.valueOf(5));
        String sql = query.getSql();
        assertThat(sql).contains("FROM cake_order o", "o.status=3", "o.complete_time >= ?", "o.complete_time < ?",
                "o.merchant_id=?", "SUM(o.total_amount)", "COUNT(o.id)", "GROUP BY period ORDER BY period",
                "DATE_FORMAT(o.complete_time,'%Y-%m-%d')");
        assertThat(sql).doesNotContain("JOIN", "create_time", "pay_time", "${", "status=1");
        assertThat(query.getParameterMappings()).extracting(mapping -> mapping.getProperty())
                .containsExactly("range.startTime", "range.endTime", "merchantId");
    }

    @Test void unfilteredMonthlySalesDoesNotIntroduceCurrentMerchantOrProductFilters() {
        String sql = sql("sales", "month", null).getSql();
        assertThat(sql).contains("DATE_FORMAT(o.complete_time,'%Y-%m')");
        assertThat(sql).doesNotContain("merchant_id=?", "cake_merchant", "cake_product", "status=1", "FOR UPDATE");
    }

    @Test void hotProductsGroupsByProductIdentityAndChoosesSnapshotWithAllThreeTieBreakers() {
        BoundSql query = sql("hotProducts", null, BigInteger.TEN);
        assertThat(query.getSql()).contains("SUM(i.quantity) OVER(PARTITION BY i.product_id)",
                "SUM(i.subtotal) OVER(PARTITION BY i.product_id)",
                "ROW_NUMBER() OVER(PARTITION BY i.product_id ORDER BY o.complete_time DESC,o.id DESC,i.id DESC)",
                "i.product_name,i.product_spec", "m.name AS merchant_name", "JOIN cake_merchant m ON m.id=r.merchant_id",
                "WHERE r.label_rank=1", "ORDER BY r.quantity DESC,r.sales_amount DESC,r.product_id ASC LIMIT 10",
                "o.status=3", "o.complete_time >= ?", "o.complete_time < ?", "o.merchant_id=?");
        assertThat(query.getSql()).doesNotContain("cake_product", "m.status", "merchant_name AS merchant_name",
                "SUM(o.total_amount)", "create_time", "pay_time", "FOR UPDATE");
        assertThat(query.getParameterMappings()).hasSize(3);
    }

    @Test void platformHotProductsHasNoMerchantScopeUnlessRequested() {
        var query = sql("hotProducts", null, null);
        assertThat(query.getSql()).doesNotContain("o.merchant_id=?");
        assertThat(query.getParameterMappings()).extracting(mapping -> mapping.getProperty())
                .containsExactly("range.startTime", "range.endTime");
    }

    private BoundSql sql(String method, String granularity, BigInteger merchantId) {
        var configuration = new Configuration();
        configuration.setMapUnderscoreToCamelCase(true);
        configuration.addMapper(StatisticsMapper.class);
        Map<String, Object> parameters = new HashMap<>();
        parameters.put("merchantId", merchantId);
        parameters.put("granularity", granularity);
        parameters.put("range", new StatisticsRequests.DateRange(LocalDate.of(2026, 11, 1), LocalDate.of(2026, 12, 1)));
        return configuration.getMappedStatement(StatisticsMapper.class.getName() + "." + method).getBoundSql(parameters);
    }
}
