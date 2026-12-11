package com.cake.platform.stats;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import com.cake.platform.dto.MerchantOrderRequests;
import com.cake.platform.dto.StatisticsRequests;
import com.cake.platform.mapper.AdminMapper;
import com.cake.platform.mapper.OrderMapper;
import com.cake.platform.mapper.StatisticsMapper;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.security.JwtService;
import com.cake.platform.service.order.MerchantOrderService;
import com.cake.platform.service.stats.StatisticsService;
import com.cake.platform.vo.SalesView;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

/** Six real API contracts against the approved existing MySQL schema; DML fixtures only. */
@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("mysql-test")
@EnabledIfEnvironmentVariable(named = "CAKE_MYSQL_TEST_ENABLED", matches = "true")
class StatisticsAndAdminOrdersHttpMySqlTests {
    private static final List<String> TABLES = List.of("sys_user", "cake_merchant", "cake_category",
            "cake_product", "cake_order", "cake_order_item");
    private static final String SECRET = secret();
    private static final String HASH = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(10)
            .encode(UUID.randomUUID().toString());
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired JwtService jwt;
    @Autowired StatisticsMapper statistics;
    @Autowired OrderMapper orders;
    @Autowired AdminMapper admins;
    @Autowired MerchantOrderService merchantOrders;
    @Autowired PlatformTransactionManager transactions;
    private final List<BigInteger> shops = new ArrayList<>(), users = new ArrayList<>();
    private Map<String, Long> before;

    @DynamicPropertySource static void isolated(DynamicPropertyRegistry properties) {
        String name = System.getenv("DB_TEST_NAME");
        if (name == null || !name.matches("[A-Za-z][A-Za-z0-9_]*_test")
                || name.equals(System.getenv().getOrDefault("DB_NAME", "cake_order_system"))) {
            throw new IllegalStateException("Statistics tests require an explicit isolated _test database");
        }
        properties.add("cake.security.jwt-secret-base64", () -> SECRET);
    }
    @BeforeEach void setup() {
        assertThat(jdbc.queryForObject("SELECT DATABASE()", String.class)).isEqualTo(System.getenv("DB_TEST_NAME"));
        assertThat(jdbc.queryForObject("SELECT VERSION()", String.class)).startsWith("8.0");
        assertThat(jdbc.queryForObject("SELECT @@session.time_zone", String.class)).isEqualTo("+08:00");
        before = counts();
    }
    @AfterEach void cleanup() {
        try {
            for (BigInteger shop : shops) {
                update("DELETE FROM cake_order_item WHERE order_id IN (SELECT id FROM cake_order WHERE merchant_id=?)", shop);
                update("DELETE FROM cake_order WHERE merchant_id=?", shop);
                update("DELETE FROM cake_product WHERE merchant_id=?", shop);
                update("DELETE FROM cake_category WHERE merchant_id=?", shop);
                update("DELETE FROM cake_merchant WHERE id=?", shop);
            }
            for (BigInteger user : users) update("DELETE FROM sys_user WHERE id=?", user);
        } finally {
            if (before != null) assertThat(counts()).as("exact owned fixture cleanup preserves all six tables").isEqualTo(before);
        }
    }

    @Test void salesCountsHeadersOnceUsesCompletionBeijingMidnightAndHalfOpenDates() throws Exception {
        Shop a = shop(), b = shop(); AuthPrincipal customer = account("CUSTOMER");
        BigInteger p = product(a, "当前商品", "8寸"), q = product(a, "第二商品", "6寸");
        BigInteger included = order(a, customer, 3, "2031-01-01T00:00:00", "10.30", 1);
        item(included, p, "历史商品", "旧规格", "0.10", 3);
        item(included, q, "第二商品历史", "6寸", "10.00", 1);
        order(a, customer, 3, "2030-12-31T23:59:59.999", "20.00", 1);
        order(a, customer, 3, "2031-01-03T00:00:00", "30.00", 1);
        order(a, customer, 7, "2031-01-01T12:00:00", "40.00", 1);
        order(b, customer, 3, "2031-01-01T12:00:00", "50.00", 1);
        JsonNode result = sales(a.principal(), "/api/merchant", "day", "2031-01-01", "2031-01-03");
        assertThat(result.path("merchantId").asText()).isEqualTo(a.id().toString());
        assertThat(result.path("totals").path("salesAmount").asText()).isEqualTo("10.30");
        assertThat(result.path("totals").path("orderCount").asLong()).isEqualTo(1);
        assertThat(result.path("series").size()).isEqualTo(2);
        assertThat(result.path("series").get(0).path("period").asText()).isEqualTo("2031-01-01");
        assertThat(result.path("series").get(1).path("salesAmount").asText()).isEqualTo("0.00");
        assertThat(result.path("series").get(1).path("orderCount").asLong()).isZero();
    }

    @Test void salesExcludesEveryUnfinishedAndCancelledStatus() throws Exception {
        Shop a = shop(); AuthPrincipal c = account("CUSTOMER");
        for (int state : List.of(0, 1, 2, 4, 5, 6, 7)) order(a, c, state, "2031-02-02T12:00:00", "1.00", state == 6 ? 2 : 1);
        JsonNode result = sales(a.principal(), "/api/merchant", "day", "2031-02-01", "2031-02-04");
        assertThat(result.path("totals").path("salesAmount").asText()).isEqualTo("0.00");
        assertThat(result.path("totals").path("orderCount").asLong()).isZero();
        assertThat(result.path("series").size()).isEqualTo(3);
    }

    @Test void monthlyZeroFillAndEmptyDailyRangesKeepEveryBucket() throws Exception {
        Shop a = shop(); AuthPrincipal c = account("CUSTOMER");
        order(a, c, 3, "2031-03-01T00:00:00", "0.10", 1);
        order(a, c, 3, "2031-03-31T23:59:59.999", "0.20", 1);
        JsonNode result = sales(a.principal(), "/api/merchant", "month", "2031-02-01", "2031-05-01");
        assertThat(result.path("totals").path("salesAmount").asText()).isEqualTo("0.30");
        assertThat(result.path("series").get(0).path("period").asText()).isEqualTo("2031-02");
        assertThat(result.path("series").get(0).path("salesAmount").asText()).isEqualTo("0.00");
        assertThat(result.path("series").get(1).path("orderCount").asLong()).isEqualTo(2);
        assertThat(result.path("series").get(2).path("salesAmount").asText()).isEqualTo("0.00");
        assertThat(sales(a.principal(), "/api/merchant", "day", "2032-01-01", "2033-01-01").path("series").size()).isEqualTo(366);
        assertThat(sales(a.principal(), "/api/merchant", "month", "2032-01-01", "2033-01-01").path("series").size()).isEqualTo(12);
    }

    @Test void platformSalesMergesStoresFiltersDisabledStoreAndRejectsUnknownStore() throws Exception {
        Shop a = shop(), b = shop(); AuthPrincipal c = account("CUSTOMER"), admin = account("ADMIN");
        order(a, c, 3, "2031-04-01T00:00:00", "12.34", 1);
        order(b, c, 3, "2031-04-02T00:00:00", "5.67", 2);
        update("UPDATE cake_merchant SET status=0 WHERE id=?", b.id());
        JsonNode all = sales(admin, "/api/admin", "day", "2031-04-01", "2031-04-03");
        assertThat(all.path("merchantId").isNull()).isTrue();
        assertThat(all.path("totals").path("salesAmount").asText()).isEqualTo("18.01");
        assertThat(all.path("totals").path("orderCount").asLong()).isEqualTo(2);
        JsonNode selected = request(salesRequest("/api/admin", "day", "2031-04-01", "2031-04-03")
                .param("merchantId", b.id().toString()), admin, 200, 200);
        assertThat(selected.path("totals").path("salesAmount").asText()).isEqualTo("5.67");
        request(salesRequest("/api/admin", "day", "2031-04-01", "2031-04-03").param("merchantId", "18446744073709551615"), admin, 404, 40404);
        request(hotRequest("/api/admin").param("merchantId", "18446744073709551615"), admin, 404, 40404);
    }

    @Test void salesRetainsOneConsistentSnapshotWhileAnotherTransactionCompletesAnOrder() throws Exception {
        Shop shop = shop(); AuthPrincipal customer = account("CUSTOMER");
        LocalDateTime now = jdbc.queryForObject("SELECT CURRENT_TIMESTAMP(3)", LocalDateTime.class);
        BigInteger product = product(shop, "并发商品", "标准份");
        item(order(shop, customer, 3, now.toString(), "10.30", 1), product, "已完成快照", "标准份", "10.30", 1);
        BigInteger pending = order(shop, customer, 2, now.toString(), "0.20", 1);
        item(pending, product, "并发完成快照", "标准份", "0.10", 2);
        String start = now.toLocalDate().toString(), end = now.toLocalDate().plusDays(2).toString();
        var query = StatisticsRequests.merchantSales(Map.of("granularity", new String[]{"day"},
                "startDate", new String[]{start}, "endDate", new String[]{end}));
        CountDownLatch firstRead = new CountDownLatch(1), completionCommitted = new CountDownLatch(1);
        StatisticsMapper gated = (StatisticsMapper) Proxy.newProxyInstance(StatisticsMapper.class.getClassLoader(),
                new Class<?>[]{StatisticsMapper.class}, (proxy, method, arguments) -> {
                    Object value;
                    try { value = method.invoke(statistics, arguments); }
                    catch (InvocationTargetException failure) { throw failure.getCause(); }
                    if (method.getName().equals("sales")) {
                        firstRead.countDown();
                        if (!completionCommitted.await(10, TimeUnit.SECONDS)) {
                            throw new IllegalStateException("concurrent completion did not commit");
                        }
                        // A second actual SELECT in the same read transaction must keep its original snapshot.
                        assertThat(statistics.sales((BigInteger) arguments[0], (String) arguments[1],
                                (StatisticsRequests.DateRange) arguments[2])).isEqualTo(value);
                    }
                    return value;
                });
        StatisticsService observed = new StatisticsService(gated, orders, admins, transactions);
        var executor = Executors.newSingleThreadExecutor();
        try {
            var reading = executor.submit(() -> observed.merchantSales(shop.principal(), query));
            assertThat(firstRead.await(10, TimeUnit.SECONDS)).isTrue();
            assertThat(merchantOrders.advance(shop.principal(), pending, new MerchantOrderRequests.Transition(2, 3))
                    .status()).isEqualTo(3);
            completionCommitted.countDown();
            SalesView snapshot = reading.get(15, TimeUnit.SECONDS);
            assertThat(snapshot.totals()).isEqualTo(new SalesView.Totals("10.30", 1));
            assertThat(snapshot.series().stream().map(row -> new BigDecimal(row.salesAmount()))
                    .reduce(BigDecimal.ZERO, BigDecimal::add)).isEqualByComparingTo(snapshot.totals().salesAmount());
            assertThat(snapshot.series().stream().mapToLong(SalesView.Period::orderCount).sum())
                    .isEqualTo(snapshot.totals().orderCount());
            JsonNode refreshed = sales(shop.principal(), "/api/merchant", "day", start, end);
            assertThat(refreshed.path("totals").path("salesAmount").asText()).isEqualTo("10.50");
            assertThat(refreshed.path("totals").path("orderCount").asLong()).isEqualTo(2);
        } finally {
            completionCommitted.countDown();
            executor.shutdownNow();
            assertThat(executor.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
        }
    }

    @Test void hotProductsUsesCurrentStoreButLatestHistoricalProductSnapshotWithoutSplittingRenames() throws Exception {
        Shop a = shop(); AuthPrincipal c = account("CUSTOMER"), admin = account("ADMIN");
        BigInteger p = product(a, "现在的商品名", "现在的规格");
        BigInteger first = order(a, c, 3, "2031-01-01T00:00:00", "2.00", 1);
        item(first, p, "旧名称", "旧规格", "1.00", 2);
        BigInteger newer = order(a, c, 3, "2031-01-02T00:00:00", "6.00", 1);
        item(newer, p, "最新完成快照", "历史12寸", "2.00", 3);
        BigInteger sameTimeHigherOrder = order(a, c, 3, "2031-01-02T00:00:00", "3.00", 1);
        item(sameTimeHigherOrder, p, "同时间较大订单快照", "历史16寸", "3.00", 1);
        BigInteger outside = order(a, c, 3, "2031-01-04T00:00:00", "100.00", 1);
        item(outside, p, "范围外不能覆盖", "20寸", "100.00", 1);
        JsonNode old = request(hotRequest("/api/merchant"), a.principal(), 200, 200).path("items").get(0);
        assertThat(old.path("merchantName").asText()).isEqualTo("统计当前店名");
        update("UPDATE cake_merchant SET name='更名后的当前店名',status=0 WHERE id=?", a.id());
        update("UPDATE cake_product SET status=0,name='再次修改商品',spec='标准份' WHERE id=?", p);
        for (String prefix : List.of("/api/merchant", "/api/admin")) {
            var query = hotRequest(prefix);
            if (prefix.endsWith("admin")) query.param("merchantId", a.id().toString());
            JsonNode result = request(query, prefix.endsWith("admin") ? admin : a.principal(), 200, 200);
            assertThat(result.path("items").size()).isEqualTo(1);
            JsonNode row = result.path("items").get(0);
            assertThat(row.path("merchantName").asText()).isEqualTo("更名后的当前店名");
            assertThat(row.path("productName").asText()).isEqualTo("同时间较大订单快照");
            assertThat(row.path("productSpec").asText()).isEqualTo("历史16寸");
            assertThat(row.path("quantity").asLong()).isEqualTo(6);
            assertThat(row.path("salesAmount").asText()).isEqualTo("11.00");
            assertThat(row.path("merchantId").asText()).isEqualTo(a.id().toString());
        }
    }

    @Test void hotRankingUsesQuantityThenAmountThenIdAndLimitsTenWithContinuousRanks() throws Exception {
        Shop a = shop(), b = shop(); AuthPrincipal c = account("CUSTOMER"), admin = account("ADMIN");
        List<BigInteger> products = new ArrayList<>();
        for (int i = 0; i < 12; i++) {
            BigInteger p = product(a, "商品" + i, "6寸"); products.add(p);
            String price = i == 1 ? "2.00" : "1.00";
            int quantity = i == 2 ? 3 : 2;
            BigInteger o = order(a, c, 3, "2031-01-01T01:00:00", new BigDecimal(price).multiply(BigDecimal.valueOf(quantity)).toPlainString(), 1);
            item(o, p, "快照" + i, "6寸", price, quantity);
        }
        BigInteger foreign = product(b, "其他店", "8寸");
        item(order(b, c, 3, "2031-01-01T01:00:00", "99.00", 1), foreign, "其他店快照", "8寸", "1.00", 99);
        JsonNode result = request(hotRequest("/api/merchant"), a.principal(), 200, 200).path("items");
        assertThat(result.size()).isEqualTo(10);
        assertThat(result.get(0).path("productId").asText()).isEqualTo(products.get(2).toString());
        assertThat(result.get(1).path("productId").asText()).isEqualTo(products.get(1).toString());
        assertThat(result.get(2).path("productId").asText()).isEqualTo(products.get(0).toString());
        for (int i = 0; i < 10; i++) assertThat(result.get(i).path("rank").asInt()).isEqualTo(i + 1);
        JsonNode platform = request(hotRequest("/api/admin"), admin, 200, 200).path("items");
        assertThat(platform.size()).isEqualTo(10);
        assertThat(platform.get(0).path("productId").asText()).isEqualTo(foreign.toString());
    }

    @Test void emptyRankingsAreArraysAndMerchantCannotOverrideIdentity() throws Exception {
        Shop a = shop(), b = shop(); AuthPrincipal admin = account("ADMIN");
        assertThat(request(hotRequest("/api/merchant"), a.principal(), 200, 200).path("items")).isEmpty();
        assertThat(request(hotRequest("/api/admin").param("merchantId", a.id().toString()), admin, 200, 200).path("items")).isEmpty();
        request(hotRequest("/api/merchant").param("merchantId", b.id().toString()), a.principal(), 403, 40302);
        request(salesRequest("/api/merchant", "day", "2031-01-01", "2031-01-03").param("merchantId", b.id().toString()), a.principal(), 403, 40302);
        request(hotRequest("/api/merchant").param("merchantId", a.id().toString()), a.principal(), 403, 40302);
        request(salesRequest("/api/merchant", "day", "2031-01-01", "2031-01-03").param("merchantId", a.id().toString()), a.principal(), 403, 40302);
    }

    @Test void hotProductsRespectCompletionBoundariesSeparateSpecsAndKeepDisabledAccountHistory() throws Exception {
        Shop a = shop(); AuthPrincipal customer = account("CUSTOMER"), admin = account("ADMIN");
        BigInteger small = product(a, "同名蛋糕", "6寸"), large = product(a, "同名蛋糕", "8寸");
        item(order(a, customer, 3, "2031-01-01T00:00:00", "1.20", 1), small, "历史同名蛋糕", "历史6寸", "0.40", 3);
        item(order(a, customer, 3, "2031-01-03T23:59:59.999", "2.00", 2), large, "历史同名蛋糕", "历史8寸", "1.00", 2);
        for (int state : List.of(0, 1, 2, 4, 5, 6, 7)) {
            item(order(a, customer, state, "2031-01-02T12:00:00", "99.00", state == 6 ? 2 : 1),
                    small, "未完成不得覆盖标签", "错误规格", "1.00", 99);
        }
        item(order(a, customer, 3, "2030-12-31T23:59:59.999", "99.00", 1), small, "起点前", "错误规格", "1.00", 99);
        item(order(a, customer, 3, "2031-01-04T00:00:00", "99.00", 1), small, "终点不含", "错误规格", "1.00", 99);
        update("UPDATE sys_user SET status=0 WHERE id=?", a.principal().userId());
        update("UPDATE cake_merchant SET status=0 WHERE id=?", a.id());
        JsonNode result = request(hotRequest("/api/admin").param("merchantId", a.id().toString()), admin, 200, 200);
        assertThat(result.path("merchantId").asText()).isEqualTo(a.id().toString());
        assertThat(result.path("startDate").asText()).isEqualTo("2031-01-01");
        assertThat(result.path("endDate").asText()).isEqualTo("2031-01-04");
        JsonNode rows = result.path("items");
        assertThat(rows.size()).isEqualTo(2);
        assertThat(rows.get(0).path("productId").asText()).isEqualTo(small.toString());
        assertThat(rows.get(0).path("productSpec").asText()).isEqualTo("历史6寸");
        assertThat(rows.get(0).path("quantity").asLong()).isEqualTo(3);
        assertThat(rows.get(0).path("salesAmount").asText()).isEqualTo("1.20");
        assertThat(rows.get(1).path("productId").asText()).isEqualTo(large.toString());
        assertThat(rows.get(1).path("productSpec").asText()).isEqualTo("历史8寸");
        assertThat(rows.get(1).path("quantity").asLong()).isEqualTo(2);
        assertThat(rows.get(1).path("salesAmount").asText()).isEqualTo("2.00");
        assertThat(sales(admin, "/api/admin", "day", "2031-01-01", "2031-01-04")
                .path("totals").path("salesAmount").asText()).isEqualTo("3.20");
    }

    @ParameterizedTest @ValueSource(strings = {"2031-02-29|2031-03-01|day", "2031-1-01|2031-01-03|day",
            "2031-01-03|2031-01-03|day", "2031-01-04|2031-01-03|day", "2031-01-01|2032-01-03|day",
            "2031-01-02|2031-03-01|month", "2031-01-01|2031-03-02|month", "2031-01-01|2032-02-01|month",
            "2031-01-01|2031-01-03|week"})
    void invalidStatisticsRangesHave40001(String raw) throws Exception {
        String[] fields = raw.split("\\|"); Shop a = shop(); AuthPrincipal admin = account("ADMIN");
        for (String prefix : List.of("/api/merchant", "/api/admin")) request(salesRequest(prefix, fields[2], fields[0], fields[1]),
                prefix.endsWith("admin") ? admin : a.principal(), 400, 40001);
        if (!fields[2].equals("month") && !fields[2].equals("week")) {
            request(get("/api/merchant/stats/hot-products").param("startDate", fields[0]).param("endDate", fields[1]), a.principal(), 400, 40001);
            request(get("/api/admin/stats/hot-products").param("startDate", fields[0]).param("endDate", fields[1]), admin, 400, 40001);
        }
    }

    @Test void everyEndpointChecksRolesAndDatabaseCurrentIdentity() throws Exception {
        Shop a = shop(); AuthPrincipal c = account("CUSTOMER"), admin = account("ADMIN");
        for (String path : List.of("/api/admin/orders", "/api/admin/orders/1", "/api/admin/stats/sales", "/api/admin/stats/hot-products")) {
            request(get(path), a.principal(), 403, 40302); request(get(path), c, 403, 40302); request(get(path), null, 401, 40102);
        }
        for (String path : List.of("/api/merchant/stats/sales", "/api/merchant/stats/hot-products")) {
            request(get(path), c, 403, 40302); request(get(path), admin, 403, 40302); request(get(path), null, 401, 40102);
        }
        update("UPDATE sys_user SET token_version=1 WHERE id=?", admin.userId());
        request(get("/api/admin/orders"), admin, 401, 40102);
        update("UPDATE sys_user SET token_version=0,status=0 WHERE id=?", admin.userId());
        request(get("/api/admin/orders"), admin, 403, 40301);
        update("UPDATE sys_user SET status=1,role='CUSTOMER' WHERE id=?", admin.userId());
        request(get("/api/admin/orders"), admin, 403, 40302);
    }

    @Test void adminOrderPaginationCombinesAllFiltersAndKeepsReadOnlySnapshots() throws Exception {
        Shop a = shop(), b = shop(); AuthPrincipal c = account("CUSTOMER"), other = account("CUSTOMER"), admin = account("ADMIN");
        BigInteger id = order(a, c, 3, "2031-01-02T00:00:00", "12.34", 1);
        order(a, other, 7, "2031-01-02T00:00:00", "20.00", 2);
        order(b, c, 3, "2031-01-02T00:00:00", "30.00", 1);
        String no = jdbc.queryForObject("SELECT order_no FROM cake_order WHERE id=?", String.class, new BigDecimal(id));
        JsonNode result = request(get("/api/admin/orders").param("merchantId", a.id().toString()).param("userId", c.userId().toString())
                .param("orderNo", no).param("status", "3").param("orderType", "1")
                .param("startTime", "2030-12-31T00:00:00.000+08:00").param("endTime", "2031-01-02T00:00:00.000+08:00"), admin, 200, 200);
        assertThat(result.path("page").asInt()).isEqualTo(1); assertThat(result.path("size").asInt()).isEqualTo(10);
        assertThat(result.path("total").asLong()).isEqualTo(1);
        JsonNode row = result.path("records").get(0);
        assertThat(row.path("id").asText()).isEqualTo(id.toString());
        assertThat(row.path("userId").asText()).isEqualTo(c.userId().toString());
        assertThat(row.path("merchantName").asText()).isEqualTo("历史下单店名");
        assertThat(row.path("allowedActions")).isEmpty(); assertThat(row.has("items")).isFalse();
        assertThat(request(get("/api/admin/orders").param("orderNo", no.substring(1)), admin, 200, 200).path("total").asLong()).isZero();
        assertThat(request(get("/api/admin/orders").param("merchantId", a.id().toString()).param("page", "999"), admin, 200, 200).path("records")).isEmpty();
        assertThat(request(get("/api/admin/orders").param("size", "100"), admin, 200, 200).path("size").asInt()).isEqualTo(100);
        for (String[] filter : List.of(new String[]{"merchantId", a.id().toString()},
                new String[]{"userId", c.userId().toString()}, new String[]{"status", "3"}, new String[]{"orderType", "1"})) {
            assertThat(request(get("/api/admin/orders").param(filter[0], filter[1]), admin, 200, 200)
                    .path("total").asLong()).as("standalone %s filter", filter[0]).isEqualTo(2);
        }
        assertThat(request(get("/api/admin/orders").param("merchantId", a.id().toString())
                .param("userId", other.userId().toString()).param("status", "3"), admin, 200, 200)
                .path("total").asLong()).as("filters must combine with AND").isZero();
    }

    @Test void adminOrderTimeRangeIsHalfOpenAndSortsCreationThenId() throws Exception {
        Shop a = shop(); AuthPrincipal c = account("CUSTOMER"), admin = account("ADMIN");
        BigInteger first = order(a, c, 3, "2031-01-02T00:00:00", "1.00", 1);
        BigInteger second = order(a, c, 3, "2031-01-02T00:00:00", "1.00", 1);
        order(a, c, 3, "2031-01-03T00:00:00", "1.00", 1);
        JsonNode records = request(get("/api/admin/orders").param("merchantId", a.id().toString())
                .param("startTime", "2031-01-01T00:00:00.000+08:00").param("endTime", "2031-01-02T00:00:00.000+08:00"), admin, 200, 200).path("records");
        assertThat(records.size()).isEqualTo(2);
        assertThat(records.get(0).path("id").asText()).isEqualTo(second.toString());
        assertThat(records.get(1).path("id").asText()).isEqualTo(first.toString());
    }

    @ParameterizedTest @ValueSource(strings = {"page=0", "size=101", "status=8", "orderType=3", "merchantId=0", "userId=-1",
            "orderNo=123456789012345678901234567890123", "startTime=2031-01-01T00:00:00.000+08:00",
            "startTime=2031-01-02T00:00:00.000+08:00|endTime=2031-01-01T00:00:00.000+08:00",
            "startTime=2031-01-01T00:00:00.000+08:00|endTime=2031-01-01T00:00:00.000+08:00",
            "startTime=2031-01-01T00:00:00.000+08:00|endTime=2032-01-03T00:00:00.000+08:00",
            "startTime=2031-02-29T00:00:00.000+08:00|endTime=2031-03-01T00:00:00.000+08:00"})
    void invalidAdminOrderFiltersReturn40001(String raw) throws Exception {
        AuthPrincipal admin = account("ADMIN"); var query = get("/api/admin/orders");
        for (String parameter : raw.split("\\|")) {
            String[] parts = parameter.split("=", 2); query.param(parts[0], parts[1]);
        }
        request(query, admin, 400, 40001);
    }

    @Test void adminDetailsKeepHistoryAllLifecycleFieldsAndNoWrites() throws Exception {
        Shop a = shop(); AuthPrincipal c = account("CUSTOMER"), admin = account("ADMIN");
        BigInteger p = product(a, "当前商品名", "当前规格");
        BigInteger id = order(a, c, 3, "2031-01-02T00:00:00", "12.34", 1);
        item(id, p, "历史商品名", "历史规格", "6.17", 2);
        update("UPDATE cake_merchant SET name='当前改名',status=0 WHERE id=?", a.id());
        JsonNode detail = request(get("/api/admin/orders/" + id), admin, 200, 200);
        assertThat(detail.path("merchantName").asText()).isEqualTo("历史下单店名");
        assertThat(detail.path("userId").asText()).isEqualTo(c.userId().toString());
        assertThat(detail.path("phone").asText()).isEqualTo("13800138000");
        assertThat(detail.path("address").asText()).isEqualTo("历史配送地址");
        assertThat(detail.path("remark").asText()).isEqualTo("历史备注");
        assertThat(detail.path("allowedActions")).isEmpty();
        for (String field : List.of("createTime", "expireTime", "payTime", "acceptTime", "startTime", "deliveryTime", "completeTime", "updateTime"))
            assertThat(detail.path(field).asText()).endsWith("+08:00");
        for (String field : List.of("readyTime", "cancelTime", "cancelReason")) assertThat(detail.path(field).isNull()).isTrue();
        JsonNode line = detail.path("items").get(0);
        assertThat(line.path("productName").asText()).isEqualTo("历史商品名");
        assertThat(line.path("productSpec").asText()).isEqualTo("历史规格");
        assertThat(line.path("price").asText()).isEqualTo("6.17");
        assertThat(line.path("quantity").asInt()).isEqualTo(2); assertThat(line.path("subtotal").asText()).isEqualTo("12.34");
        assertThat(detail.has("requestHash")).isFalse();
        request(get("/api/admin/orders/18446744073709551615"), admin, 404, 40402);
        for (String action : List.of("accept", "cancel", "payment")) {
            // Unimplemented routes keep the existing framework 404 and do not invent a business code.
            var response = mvc.perform(post("/api/admin/orders/" + id + "/" + action)
                    .header("Authorization", "Bearer " + jwt.issue(admin).token())).andReturn().getResponse();
            assertThat(response.getStatus()).isEqualTo(404);
        }
        assertThat(request(get("/api/admin/orders/" + id), admin, 200, 200)).isEqualTo(detail);
        BigInteger cancelled = order(a, c, 4, "2031-01-02T00:00:00", "1.00", 1);
        JsonNode cancellation = request(get("/api/admin/orders/" + cancelled), admin, 200, 200);
        assertThat(cancellation.path("cancelReason").asText()).isEqualTo("历史取消原因");
        assertThat(cancellation.path("cancelTime").isNull()).isFalse();
    }

    @Test void allSixGetEndpointsLeaveTheSixExistingTablesUnchanged() throws Exception {
        Shop shop = shop(); AuthPrincipal customer = account("CUSTOMER"), admin = account("ADMIN");
        BigInteger product = product(shop, "只读检查商品", "标准份");
        BigInteger order = order(shop, customer, 3, "2031-01-02T00:00:00", "2.00", 1);
        item(order, product, "只读历史商品", "历史规格", "1.00", 2);
        String original = dataFingerprint();
        for (String prefix : List.of("/api/merchant", "/api/admin")) {
            AuthPrincipal principal = prefix.endsWith("admin") ? admin : shop.principal();
            request(salesRequest(prefix, "day", "2031-01-01", "2031-01-04"), principal, 200, 200);
            request(hotRequest(prefix), principal, 200, 200);
        }
        request(get("/api/admin/orders").param("merchantId", shop.id().toString()), admin, 200, 200);
        request(get("/api/admin/orders/" + order), admin, 200, 200);
        assertThat(dataFingerprint()).as("GET requests preserve complete row content in all six tables").isEqualTo(original);
    }

    @Test void unknownOrRepeatedStatisticsParametersAreRejected() throws Exception {
        Shop shop = shop(); AuthPrincipal admin = account("ADMIN");
        for (String prefix : List.of("/api/merchant", "/api/admin")) {
            AuthPrincipal principal = prefix.endsWith("admin") ? admin : shop.principal();
            request(hotRequest(prefix).param("topN", "20"), principal, 400, 40001);
            request(hotRequest(prefix).param("granularity", "day"), principal, 400, 40001);
            request(hotRequest(prefix).param("startDate", "2031-01-01"), principal, 400, 40001);
            request(salesRequest(prefix, "day", "2031-01-01", "2031-01-04").param("page", "1"), principal, 400, 40001);
            request(get(prefix + "/stats/sales"), principal, 400, 40001);
            request(get(prefix + "/stats/hot-products"), principal, 400, 40001);
        }
        request(get("/api/admin/orders").param("unexpected", "1"), admin, 400, 40001);
    }

    private JsonNode sales(AuthPrincipal who, String prefix, String unit, String start, String end) throws Exception {
        return request(salesRequest(prefix, unit, start, end), who, 200, 200);
    }
    private MockHttpServletRequestBuilder salesRequest(String prefix, String unit, String start, String end) {
        return get(prefix + "/stats/sales").param("granularity", unit).param("startDate", start).param("endDate", end);
    }
    private MockHttpServletRequestBuilder hotRequest(String prefix) {
        return get(prefix + "/stats/hot-products").param("startDate", "2031-01-01").param("endDate", "2031-01-04");
    }
    private JsonNode request(MockHttpServletRequestBuilder builder, AuthPrincipal who, int http, int code) throws Exception {
        if (who != null) builder.header("Authorization", "Bearer " + jwt.issue(who).token());
        var response = mvc.perform(builder).andReturn().getResponse();
        assertThat(response.getStatus()).as("HTTP body: %s", response.getContentAsString()).isEqualTo(http);
        JsonNode root = json.readTree(response.getContentAsByteArray());
        assertThat(root.path("code").asInt()).as("response: %s", root).isEqualTo(code);
        return root.path("data");
    }
    private AuthPrincipal account(String role) {
        String phone;
        do { phone = "139" + String.format("%08d", Math.floorMod(UUID.randomUUID().getLeastSignificantBits(), 100_000_000L)); }
        while (jdbc.queryForObject("SELECT COUNT(*) FROM sys_user WHERE username=? OR phone=?", Long.class, phone, phone) != 0);
        BigInteger id = insert("INSERT INTO sys_user(username,password,nickname,phone,role) VALUES(?,?,'Phase91测试',?,?)", phone, HASH, phone, role);
        users.add(id); return new AuthPrincipal(id, role, 0, null);
    }
    private Shop shop() {
        AuthPrincipal owner = account("MERCHANT");
        BigInteger id = insert("INSERT INTO cake_merchant(user_id,name,phone,address) VALUES(?,'统计当前店名','13800138000','测试地址')", owner.userId());
        shops.add(id);
        BigInteger category = insert("INSERT INTO cake_category(merchant_id,name,status) VALUES(?,'统计分类',1)", id);
        return new Shop(id, category, new AuthPrincipal(owner.userId(), "MERCHANT", 0, id));
    }
    private BigInteger product(Shop shop, String name, String spec) {
        return insert("INSERT INTO cake_product(merchant_id,category_id,name,spec,price,stock,status) VALUES(?,?,?,?,1.00,100,1)", shop.id(), shop.category(), name, spec);
    }
    private BigInteger order(Shop shop, AuthPrincipal c, int state, String end, String amount, int type) {
        LocalDateTime complete = LocalDateTime.parse(end), created = complete.minusDays(1);
        LocalDateTime pay = state == 0 || state == 4 ? null : created.plusMinutes(1);
        LocalDateTime accept = List.of(1, 2, 3, 5, 6).contains(state) ? created.plusMinutes(2) : null;
        LocalDateTime start = List.of(2, 3, 5, 6).contains(state) ? created.plusMinutes(3) : null;
        LocalDateTime delivery = type == 1 && List.of(2, 3).contains(state) ? created.plusMinutes(4) : null;
        LocalDateTime ready = type == 2 && List.of(6, 3).contains(state) ? created.plusMinutes(4) : null;
        return insert("INSERT INTO cake_order(merchant_id,merchant_name,order_no,user_id,request_id,request_hash,total_amount,status,order_type,receiver,phone,address,remark,create_time,expire_time,pay_time,accept_time,start_time,delivery_time,ready_time,complete_time,cancel_time,cancel_reason,update_time) VALUES(?,'历史下单店名',?,?,?,?,?,?,?,'历史顾客','13800138000',?,'历史备注',?,?,?,?,?,?,?,?,?,?,?)",
                shop.id(), UUID.randomUUID().toString().replace("-", ""), c.userId(), UUID.randomUUID().toString(), "0".repeat(64),
                new BigDecimal(amount), state, type, type == 1 ? "历史配送地址" : null, created, created.plusMinutes(30),
                pay, accept, start, delivery, ready, state == 3 ? complete : null, state == 4 ? complete : null,
                state == 4 ? "历史取消原因" : null, complete);
    }
    private void item(BigInteger order, BigInteger product, String name, String spec, String price, int quantity) {
        BigDecimal money = new BigDecimal(price);
        insert("INSERT INTO cake_order_item(order_id,product_id,product_name,product_spec,price,quantity,subtotal) VALUES(?,?,?,?,?,?,?)", order, product, name, spec, money, quantity, money.multiply(BigDecimal.valueOf(quantity)));
    }
    private BigInteger insert(String sql, Object... values) {
        var key = new GeneratedKeyHolder();
        jdbc.update(connection -> {
            PreparedStatement statement = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
            for (int i = 0; i < values.length; i++) statement.setObject(i + 1, decimal(values[i]));
            return statement;
        }, key);
        return new BigInteger(Objects.requireNonNull(key.getKey()).toString());
    }
    private int update(String sql, Object... values) { return jdbc.update(sql, Arrays.stream(values).map(StatisticsAndAdminOrdersHttpMySqlTests::decimal).toArray()); }
    private static Object decimal(Object value) { return value instanceof BigInteger id ? new BigDecimal(id) : value; }
    private Map<String, Long> counts() {
        Map<String, Long> result = new LinkedHashMap<>(); TABLES.forEach(table -> result.put(table, jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Long.class))); return result;
    }
    private String dataFingerprint() throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        for (String table : TABLES) {
            digest.update(table.getBytes(StandardCharsets.UTF_8));
            digest.update(json.writeValueAsBytes(jdbc.queryForList("SELECT * FROM " + table + " ORDER BY id")));
        }
        return HexFormat.of().formatHex(digest.digest());
    }
    private static String secret() { byte[] bytes = new byte[32]; new SecureRandom().nextBytes(bytes); return Base64.getEncoder().encodeToString(bytes); }
    private record Shop(BigInteger id, BigInteger category, AuthPrincipal principal) { }
}
