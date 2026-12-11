package com.cake.platform.stats;

import java.math.BigInteger;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;
import com.cake.platform.dto.StatisticsRequests;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.exception.FieldValidationException;
import com.cake.platform.security.AuthFailure;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;

class StatisticsRequestsTests {
    @Test void beijingDatesResolveToLocalMidnightAndAccept366DaysIncludingLeapDay() {
        var query = StatisticsRequests.merchantSales(sales("day", "2024-01-01", "2025-01-01"));
        assertThat(query.range().startTime()).isEqualTo(LocalDateTime.of(2024, 1, 1, 0, 0));
        assertThat(query.range().endTime()).isEqualTo(LocalDateTime.of(2025, 1, 1, 0, 0));
        assertThat(query.merchantId()).isNull();
        assertThat(StatisticsRequests.merchantSales(sales("month", "2024-01-01", "2025-01-01"))
                .granularity()).isEqualTo("month");
    }

    @Test void invalidCalendarDatesAndTimestampValuesAreRejectedRatherThanNormalised() {
        for (String invalid : new String[]{"2026-02-29", "2026-04-31", "2026-13-01", "2026-1-01",
                "2026-01-01T00:00:00+08:00", " 2026-01-01", "", "secret"}) {
            var failure = catchThrowableOfType(() -> StatisticsRequests.merchantSales(
                    sales("day", invalid, "2026-03-01")), FieldValidationException.class);
            assertThat(failure.errorCode().code()).isEqualTo(40001);
            assertThat(failure.fieldErrors()).containsKey("startDate");
        }
    }

    @Test void dateOrderAndDayMonthLimitsAreEnforcedAcrossAllFourParsers() {
        for (var parameters : java.util.List.of(sales("day", "2026-01-01", "2026-01-01"),
                sales("day", "2026-02-01", "2026-01-01"), sales("day", "2024-01-01", "2025-01-02"),
                sales("month", "2026-01-02", "2026-02-01"), sales("month", "2026-01-01", "2026-02-02"),
                sales("month", "2026-01-01", "2027-02-01"), sales("year", "2026-01-01", "2026-02-01"))) {
            assertThatThrownBy(() -> StatisticsRequests.merchantSales(parameters)).isInstanceOf(FieldValidationException.class);
            assertThatThrownBy(() -> StatisticsRequests.adminSales(parameters)).isInstanceOf(FieldValidationException.class);
        }
        var hot = Map.of("startDate", new String[]{"2024-01-01"}, "endDate", new String[]{"2025-01-02"});
        assertThatThrownBy(() -> StatisticsRequests.merchantHotProducts(hot)).isInstanceOf(FieldValidationException.class);
        assertThatThrownBy(() -> StatisticsRequests.adminHotProducts(hot)).isInstanceOf(FieldValidationException.class);
    }

    @Test void requiredAndRepeatedParametersKeepPublicFieldErrors() {
        var missing = catchThrowableOfType(() -> StatisticsRequests.merchantSales(Map.of()), FieldValidationException.class);
        assertThat(missing.fieldErrors()).containsKeys("granularity", "startDate", "endDate");
        var repeated = sales("day", "2026-01-01", "2026-01-02");
        repeated.put("startDate", new String[]{"2026-01-01", "2026-01-02"});
        var failure = catchThrowableOfType(() -> StatisticsRequests.adminSales(repeated), FieldValidationException.class);
        assertThat(failure.fieldErrors()).containsKey("startDate");
    }

    @Test void merchantScopeOverrideIsForbiddenEvenWhenBlankOrRepeated() {
        for (String[] override : new String[][]{{"2"}, {""}, {"1", "2"}, {}}) {
            var parameters = sales("day", "2026-01-01", "2026-01-02");
            parameters.put("merchantId", override);
            var failure = catchThrowableOfType(() -> StatisticsRequests.merchantSales(parameters), AuthFailure.class);
            assertThat(failure.errorCode().code()).isEqualTo(40302);
            parameters.remove("granularity");
            assertThatThrownBy(() -> StatisticsRequests.merchantHotProducts(parameters)).isInstanceOf(AuthFailure.class);
        }
    }

    @Test void adminScopeSupportsFullUnsignedIdAndRejectsInvalidOrDuplicateScope() {
        var parameters = sales("day", "2026-01-01", "2026-01-02");
        parameters.put("merchantId", new String[]{"18446744073709551615"});
        assertThat(StatisticsRequests.adminSales(parameters).merchantId())
                .isEqualTo(new BigInteger("18446744073709551615"));
        parameters.remove("granularity");
        assertThat(StatisticsRequests.adminHotProducts(parameters).merchantId())
                .isEqualTo(new BigInteger("18446744073709551615"));
        for (String invalid : new String[]{"18446744073709551616", "0", "-1", "1 OR 1=1", "", "01"}) {
            parameters.put("merchantId", new String[]{invalid});
            var failure = catchThrowableOfType(() -> StatisticsRequests.adminHotProducts(parameters), FieldValidationException.class);
            assertThat(failure.fieldErrors()).containsKey("merchantId");
        }
        parameters.put("merchantId", new String[]{"1", "2"});
        assertThatThrownBy(() -> StatisticsRequests.adminHotProducts(parameters)).isInstanceOf(FieldValidationException.class);
    }

    @Test void unknownControlsCannotChangeFixedTopTenOrIntroducePagination() {
        for (String parameter : new String[]{"topN", "page", "size", "granularity", "unknown"}) {
            var parameters = new HashMap<>(Map.of("startDate", new String[]{"2026-01-01"},
                    "endDate", new String[]{"2026-01-02"}));
            parameters.put(parameter, new String[]{"1"});
            var failure = catchThrowableOfType(() -> StatisticsRequests.adminHotProducts(parameters), BusinessException.class);
            assertThat(failure.errorCode().code()).isEqualTo(40001);
        }
    }

    static HashMap<String, String[]> sales(String granularity, String start, String end) {
        return new HashMap<>(Map.of("granularity", new String[]{granularity}, "startDate", new String[]{start},
                "endDate", new String[]{end}));
    }
}
