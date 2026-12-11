package com.cake.platform.mapper;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.List;
import com.cake.platform.dto.StatisticsRequests;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/** Read-only statistics on the six existing tables. No current product/category/status joins. */
@Mapper
public interface StatisticsMapper {
    String COMPLETED = " WHERE o.status=3 AND o.complete_time &gt;= #{range.startTime}"
            + " AND o.complete_time &lt; #{range.endTime}"
            + "<if test='merchantId != null'> AND o.merchant_id=#{merchantId,jdbcType=DECIMAL}</if>";

    // One statement reads each order exactly once. Totals are derived from these same bucket rows.
    @Select("<script>SELECT "
            + "<choose><when test='granularity == \"month\"'>DATE_FORMAT(o.complete_time,'%Y-%m')</when>"
            + "<otherwise>DATE_FORMAT(o.complete_time,'%Y-%m-%d')</otherwise></choose> AS period,"
            + " SUM(o.total_amount) AS sales_amount,COUNT(o.id) AS order_count FROM cake_order o"
            + COMPLETED + " GROUP BY period ORDER BY period</script>")
    List<SalesBucket> sales(@Param("merchantId") BigInteger merchantId, @Param("granularity") String granularity,
            @Param("range") StatisticsRequests.DateRange range);

    // MySQL 8 windows keep the product-id aggregate and its latest historical label together.
    // merchant name is deliberately joined AFTER ranking, and never participates in grouping.
    @Select("<script>SELECT r.merchant_id,m.name AS merchant_name,r.product_id,r.product_name,"
            + "r.product_spec,r.quantity,r.sales_amount FROM ("
            + "SELECT o.merchant_id,i.product_id,i.product_name,i.product_spec,"
            + "SUM(i.quantity) OVER(PARTITION BY i.product_id) AS quantity,"
            + "SUM(i.subtotal) OVER(PARTITION BY i.product_id) AS sales_amount,"
            + "ROW_NUMBER() OVER(PARTITION BY i.product_id ORDER BY o.complete_time DESC,"
            + "o.id DESC,i.id DESC) AS label_rank"
            + " FROM cake_order o JOIN cake_order_item i ON i.order_id=o.id" + COMPLETED
            + ") r JOIN cake_merchant m ON m.id=r.merchant_id WHERE r.label_rank=1"
            + " ORDER BY r.quantity DESC,r.sales_amount DESC,r.product_id ASC LIMIT 10</script>")
    List<HotProduct> hotProducts(@Param("merchantId") BigInteger merchantId,
            @Param("range") StatisticsRequests.DateRange range);

    record SalesBucket(String period, BigDecimal salesAmount, long orderCount) { }
    record HotProduct(BigInteger merchantId, String merchantName, BigInteger productId, String productName,
                      String productSpec, long quantity, BigDecimal salesAmount) { }
}
