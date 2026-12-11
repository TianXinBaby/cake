package com.cake.platform.order;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.security.SecureRandom;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.dto.CatalogRequests;
import com.cake.platform.mapper.CatalogMapper;
import com.cake.platform.mapper.OrderMapper;
import com.cake.platform.security.AuthFailure;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.security.JwtService;
import com.cake.platform.service.order.MerchantOrderService;
import com.cake.platform.service.catalog.MerchantCatalogService;
import com.cake.platform.service.order.OrderService;
import com.cake.platform.service.order.OrderTimeoutService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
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
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** Real MySQL HTTP, rollback and concurrent state transitions; only owned fixture rows are removed. */
@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("mysql-test")
@EnabledIfEnvironmentVariable(named = "CAKE_MYSQL_TEST_ENABLED", matches = "true")
class MerchantOrderHttpMySqlTests {
    private static final List<String> TABLES = List.of("sys_user", "cake_merchant", "cake_category",
            "cake_product", "cake_order", "cake_order_item");
    private static final String HASH = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(10)
            .encode(UUID.randomUUID().toString());
    private static final String SECRET = randomSecret();

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired JwtService jwt;
    @Autowired OrderService customerOrders;
    @Autowired OrderTimeoutService timeouts;
    @Autowired MerchantOrderService merchantOrders;
    @Autowired OrderMapper mapper;
    @Autowired CatalogMapper catalogMapper;
    @Autowired PlatformTransactionManager transactions;

    private final List<BigInteger> ownedShops = new ArrayList<>();
    private final List<BigInteger> ownedUsers = new ArrayList<>();
    private Map<String, Long> before;

    @DynamicPropertySource static void isolated(DynamicPropertyRegistry properties) {
        String test = System.getenv("DB_TEST_NAME");
        if (test == null || !test.matches("[A-Za-z][A-Za-z0-9_]*_test")
                || test.equals(System.getenv().getOrDefault("DB_NAME", "cake_order_system"))) {
            throw new IllegalStateException("商家订单测试仅允许显式独立_test数据库");
        }
        properties.add("cake.security.jwt-secret-base64", () -> SECRET);
        properties.add("spring.datasource.hikari.maximum-pool-size", () -> 4);
    }

    @BeforeEach void setup() {
        assertThat(jdbc.queryForObject("SELECT DATABASE()", String.class)).isEqualTo(System.getenv("DB_TEST_NAME"));
        assertThat(jdbc.queryForObject("SELECT VERSION()", String.class)).startsWith("8.0");
        before = counts();
    }

    @AfterEach void cleanOwnedFixturesOnly() {
        try {
            for (BigInteger shop : ownedShops) {
                update("DELETE FROM cake_order_item WHERE order_id IN (SELECT id FROM cake_order WHERE merchant_id=?)", shop);
                update("DELETE FROM cake_order WHERE merchant_id=?", shop);
                update("DELETE FROM cake_product WHERE merchant_id=?", shop);
                update("DELETE FROM cake_category WHERE merchant_id=?", shop);
                update("DELETE FROM cake_merchant WHERE id=?", shop);
            }
            for (BigInteger user : ownedUsers) { update("DELETE FROM sys_user WHERE id=?", user); }
        } finally {
            if (before != null) { assertThat(counts()).as("six tables preserved after exact fixture cleanup").isEqualTo(before); }
        }
    }

    @Test void listIsStoreOwnedPagedAndCombinesEveryQOrderConditionWithUserIdUsingAnd() throws Exception {
        Fixture first = fixture(1, 7);
        create(first.customer(), first.shop(), first.first(), first.second(), 2);
        Fixture otherShop = fixture(1, 7);
        JsonNode original = detail(first);
        OffsetDateTime created = OffsetDateTime.parse(original.path("createTime").asText());

        JsonNode page = request(bearer(get("/api/merchant/orders"), first.shop().principal())
                .param("page", "1").param("size", "1"), null, 200, 200).path("data");
        assertThat(page.path("total").asLong()).isEqualTo(2);
        assertThat(page.path("records").size()).isEqualTo(1);
        assertThat(page.path("records").get(0).path("merchantId").asText()).isEqualTo(first.shop().id().toString());
        assertThat(page.path("records").get(0).has("items")).isFalse();
        assertThat(page.path("records").get(0).path("userId").asText()).isEqualTo(first.customer().userId().toString());

        var filters = get("/api/merchant/orders").param("orderNo", original.path("orderNo").asText())
                .param("status", "7").param("orderType", "1")
                .param("userId", first.customer().userId().toString())
                .param("startTime", created.minusDays(1).toString()).param("endTime", created.plusDays(1).toString());
        JsonNode combined = request(bearer(filters, first.shop().principal()), null, 200, 200).path("data");
        assertThat(combined.path("total").asLong()).isEqualTo(1);
        assertThat(combined.path("records").get(0).path("id").asText()).isEqualTo(first.order().toString());
        assertThat(request(bearer(get("/api/merchant/orders").param("orderNo", original.path("orderNo").asText())
                .param("status", "0"), first.shop().principal()), null, 200, 200).path("data").path("total").asLong()).isZero();
        assertThat(request(bearer(get("/api/merchant/orders").param("userId", otherShop.customer().userId().toString()),
                first.shop().principal()), null, 200, 200).path("data").path("total").asLong()).isZero();
        assertThat(request(bearer(get("/api/merchant/orders").param("page", Long.toString(Long.MAX_VALUE))
                .param("size", "100"), first.shop().principal()), null, 200, 200)
                .path("data").path("records")).isEmpty();
        request(bearer(get("/api/merchant/orders").param("merchantId", otherShop.shop().id().toString()),
                first.shop().principal()), null, 403, 40302);
        JsonNode invalid = request(bearer(get("/api/merchant/orders").param("userId", "0"), first.shop().principal()),
                null, 400, 40001);
        assertThat(invalid.path("data").path("fieldErrors").has("userId")).isTrue();
    }

    @Test void detailsExposeSnapshotsAndLifecycleOnlyForCurrentStoreAndRejectOtherRoles() throws Exception {
        Fixture own = fixture(1, 7);
        Fixture foreign = fixture(2, 7);
        JsonNode detail = detail(own);
        assertThat(detail.path("items").size()).isEqualTo(2);
        assertThat(detail.path("items").get(0).path("productName").asText()).isEqualTo("商家测试草莓蛋糕");
        assertThat(detail.path("address").asText()).isEqualTo("订单测试地址1号");
        assertThat(detail.path("userId").asText()).isEqualTo(own.customer().userId().toString());
        for (String time : List.of("payTime", "acceptTime", "startTime", "deliveryTime", "readyTime",
                "completeTime", "cancelTime", "expireTime", "updateTime")) { assertThat(detail.has(time)).isTrue(); }
        assertThat(detail.has("requestHash")).isFalse();
        assertThat(detail.has("requestId")).isFalse();
        assertThat(detail.has("replayed")).isFalse();
        request(bearer(get("/api/merchant/orders/" + foreign.order()), own.shop().principal()), null, 404, 40402);
        request(bearer(get("/api/merchant/orders/18446744073709551615"), own.shop().principal()), null, 404, 40402);
        AuthPrincipal admin = account("ADMIN");
        for (AuthPrincipal principal : List.of(own.customer(), admin)) {
            request(bearer(get("/api/merchant/orders"), principal), null, 403, 40302);
            request(bearer(get("/api/merchant/orders/" + own.order()), principal), null, 403, 40302);
            request(bearer(post("/api/merchant/orders/" + own.order() + "/accept"), principal),
                    Map.of("expectedStatus", 7), 403, 40302);
            request(bearer(post("/api/merchant/orders/" + own.order() + "/cancel"), principal),
                    Map.of("reason", "无权取消"), 403, 40302);
            request(bearer(patch("/api/merchant/orders/" + own.order() + "/status"), principal),
                    Map.of("expectedStatus", 1, "status", 5), 403, 40302);
        }
        request(get("/api/merchant/orders"), null, 401, 40102);
        JsonNode customer = request(bearer(get("/api/orders/" + own.order()), own.customer()), null, 200, 200).path("data");
        assertThat(customer.has("userId")).as("customer contract unchanged").isFalse();
        assertThat(customer.path("allowedActions")).isEmpty();
    }

    @Test void acceptWritesTimeOnceDoesNotDeductStockAndAllowsDisabledStorePaidOrders() throws Exception {
        Fixture f = fixture(1, 7);
        String payTime = detail(f).path("payTime").asText();
        update("UPDATE cake_merchant SET status=0 WHERE id=?", f.shop().id());
        JsonNode accepted = accept(f);
        assertThat(accepted.path("status").asInt()).isEqualTo(1);
        assertThat(accepted.path("acceptTime").isNull()).isFalse();
        assertThat(accepted.path("payTime").asText()).isEqualTo(payTime);
        assertActions(accepted, "start", "cancel");
        assertThat(stock(f.first())).isEqualTo(8);
        assertThat(stock(f.second())).isEqualTo(9);
        request(bearer(post("/api/merchant/orders/" + f.order() + "/accept"), f.shop().principal()),
                Map.of("expectedStatus", 7), 409, 40906);
        assertThat(detail(f).path("acceptTime").asText()).isEqualTo(accepted.path("acceptTime").asText());
        JsonNode started = advance(f, 1, 5);
        assertThat(started.path("status").asInt()).isEqualTo(5);
        Fixture pending = fixture(2, 0);
        request(bearer(post("/api/merchant/orders/" + pending.order() + "/accept"), pending.shop().principal()),
                Map.of("expectedStatus", 7), 409, 40906);
        assertThat(detail(pending).path("payTime").isNull()).isTrue();
        request(bearer(post("/api/merchant/orders/" + pending.order() + "/accept"), pending.shop().principal()),
                Map.of("expectedStatus", 1), 400, 40001);
    }

    @Test void cancellingEveryAllowedStateRestoresAllLinesOncePreservesPaymentAndAcceptance() throws Exception {
        for (int initial : List.of(0, 7, 1)) {
            Fixture f = fixture(1, initial);
            JsonNode original = detail(f);
            if (initial != 0) { update("UPDATE cake_merchant SET status=0 WHERE id=?", f.shop().id()); }
            assertActions(original, initial == 0 ? new String[]{"cancel"}
                    : initial == 7 ? new String[]{"accept", "cancel"} : new String[]{"start", "cancel"});
            JsonNode cancelled = request(bearer(post("/api/merchant/orders/" + f.order() + "/cancel"),
                    f.shop().principal()), Map.of("reason", "  本店协商取消  "), 200, 200).path("data");
            assertThat(cancelled.path("status").asInt()).isEqualTo(4);
            assertThat(cancelled.path("cancelReason").asText()).isEqualTo("本店协商取消");
            assertThat(cancelled.path("cancelTime").isNull()).isFalse();
            assertThat(cancelled.path("payTime")).isEqualTo(original.path("payTime"));
            assertThat(cancelled.path("acceptTime")).isEqualTo(original.path("acceptTime"));
            assertActions(cancelled);
            assertThat(stock(f.first())).isEqualTo(10);
            assertThat(stock(f.second())).isEqualTo(10);
            request(bearer(post("/api/merchant/orders/" + f.order() + "/cancel"), f.shop().principal()),
                    Map.of("reason", "重复取消"), 409, 40905);
            assertThat(stock(f.first())).isEqualTo(10);
            assertThat(stock(f.second())).isEqualTo(10);
            assertThat(detail(f).path("cancelTime")).isEqualTo(cancelled.path("cancelTime"));
        }
    }

    @Test void preparationAndFulfilmentProhibitCancellationAndForeignStoreCannotWrite() throws Exception {
        for (int state : List.of(5, 2, 6, 3)) {
            Fixture f = fixture(state == 6 ? 2 : 1, state);
            JsonNode beforeCancel = detail(f);
            request(bearer(post("/api/merchant/orders/" + f.order() + "/cancel"), f.shop().principal()),
                    Map.of("reason", "禁止取消"), 409, 40906);
            assertThat(detail(f)).isEqualTo(beforeCancel);
            assertThat(stock(f.first())).isEqualTo(8);
        }
        Fixture f = fixture(1, 7);
        Merchant other = merchant();
        request(bearer(post("/api/merchant/orders/" + f.order() + "/accept"), other.principal()),
                Map.of("expectedStatus", 7), 404, 40402);
        request(bearer(post("/api/merchant/orders/" + f.order() + "/cancel"), other.principal()),
                Map.of("reason", "他店拒单"), 404, 40402);
        request(bearer(patch("/api/merchant/orders/" + f.order() + "/status"), other.principal()),
                Map.of("expectedStatus", 1, "status", 5), 404, 40402);
        assertThat(detail(f).path("status").asInt()).isEqualTo(7);
    }

    @Test void fullDeliveryAndPickupBranchesHaveCorrectActionsAndImmutableLifecycleTimes() throws Exception {
        for (int type : List.of(1, 2)) {
            Fixture f = fixture(type, 7);
            accept(f);
            JsonNode started = advance(f, 1, 5);
            assertActions(started, type == 1 ? "dispatch" : "ready");
            assertThat(started.path("startTime").isNull()).isFalse();
            JsonNode leaving = advance(f, 5, type == 1 ? 2 : 6);
            assertActions(leaving, "complete");
            assertThat(leaving.path(type == 1 ? "deliveryTime" : "readyTime").isNull()).isFalse();
            assertThat(leaving.path(type == 1 ? "readyTime" : "deliveryTime").isNull()).isTrue();
            JsonNode completed = advance(f, type == 1 ? 2 : 6, 3);
            assertActions(completed);
            assertThat(completed.path("completeTime").isNull()).isFalse();
            assertThat(completed.path("startTime")).isEqualTo(started.path("startTime"));
            assertThat(completed.path(type == 1 ? "deliveryTime" : "readyTime"))
                    .isEqualTo(leaving.path(type == 1 ? "deliveryTime" : "readyTime"));
            for (String time : List.of("payTime", "acceptTime", "startTime", "completeTime")) {
                assertThat(completed.path(time).asText()).matches(".*\\.\\d{3}\\+08:00");
            }
            rejectAdvance(f, 3, 3);
            rejectAdvance(f, type == 1 ? 2 : 6, 3);
            assertThat(detail(f)).isEqualTo(completed);
            assertThat(stock(f.first())).isEqualTo(8);
        }
    }

    @Test void advanceRejectsExpectedMismatchSkipRollbackPaymentAcceptanceCancellationAndWrongType() throws Exception {
        Fixture delivery = fixture(1, 7);
        rejectAdvance(delivery, 7, 1);
        rejectAdvance(delivery, 7, 0);
        rejectAdvance(delivery, 7, 4);
        accept(delivery);
        rejectAdvance(delivery, 7, 5);
        rejectAdvance(delivery, 1, 2);
        rejectAdvance(delivery, 1, 3);
        advance(delivery, 1, 5);
        rejectAdvance(delivery, 5, 6);
        rejectAdvance(delivery, 5, 1);
        rejectAdvance(delivery, 5, 5);
        Fixture pickup = fixture(2, 5);
        rejectAdvance(pickup, 5, 2);
        assertThat(detail(delivery).path("status").asInt()).isEqualTo(5);
        assertThat(detail(pickup).path("status").asInt()).isEqualTo(5);
    }

    @Test void secondLineRestockOverflowRollsBackCancellationReasonTimesAndFirstLineStock() throws Exception {
        Fixture f = fixture(1, 1);
        JsonNode original = detail(f);
        // The second product exceeds INT capacity after the first product has actually been updated.
        update("UPDATE cake_product SET stock=2147483647 WHERE id=?", f.second());
        AtomicBoolean firstUpdated = new AtomicBoolean();
        OrderMapper observing = delegate((method, arguments, value) -> {
            if (method.equals("restock") && arguments[0].equals(f.first()) && Integer.valueOf(1).equals(value)) {
                firstUpdated.set(true);
            }
        });
        BusinessException failure = catchThrowableOfType(() -> new MerchantOrderService(observing, transactions)
                .cancel(f.shop().principal(), f.order(), "先更新后失败"), BusinessException.class);
        assertThat(failure.errorCode().code()).isEqualTo(50001);
        assertThat(firstUpdated).as("a real MySQL update preceded the later overflow").isTrue();
        JsonNode response = request(bearer(post("/api/merchant/orders/" + f.order() + "/cancel"), f.shop().principal()),
                Map.of("reason", "回补故障回滚"), 500, 50001);
        assertOverflowResponse(response);
        assertThat(detail(f)).isEqualTo(original);
        assertThat(stock(f.first())).isEqualTo(8);
        assertThat(stock(f.second())).isEqualTo(Integer.MAX_VALUE);
    }

    @ParameterizedTest @ValueSource(ints = {0, 7, 1})
    void exactIntLimitRestorationSucceedsForEveryMerchantCancellableState(int initial) throws Exception {
        Fixture f = fixture(1, initial);
        JsonNode original = detail(f);
        adjust(f, f.first(), Integer.MAX_VALUE - 2 - 8, 8, 200, 200);
        adjust(f, f.second(), Integer.MAX_VALUE - 1 - 9, 9, 200, 200);
        JsonNode cancelled = request(bearer(post("/api/merchant/orders/" + f.order() + "/cancel"), f.shop().principal()),
                Map.of("reason", "精确回补至上限"), 200, 200).path("data");
        assertThat(cancelled.path("status").asInt()).isEqualTo(4);
        assertThat(cancelled.path("payTime")).isEqualTo(original.path("payTime"));
        assertThat(cancelled.path("acceptTime")).isEqualTo(original.path("acceptTime"));
        assertThat(stock(f.first())).isEqualTo(Integer.MAX_VALUE);
        assertThat(stock(f.second())).isEqualTo(Integer.MAX_VALUE);
        request(bearer(post("/api/merchant/orders/" + f.order() + "/cancel"), f.shop().principal()),
                Map.of("reason", "重复取消"), 409, 40905);
        assertThat(stock(f.first())).isEqualTo(Integer.MAX_VALUE);
    }

    @Test void singleProductNormalAndExactUpperBoundaryRestoreWithoutDuplicateStock() throws Exception {
        Merchant shop = merchant();
        AuthPrincipal customer = account("CUSTOMER");
        BigInteger category = insert("INSERT INTO cake_category(merchant_id,name,status) VALUES(?,'单商品回补',1)", shop.id());
        BigInteger product = product(shop.id(), category, "单商品蛋糕");
        for (boolean upperBoundary : List.of(false, true)) {
            BigInteger order = create(customer, shop, List.of(Map.of("productId", product.toString(), "quantity", 2)), 2);
            if (upperBoundary) {
                request(bearer(patch("/api/merchant/products/" + product + "/stock"), shop.principal()),
                        Map.of("delta", Integer.MAX_VALUE - 2 - 8, "expectedStock", 8), 200, 200);
            }
            request(bearer(post("/api/orders/" + order + "/cancel"), customer),
                    Map.of("reason", "单商品顾客取消"), 200, 200);
            int restored = upperBoundary ? Integer.MAX_VALUE : 10;
            assertThat(stock(product)).isEqualTo(restored);
            request(bearer(post("/api/orders/" + order + "/cancel"), customer),
                    Map.of("reason", "重复取消"), 409, 40905);
            assertThat(stock(product)).isEqualTo(restored);
        }
    }

    @Test void realApi29AdjustmentAllowsRetryOnlyWhenEveryProductHasEnoughCapacity() throws Exception {
        Fixture f = fixture(1, 1);
        JsonNode original = detail(f);
        adjust(f, f.first(), Integer.MAX_VALUE - 8, 8, 200, 200);
        for (int expected : List.of(Integer.MAX_VALUE, Integer.MAX_VALUE - 1)) {
            JsonNode failure = request(bearer(post("/api/merchant/orders/" + f.order() + "/cancel"), f.shop().principal()),
                    Map.of("reason", "不足容量仍需拒绝"), 500, 50001);
            assertOverflowResponse(failure);
            assertThat(detail(f)).isEqualTo(original);
            assertThat(stock(f.first())).isEqualTo(expected);
            assertThat(stock(f.second())).isEqualTo(9);
            // These adjustments model independently verified fixture inventory corrections.
            adjust(f, f.first(), -1, expected, 200, 200);
        }
        JsonNode cancelled = request(bearer(post("/api/merchant/orders/" + f.order() + "/cancel"), f.shop().principal()),
                Map.of("reason", "实际库存复核后重新取消"), 200, 200).path("data");
        assertThat(cancelled.path("status").asInt()).isEqualTo(4);
        assertThat(cancelled.path("payTime")).isEqualTo(original.path("payTime"));
        assertThat(cancelled.path("acceptTime")).isEqualTo(original.path("acceptTime"));
        assertThat(stock(f.first())).isEqualTo(Integer.MAX_VALUE);
        assertThat(stock(f.second())).isEqualTo(10);
        request(bearer(post("/api/merchant/orders/" + f.order() + "/cancel"), f.shop().principal()),
                Map.of("reason", "重复取消"), 409, 40905);
        assertThat(stock(f.first())).isEqualTo(Integer.MAX_VALUE);
    }

    @Test void atomicRestockStatementRejectsOverflowEvenWithoutJavaPrecheck() throws Exception {
        Fixture f = fixture(2, 0);
        adjust(f, f.first(), Integer.MAX_VALUE - 8, 8, 200, 200);
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            assertThat(mapper.restock(f.first(), 1L)).isZero();
            assertThat(mapper.restock(f.first(), 0L)).isZero();
            assertThat(mapper.restock(f.first(), -1L)).isZero();
        });
        assertThat(stock(f.first())).isEqualTo(Integer.MAX_VALUE);
        assertThat(detail(f).path("status").asInt()).isZero();
    }

    @Test void cancellationHoldsLockedStockAgainstConcurrentApi29AndLaterAdjustmentGets40911() throws Exception {
        Fixture f = fixture(1, 0);
        CountDownLatch stockLocked = new CountDownLatch(1);
        CountDownLatch resume = new CountDownLatch(1);
        OrderMapper gated = delegate((method, arguments, value) -> {
            if (method.equals("lockStockForRestoration") && arguments[0].equals(f.first())) {
                stockLocked.countDown();
                if (!resume.await(10, TimeUnit.SECONDS)) { throw new IllegalStateException("stock lock synchronization timeout"); }
            }
        });
        var executor = Executors.newFixedThreadPool(2);
        try {
            var cancellation = executor.submit(() -> new OrderService(gated, transactions)
                    .cancel(f.customer(), f.order(), "并发回补"));
            assertThat(stockLocked.await(10, TimeUnit.SECONDS)).isTrue();
            CountDownLatch updateAttempt = new CountDownLatch(1);
            CatalogMapper observedCatalog = (CatalogMapper) Proxy.newProxyInstance(CatalogMapper.class.getClassLoader(),
                    new Class<?>[]{CatalogMapper.class}, (proxy, method, arguments) -> {
                        if (method.getName().equals("updateStock")) { updateAttempt.countDown(); }
                        try { return method.invoke(catalogMapper, arguments); }
                        catch (InvocationTargetException failure) { throw failure.getCause(); }
                    });
            var adjustment = executor.submit(() -> {
                try {
                    new MerchantCatalogService(observedCatalog, transactions).stock(f.shop().principal(), f.first(),
                            new CatalogRequests.StockAdjustment(1, 8));
                    return 200;
                } catch (BusinessException failure) { return failure.errorCode().code(); }
            });
            assertThat(updateAttempt.await(10, TimeUnit.SECONDS)).isTrue();
            assertThatThrownBy(() -> adjustment.get(200, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
            resume.countDown();
            assertThat(cancellation.get(15, TimeUnit.SECONDS).status()).isEqualTo(4);
            assertThat(adjustment.get(15, TimeUnit.SECONDS)).isEqualTo(40911);
        } finally { resume.countDown(); executor.shutdownNow(); }
        assertThat(stock(f.first())).isEqualTo(10);
        assertThat(stock(f.second())).isEqualTo(10);
    }

    @Test void concurrentCommittedStockIncreaseIsReadAfterProductLockAndCancellationRollsBack() throws Exception {
        Fixture f = fixture(1, 0);
        JsonNode original = detail(f);
        CountDownLatch adjusted = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            // An outer real transaction deliberately keeps API-29's product lock until cancellation competes.
            var adjustment = executor.submit(() -> new TransactionTemplate(transactions).execute(status -> {
                try {
                    adjust(f, f.second(), Integer.MAX_VALUE - 9, 9, 200, 200);
                    adjusted.countDown();
                    if (!release.await(10, TimeUnit.SECONDS)) { throw new IllegalStateException("adjustment synchronization timeout"); }
                    return true;
                } catch (Exception failure) { throw new RuntimeException(failure); }
            }));
            assertThat(adjusted.await(10, TimeUnit.SECONDS)).isTrue();
            CountDownLatch firstRestored = new CountDownLatch(1);
            CountDownLatch secondLockAttempt = new CountDownLatch(1);
            OrderMapper observing = delegate((method, arguments, value) -> {
                if (method.equals("lockStockForRestoration") && arguments[0].equals(f.second())) { secondLockAttempt.countDown(); }
            }, (method, arguments, value) -> {
                if (method.equals("restock") && arguments[0].equals(f.first())) { firstRestored.countDown(); }
            });
            var cancellation = executor.submit(() -> {
                try {
                    new OrderService(observing, transactions).cancel(f.customer(), f.order(), "竞争增库");
                    return 200;
                } catch (BusinessException failure) { return failure.errorCode().code(); }
            });
            assertThat(firstRestored.await(10, TimeUnit.SECONDS)).isTrue();
            assertThat(secondLockAttempt.await(10, TimeUnit.SECONDS)).isTrue();
            assertThatThrownBy(() -> cancellation.get(200, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
            release.countDown();
            assertThat(adjustment.get(15, TimeUnit.SECONDS)).isTrue();
            assertThat(cancellation.get(15, TimeUnit.SECONDS)).isEqualTo(50001);
        } finally { release.countDown(); executor.shutdownNow(); }
        assertThat(detail(f)).isEqualTo(original);
        assertThat(stock(f.first())).isEqualTo(8);
        assertThat(stock(f.second())).isEqualTo(Integer.MAX_VALUE);
    }

    @ParameterizedTest @ValueSource(strings = {"customer", "timeout", "timeoutPayment", "disabledShopPayment"})
    void sharedCancellationPathsRejectOverflowAndPreserveTheirExistingSuccessfulOutcomes(String path) throws Exception {
        Fixture f = fixture(2, 0);
        adjust(f, f.second(), Integer.MAX_VALUE - 9, 9, 200, 200);
        if (path.contains("imeout")) { expire(f); }
        if (path.equals("disabledShopPayment")) { update("UPDATE cake_merchant SET status=0 WHERE id=?", f.shop().id()); }
        JsonNode original = detail(f);
        if (path.equals("timeout")) {
            BusinessException failure = catchThrowableOfType(() -> customerOrders.cancelTimeout(f.order()), BusinessException.class);
            assertThat(failure.errorCode().code()).isEqualTo(50001);
        } else {
            String action = path.equals("customer") ? "cancel" : "payment";
            Object input = path.equals("customer") ? Map.of("reason", "顾客取消") : Map.of("result", "success");
            assertOverflowResponse(request(bearer(post("/api/orders/" + f.order() + "/" + action), f.customer()),
                    input, 500, 50001));
        }
        assertThat(detail(f)).isEqualTo(original);
        assertThat(stock(f.first())).isEqualTo(8);
        assertThat(stock(f.second())).isEqualTo(Integer.MAX_VALUE);
        adjust(f, f.second(), -1, Integer.MAX_VALUE, 200, 200);
        if (path.equals("timeout")) {
            assertThat(customerOrders.cancelTimeout(f.order())).isTrue();
            assertThat(customerOrders.cancelTimeout(f.order())).isFalse();
        } else {
            String action = path.equals("customer") ? "cancel" : "payment";
            Object input = path.equals("customer") ? Map.of("reason", "顾客复核后取消") : Map.of("result", "success");
            int code = path.equals("customer") ? 200 : path.equals("timeoutPayment") ? 40908 : 40915;
            request(bearer(post("/api/orders/" + f.order() + "/" + action), f.customer()), input,
                    code == 200 ? 200 : 409, code);
        }
        JsonNode cancelled = detail(f);
        assertThat(cancelled.path("status").asInt()).isEqualTo(4);
        assertThat(cancelled.path("payTime")).isEqualTo(original.path("payTime"));
        if (path.contains("imeout")) { assertThat(cancelled.path("cancelReason").asText()).isEqualTo(OrderService.TIMEOUT_REASON); }
        if (path.equals("disabledShopPayment")) {
            assertThat(cancelled.path("cancelReason").asText()).isEqualTo(OrderService.MERCHANT_UNAVAILABLE_REASON);
        }
        assertThat(stock(f.first())).isEqualTo(10);
        assertThat(stock(f.second())).isEqualTo(Integer.MAX_VALUE);
    }

    @Test void timeoutScanDefersOnlyOverflowingOrderAndCanRetryAfterLegalInventoryCorrection() throws Exception {
        Fixture overflowing = fixture(2, 0);
        Fixture normal = fixture(2, 0);
        adjust(overflowing, overflowing.second(), Integer.MAX_VALUE - 9, 9, 200, 200);
        expire(overflowing);
        expire(normal);
        JsonNode original = detail(overflowing);
        assertThat(timeouts.scan()).isGreaterThanOrEqualTo(1);
        assertThat(detail(overflowing)).isEqualTo(original);
        assertThat(stock(overflowing.first())).isEqualTo(8);
        assertThat(stock(overflowing.second())).isEqualTo(Integer.MAX_VALUE);
        assertThat(detail(normal).path("status").asInt()).isEqualTo(4);
        assertThat(stock(normal.first())).isEqualTo(10);
        assertThat(stock(normal.second())).isEqualTo(10);
        adjust(overflowing, overflowing.second(), -1, Integer.MAX_VALUE, 200, 200);
        assertThat(timeouts.scan()).isGreaterThanOrEqualTo(1);
        assertThat(detail(overflowing).path("status").asInt()).isEqualTo(4);
        assertThat(stock(overflowing.first())).isEqualTo(10);
        assertThat(stock(overflowing.second())).isEqualTo(Integer.MAX_VALUE);
        assertThat(timeouts.scan()).isZero();
    }

    @Test void writeTransactionRechecksCurrentAccountStateRoleVersionAndBinding() throws Exception {
        Fixture f = fixture(1, 7);
        update("UPDATE sys_user SET status=0 WHERE id=?", f.shop().userId());
        AuthFailure disabled = catchThrowableOfType(() -> merchantOrders.accept(f.shop().principal(), f.order(), 7), AuthFailure.class);
        assertThat(disabled.errorCode().code()).isEqualTo(40301);
        update("UPDATE sys_user SET status=1,token_version=1 WHERE id=?", f.shop().userId());
        AuthFailure stale = catchThrowableOfType(() -> merchantOrders.accept(f.shop().principal(), f.order(), 7), AuthFailure.class);
        assertThat(stale.errorCode().code()).isEqualTo(40102);
        update("UPDATE sys_user SET token_version=0,role='CUSTOMER' WHERE id=?", f.shop().userId());
        AuthFailure changedRole = catchThrowableOfType(() -> merchantOrders.accept(f.shop().principal(), f.order(), 7), AuthFailure.class);
        assertThat(changedRole.errorCode().code()).isEqualTo(40302);
        update("UPDATE sys_user SET role='MERCHANT' WHERE id=?", f.shop().userId());
        Merchant other = merchant();
        AuthPrincipal forged = new AuthPrincipal(other.userId(), "MERCHANT", 0, f.shop().id());
        AuthFailure wrongBinding = catchThrowableOfType(() -> merchantOrders.accept(forged, f.order(), 7), AuthFailure.class);
        assertThat(wrongBinding.errorCode().code()).isEqualTo(40302);
        assertThat(detail(f).path("status").asInt()).isEqualTo(7);
        assertThat(detail(f).path("acceptTime").isNull()).isTrue();
        assertThat(stock(f.first())).isEqualTo(8);
    }

    @Test void simultaneousAcceptsAndStartsEachCommitOnceWithoutOverwritingTimes() throws Exception {
        Fixture f = fixture(1, 7);
        List<Integer> accepted = race(List.of(
                () -> responseCode(post("/api/merchant/orders/" + f.order() + "/accept"), f.shop().principal(), Map.of("expectedStatus", 7)),
                () -> responseCode(post("/api/merchant/orders/" + f.order() + "/accept"), f.shop().principal(), Map.of("expectedStatus", 7))));
        assertThat(accepted).containsExactlyInAnyOrder(200, 40906);
        String acceptedTime = detail(f).path("acceptTime").asText();
        List<Integer> started = race(List.of(
                () -> responseCode(patch("/api/merchant/orders/" + f.order() + "/status"), f.shop().principal(), Map.of("expectedStatus", 1, "status", 5)),
                () -> responseCode(patch("/api/merchant/orders/" + f.order() + "/status"), f.shop().principal(), Map.of("expectedStatus", 1, "status", 5))));
        assertThat(started).containsExactlyInAnyOrder(200, 40906);
        assertThat(detail(f).path("acceptTime").asText()).isEqualTo(acceptedTime);
        assertThat(stock(f.first())).isEqualTo(8);
    }

    @Test void customerMerchantAndTimeoutCancellationRaceRestoresEachOriginalLineOnlyOnce() throws Exception {
        Fixture f = fixture(1, 0);
        update("UPDATE cake_order SET create_time=DATE_SUB(CURRENT_TIMESTAMP(3), INTERVAL 31 MINUTE),"
                + "expire_time=DATE_SUB(CURRENT_TIMESTAMP(3), INTERVAL 1 MINUTE) WHERE id=?", f.order());
        List<Integer> outcomes = race(List.of(
                () -> responseCode(post("/api/merchant/orders/" + f.order() + "/cancel"), f.shop().principal(), Map.of("reason", "商家取消")),
                () -> responseCode(post("/api/orders/" + f.order() + "/cancel"), f.customer(), Map.of("reason", "顾客取消")),
                () -> customerOrders.cancelTimeout(f.order()) ? 200 : 40905));
        assertThat(outcomes).containsExactlyInAnyOrder(200, 40905, 40905);
        assertThat(stock(f.first())).isEqualTo(10);
        assertThat(stock(f.second())).isEqualTo(10);
        assertThat(detail(f).path("status").asInt()).isEqualTo(4);
    }

    @Test void sameObservedStateCancellationLosesToAcceptanceOrStartButLaterStateCancellationRemainsLegal() throws Exception {
        for (int initial : List.of(7, 1)) {
            Fixture f = fixture(1, initial);
            CountDownLatch observed = new CountDownLatch(1);
            CountDownLatch resume = new CountDownLatch(1);
            AtomicBoolean firstRead = new AtomicBoolean(true);
            // Only synchronization is intercepted: every query/update still uses real MySQL and
            // the real transaction manager. No production hook or database trigger is introduced.
            OrderMapper gated = (OrderMapper) Proxy.newProxyInstance(OrderMapper.class.getClassLoader(),
                    new Class<?>[]{OrderMapper.class}, (proxy, method, arguments) -> {
                        Object value;
                        try { value = method.invoke(mapper, arguments); }
                        catch (InvocationTargetException failure) { throw failure.getCause(); }
                        if (method.getName().equals("merchantOrder") && firstRead.compareAndSet(true, false)) {
                            observed.countDown();
                            if (!resume.await(10, TimeUnit.SECONDS)) { throw new IllegalStateException("cancel synchronization timeout"); }
                        }
                        return value;
                    });
            MerchantOrderService gatedService = new MerchantOrderService(gated, transactions);
            var executor = Executors.newSingleThreadExecutor();
            try {
                var cancellation = executor.submit(() -> {
                    try { gatedService.cancel(f.shop().principal(), f.order(), "观察旧状态取消"); return 200; }
                    catch (BusinessException failure) { return failure.errorCode().code(); }
                });
                assertThat(observed.await(10, TimeUnit.SECONDS)).isTrue();
                if (initial == 7) { accept(f); } else { advance(f, 1, 5); }
                resume.countDown();
                assertThat(cancellation.get(10, TimeUnit.SECONDS)).isEqualTo(40906);
            } finally { resume.countDown(); executor.shutdownNow(); }
            assertThat(stock(f.first())).isEqualTo(8);
            if (initial == 7) {
                request(bearer(post("/api/merchant/orders/" + f.order() + "/cancel"), f.shop().principal()),
                        Map.of("reason", "在新状态合法取消"), 200, 200);
                assertThat(stock(f.first())).isEqualTo(10);
            }
        }
    }

    private Fixture fixture(int type, int target) throws Exception {
        Merchant shop = merchant();
        AuthPrincipal customer = account("CUSTOMER");
        BigInteger category = insert("INSERT INTO cake_category(merchant_id,name,status) VALUES(?,'商家订单分类',1)", shop.id());
        BigInteger first = product(shop.id(), category, "商家测试草莓蛋糕");
        BigInteger second = product(shop.id(), category, "商家测试巧克力蛋糕");
        BigInteger order = create(customer, shop, first, second, type);
        Fixture f = new Fixture(shop, customer, first, second, order);
        if (target != 0) { request(bearer(post("/api/orders/" + order + "/payment"), customer), Map.of("result", "success"), 200, 200); }
        if (target != 0 && target != 7) { accept(f); }
        if (List.of(5, 2, 6, 3).contains(target)) { advance(f, 1, 5); }
        if (List.of(2, 6, 3).contains(target)) { advance(f, 5, type == 1 ? 2 : 6); }
        if (target == 3) { advance(f, type == 1 ? 2 : 6, 3); }
        return f;
    }

    private Merchant merchant() {
        AuthPrincipal user = account("MERCHANT");
        BigInteger id = insert("INSERT INTO cake_merchant(user_id,name,phone,address) VALUES(?,'商家订单测试店',?,'测试商家地址')",
                user.userId(), absentPhone());
        ownedShops.add(id);
        return new Merchant(user.userId(), id);
    }

    private AuthPrincipal account(String role) {
        String phone = absentPhone();
        BigInteger id = insert("INSERT INTO sys_user(username,password,nickname,phone,role) VALUES(?,?,'商家订单测试',?,?)",
                phone, HASH, phone, role);
        ownedUsers.add(id);
        return new AuthPrincipal(id, role, 0, null);
    }

    private BigInteger product(BigInteger shop, BigInteger category, String name) {
        return insert("INSERT INTO cake_product(merchant_id,category_id,name,spec,price,stock,status) VALUES(?,?,?,'6寸',10.00,10,1)",
                shop, category, name);
    }

    private BigInteger create(AuthPrincipal customer, Merchant shop, BigInteger first, BigInteger second, int type) throws Exception {
        return create(customer, shop, List.of(Map.of("productId", first.toString(), "quantity", 2),
                Map.of("productId", second.toString(), "quantity", 1)), type);
    }

    private BigInteger create(AuthPrincipal customer, Merchant shop, List<Map<String, Object>> items, int type) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("requestId", UUID.randomUUID().toString());
        body.put("merchantId", shop.id().toString());
        body.put("items", items);
        body.put("orderType", type);
        body.put("receiver", "测试顾客");
        body.put("phone", "13800138000");
        body.put("address", type == 1 ? "订单测试地址1号" : null);
        body.put("remark", "请核对原始商品快照");
        return new BigInteger(request(bearer(post("/api/orders"), customer), body, 201, 200).path("data").path("id").asText());
    }

    private JsonNode adjust(Fixture f, BigInteger product, int delta, int expectedStock, int http, int code) throws Exception {
        return request(bearer(patch("/api/merchant/products/" + product + "/stock"), f.shop().principal()),
                Map.of("delta", delta, "expectedStock", expectedStock), http, code);
    }

    private void expire(Fixture f) {
        update("UPDATE cake_order SET create_time=DATE_SUB(CURRENT_TIMESTAMP(3), INTERVAL 31 MINUTE),"
                + "expire_time=DATE_SUB(CURRENT_TIMESTAMP(3), INTERVAL 1 MINUTE) WHERE id=?", f.order());
    }

    private void assertOverflowResponse(JsonNode response) {
        assertThat(response.path("msg").asText()).isEqualTo(
                "库存回补超出系统允许范围，本次取消未执行，订单及库存均未发生变化，请核实实际库存后重新尝试。");
        JsonNode data = response.path("data");
        assertThat(data.isObject()).isTrue();
        assertThat(data.size()).isEqualTo(1);
        assertThat(data.path("requestId").isTextual()).isTrue();
        String requestId = data.path("requestId").asText();
        assertThat(UUID.fromString(requestId).toString()).isEqualTo(requestId);
        assertThat(response.toString()).doesNotContain("SQL", "Exception", "stackTrace");
    }

    private OrderMapper delegate(MapperObservation observation) {
        return delegate((method, arguments, value) -> { }, observation);
    }

    private OrderMapper delegate(MapperObservation before, MapperObservation after) {
        return (OrderMapper) Proxy.newProxyInstance(OrderMapper.class.getClassLoader(),
                new Class<?>[]{OrderMapper.class}, (proxy, method, arguments) -> {
                    before.after(method.getName(), arguments, null);
                    Object value;
                    try { value = method.invoke(mapper, arguments); }
                    catch (InvocationTargetException failure) { throw failure.getCause(); }
                    after.after(method.getName(), arguments, value);
                    return value;
                });
    }

    @FunctionalInterface private interface MapperObservation {
        void after(String method, Object[] arguments, Object value) throws Exception;
    }

    private JsonNode detail(Fixture f) throws Exception {
        return request(bearer(get("/api/merchant/orders/" + f.order()), f.shop().principal()), null, 200, 200).path("data");
    }

    private JsonNode accept(Fixture f) throws Exception {
        return request(bearer(post("/api/merchant/orders/" + f.order() + "/accept"), f.shop().principal()),
                Map.of("expectedStatus", 7), 200, 200).path("data");
    }

    private JsonNode advance(Fixture f, int expected, int target) throws Exception {
        return request(bearer(patch("/api/merchant/orders/" + f.order() + "/status"), f.shop().principal()),
                Map.of("expectedStatus", expected, "status", target), 200, 200).path("data");
    }

    private void rejectAdvance(Fixture f, int expected, int target) throws Exception {
        request(bearer(patch("/api/merchant/orders/" + f.order() + "/status"), f.shop().principal()),
                Map.of("expectedStatus", expected, "status", target), 409, 40906);
    }

    private void assertActions(JsonNode detail, String... expected) {
        List<String> actions = new ArrayList<>();
        detail.path("allowedActions").forEach(action -> actions.add(action.asText()));
        assertThat(actions).containsExactly(expected);
    }

    private List<Integer> race(List<Callable<Integer>> calls) throws Exception {
        var executor = Executors.newFixedThreadPool(calls.size());
        CountDownLatch ready = new CountDownLatch(calls.size());
        CountDownLatch start = new CountDownLatch(1);
        try {
            var futures = calls.stream().map(call -> executor.submit(() -> {
                ready.countDown();
                if (!start.await(10, TimeUnit.SECONDS)) { throw new IllegalStateException("race synchronization timeout"); }
                return call.call();
            })).toList();
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            List<Integer> outcomes = new ArrayList<>();
            for (var future : futures) { outcomes.add(future.get(15, TimeUnit.SECONDS)); }
            return outcomes;
        } finally { start.countDown(); executor.shutdownNow(); }
    }

    private int responseCode(MockHttpServletRequestBuilder builder, AuthPrincipal principal, Object payload) throws Exception {
        MvcResult response = perform(bearer(builder, principal), payload);
        return json.readTree(response.getResponse().getContentAsByteArray()).path("code").asInt();
    }

    private JsonNode request(MockHttpServletRequestBuilder builder, Object payload, int status, int code) throws Exception {
        MvcResult result = perform(builder, payload);
        assertThat(result.getResponse().getStatus()).as("HTTP response: %s", result.getResponse().getContentAsString()).isEqualTo(status);
        JsonNode body = json.readTree(result.getResponse().getContentAsByteArray());
        assertThat(body.path("code").asInt()).isEqualTo(code);
        assertThat(body.size()).isEqualTo(3);
        return body;
    }

    private MvcResult perform(MockHttpServletRequestBuilder builder, Object payload) throws Exception {
        if (payload != null) { builder.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(payload)); }
        return mvc.perform(builder).andReturn();
    }

    private MockHttpServletRequestBuilder bearer(MockHttpServletRequestBuilder builder, AuthPrincipal principal) {
        return builder.header("Authorization", "Bearer " + jwt.issue(principal).token());
    }

    private BigInteger insert(String sql, Object... values) {
        var key = new GeneratedKeyHolder();
        jdbc.update(connection -> {
            PreparedStatement statement = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
            for (int index = 0; index < values.length; index++) {
                if (values[index] instanceof BigInteger integer) { statement.setBigDecimal(index + 1, new BigDecimal(integer)); }
                else { statement.setObject(index + 1, values[index]); }
            }
            return statement;
        }, key);
        return new BigInteger(Objects.requireNonNull(key.getKey()).toString());
    }

    private int stock(BigInteger product) {
        return jdbc.queryForObject("SELECT stock FROM cake_product WHERE id=?", Integer.class, decimal(product));
    }

    private int update(String sql, Object... values) {
        return jdbc.update(sql, Arrays.stream(values).map(MerchantOrderHttpMySqlTests::decimal).toArray());
    }

    private static Object decimal(Object value) {
        return value instanceof BigInteger integer ? new SqlParameterValue(Types.DECIMAL, new BigDecimal(integer)) : value;
    }

    private Map<String, Long> counts() {
        Map<String, Long> counts = new LinkedHashMap<>();
        TABLES.forEach(table -> counts.put(table, jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Long.class)));
        return counts;
    }

    private String absentPhone() {
        String phone;
        do { phone = "139" + String.format("%08d", Math.floorMod(UUID.randomUUID().getLeastSignificantBits(), 100_000_000L)); }
        while (jdbc.queryForObject("SELECT COUNT(*) FROM sys_user WHERE username=? OR phone=?", Long.class, phone, phone) != 0);
        return phone;
    }

    private static String randomSecret() {
        byte[] value = new byte[32];
        new SecureRandom().nextBytes(value);
        return Base64.getEncoder().encodeToString(value);
    }

    private record Merchant(BigInteger userId, BigInteger id) {
        AuthPrincipal principal() { return new AuthPrincipal(userId, "MERCHANT", 0, id); }
    }
    private record Fixture(Merchant shop, AuthPrincipal customer, BigInteger first, BigInteger second, BigInteger order) { }
}
