package com.cake.platform.dto;

import java.math.BigInteger;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.exception.CommonErrorCode;
import com.cake.platform.exception.FieldValidationException;
import com.cake.platform.security.AuthErrorCode;
import com.cake.platform.security.AuthFailure;

/** STAT-R02/03: strict Beijing calendar dates, never timestamps or client-selected store ownership. */
public final class StatisticsRequests {
    private StatisticsRequests() { }

    private static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("uuuu-MM-dd")
            .withResolverStyle(ResolverStyle.STRICT);
    private static final Set<String> SALES = Set.of("granularity", "startDate", "endDate");
    private static final Set<String> HOT = Set.of("startDate", "endDate");

    public static SalesQuery merchantSales(Map<String, String[]> parameters) { return sales(parameters, false); }
    public static SalesQuery adminSales(Map<String, String[]> parameters) { return sales(parameters, true); }
    public static HotQuery merchantHotProducts(Map<String, String[]> parameters) { return hot(parameters, false); }
    public static HotQuery adminHotProducts(Map<String, String[]> parameters) { return hot(parameters, true); }

    private static SalesQuery sales(Map<String, String[]> parameters, boolean platform) {
        var v = new Validation(parameters, SALES, platform);
        String granularity = v.single("granularity", true);
        if (granularity != null && !Set.of("day", "month").contains(granularity)) {
            v.add("granularity", "统计粒度必须为day或month");
        }
        DateRange range = v.range();
        if (range != null && "month".equals(granularity)) {
            if (range.startDate().getDayOfMonth() != 1 || range.endDate().getDayOfMonth() != 1) {
                v.add("startDate", "按月统计的起止日期必须均为每月1日");
            } else if (ChronoUnit.MONTHS.between(range.startDate(), range.endDate()) > 12) {
                v.add("endDate", "按月统计跨度不能超过12个月");
            }
        }
        BigInteger merchantId = v.merchantId();
        v.finish();
        return new SalesQuery(granularity, range, merchantId);
    }

    private static HotQuery hot(Map<String, String[]> parameters, boolean platform) {
        var v = new Validation(parameters, HOT, platform);
        DateRange range = v.range();
        BigInteger merchantId = v.merchantId();
        v.finish();
        return new HotQuery(range, merchantId);
    }

    public record DateRange(LocalDate startDate, LocalDate endDate) {
        // Core DATETIME(3) columns and every configured JDBC session use Beijing wall-clock time.
        public LocalDateTime startTime() { return startDate.atStartOfDay(SHANGHAI).toLocalDateTime(); }
        public LocalDateTime endTime() { return endDate.atStartOfDay(SHANGHAI).toLocalDateTime(); }
    }
    public record SalesQuery(String granularity, DateRange range, BigInteger merchantId) { }
    public record HotQuery(DateRange range, BigInteger merchantId) { }

    private static final class Validation {
        private final Map<String, String[]> parameters;
        private final Map<String, List<String>> errors = new LinkedHashMap<>();
        private final boolean platform;
        private boolean unknown;

        private Validation(Map<String, String[]> parameters, Set<String> allowed, boolean platform) {
            this.parameters = parameters;
            this.platform = platform;
            if (!platform && parameters.containsKey("merchantId")) {
                throw new AuthFailure(AuthErrorCode.FORBIDDEN);
            }
            parameters.keySet().forEach(name -> {
                if (!allowed.contains(name) && !(platform && name.equals("merchantId"))) { unknown = true; }
            });
        }

        private String single(String name, boolean required) {
            String[] values = parameters.get(name);
            if (values == null) {
                if (required) { add(name, "该字段不能为空"); }
                return null;
            }
            if (values.length != 1 || values[0] == null) {
                add(name, "参数只允许提供一次");
                return null;
            }
            return values[0];
        }

        private LocalDate date(String name) {
            String value = single(name, true);
            if (value == null) { return null; }
            try {
                if (!value.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) { throw new IllegalArgumentException(); }
                return LocalDate.parse(value, DATE);
            } catch (RuntimeException ignored) {
                add(name, "日期必须为有效的YYYY-MM-DD格式");
                return null;
            }
        }

        private DateRange range() {
            LocalDate start = date("startDate"), end = date("endDate");
            if (start == null || end == null) { return null; }
            long days = ChronoUnit.DAYS.between(start, end);
            if (days <= 0) { add("endDate", "结束日期必须晚于开始日期"); }
            else if (days > 366) { add("endDate", "统计范围不能超过366天"); }
            return new DateRange(start, end);
        }

        private BigInteger merchantId() {
            if (!platform) { return null; }
            String value = single("merchantId", false);
            if (value == null) { return null; }
            if (!value.matches("[1-9][0-9]{0,19}")) {
                add("merchantId", "商家ID必须为有效的正十进制字符串");
                return null;
            }
            BigInteger id = new BigInteger(value);
            if (id.bitLength() > 64) { add("merchantId", "商家ID超出允许范围"); }
            return id;
        }

        private void add(String name, String message) { errors.put(name, List.of(message)); }
        private void finish() {
            if (!errors.isEmpty()) { throw new FieldValidationException(errors); }
            if (unknown) { throw new BusinessException(CommonErrorCode.INVALID_PARAMETER); }
        }
    }
}
