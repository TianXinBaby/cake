package com.cake.platform.order;

import java.math.BigInteger;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import com.cake.platform.dto.AdminOrderRequests;
import com.cake.platform.dto.MerchantOrderRequests;
import com.cake.platform.dto.OrderRequests;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.exception.FieldValidationException;
import com.cake.platform.security.AuthFailure;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.*;

class AdminOrderRequestsTests {
    @Test void defaultsAndOptionalOwnershipFiltersReuseQOrderWithoutMutatingInput() {
        var defaults = AdminOrderRequests.list(Map.of());
        assertThat(defaults.filters().page()).isEqualTo(1);
        assertThat(defaults.filters().size()).isEqualTo(10);
        assertThat(defaults.merchantId()).isNull();
        assertThat(defaults.userId()).isNull();

        var input = new LinkedHashMap<String, String[]>();
        input.put("merchantId", new String[]{"18446744073709551615"});
        input.put("userId", new String[]{"9223372036854775808"});
        input.put("page", new String[]{"2"});
        input.put("size", new String[]{"100"});
        input.put("orderNo", new String[]{" exact-number "});
        input.put("status", new String[]{"7"});
        input.put("orderType", new String[]{"2"});
        input.put("startTime", new String[]{"2026-01-01T00:00:00Z"});
        input.put("endTime", new String[]{"2026-01-02T00:00:00+08:00"});
        var query = AdminOrderRequests.list(input);
        assertThat(input).hasSize(9);
        assertThat(query.merchantId()).isEqualTo(new BigInteger("18446744073709551615"));
        assertThat(query.userId()).isEqualTo(new BigInteger("9223372036854775808"));
        assertThat(query.filters().offset()).isEqualTo(100);
        assertThat(query.filters().orderNo()).isEqualTo("exact-number");
        assertThat(query.filters().status()).isEqualTo(7);
        assertThat(query.filters().orderType()).isEqualTo(2);
        assertThat(query.filters().startTime()).isEqualTo(LocalDateTime.of(2026, 1, 1, 8, 0));
        assertThat(query.filters().endTime()).isEqualTo(LocalDateTime.of(2026, 1, 2, 0, 0));
    }

    @ParameterizedTest
    @CsvSource({"page,0", "page,-1", "size,0", "size,101", "status,8", "status,-1",
            "status,1.0", "orderType,0", "orderType,3", "merchantId,0", "userId,-1",
            "merchantId,18446744073709551616", "userId,18446744073709551616", "userId,1.0"})
    void invalidFiltersRetainFieldErrorContract(String field, String value) {
        var error = catchThrowableOfType(() -> AdminOrderRequests.list(Map.of(field, new String[]{value})),
                FieldValidationException.class);
        assertThat(error.errorCode().code()).isEqualTo(40001);
        assertThat(error.fieldErrors()).containsKey(field);
    }

    @ParameterizedTest
    @ValueSource(strings = {"merchantId", "userId", "page", "status"})
    void repeatedParametersAreInvalid(String field) {
        var error = catchThrowableOfType(() -> AdminOrderRequests.list(Map.of(field, new String[]{"1", "2"})),
                FieldValidationException.class);
        assertThat(error.fieldErrors()).containsKey(field);
    }

    @Test void orderNumberLimitUsesCodePointsAndAllEightStatusesAreAccepted() {
        assertThat(AdminOrderRequests.list(Map.of("orderNo", new String[]{"订".repeat(32)}))
                .filters().orderNo()).hasSize(32);
        var error = catchThrowableOfType(() -> AdminOrderRequests.list(
                Map.of("orderNo", new String[]{"订".repeat(33)})), FieldValidationException.class);
        assertThat(error.fieldErrors()).containsKey("orderNo");
        for (int status = 0; status <= 7; status++) {
            assertThat(AdminOrderRequests.list(Map.of("status", new String[]{Integer.toString(status)}))
                    .filters().status()).isEqualTo(status);
        }
    }

    @ParameterizedTest
    @CsvSource({"2026-01-01T00:00:00+08:00,2026-01-01T00:00:00+08:00",
            "2026-01-02T00:00:00+08:00,2026-01-01T00:00:00+08:00",
            "2026-01-01T00:00:00+08:00,2027-01-03T00:00:00+08:00",
            "2026-02-30T00:00:00+08:00,2026-03-01T00:00:00+08:00",
            "2026-01-01,2026-01-02"})
    void invalidTimeRangesReturn40001(String start, String end) {
        var error = catchThrowableOfType(() -> AdminOrderRequests.list(Map.of(
                "startTime", new String[]{start}, "endTime", new String[]{end})), FieldValidationException.class);
        assertThat(error.errorCode().code()).isEqualTo(40001);
    }

    @Test void timePairAndExact366DayLimitArePreserved() {
        for (String field : new String[]{"startTime", "endTime"}) {
            var error = catchThrowableOfType(() -> AdminOrderRequests.list(
                    Map.of(field, new String[]{"2026-01-01T00:00:00+08:00"})), FieldValidationException.class);
            assertThat(error.fieldErrors()).containsKey(field.equals("startTime") ? "endTime" : "startTime");
        }
        var range = AdminOrderRequests.list(Map.of("startTime", new String[]{"2026-01-01T00:00:00+08:00"},
                "endTime", new String[]{"2027-01-02T00:00:00+08:00"}));
        assertThat(range.filters().endTime()).isEqualTo(range.filters().startTime().plusDays(366));
    }

    @Test void platformAdapterDoesNotWidenCustomerOrMerchantOwnershipRules() {
        assertThatThrownBy(() -> OrderRequests.list(Map.of("merchantId", new String[]{"1"})))
                .isInstanceOf(AuthFailure.class);
        assertThatThrownBy(() -> OrderRequests.list(Map.of("userId", new String[]{"1"})))
                .isInstanceOf(AuthFailure.class);
        assertThatThrownBy(() -> MerchantOrderRequests.list(Map.of("merchantId", new String[]{"1"})))
                .isInstanceOf(AuthFailure.class);
        var unknown = catchThrowableOfType(() -> AdminOrderRequests.list(Map.of("keyword", new String[]{"x"})),
                BusinessException.class);
        assertThat(unknown.errorCode().code()).isEqualTo(40001);
    }
}
