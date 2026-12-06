package com.cake.platform.order;

import java.util.List;
import java.util.Map;
import com.cake.platform.dto.OrderRequests;
import com.cake.platform.exception.FieldValidationException;
import com.cake.platform.security.AuthFailure;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;

class OrderRequestsTests {
    private final ObjectMapper json = new ObjectMapper();

    private JsonNode body(String value) throws Exception { return json.readTree(value); }

    @Test void createMergesDuplicateProductsAndHashesCanonicalContent() throws Exception {
        OrderRequests.OrderCreate first = OrderRequests.create(body("""
                {"requestId":"6f1e8e6e-1a3d-4c6f-8c1d-2b7a9e0f1a2b","merchantId":"5",
                 "items":[{"productId":"21","quantity":2},{"productId":"20","quantity":1},
                          {"productId":"21","quantity":3}],
                 "orderType":1,"receiver":" 张三 ","phone":"13800138000","address":" 测试路1号 ","remark":" 少糖 "}
                """));
        OrderRequests.OrderCreate second = OrderRequests.create(body("""
                {"requestId":"6f1e8e6e-1a3d-4c6f-8c1d-2b7a9e0f1a2b","merchantId":"5",
                 "items":[{"productId":"20","quantity":1},{"productId":"21","quantity":5}],
                 "orderType":1,"receiver":"张三","phone":"13800138000","address":"测试路1号","remark":"少糖"}
                """));

        assertThat(first.items()).containsExactly(
                new OrderRequests.Item(new java.math.BigInteger("20"), 1),
                new OrderRequests.Item(new java.math.BigInteger("21"), 5));
        assertThat(first.requestHash()).isEqualTo(second.requestHash()).hasSize(64);
        assertThat(first.receiver()).isEqualTo("张三");
        assertThat(first.address()).isEqualTo("测试路1号");
    }

    @Test void createRejectsPickupAddressAndMissingDeliveryAddress() throws Exception {
        FieldValidationException pickup = catchThrowableOfType(() -> OrderRequests.create(body("""
                {"requestId":"6f1e8e6e-1a3d-4c6f-8c1d-2b7a9e0f1a2b","merchantId":"5",
                 "items":[{"productId":"21","quantity":1}],"orderType":2,
                 "receiver":"张三","phone":"13800138000","address":"测试路1号"}
                """)), FieldValidationException.class);
        assertThat(pickup.fieldErrors()).containsKey("address");

        FieldValidationException delivery = catchThrowableOfType(() -> OrderRequests.create(body("""
                {"requestId":"6f1e8e6e-1a3d-4c6f-8c1d-2b7a9e0f1a2b","merchantId":"5",
                 "items":[{"productId":"21","quantity":1}],"orderType":1,
                 "receiver":"张三","phone":"13800138000"}
                """)), FieldValidationException.class);
        assertThat(delivery.fieldErrors()).containsKey("address");
    }

    @Test void createRejectsQuantityBoundsAndProtectedPrice() throws Exception {
        FieldValidationException quantity = catchThrowableOfType(() -> OrderRequests.create(body("""
                {"requestId":"6f1e8e6e-1a3d-4c6f-8c1d-2b7a9e0f1a2b","merchantId":"5",
                 "items":[{"productId":"21","quantity":100}],"orderType":2,
                 "receiver":"张三","phone":"13800138000"}
                """)), FieldValidationException.class);
        assertThat(quantity.fieldErrors()).containsKey("items[0].quantity");

        AuthFailure price = catchThrowableOfType(() -> OrderRequests.create(body("""
                {"requestId":"6f1e8e6e-1a3d-4c6f-8c1d-2b7a9e0f1a2b","merchantId":"5",
                 "items":[{"productId":"21","quantity":1,"price":"1.00"}],"orderType":2,
                 "receiver":"张三","phone":"13800138000"}
                """)), AuthFailure.class);
        assertThat(price.errorCode().code()).isEqualTo(40302);
    }

    @Test void createRejectsMoreThanTwentyLinesAndNonUuidRequest() throws Exception {
        StringBuilder items = new StringBuilder();
        for (int i = 1; i <= 21; i++) {
            if (i > 1) { items.append(','); }
            items.append("{\"productId\":\"").append(i).append("\",\"quantity\":1}");
        }
        FieldValidationException tooMany = catchThrowableOfType(() -> OrderRequests.create(body("""
                {"requestId":"not-a-uuid","merchantId":"5","items":[%s],"orderType":2,
                 "receiver":"张三","phone":"13800138000"}
                """.formatted(items))), FieldValidationException.class);
        assertThat(tooMany.fieldErrors()).containsKeys("requestId", "items");
    }

    @Test void listParsesHalfOpenRangeAndRejectsUnpairedDates() {
        Map<String, String[]> valid = Map.of(
                "page", new String[]{"2"}, "size", new String[]{"20"},
                "status", new String[]{"0"}, "orderType", new String[]{"1"},
                "startTime", new String[]{"2026-01-01T00:00:00.000+08:00"},
                "endTime", new String[]{"2026-12-31T23:59:59.999+08:00"});
        OrderRequests.OrderQuery query = OrderRequests.list(valid);
        assertThat(query.page()).isEqualTo(2);
        assertThat(query.size()).isEqualTo(20);
        assertThat(query.status()).isZero();
        assertThat(query.offset()).isEqualTo(20);
        assertThat(query.startTime()).isNotNull();
        assertThat(query.endTime()).isAfter(query.startTime());

        FieldValidationException unpaired = catchThrowableOfType(() -> OrderRequests.list(Map.of(
                "startTime", new String[]{"2026-01-01T00:00:00.000+08:00"})),
                FieldValidationException.class);
        assertThat(unpaired.fieldErrors()).containsKey("endTime");
    }

    @Test void listRejectsUserIdAsProtectedAndOverlongRange() {
        AuthFailure protectedField = catchThrowableOfType(() -> OrderRequests.list(
                Map.of("userId", new String[]{"3"})), AuthFailure.class);
        assertThat(protectedField.errorCode().code()).isEqualTo(40302);

        FieldValidationException range = catchThrowableOfType(() -> OrderRequests.list(Map.of(
                "startTime", new String[]{"2024-01-01T00:00:00.000+08:00"},
                "endTime", new String[]{"2026-01-02T00:00:00.000+08:00"})),
                FieldValidationException.class);
        assertThat(range.fieldErrors()).containsKey("endTime");
    }

    @Test void paymentAndCancellationAcceptOnlyTheirFields() throws Exception {
        assertThat(OrderRequests.paymentResult(body("{\"result\":\"success\"}"))).isEqualTo("success");
        assertThat(OrderRequests.cancelReason(body("{\"reason\":\" 临时有事 \"}"))).isEqualTo("临时有事");

        FieldValidationException badResult = catchThrowableOfType(
                () -> OrderRequests.paymentResult(body("{\"result\":\"ok\"}")),
                FieldValidationException.class);
        assertThat(badResult.fieldErrors()).containsKey("result");

        AuthFailure amount = catchThrowableOfType(
                () -> OrderRequests.paymentResult(body("{\"result\":\"success\",\"amount\":\"1.00\"}")),
                AuthFailure.class);
        assertThat(amount.errorCode().code()).isEqualTo(40302);
    }

    @Test void queryOffsetStaysNullWhenItWouldOverflow() {
        OrderRequests.OrderQuery query = OrderRequests.list(Map.of(
                "page", new String[]{"9223372036854775807"}, "size", new String[]{"100"}));
        assertThat(query.offset()).isNull();
    }

    @Test void itemListIsImmutableAndStatusNamesAreComplete() {
        OrderRequests.OrderCreate input = new OrderRequests.OrderCreate(
                "6f1e8e6e-1a3d-4c6f-8c1d-2b7a9e0f1a2b", java.math.BigInteger.ONE,
                List.of(new OrderRequests.Item(java.math.BigInteger.TEN, 1)), 2,
                "张三", "13800138000", null, null);
        assertThatThrownBy(() -> input.items().add(new OrderRequests.Item(java.math.BigInteger.ONE, 1)))
                .isInstanceOf(UnsupportedOperationException.class);
        assertThat(com.cake.platform.vo.OrderStatus.name(0)).isEqualTo("待付款");
        assertThat(com.cake.platform.vo.OrderStatus.name(7)).isEqualTo("待接单");
        assertThat(com.cake.platform.vo.OrderStatus.name(4)).isEqualTo("已取消");
    }
}
