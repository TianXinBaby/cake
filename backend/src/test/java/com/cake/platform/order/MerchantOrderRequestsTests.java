package com.cake.platform.order;

import java.math.BigInteger;
import java.util.Map;
import com.cake.platform.dto.MerchantOrderRequests;
import com.cake.platform.dto.OrderRequests;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.exception.FieldValidationException;
import com.cake.platform.security.AuthFailure;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;

class MerchantOrderRequestsTests {
    private final ObjectMapper json = new ObjectMapper();
    private JsonNode body(String value) throws Exception { return json.readTree(value); }

    @Test void merchantQueryAddsUnsignedUserIdWithoutWeakeningCustomerWhitelist() {
        var query = MerchantOrderRequests.list(Map.of("userId", new String[]{"18446744073709551615"},
                "page", new String[]{"2"}, "size", new String[]{"20"}, "status", new String[]{"7"},
                "orderType", new String[]{"2"}, "orderNo", new String[]{"abc"}));
        assertThat(query.userId()).isEqualTo(new BigInteger("18446744073709551615"));
        assertThat(query.filters().offset()).isEqualTo(20);
        assertThat(query.filters().orderType()).isEqualTo(2);
        assertThat(query.filters().orderNo()).isEqualTo("abc");
        assertThatThrownBy(() -> OrderRequests.list(Map.of("userId", new String[]{"2"})))
                .isInstanceOf(AuthFailure.class);
    }

    @Test void queryRejectsMerchantOverrideInvalidUserAndDuplicateParameters() {
        AuthFailure override = catchThrowableOfType(() -> MerchantOrderRequests.list(
                Map.of("merchantId", new String[]{"2"})), AuthFailure.class);
        assertThat(override.errorCode().code()).isEqualTo(40302);
        for (String invalid : new String[]{"0", "-1", "1.5", "18446744073709551616", ""}) {
            FieldValidationException failure = catchThrowableOfType(() -> MerchantOrderRequests.list(
                    Map.of("userId", new String[]{invalid})), FieldValidationException.class);
            assertThat(failure.fieldErrors()).containsOnlyKeys("userId");
        }
        assertThatThrownBy(() -> MerchantOrderRequests.list(Map.of("userId", new String[]{"1", "2"})))
                .isInstanceOf(FieldValidationException.class);
        assertThatThrownBy(() -> MerchantOrderRequests.list(Map.of("phone", new String[]{"13800138000"})))
                .isInstanceOf(BusinessException.class);
    }

    @Test void merchantQueryRetainsPairedDateAndPaginationValidation() {
        assertThatThrownBy(() -> MerchantOrderRequests.list(Map.of("startTime", new String[]{"2026-01-01"})))
                .isInstanceOf(FieldValidationException.class);
        assertThatThrownBy(() -> MerchantOrderRequests.list(Map.of("size", new String[]{"101"})))
                .isInstanceOf(FieldValidationException.class);
        var query = MerchantOrderRequests.list(Map.of("page", new String[]{Long.toString(Long.MAX_VALUE)},
                "size", new String[]{"100"}));
        assertThat(query.filters().offset()).isNull();
    }

    @Test void acceptanceRequiresNumericSevenAndRejectsServerOwnedFields() throws Exception {
        assertThat(MerchantOrderRequests.accept(body("{\"expectedStatus\":7}"))).isEqualTo(7);
        for (String invalid : new String[]{"{}", "{\"expectedStatus\":null}", "{\"expectedStatus\":1}",
                "{\"expectedStatus\":\"7\"}", "{\"expectedStatus\":7.0}"}) {
            FieldValidationException failure = catchThrowableOfType(() -> MerchantOrderRequests.accept(body(invalid)),
                    FieldValidationException.class);
            assertThat(failure.fieldErrors()).containsOnlyKeys("expectedStatus");
        }
        assertThatThrownBy(() -> MerchantOrderRequests.accept(body("{\"expectedStatus\":7,\"merchantId\":\"2\"}")))
                .isInstanceOf(AuthFailure.class);
        assertThatThrownBy(() -> MerchantOrderRequests.accept(body("{\"expectedStatus\":7,\"extra\":1}")))
                .isInstanceOf(BusinessException.class);
    }

    @Test void transitionRequiresBothIntegerStatusesWithoutPermittingOwnershipOrTimeControl() throws Exception {
        assertThat(MerchantOrderRequests.transition(body("{\"expectedStatus\":5,\"status\":6}")))
                .isEqualTo(new MerchantOrderRequests.Transition(5, 6));
        FieldValidationException missing = catchThrowableOfType(() -> MerchantOrderRequests.transition(body("{}")),
                FieldValidationException.class);
        assertThat(missing.fieldErrors()).containsOnlyKeys("expectedStatus", "status");
        assertThatThrownBy(() -> MerchantOrderRequests.transition(body("{\"expectedStatus\":1,\"status\":99}")))
                .isInstanceOf(FieldValidationException.class);
        assertThatThrownBy(() -> MerchantOrderRequests.transition(body(
                "{\"expectedStatus\":1,\"status\":5,\"startTime\":\"2026-01-01\"}")))
                .isInstanceOf(AuthFailure.class);
    }

    @Test void cancellationRetainsTrimmedUnicodeReasonBoundsAndStrictWhitelist() throws Exception {
        assertThat(OrderRequests.cancelReason(body("{\"reason\":\"  客户协商取消  \"}"))).isEqualTo("客户协商取消");
        assertThat(OrderRequests.cancelReason(json.createObjectNode().put("reason", "糕".repeat(200)))).hasSize(200);
        for (String value : new String[]{"", "  ", "糕".repeat(201)}) {
            FieldValidationException failure = catchThrowableOfType(() -> OrderRequests.cancelReason(
                    json.createObjectNode().put("reason", value)), FieldValidationException.class);
            assertThat(failure.fieldErrors()).containsOnlyKeys("reason");
        }
        assertThatThrownBy(() -> OrderRequests.cancelReason(body("{\"reason\":\"取消\",\"status\":4}")))
                .isInstanceOf(AuthFailure.class);
    }
}
