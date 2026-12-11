package com.cake.platform.order;

import java.math.BigInteger;
import java.util.List;
import com.cake.platform.controller.auth.AuthExceptionHandler;
import com.cake.platform.controller.order.AdminOrderController;
import com.cake.platform.exception.GlobalExceptionHandler;
import com.cake.platform.mapper.OrderMapper;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.order.AdminOrderService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** MVC, real method security and service mapping without opening a database connection. */
class AdminOrderControllerTests {
    private static AnnotationConfigApplicationContext context;
    private static OrderMapper mapper;
    private static PlatformTransactionManager transactions;
    private static MockMvc mvc;

    @BeforeAll static void initialize() {
        context = new AnnotationConfigApplicationContext(Fixture.class);
        mapper = context.getBean(OrderMapper.class);
        transactions = context.getBean(PlatformTransactionManager.class);
        var json = new ObjectMapper().findAndRegisterModules();
        mvc = MockMvcBuilders.standaloneSetup(context.getBean(AdminOrderController.class))
                .setControllerAdvice(new AuthExceptionHandler(), new GlobalExceptionHandler(json))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setMessageConverters(new MappingJackson2HttpMessageConverter(json)).build();
    }

    @BeforeEach void prepare() {
        reset(mapper, transactions);
        when(transactions.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        when(mapper.adminOrders(any(), any(), any(), anyLong())).thenReturn(List.of());
        authenticate("ADMIN");
    }

    @AfterEach void clearAuthentication() { SecurityContextHolder.clearContext(); }
    @AfterAll static void closeContext() { context.close(); }

    @Test void adminListUsesDefaultsAndPublishesOnlySafeSummaryFields() throws Exception {
        when(mapper.adminOrders(isNull(), isNull(), any(), eq(0L)))
                .thenReturn(List.of(AdminOrderTestData.order(7, 1)));
        when(mapper.adminOrderCount(isNull(), isNull(), any())).thenReturn(1L);
        mvc.perform(get("/api/admin/orders"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.page").value(1)).andExpect(jsonPath("$.data.size").value(10))
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.records[0].userId").value(AdminOrderTestData.USER_ID.toString()))
                .andExpect(jsonPath("$.data.records[0].merchantName").value("下单时的商家名称"))
                .andExpect(jsonPath("$.data.records[0].totalAmount").value("130.50"))
                .andExpect(jsonPath("$.data.records[0].allowedActions").isEmpty())
                .andExpect(jsonPath("$.data.records[0].items").doesNotExist())
                .andExpect(jsonPath("$.data.records[0].requestHash").doesNotExist())
                .andExpect(jsonPath("$.data.records[0].requestId").doesNotExist());
    }

    @Test void adminDetailReturnsHistoryItemsEventsAndEmptyActions() throws Exception {
        when(mapper.adminOrder(AdminOrderTestData.ORDER_ID)).thenReturn(AdminOrderTestData.order(4, 1));
        when(mapper.orderItems(AdminOrderTestData.ORDER_ID)).thenReturn(List.of(AdminOrderTestData.item()));
        mvc.perform(get("/api/admin/orders/" + AdminOrderTestData.ORDER_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(AdminOrderTestData.ORDER_ID.toString()))
                .andExpect(jsonPath("$.data.userId").value(AdminOrderTestData.USER_ID.toString()))
                .andExpect(jsonPath("$.data.merchantName").value("下单时的商家名称"))
                .andExpect(jsonPath("$.data.receiver").value("顾客联系人"))
                .andExpect(jsonPath("$.data.address").value("历史配送地址"))
                .andExpect(jsonPath("$.data.items[0].productName").value("下单时蛋糕名称"))
                .andExpect(jsonPath("$.data.items[0].productSpec").value("下单时规格"))
                .andExpect(jsonPath("$.data.items[0].price").value("43.50"))
                .andExpect(jsonPath("$.data.items[0].quantity").value(3))
                .andExpect(jsonPath("$.data.items[0].subtotal").value("130.50"))
                .andExpect(jsonPath("$.data.acceptTime").exists())
                .andExpect(jsonPath("$.data.completeTime").exists())
                .andExpect(jsonPath("$.data.cancelReason").value("历史取消原因"))
                .andExpect(jsonPath("$.data.updateTime").exists())
                .andExpect(jsonPath("$.data.allowedActions").isEmpty())
                .andExpect(jsonPath("$.data.requestHash").doesNotExist())
                .andExpect(jsonPath("$.data.requestId").doesNotExist())
                .andExpect(jsonPath("$.data.replayed").doesNotExist());
    }

    @ParameterizedTest
    @CsvSource({"MERCHANT,/api/admin/orders", "CUSTOMER,/api/admin/orders",
            "MERCHANT,/api/admin/orders/1", "CUSTOMER,/api/admin/orders/1"})
    void realMethodSecurityRejectsNonAdminBeforePersistence(String role, String path) throws Exception {
        authenticate(role);
        mvc.perform(get(path)).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value(40302));
        verifyNoInteractions(mapper, transactions);
    }

    @ParameterizedTest
    @CsvSource({"size,101", "page,0", "status,8", "orderType,3", "merchantId,0", "userId,0",
            "startTime,invalid"})
    void invalidListParametersUse40001AndPublicFieldErrors(String field, String value) throws Exception {
        mvc.perform(get("/api/admin/orders").param(field, value)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(40001)).andExpect(jsonPath("$.data.fieldErrors").isMap());
        verifyNoInteractions(mapper);
    }

    @Test void missingOrderUses40402() throws Exception {
        mvc.perform(get("/api/admin/orders/10")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value(40402));
        verify(mapper).adminOrder(BigInteger.TEN);
        verifyNoMoreInteractions(mapper);
    }

    @Test void listSupportsOptionalOwnershipFiltersAndOutOfRangePage() throws Exception {
        mvc.perform(get("/api/admin/orders").param("merchantId", "8").param("userId", "12")
                .param("page", "999").param("size", "100"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.records").isEmpty())
                .andExpect(jsonPath("$.data.page").value(999)).andExpect(jsonPath("$.data.size").value(100));
        verify(mapper).adminOrders(eq(BigInteger.valueOf(8)), eq(BigInteger.valueOf(12)),
                argThat(q -> q.page() == 999 && q.size() == 100), eq(99800L));
    }

    @Test void queryEndpointsRejectBodiesAndUnexpectedFilters() throws Exception {
        mvc.perform(get("/api/admin/orders").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(40001));
        mvc.perform(get("/api/admin/orders").param("keyword", "x"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(40001));
        mvc.perform(get("/api/admin/orders/1").param("page", "1"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(40001));
        verifyNoInteractions(mapper);
    }

    @Test void orderEndpointsExposeNoWriteMappings() throws Exception {
        mvc.perform(post("/api/admin/orders")).andExpect(status().isMethodNotAllowed());
        mvc.perform(patch("/api/admin/orders/1")).andExpect(status().isMethodNotAllowed());
        mvc.perform(delete("/api/admin/orders/1")).andExpect(status().isMethodNotAllowed());
        for (String action : new String[]{"accept", "cancel", "payment", "status"}) {
            mvc.perform(post("/api/admin/orders/1/" + action)).andExpect(status().isNotFound());
        }
        assertThat(AdminOrderController.class.getAnnotation(
                org.springframework.security.access.prepost.PreAuthorize.class).value()).isEqualTo("hasRole('ADMIN')");
        verifyNoInteractions(mapper);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-1", "18446744073709551616", "wrong"})
    void invalidPathIdsReturn40001(String id) throws Exception {
        mvc.perform(get("/api/admin/orders/" + id)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(40001));
        verifyNoInteractions(mapper);
    }

    private static void authenticate(String role) {
        var principal = new AuthPrincipal(BigInteger.ONE, role, 0,
                role.equals("MERCHANT") ? BigInteger.valueOf(8) : null);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(principal,
                null, List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }

    @Configuration(proxyBeanMethods = false)
    @EnableMethodSecurity
    static class Fixture {
        @Bean OrderMapper orderMapper() { return mock(OrderMapper.class); }
        @Bean PlatformTransactionManager transactions() { return mock(PlatformTransactionManager.class); }
        @Bean AdminOrderService service(OrderMapper mapper, PlatformTransactionManager transactions) {
            return new AdminOrderService(mapper, transactions);
        }
        @Bean AdminOrderController controller(AdminOrderService service) { return new AdminOrderController(service); }
    }
}
