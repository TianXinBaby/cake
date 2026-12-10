package com.cake.platform.mapper;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.LocalDateTime;
import java.util.List;
import com.cake.platform.dto.OrderRequests;
import com.cake.platform.entity.AccountState;
import com.cake.platform.entity.IdempotencyRecord;
import com.cake.platform.entity.MerchantOrderState;
import com.cake.platform.entity.MerchantOrderLockRecord;
import com.cake.platform.entity.OrderItemRecord;
import com.cake.platform.entity.OrderLockRecord;
import com.cake.platform.entity.OrderRecord;
import com.cake.platform.entity.ProductOrderRecord;
import com.cake.platform.entity.ProductSkeleton;
import com.cake.platform.entity.RestockRecord;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

/**
 * Customer order persistence. Every customer statement carries the authenticated user id; shop and
 * product writes derive ownership from the selected merchant row that was locked first.
 */
@Mapper
public interface OrderMapper {
    String ORDER_COLUMNS = "o.id,o.merchant_id,o.merchant_name,o.order_no,o.user_id,o.request_id,o.request_hash,"
            + "o.total_amount,o.status,o.order_type,o.receiver,o.phone,o.address,o.remark,"
            + "o.create_time,o.expire_time,o.pay_time,o.accept_time,o.start_time,o.delivery_time,"
            + "o.ready_time,o.complete_time,o.cancel_time,o.cancel_reason,o.update_time,"
            + "m.status AS merchant_status,mu.status AS merchant_user_status";
    String ORDER_JOIN = " FROM cake_order o JOIN cake_merchant m ON m.id=o.merchant_id"
            + " JOIN sys_user mu ON mu.id=m.user_id ";

    @Select("SELECT id,role,status,token_version FROM sys_user WHERE id=#{id,jdbcType=DECIMAL} FOR UPDATE")
    AccountState lockUser(@Param("id") BigInteger id);

    @Select("SELECT CURRENT_TIMESTAMP(3)")
    LocalDateTime now();

    @Select("SELECT id,request_hash FROM cake_order WHERE user_id=#{userId,jdbcType=DECIMAL}"
            + " AND request_id=#{requestId}")
    IdempotencyRecord findByUserAndRequest(@Param("userId") BigInteger userId,
                                           @Param("requestId") String requestId);

    @Select("SELECT m.id,m.name,m.status,u.status AS account_status FROM cake_merchant m"
            + " JOIN sys_user u ON u.id=m.user_id WHERE m.id=#{id,jdbcType=DECIMAL} FOR UPDATE")
    MerchantOrderState lockMerchant(@Param("id") BigInteger id);

    @Select("<script>SELECT id,merchant_id,category_id FROM cake_product WHERE id IN"
            + "<foreach collection='ids' item='id' open='(' separator=',' close=')'>"
            + "#{id,jdbcType=DECIMAL}</foreach> ORDER BY id</script>")
    List<ProductSkeleton> productSkeletons(@Param("ids") List<BigInteger> ids);

    @Select("SELECT status FROM cake_category WHERE id=#{id,jdbcType=DECIMAL}"
            + " AND merchant_id=#{merchantId,jdbcType=DECIMAL} FOR UPDATE")
    Integer lockCategory(@Param("id") BigInteger id, @Param("merchantId") BigInteger merchantId);

    @Select("SELECT id,merchant_id,category_id,name,spec,price,stock,status FROM cake_product"
            + " WHERE id=#{id,jdbcType=DECIMAL} AND merchant_id=#{merchantId,jdbcType=DECIMAL} FOR UPDATE")
    ProductOrderRecord lockProduct(@Param("id") BigInteger id, @Param("merchantId") BigInteger merchantId);

    @Update("UPDATE cake_product SET stock=stock-#{quantity},update_time=CURRENT_TIMESTAMP(3)"
            + " WHERE id=#{id,jdbcType=DECIMAL} AND merchant_id=#{merchantId,jdbcType=DECIMAL}"
            + " AND status=1 AND stock>=#{quantity}")
    int decreaseStock(@Param("id") BigInteger id, @Param("merchantId") BigInteger merchantId,
                      @Param("quantity") int quantity);

    @Insert("INSERT INTO cake_order(merchant_id,merchant_name,order_no,user_id,request_id,request_hash,"
            + "total_amount,status,order_type,receiver,phone,address,remark,create_time,expire_time)"
            + " VALUES(#{merchantId,jdbcType=DECIMAL},#{merchantName},#{orderNo},#{userId,jdbcType=DECIMAL},"
            + "#{requestId},#{requestHash},#{totalAmount},0,#{input.orderType},#{input.receiver},"
            + "#{input.phone},#{input.address},#{input.remark},CURRENT_TIMESTAMP(3),"
            + "DATE_ADD(CURRENT_TIMESTAMP(3), INTERVAL 30 MINUTE))")
    void insertOrder(@Param("merchantId") BigInteger merchantId, @Param("merchantName") String merchantName,
                     @Param("orderNo") String orderNo, @Param("userId") BigInteger userId,
                     @Param("requestId") String requestId, @Param("requestHash") String requestHash,
                     @Param("totalAmount") BigDecimal totalAmount, @Param("input") OrderRequests.OrderCreate input);

    @Select("SELECT LAST_INSERT_ID()")
    BigInteger lastInsertId();

    @Insert("INSERT INTO cake_order_item(order_id,product_id,product_name,product_spec,price,quantity,subtotal)"
            + " VALUES(#{orderId,jdbcType=DECIMAL},#{productId,jdbcType=DECIMAL},#{productName},#{productSpec},"
            + "#{price},#{quantity},#{subtotal})")
    void insertOrderItem(@Param("orderId") BigInteger orderId, @Param("productId") BigInteger productId,
                         @Param("productName") String productName, @Param("productSpec") String productSpec,
                         @Param("price") BigDecimal price, @Param("quantity") int quantity,
                         @Param("subtotal") BigDecimal subtotal);

    @Select("<script>SELECT " + ORDER_COLUMNS + ORDER_JOIN + " WHERE o.user_id=#{userId,jdbcType=DECIMAL}"
            + "<if test='q.orderNo != null'> AND o.order_no=#{q.orderNo}</if>"
            + "<if test='q.status != null'> AND o.status=#{q.status}</if>"
            + "<if test='q.orderType != null'> AND o.order_type=#{q.orderType}</if>"
            + "<if test='q.startTime != null'> AND o.create_time &gt;= #{q.startTime}</if>"
            + "<if test='q.endTime != null'> AND o.create_time &lt; #{q.endTime}</if>"
            + " ORDER BY o.create_time DESC,o.id DESC LIMIT #{q.size} OFFSET #{offset}</script>")
    List<OrderRecord> customerOrders(@Param("userId") BigInteger userId, @Param("q") OrderRequests.OrderQuery q,
                                     @Param("offset") long offset);

    @Select("<script>SELECT COUNT(*) FROM cake_order o WHERE o.user_id=#{userId,jdbcType=DECIMAL}"
            + "<if test='q.orderNo != null'> AND o.order_no=#{q.orderNo}</if>"
            + "<if test='q.status != null'> AND o.status=#{q.status}</if>"
            + "<if test='q.orderType != null'> AND o.order_type=#{q.orderType}</if>"
            + "<if test='q.startTime != null'> AND o.create_time &gt;= #{q.startTime}</if>"
            + "<if test='q.endTime != null'> AND o.create_time &lt; #{q.endTime}</if></script>")
    long customerOrderCount(@Param("userId") BigInteger userId, @Param("q") OrderRequests.OrderQuery q);

    @Select("SELECT " + ORDER_COLUMNS + ORDER_JOIN + " WHERE o.id=#{id,jdbcType=DECIMAL}"
            + " AND o.user_id=#{userId,jdbcType=DECIMAL}")
    OrderRecord customerOrder(@Param("id") BigInteger id, @Param("userId") BigInteger userId);

    @Select("SELECT id,order_id,product_id,product_name,product_spec,price,quantity,subtotal"
            + " FROM cake_order_item WHERE order_id=#{orderId,jdbcType=DECIMAL} ORDER BY id")
    List<OrderItemRecord> orderItems(@Param("orderId") BigInteger orderId);

    @Select("SELECT id,merchant_id,user_id,status,expire_time FROM cake_order"
            + " WHERE id=#{id,jdbcType=DECIMAL} AND user_id=#{userId,jdbcType=DECIMAL} FOR UPDATE")
    OrderLockRecord lockOrderForUser(@Param("id") BigInteger id, @Param("userId") BigInteger userId);

    @Select("SELECT id,merchant_id,user_id,status,expire_time FROM cake_order"
            + " WHERE id=#{id,jdbcType=DECIMAL} FOR UPDATE")
    OrderLockRecord lockOrderForTimeout(@Param("id") BigInteger id);

    @Update("UPDATE cake_order SET status=7,pay_time=CURRENT_TIMESTAMP(3),update_time=CURRENT_TIMESTAMP(3)"
            + " WHERE id=#{id,jdbcType=DECIMAL} AND user_id=#{userId,jdbcType=DECIMAL} AND status=0"
            + " AND CURRENT_TIMESTAMP(3) < expire_time")
    int markPaid(@Param("id") BigInteger id, @Param("userId") BigInteger userId);

    @Update("UPDATE cake_order SET status=4,cancel_time=CURRENT_TIMESTAMP(3),cancel_reason=#{reason},"
            + "update_time=CURRENT_TIMESTAMP(3) WHERE id=#{id,jdbcType=DECIMAL} AND status=0")
    int cancel(@Param("id") BigInteger id, @Param("reason") String reason);

    @Select("SELECT product_id,quantity FROM cake_order_item WHERE order_id=#{orderId,jdbcType=DECIMAL}"
            + " ORDER BY product_id FOR UPDATE")
    List<RestockRecord> restockItems(@Param("orderId") BigInteger orderId);

    @Select("SELECT stock FROM cake_product WHERE id=#{productId,jdbcType=DECIMAL} FOR UPDATE")
    Integer lockStockForRestoration(@Param("productId") BigInteger productId);

    @Update("UPDATE cake_product SET stock=stock+#{quantity},update_time=CURRENT_TIMESTAMP(3)"
            + " WHERE id=#{productId,jdbcType=DECIMAL} AND #{quantity}>0"
            + " AND stock+#{quantity} BETWEEN 0 AND 2147483647")
    int restock(@Param("productId") BigInteger productId, @Param("quantity") long quantity);

    @Select("SELECT id FROM cake_order WHERE status=0 AND expire_time<=CURRENT_TIMESTAMP(3)"
            + " ORDER BY expire_time,id LIMIT 500")
    List<BigInteger> timeoutCandidates();

    @Select("SELECT id FROM cake_merchant WHERE user_id=#{userId,jdbcType=DECIMAL}")
    BigInteger merchantIdOfUser(@Param("userId") BigInteger userId);

    String MERCHANT_ORDER_FILTER = " WHERE o.merchant_id=#{merchantId,jdbcType=DECIMAL}"
            + "<if test='userId != null'> AND o.user_id=#{userId,jdbcType=DECIMAL}</if>"
            + "<if test='q.orderNo != null'> AND o.order_no=#{q.orderNo}</if>"
            + "<if test='q.status != null'> AND o.status=#{q.status}</if>"
            + "<if test='q.orderType != null'> AND o.order_type=#{q.orderType}</if>"
            + "<if test='q.startTime != null'> AND o.create_time &gt;= #{q.startTime}</if>"
            + "<if test='q.endTime != null'> AND o.create_time &lt; #{q.endTime}</if>";

    @Select("<script>SELECT " + ORDER_COLUMNS + ORDER_JOIN + MERCHANT_ORDER_FILTER
            + " ORDER BY o.create_time DESC,o.id DESC LIMIT #{q.size} OFFSET #{offset}</script>")
    List<OrderRecord> merchantOrders(@Param("merchantId") BigInteger merchantId,
            @Param("userId") BigInteger userId, @Param("q") OrderRequests.OrderQuery query,
            @Param("offset") long offset);

    @Select("<script>SELECT COUNT(*) FROM cake_order o" + MERCHANT_ORDER_FILTER + "</script>")
    long merchantOrderCount(@Param("merchantId") BigInteger merchantId,
            @Param("userId") BigInteger userId, @Param("q") OrderRequests.OrderQuery query);

    @Select("SELECT " + ORDER_COLUMNS + ORDER_JOIN + " WHERE o.id=#{id,jdbcType=DECIMAL}"
            + " AND o.merchant_id=#{merchantId,jdbcType=DECIMAL}")
    OrderRecord merchantOrder(@Param("id") BigInteger id, @Param("merchantId") BigInteger merchantId);

    String ADMIN_ORDER_FILTER = " WHERE 1=1"
            + "<if test='merchantId != null'> AND o.merchant_id=#{merchantId,jdbcType=DECIMAL}</if>"
            + "<if test='userId != null'> AND o.user_id=#{userId,jdbcType=DECIMAL}</if>"
            + "<if test='q.orderNo != null'> AND o.order_no=#{q.orderNo}</if>"
            + "<if test='q.status != null'> AND o.status=#{q.status}</if>"
            + "<if test='q.orderType != null'> AND o.order_type=#{q.orderType}</if>"
            + "<if test='q.startTime != null'> AND o.create_time &gt;= #{q.startTime}</if>"
            + "<if test='q.endTime != null'> AND o.create_time &lt; #{q.endTime}</if>";

    @Select("<script>SELECT " + ORDER_COLUMNS + ORDER_JOIN + ADMIN_ORDER_FILTER
            + " ORDER BY o.create_time DESC,o.id DESC LIMIT #{q.size} OFFSET #{offset}</script>")
    List<OrderRecord> adminOrders(@Param("merchantId") BigInteger merchantId,
            @Param("userId") BigInteger userId, @Param("q") OrderRequests.OrderQuery query,
            @Param("offset") long offset);

    @Select("<script>SELECT COUNT(*) FROM cake_order o" + ADMIN_ORDER_FILTER + "</script>")
    long adminOrderCount(@Param("merchantId") BigInteger merchantId,
            @Param("userId") BigInteger userId, @Param("q") OrderRequests.OrderQuery query);

    @Select("SELECT " + ORDER_COLUMNS + ORDER_JOIN + " WHERE o.id=#{id,jdbcType=DECIMAL}")
    OrderRecord adminOrder(@Param("id") BigInteger id);

    @Select("SELECT id,merchant_id,status,order_type FROM cake_order WHERE id=#{id,jdbcType=DECIMAL}"
            + " AND merchant_id=#{merchantId,jdbcType=DECIMAL} FOR UPDATE")
    MerchantOrderLockRecord lockOrderForMerchant(@Param("id") BigInteger id,
            @Param("merchantId") BigInteger merchantId);

    @Update("UPDATE cake_order SET status=1,accept_time=CURRENT_TIMESTAMP(3),update_time=CURRENT_TIMESTAMP(3)"
            + " WHERE id=#{id,jdbcType=DECIMAL} AND merchant_id=#{merchantId,jdbcType=DECIMAL}"
            + " AND status=7 AND accept_time IS NULL")
    int acceptForMerchant(@Param("id") BigInteger id, @Param("merchantId") BigInteger merchantId);

    @Update("UPDATE cake_order SET status=4,cancel_time=CURRENT_TIMESTAMP(3),cancel_reason=#{reason},"
            + "update_time=CURRENT_TIMESTAMP(3) WHERE id=#{id,jdbcType=DECIMAL}"
            + " AND merchant_id=#{merchantId,jdbcType=DECIMAL} AND status=#{expectedStatus}"
            + " AND status IN (0,7,1) AND cancel_time IS NULL")
    int cancelForMerchant(@Param("id") BigInteger id, @Param("merchantId") BigInteger merchantId,
            @Param("expectedStatus") int expectedStatus, @Param("reason") String reason);

    @Update("<script>UPDATE cake_order SET status=#{target},update_time=CURRENT_TIMESTAMP(3),"
            + "<choose><when test='target == 5'>start_time=CURRENT_TIMESTAMP(3)</when>"
            + "<when test='target == 2'>delivery_time=CURRENT_TIMESTAMP(3)</when>"
            + "<when test='target == 6'>ready_time=CURRENT_TIMESTAMP(3)</when>"
            + "<otherwise>complete_time=CURRENT_TIMESTAMP(3)</otherwise></choose>"
            + " WHERE id=#{id,jdbcType=DECIMAL} AND merchant_id=#{merchantId,jdbcType=DECIMAL}"
            + " AND status=#{expectedStatus} AND ("
            + "(#{expectedStatus}=1 AND #{target}=5 AND start_time IS NULL)"
            + " OR (#{expectedStatus}=5 AND #{target}=2 AND order_type=1 AND delivery_time IS NULL)"
            + " OR (#{expectedStatus}=5 AND #{target}=6 AND order_type=2 AND ready_time IS NULL)"
            + " OR (#{expectedStatus}=2 AND #{target}=3 AND order_type=1 AND complete_time IS NULL)"
            + " OR (#{expectedStatus}=6 AND #{target}=3 AND order_type=2 AND complete_time IS NULL))</script>")
    int advanceForMerchant(@Param("id") BigInteger id, @Param("merchantId") BigInteger merchantId,
            @Param("expectedStatus") int expectedStatus, @Param("target") int target);
}
