package com.cake.platform.stats;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.List;
import com.cake.platform.controller.stats.AdminStatisticsController;
import com.cake.platform.controller.stats.MerchantStatisticsController;
import com.cake.platform.exception.GlobalExceptionHandler;
import com.cake.platform.mapper.AdminMapper;
import com.cake.platform.mapper.OrderMapper;
import com.cake.platform.mapper.StatisticsMapper;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.stats.StatisticsService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** HTTP contract through real parsers/service; authentication filter/DB checks belong to MySQL HTTP tests. */
class StatisticsControllerTests {
    private static final BigInteger STORE = BigInteger.valueOf(5);
    private final StatisticsMapper stats = mock(StatisticsMapper.class);
    private final OrderMapper orders = mock(OrderMapper.class);
    private final AdminMapper admins = mock(AdminMapper.class);
    private MockMvc mvc;

    @BeforeEach void setup() {
        var manager = mock(PlatformTransactionManager.class);
        when(manager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        var service = new StatisticsService(stats, orders, admins, manager);
        var json = new ObjectMapper().findAndRegisterModules()
                .disable(com.fasterxml.jackson.databind.SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        mvc = MockMvcBuilders.standaloneSetup(new MerchantStatisticsController(service), new AdminStatisticsController(service))
                .setControllerAdvice(new GlobalExceptionHandler(json))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setMessageConverters(new MappingJackson2HttpMessageConverter(json)).build();
        when(orders.merchantIdOfUser(BigInteger.TEN)).thenReturn(STORE);
    }
    @AfterEach void clearIdentity() { SecurityContextHolder.clearContext(); }

    @Test void merchantSalesReturnsFixedMoneyAndZeroBucketsAndScope() throws Exception {
        as("MERCHANT");
        when(stats.sales(eq(STORE), eq("day"), any())).thenReturn(List.of(
                new StatisticsMapper.SalesBucket("2026-11-01", new BigDecimal("12.50"), 1)));
        mvc.perform(get("/api/merchant/stats/sales").param("granularity", "day")
                .param("startDate", "2026-11-01").param("endDate", "2026-11-03"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.merchantId").value("5"))
                .andExpect(jsonPath("$.data.startDate").value("2026-11-01"))
                .andExpect(jsonPath("$.data.endDate").value("2026-11-03"))
                .andExpect(jsonPath("$.data.totals.salesAmount").value("12.50"))
                .andExpect(jsonPath("$.data.totals.orderCount").value(1))
                .andExpect(jsonPath("$.data.series.length()").value(2))
                .andExpect(jsonPath("$.data.series[0].period").value("2026-11-01"))
                .andExpect(jsonPath("$.data.series[1].salesAmount").value("0.00"))
                .andExpect(jsonPath("$.data.series[1].orderCount").value(0));
    }

    @Test void merchantHotProductsHasHistoricalProductAndCurrentMerchantLabel() throws Exception {
        as("MERCHANT");
        when(stats.hotProducts(eq(STORE), any())).thenReturn(List.of(new StatisticsMapper.HotProduct(STORE,
                "当前商家", BigInteger.valueOf(21), "历史商品", "历史规格", 8, new BigDecimal("88.80"))));
        mvc.perform(get("/api/merchant/stats/hot-products").param("startDate", "2026-11-01")
                .param("endDate", "2026-11-03"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.merchantId").value("5"))
                .andExpect(jsonPath("$.data.items[0].rank").value(1))
                .andExpect(jsonPath("$.data.items[0].merchantName").value("当前商家"))
                .andExpect(jsonPath("$.data.items[0].productId").value("21"))
                .andExpect(jsonPath("$.data.items[0].productName").value("历史商品"))
                .andExpect(jsonPath("$.data.items[0].productSpec").value("历史规格"))
                .andExpect(jsonPath("$.data.items[0].quantity").value(8))
                .andExpect(jsonPath("$.data.items[0].salesAmount").value("88.80"));
    }

    @Test void adminUnfilteredSalesAndHotProductsReturnCompleteEmptyContracts() throws Exception {
        as("ADMIN");
        when(stats.sales(isNull(), eq("month"), any())).thenReturn(List.of());
        when(stats.hotProducts(isNull(), any())).thenReturn(List.of());
        mvc.perform(get("/api/admin/stats/sales").param("granularity", "month")
                .param("startDate", "2026-11-01").param("endDate", "2027-01-01"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.merchantId").isEmpty())
                .andExpect(jsonPath("$.data.granularity").value("month"))
                .andExpect(jsonPath("$.data.totals.salesAmount").value("0.00"))
                .andExpect(jsonPath("$.data.totals.orderCount").value(0))
                .andExpect(jsonPath("$.data.series.length()").value(2))
                .andExpect(jsonPath("$.data.series[1].period").value("2026-12"));
        mvc.perform(get("/api/admin/stats/hot-products").param("startDate", "2026-11-01")
                .param("endDate", "2026-11-03"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.merchantId").isEmpty())
                .andExpect(jsonPath("$.data.items").isArray()).andExpect(jsonPath("$.data.items.length()").value(0));
    }

    @Test void merchantScopeOverrideAndWrongRolesReturn40302() throws Exception {
        as("MERCHANT");
        for (String endpoint : List.of("sales", "hot-products")) {
            var request = get("/api/merchant/stats/" + endpoint).param("startDate", "2026-11-01")
                    .param("endDate", "2026-11-03").param("merchantId", "5");
            if (endpoint.equals("sales")) { request.param("granularity", "day"); }
            mvc.perform(request).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value(40302));
        }
        for (String role : List.of("CUSTOMER", "MERCHANT")) {
            as(role);
            mvc.perform(get("/api/admin/stats/sales").param("granularity", "day")
                    .param("startDate", "2026-11-01").param("endDate", "2026-11-03"))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value(40302));
            mvc.perform(get("/api/admin/stats/hot-products").param("startDate", "2026-11-01")
                    .param("endDate", "2026-11-03"))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value(40302));
        }
        as("ADMIN");
        mvc.perform(get("/api/merchant/stats/sales").param("granularity", "day")
                .param("startDate", "2026-11-01").param("endDate", "2026-11-03"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value(40302));
        verifyNoInteractions(stats);
    }

    @Test void invalidDatesAndMissingMerchantUseExistingErrorContract() throws Exception {
        as("ADMIN");
        mvc.perform(get("/api/admin/stats/sales").param("granularity", "day")
                .param("startDate", "2026-02-29").param("endDate", "2026-03-03"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(40001))
                .andExpect(jsonPath("$.data.fieldErrors.startDate[0]").isString());
        for (String endpoint : List.of("sales", "hot-products")) {
            var request = get("/api/admin/stats/" + endpoint).param("startDate", "2026-11-01")
                    .param("endDate", "2026-11-03").param("merchantId", "999");
            if (endpoint.equals("sales")) { request.param("granularity", "day"); }
            mvc.perform(request).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value(40404));
        }
        verifyNoInteractions(stats);
    }

    @Test void getBodiesAndUnknownQueryControlsAreRejectedAndNoWritesAreMapped() throws Exception {
        as("MERCHANT");
        mvc.perform(get("/api/merchant/stats/sales").param("granularity", "day")
                .param("startDate", "2026-11-01").param("endDate", "2026-11-03")
                .contentType(MediaType.APPLICATION_JSON).content("{\"merchantId\":\"5\"}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value(40302));
        mvc.perform(get("/api/merchant/stats/hot-products").param("startDate", "2026-11-01")
                .param("endDate", "2026-11-03").param("topN", "100"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(40001));
        mvc.perform(post("/api/merchant/stats/sales")).andExpect(status().isMethodNotAllowed());
        mvc.perform(patch("/api/admin/stats/hot-products")).andExpect(status().isMethodNotAllowed());
        verifyNoInteractions(stats);
    }

    private void as(String role) {
        var principal = new AuthPrincipal(BigInteger.TEN, role, 0, role.equals("MERCHANT") ? STORE : null);
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of()));
    }
}
