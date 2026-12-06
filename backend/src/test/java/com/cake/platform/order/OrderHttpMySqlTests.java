package com.cake.platform.order;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.security.SecureRandom;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Types;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.security.JwtService;
import com.cake.platform.service.order.OrderService;
import com.cake.platform.service.order.OrderTimeoutService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.SqlParameterValue;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * Real MySQL and HTTP coverage for the customer order module (API-06, 23~26 and ORDER-06).
 * Fixtures are limited to exact accounts/shops created by this class and are removed afterwards.
 */
@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("mysql-test")
@EnabledIfEnvironmentVariable(named = "CAKE_MYSQL_TEST_ENABLED", matches = "true")
class OrderHttpMySqlTests {
    private static final List<String> TABLES = List.of("sys_user", "cake_merchant", "cake_category",
            "cake_product", "cake_order", "cake_order_item");
    private static final String PASSWORD = "Fixture!Pass42";
    private static final String HASH = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(10)
            .encode(PASSWORD);
    private static final String SECRET = randomSecret();

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired JwtService jwt;
    @Autowired OrderService orders;
    @Autowired OrderTimeoutService timeouts;

    private final List<BigInteger> ownedShops = new ArrayList<>();
    private final List<BigInteger> ownedUsers = new ArrayList<>();
    private final List<BigInteger> ownedOrders = new ArrayList<>();
    private Map<String, Long> before;

    @DynamicPropertySource static void isolated(DynamicPropertyRegistry properties) {
        String test = System.getenv("DB_TEST_NAME");
        if (test == null || !test.matches("[A-Za-z][A-Za-z0-9_]*_test")
                || test.equals(System.getenv().getOrDefault("DB_NAME", "cake_order_system")))
            throw new IllegalStateException("订单测试仅允许显式独立_test数据库");
        properties.add("cake.security.jwt-secret-base64", () -> SECRET);
    }

    @BeforeEach void setup() {
        assertThat(jdbc.queryForObject("SELECT DATABASE()", String.class)).isEqualTo(System.getenv("DB_TEST_NAME"));
        assertThat(jdbc.queryForObject("SELECT VERSION()", String.class)).startsWith("8.0");
        before = counts();
    }

    @AfterEach void cleanOwnedFixturesOnly() {
        try {
            for (BigInteger order : ownedOrders) {
                update("DELETE FROM cake_order_item WHERE order_id=?", order);
                update("DELETE FROM cake_order WHERE id=?", order);
            }
            for (BigInteger shop : ownedShops) {
                update("DELETE FROM cake_order_item WHERE order_id IN"
                        + " (SELECT id FROM cake_order WHERE merchant_id=?)", shop);
                update("DELETE FROM cake_order WHERE merchant_id=?", shop);
                update("DELETE FROM cake_product WHERE merchant_id=?", shop);
                update("DELETE FROM cake_category WHERE merchant_id=?", shop);
            }
            for (BigInteger shop : ownedShops) { update("DELETE FROM cake_merchant WHERE id=?", shop); }
            for (BigInteger user : ownedUsers) { update("DELETE FROM sys_user WHERE id=?", user); }
        } finally {
            if (before != null) {
                assertThat(counts()).as("all six tables preserved after owned-ID cleanup").isEqualTo(before);
            }
        }
    }

    @Test void createPersistsSnapshotsDeductsStockAndReplaysWithoutSecondDeduction() throws Exception {
        Merchant shop = merchant("订单A店");
        Customer customer = customer();
        Category category = category(shop.shop(), "订单分类", 1);
        BigInteger first = product(shop.shop(), category, "草莓蛋糕", "6寸", "128.00", 5, 1);
        BigInteger second = product(shop.shop(), category, "巧克力蛋糕", "8寸", "50.00", 3, 1);
        String requestId = UUID.randomUUID().toString();
        Map<String, Object> body = orderBody(requestId, shop.shop(), List.of(
                item(first, 2), item(second, 1)), 1, "测试路1号");

        JsonNode created = request(bearer(post("/api/orders"), customer), body, 201, 200).path("data");
        BigInteger orderId = new BigInteger(created.path("id").asText());
        ownedOrders.add(orderId);
        assertThat(created.path("requestId").asText()).isEqualTo(requestId);
        assertThat(created.path("replayed").asBoolean()).isFalse();
        assertThat(created.path("status").asInt()).isZero();
        assertThat(created.path("statusName").asText()).isEqualTo("待付款");
        assertThat(created.path("totalAmount").asText()).isEqualTo("306.00");
        assertThat(created.path("merchantName").asText()).isEqualTo("订单A店");
        assertThat(created.path("items").size()).isEqualTo(2);
        assertThat(created.path("allowedActions").toString()).contains("pay").contains("cancel");
        assertThat(created.path("expireTime").asText()).matches(".*\\.\\d{3}\\+08:00");
        assertThat(stock(first)).isEqualTo(3);
        assertThat(stock(second)).isEqualTo(2);

        JsonNode replay = request(bearer(post("/api/orders"), customer), body, 200, 200).path("data");
        assertThat(replay.path("id").asText()).isEqualTo(orderId.toString());
        assertThat(replay.path("replayed").asBoolean()).isTrue();
        assertThat(stock(first)).isEqualTo(3);
        assertThat(stock(second)).isEqualTo(2);

        Map<String, Object> changed = orderBody(requestId, shop.shop(), List.of(item(first, 1)), 1, "测试路1号");
        request(bearer(post("/api/orders"), customer), changed, 409, 40907);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM cake_order WHERE user_id=?",
                Long.class, decimal(customer.id()))).isEqualTo(1);
    }

    @Test void createRejectsMixedShopOffShelfDisabledCategoryAndInsufficientStock() throws Exception {
        Merchant a = merchant("订单隔离A店");
        Merchant b = merchant("订单隔离B店");
        Customer customer = customer();
        Category aCategory = category(a.shop(), "A分类", 1);
        Category bCategory = category(b.shop(), "B分类", 1);
        BigInteger aProduct = product(a.shop(), aCategory, "A商品", "标准份", "10.00", 2, 1);
        BigInteger bProduct = product(b.shop(), bCategory, "B商品", "标准份", "10.00", 2, 1);

        request(bearer(post("/api/orders"), customer),
                orderBody(UUID.randomUUID().toString(), a.shop(), List.of(item(aProduct, 1), item(bProduct, 1)),
                        2, null), 400, 40001);

        update("UPDATE cake_product SET status=0 WHERE id=?", aProduct);
        request(bearer(post("/api/orders"), customer),
                orderBody(UUID.randomUUID().toString(), a.shop(), List.of(item(aProduct, 1)), 2, null),
                409, 40902);

        update("UPDATE cake_product SET status=1 WHERE id=?", aProduct);
        update("UPDATE cake_category SET status=0 WHERE id=?", aCategory.id());
        request(bearer(post("/api/orders"), customer),
                orderBody(UUID.randomUUID().toString(), a.shop(), List.of(item(aProduct, 1)), 2, null),
                409, 40913);

        update("UPDATE cake_category SET status=1 WHERE id=?", aCategory.id());
        update("UPDATE cake_product SET stock=0 WHERE id=?", aProduct);
        JsonNode insufficient = request(bearer(post("/api/orders"), customer),
                orderBody(UUID.randomUUID().toString(), a.shop(), List.of(item(aProduct, 1)), 2, null),
                409, 40903);
        assertThat(insufficient.path("data").path("productId").asText()).isEqualTo(aProduct.toString());
        assertThat(insufficient.path("data").path("stock").asInt()).isZero();

        Map<String, Object> pickupWithAddress = orderBody(UUID.randomUUID().toString(), a.shop(),
                List.of(item(aProduct, 1)), 2, "不应填写");
        request(bearer(post("/api/orders"), customer), pickupWithAddress, 400, 40001);
    }

    @Test void queryIsCustomerOwnedAndSupportsServerPagination() throws Exception {
        Merchant shop = merchant("订单查询店");
        Customer owner = customer();
        Customer other = customer();
        Category category = category(shop.shop(), "查询分类", 1);
        BigInteger product = product(shop.shop(), category, "查询蛋糕", "标准份", "20.00", 5, 1);
        BigInteger orderId = create(owner, shop.shop(), List.of(item(product, 1)), 2, null);

        JsonNode list = request(bearer(get("/api/orders"), owner), null, 200, 200).path("data");
        assertThat(list.path("total").asLong()).isEqualTo(1);
        JsonNode record = list.path("records").get(0);
        assertThat(record.path("id").asText()).isEqualTo(orderId.toString());
        assertThat(record.has("userId")).isFalse();
        assertThat(record.path("merchantName").asText()).isEqualTo("订单查询店");

        JsonNode detail = request(bearer(get("/api/orders/" + orderId), owner), null, 200, 200).path("data");
        assertThat(detail.path("items").size()).isEqualTo(1);
        assertThat(detail.path("items").get(0).path("productName").asText()).isEqualTo("查询蛋糕");
        assertThat(detail.has("requestHash")).isFalse();

        request(bearer(get("/api/orders/" + orderId), other), null, 404, 40402);
        request(bearer(get("/api/orders").param("userId", owner.id().toString()), owner), null, 403, 40302);
        request(bearer(get("/api/orders").param("startTime", "2026-01-01T00:00:00.000+08:00"), owner),
                null, 400, 40001);
        request(bearer(get("/api/orders/" + orderId).param("unknown", "1"), owner), null, 400, 40001);
    }

    @Test void paymentThrowsBusinessCodesAndOnlyWritesPayTimeOnce() throws Exception {
        Merchant shop = merchant("订单支付店");
        Customer customer = customer();
        Category category = category(shop.shop(), "支付分类", 1);
        BigInteger product = product(shop.shop(), category, "支付蛋糕", "标准份", "30.00", 2, 1);
        BigInteger orderId = create(customer, shop.shop(), List.of(item(product, 1)), 2, null);

        JsonNode paid = request(bearer(post("/api/orders/" + orderId + "/payment"), customer),
                Map.of("result", "success"), 200, 200).path("data");
        assertThat(paid.path("status").asInt()).isEqualTo(7);
        assertThat(paid.path("statusName").asText()).isEqualTo("待接单");
        assertThat(paid.path("payTime").isNull()).isFalse();
        assertThat(paid.path("acceptTime").isNull()).isTrue();
        assertThat(paid.path("allowedActions").isEmpty()).isTrue();
        assertThat(stock(product)).isEqualTo(1);

        request(bearer(post("/api/orders/" + orderId + "/payment"), customer),
                Map.of("result", "success"), 409, 40904);

        BigInteger second = create(customer, shop.shop(), List.of(item(product, 1)), 2, null);
        request(bearer(post("/api/orders/" + second + "/payment"), customer),
                Map.of("result", "fail"), 409, 40914);
        JsonNode failed = request(bearer(get("/api/orders/" + second), customer), null, 200, 200).path("data");
        assertThat(failed.path("status").asInt()).isZero();
        assertThat(failed.path("payTime").isNull()).isTrue();
    }

    @Test void cancelRestoresEveryOriginalLineOnceAndOnlyForPendingOrders() throws Exception {
        Merchant shop = merchant("订单取消店");
        Customer customer = customer();
        Category category = category(shop.shop(), "取消分类", 1);
        BigInteger first = product(shop.shop(), category, "取消蛋糕A", "标准份", "20.00", 4, 1);
        BigInteger second = product(shop.shop(), category, "取消蛋糕B", "标准份", "30.00", 4, 1);
        BigInteger orderId = create(customer, shop.shop(), List.of(item(first, 2), item(second, 1)), 2, null);

        JsonNode cancelled = request(bearer(post("/api/orders/" + orderId + "/cancel"), customer),
                Map.of("reason", "临时有事"), 200, 200).path("data");
        assertThat(cancelled.path("status").asInt()).isEqualTo(4);
        assertThat(cancelled.path("cancelReason").asText()).isEqualTo("临时有事");
        assertThat(stock(first)).isEqualTo(4);
        assertThat(stock(second)).isEqualTo(4);

        request(bearer(post("/api/orders/" + orderId + "/cancel"), customer),
                Map.of("reason", "再次取消"), 409, 40905);

        BigInteger paid = create(customer, shop.shop(), List.of(item(first, 1)), 2, null);
        request(bearer(post("/api/orders/" + paid + "/payment"), customer),
                Map.of("result", "success"), 200, 200);
        request(bearer(post("/api/orders/" + paid + "/cancel"), customer),
                Map.of("reason", "已支付后取消"), 409, 40906);
    }

    @Test void timeoutPaymentCancelsAndRestoresInTheSameCommit() throws Exception {
        Merchant shop = merchant("订单超时店");
        Customer customer = customer();
        Category category = category(shop.shop(), "超时分类", 1);
        BigInteger product = product(shop.shop(), category, "超时蛋糕", "标准份", "40.00", 3, 1);
        BigInteger orderId = create(customer, shop.shop(), List.of(item(product, 1)), 2, null);
        update("UPDATE cake_order SET create_time=DATE_SUB(CURRENT_TIMESTAMP(3),INTERVAL 31 MINUTE),"
                + "expire_time=DATE_SUB(CURRENT_TIMESTAMP(3),INTERVAL 1 MINUTE) WHERE id=?", orderId);

        request(bearer(post("/api/orders/" + orderId + "/payment"), customer),
                Map.of("result", "success"), 409, 40908);
        JsonNode detail = request(bearer(get("/api/orders/" + orderId), customer), null, 200, 200).path("data");
        assertThat(detail.path("status").asInt()).isEqualTo(4);
        assertThat(detail.path("cancelReason").asText()).isEqualTo(OrderService.TIMEOUT_REASON);
        assertThat(stock(product)).isEqualTo(3);
        assertThat(orders.cancelTimeout(orderId)).isFalse();

        BigInteger second = create(customer, shop.shop(), List.of(item(product, 1)), 2, null);
        update("UPDATE cake_order SET create_time=DATE_SUB(CURRENT_TIMESTAMP(3),INTERVAL 31 MINUTE),"
                + "expire_time=DATE_SUB(CURRENT_TIMESTAMP(3),INTERVAL 1 MINUTE) WHERE id=?", second);
        assertThat(timeouts.scan()).isGreaterThanOrEqualTo(1);
        assertThat(orderStatus(second)).isEqualTo(4);
        assertThat(stock(product)).isEqualTo(3);
    }

    @Test void disabledMerchantBlocksNewOrdersAndCancelsPendingPayment() throws Exception {
        Merchant shop = merchant("订单停用店");
        Customer customer = customer();
        Category category = category(shop.shop(), "停用分类", 1);
        BigInteger product = product(shop.shop(), category, "停用蛋糕", "标准份", "50.00", 2, 1);
        BigInteger orderId = create(customer, shop.shop(), List.of(item(product, 1)), 2, null);

        update("UPDATE sys_user SET status=0 WHERE id=?", shop.userId());
        request(bearer(post("/api/orders/" + orderId + "/payment"), customer),
                Map.of("result", "success"), 409, 40915);
        JsonNode detail = request(bearer(get("/api/orders/" + orderId), customer), null, 200, 200).path("data");
        assertThat(detail.path("status").asInt()).isEqualTo(4);
        assertThat(detail.path("cancelReason").asText()).isEqualTo(OrderService.MERCHANT_UNAVAILABLE_REASON);
        assertThat(stock(product)).isEqualTo(2);

        request(bearer(post("/api/orders"), customer),
                orderBody(UUID.randomUUID().toString(), shop.shop(), List.of(item(product, 1)), 2, null),
                409, 40915);
    }

    // ---------- helpers ----------

    private Merchant merchant(String name) {
        String phone = absentPhone();
        BigInteger userId = insert("sys_user", "INSERT INTO sys_user(username,password,nickname,phone,role)"
                + " VALUES(?,?,?,?, 'MERCHANT')", phone, HASH, "订单测试商家", phone);
        ownedUsers.add(userId);
        BigInteger shop = insert("cake_merchant", "INSERT INTO cake_merchant(user_id,name,phone,address)"
                + " VALUES(?,?,?,?)", userId, name, absentPhone(), "订单测试地址");
        ownedShops.add(shop);
        return new Merchant(userId, shop);
    }

    private Customer customer() {
        String phone = absentPhone();
        BigInteger id = insert("sys_user", "INSERT INTO sys_user(username,password,nickname,phone,role)"
                + " VALUES(?,?,?,?, 'CUSTOMER')", phone, HASH, "订单测试顾客", phone);
        ownedUsers.add(id);
        return new Customer(id, phone);
    }

    private Category category(BigInteger shop, String name, int sort) {
        return new Category(insert("cake_category", "INSERT INTO cake_category(merchant_id,name,sort,status)"
                + " VALUES(?,?,?,1)", shop, name, sort));
    }

    private BigInteger product(BigInteger shop, Category category, String name, String spec, String price,
                               int stock, int status) {
        return insert("cake_product", "INSERT INTO cake_product(merchant_id,category_id,name,spec,price,stock,"
                + "description,status) VALUES(?,?,?,?,?,?,'订单测试商品',?)",
                shop, category.id(), name, spec, new BigDecimal(price), stock, status);
    }

    private BigInteger create(Customer customer, BigInteger shop, List<Map<String, Object>> items, int type,
                              String address) throws Exception {
        String requestId = UUID.randomUUID().toString();
        JsonNode data = request(bearer(post("/api/orders"), customer),
                orderBody(requestId, shop, items, type, address), 201, 200).path("data");
        BigInteger id = new BigInteger(data.path("id").asText());
        ownedOrders.add(id);
        return id;
    }

    private Map<String, Object> orderBody(String requestId, BigInteger shop, List<Map<String, Object>> items,
                                          int type, String address) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("requestId", requestId);
        body.put("merchantId", shop.toString());
        body.put("items", items);
        body.put("orderType", type);
        body.put("receiver", "测试联系人");
        body.put("phone", "13800138000");
        body.put("address", address);
        body.put("remark", "少糖");
        return body;
    }

    private Map<String, Object> item(BigInteger product, int quantity) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("productId", product.toString());
        item.put("quantity", quantity);
        return item;
    }

    private JsonNode request(MockHttpServletRequestBuilder builder, Object payload, int status, int code)
            throws Exception {
        MvcResult result = perform(builder, payload);
        assertThat(result.getResponse().getStatus()).as("HTTP").isEqualTo(status);
        JsonNode body = json.readTree(result.getResponse().getContentAsByteArray());
        assertThat(body.path("code").asInt()).as("business code").isEqualTo(code);
        assertThat(body.size()).isEqualTo(3);
        return body;
    }

    private MvcResult perform(MockHttpServletRequestBuilder builder, Object payload) throws Exception {
        if (payload != null) {
            builder.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(payload));
        }
        return mvc.perform(builder).andReturn();
    }

    private MockHttpServletRequestBuilder bearer(MockHttpServletRequestBuilder builder, Customer customer) {
        return builder.header("Authorization", "Bearer " + jwt.issue(
                new AuthPrincipal(customer.id(), "CUSTOMER", 0, null)).token());
    }

    private BigInteger insert(String table, String sql, Object... values) {
        var key = new GeneratedKeyHolder();
        jdbc.update(connection -> {
            PreparedStatement statement = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
            for (int i = 0; i < values.length; i++) {
                if (values[i] instanceof BigInteger integer) {
                    statement.setBigDecimal(i + 1, new BigDecimal(integer));
                } else if (values[i] instanceof BigDecimal decimal) {
                    statement.setBigDecimal(i + 1, decimal);
                } else if (values[i] == null) {
                    statement.setNull(i + 1, Types.VARCHAR);
                } else {
                    statement.setObject(i + 1, values[i]);
                }
            }
            return statement;
        }, key);
        return new BigInteger(Objects.requireNonNull(key.getKey()).toString());
    }

    private int stock(BigInteger product) {
        return jdbc.queryForObject("SELECT stock FROM cake_product WHERE id=?", Integer.class, decimal(product));
    }

    private int orderStatus(BigInteger order) {
        return jdbc.queryForObject("SELECT status FROM cake_order WHERE id=?", Integer.class, decimal(order));
    }

    private int update(String sql, Object... values) {
        return jdbc.update(sql, Arrays.stream(values).map(OrderHttpMySqlTests::decimal).toArray());
    }

    private static Object decimal(Object value) {
        return value instanceof BigInteger integer
                ? new SqlParameterValue(Types.DECIMAL, new BigDecimal(integer)) : value;
    }

    private Map<String, Long> counts() {
        Map<String, Long> counts = new LinkedHashMap<>();
        TABLES.forEach(table -> counts.put(table,
                jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Long.class)));
        return counts;
    }

    private String absentPhone() {
        String phone;
        do {
            phone = "139" + String.format("%08d",
                    Math.floorMod(UUID.randomUUID().getLeastSignificantBits(), 100_000_000L));
        } while (jdbc.queryForObject("SELECT COUNT(*) FROM sys_user WHERE username=? OR phone=?", Long.class,
                phone, phone) != 0);
        return phone;
    }

    private static String randomSecret() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return Base64.getEncoder().encodeToString(bytes);
    }

    private record Merchant(BigInteger userId, BigInteger shop) { }
    private record Customer(BigInteger id, String phone) { }
    private record Category(BigInteger id) { }
}
