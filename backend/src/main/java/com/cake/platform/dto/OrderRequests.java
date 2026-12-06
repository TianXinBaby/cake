package com.cake.platform.dto;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.exception.CommonErrorCode;
import com.cake.platform.exception.FieldValidationException;
import com.cake.platform.security.AuthErrorCode;
import com.cake.platform.security.AuthFailure;
import com.fasterxml.jackson.databind.JsonNode;

/**
 * Strict public inputs for the customer order APIs (API-06, 23~26). Prices, amounts, owner, status and
 * every event time are derived by the server; a client cannot submit them.
 */
public final class OrderRequests {
    private OrderRequests() { }

    private static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");
    private static final int MAX_ITEMS = 20;
    private static final int MAX_QUANTITY = 99;
    private static final Set<Integer> STATUSES = Set.of(0, 7, 1, 5, 2, 6, 3, 4);
    private static final Set<String> PROTECTED = Set.of("id", "userId", "merchantId", "merchantName",
            "orderNo", "requestHash", "totalAmount", "amount", "price", "subtotal", "status", "statusName",
            "payTime", "acceptTime", "startTime", "deliveryTime", "readyTime", "completeTime",
            "cancelTime", "cancelReason", "allowedActions", "role", "tokenVersion", "createTime", "updateTime",
            "deleted", "replayed", "dispatchTime");
    private static final Set<String> CREATE_FIELDS = Set.of("requestId", "merchantId", "items", "orderType",
            "receiver", "phone", "address", "remark");
    private static final Set<String> QUERY_FIELDS = Set.of("page", "size", "orderNo", "status", "orderType",
            "startTime", "endTime");
    private static final Set<String> PAYMENT_FIELDS = Set.of("result");
    private static final Set<String> CANCEL_FIELDS = Set.of("reason");

    public static OrderCreate create(JsonNode body) {
        var v = new Validation(body, CREATE_FIELDS);
        String requestId = v.uuid("requestId");
        BigInteger merchantId = v.identifier("merchantId");
        Integer orderType = v.integer("orderType", 1, 2, "履约方式必须为1（配送）或2（自提）");
        String receiver = v.text("receiver", 30, false);
        String phone = v.text("phone", 20, false);
        String remark = v.text("remark", 200, true);
        String address;
        if (orderType != null && orderType == 2) {
            if (body != null && body.has("address") && !body.get("address").isNull()) {
                v.add("address", "自提订单不能填写配送地址");
            }
            address = null;
        } else {
            address = v.text("address", 120, false);
        }
        List<Item> items = items(v, body == null ? null : body.get("items"));
        v.finish();
        return new OrderCreate(requestId, merchantId, items, orderType, receiver, phone,
                emptyToNull(address), emptyToNull(remark));
    }

    public static String paymentResult(JsonNode body) {
        var v = new Validation(body, PAYMENT_FIELDS);
        String result = v.string("result", false);
        if (result != null && !result.equals("success") && !result.equals("fail")) {
            v.add("result", "支付结果必须为success或fail");
        }
        v.finish();
        return result;
    }

    public static String cancelReason(JsonNode body) {
        var v = new Validation(body, CANCEL_FIELDS);
        String reason = v.text("reason", 200, false);
        v.finish();
        return reason;
    }

    public static OrderQuery list(Map<String, String[]> parameters) {
        var v = new Validation();
        expect(parameters, QUERY_FIELDS, v);
        long page = number(v, parameters, "page", 1, Long.MAX_VALUE, 1, "页码必须为正整数");
        int size = (int) number(v, parameters, "size", 1, 100, 10, "每页条数必须为1到100的整数");
        String orderNo = textParameter(v, parameters, "orderNo", 32, "订单号长度不能超过32个字符");
        Integer status = integerParameter(v, parameters, "status", "状态必须为0、1、2、3、4、5、6或7");
        Integer orderType = integerParameter(v, parameters, "orderType", "履约方式必须为1或2");
        if (status != null && !STATUSES.contains(status)) {
            v.add("status", "状态必须为0、1、2、3、4、5、6或7");
        }
        if (orderType != null && orderType != 1 && orderType != 2) {
            v.add("orderType", "履约方式必须为1或2");
        }
        String startText = single(v, parameters, "startTime");
        String endText = single(v, parameters, "endTime");
        LocalDateTime start = null;
        LocalDateTime end = null;
        if ((startText == null) != (endText == null)) {
            v.add(startText == null ? "startTime" : "endTime", "开始时间与结束时间必须成对提供");
        } else if (startText != null) {
            start = time(v, "startTime", startText);
            end = time(v, "endTime", endText);
            if (start != null && end != null) {
                if (!end.isAfter(start)) {
                    v.add("endTime", "结束时间必须晚于开始时间");
                } else if (Duration.between(start, end).compareTo(Duration.ofDays(366)) > 0) {
                    v.add("endTime", "时间跨度不能超过366天");
                }
            }
        }
        v.finish();
        return new OrderQuery(page, size, emptyToNull(orderNo), status, orderType, start, end);
    }

    public static BigInteger id(String value) {
        if (value == null || !value.matches("[1-9][0-9]{0,19}")) { throw invalidId(); }
        BigInteger id = new BigInteger(value);
        if (id.bitLength() > 64) { throw invalidId(); }
        return id;
    }

    public static void noQuery(Map<String, String[]> parameters) {
        if (parameters.isEmpty()) { return; }
        parameters.keySet().forEach(name -> {
            if (PROTECTED.contains(name)) { throw new AuthFailure(AuthErrorCode.FORBIDDEN); }
        });
        throw new BusinessException(CommonErrorCode.INVALID_PARAMETER);
    }

    public static void noBody(JsonNode body) {
        if (body == null) { return; }
        // A GET body is never part of the contract; protected control fields still receive 40302.
        new Validation(body, Set.of()).finish();
        throw new BusinessException(CommonErrorCode.INVALID_PARAMETER);
    }

    private static List<Item> items(Validation v, JsonNode node) {
        if (node == null || node.isNull()) {
            v.add("items", "该字段不能为空");
            return List.of();
        }
        if (!node.isArray()) {
            v.add("items", "商品明细必须为数组");
            return List.of();
        }
        if (node.size() < 1 || node.size() > MAX_ITEMS) {
            v.add("items", "商品明细必须为1到20项");
            return List.of();
        }
        Map<BigInteger, Integer> merged = new LinkedHashMap<>();
        for (int index = 0; index < node.size(); index++) {
            JsonNode item = node.get(index);
            String prefix = "items[" + index + "]";
            if (item == null || !item.isObject()) {
                v.add(prefix, "商品明细必须为对象");
                continue;
            }
            item.fieldNames().forEachRemaining(name -> {
                if (!name.equals("productId") && !name.equals("quantity")) {
                    if (PROTECTED.contains(name)) { throw new AuthFailure(AuthErrorCode.FORBIDDEN); }
                    v.unknown = true;
                }
            });
            BigInteger productId = v.identifier(item, "productId", prefix + ".productId");
            Integer quantity = v.integer(item, "quantity", 1, MAX_QUANTITY,
                    "购买数量必须为1到99的整数", prefix + ".quantity");
            if (productId == null || quantity == null) { continue; }
            int total = merged.getOrDefault(productId, 0) + quantity;
            if (total > MAX_QUANTITY) {
                v.add("items", "同一商品合并数量不能超过99");
            } else {
                merged.put(productId, total);
            }
        }
        List<Item> result = new ArrayList<>();
        merged.entrySet().stream().sorted(Map.Entry.comparingByKey())
                .forEach(entry -> result.add(new Item(entry.getKey(), entry.getValue())));
        return List.copyOf(result);
    }

    private static LocalDateTime time(Validation v, String name, String value) {
        try {
            return OffsetDateTime.parse(value.trim()).atZoneSameInstant(SHANGHAI).toLocalDateTime();
        } catch (RuntimeException ignored) {
            v.add(name, "时间必须为带时区的ISO 8601格式");
            return null;
        }
    }

    private static Integer integerParameter(Validation v, Map<String, String[]> parameters, String name,
                                            String message) {
        String value = single(v, parameters, name);
        if (value == null) { return null; }
        try {
            if (!value.matches("[0-9]+")) { throw new NumberFormatException(); }
            return Integer.valueOf(value);
        } catch (NumberFormatException ignored) {
            v.add(name, message);
            return null;
        }
    }

    private static String textParameter(Validation v, Map<String, String[]> parameters, String name,
                                        int max, String message) {
        String value = single(v, parameters, name);
        if (value == null) { return null; }
        value = trim(value);
        if (value.codePointCount(0, value.length()) > max) {
            v.add(name, message);
        }
        return value;
    }

    private static FieldValidationException invalidId() {
        return FieldValidationException.forField("id", "ID必须为有效的正十进制字符串");
    }

    private static void expect(Map<String, String[]> parameters, Set<String> allowed, Validation v) {
        parameters.keySet().forEach(name -> {
            if (!allowed.contains(name) && PROTECTED.contains(name)) { throw new AuthFailure(AuthErrorCode.FORBIDDEN); }
        });
        parameters.keySet().forEach(name -> { if (!allowed.contains(name)) { v.unknown = true; } });
    }

    private static long number(Validation v, Map<String, String[]> parameters, String name, long min, long max,
                               long fallback, String message) {
        String value = single(v, parameters, name);
        if (value == null) { return fallback; }
        try {
            if (!value.matches("[0-9]+")) { throw new NumberFormatException(); }
            long parsed = Long.parseLong(value);
            if (parsed < min || parsed > max) { throw new NumberFormatException(); }
            return parsed;
        } catch (NumberFormatException ignored) {
            v.add(name, message);
            return fallback;
        }
    }

    private static String single(Validation v, Map<String, String[]> parameters, String name) {
        String[] values = parameters.get(name);
        if (values == null) { return null; }
        if (values.length != 1 || values[0] == null) {
            v.add(name, "参数只允许提供一次");
            return null;
        }
        return values[0];
    }

    private static String trim(String value) {
        int start = 0, end = value.length();
        while (start < end && space(value.codePointAt(start))) { start += Character.charCount(value.codePointAt(start)); }
        while (end > start && space(value.codePointBefore(end))) { end -= Character.charCount(value.codePointBefore(end)); }
        return value.substring(start, end);
    }

    private static boolean space(int c) { return Character.isWhitespace(c) || Character.isSpaceChar(c); }

    private static String emptyToNull(String value) { return value == null || value.isEmpty() ? null : value; }

    public record Item(BigInteger productId, int quantity) { }

    public record OrderCreate(String requestId, BigInteger merchantId, List<Item> items, int orderType,
                              String receiver, String phone, String address, String remark) {
        public OrderCreate {
            items = List.copyOf(items);
        }

        /** Stabilised request content for BR-05; prices, status and server times are deliberately absent. */
        public String requestHash() {
            StringBuilder canonical = new StringBuilder();
            append(canonical, merchantId.toString());
            for (Item item : items) {
                append(canonical, item.productId().toString());
                append(canonical, Integer.toString(item.quantity()));
            }
            append(canonical, Integer.toString(orderType));
            append(canonical, receiver);
            append(canonical, phone);
            append(canonical, address);
            append(canonical, remark);
            return sha256(canonical.toString());
        }

        private static void append(StringBuilder target, String value) {
            if (value == null) { target.append("-1:"); return; }
            target.append(value.length()).append(':').append(value);
        }

        private static String sha256(String value) {
            try {
                var digest = MessageDigest.getInstance("SHA-256");
                return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
            } catch (NoSuchAlgorithmException impossible) {
                throw new IllegalStateException(impossible);
            }
        }
    }

    public record OrderQuery(long page, int size, String orderNo, Integer status, Integer orderType,
                             LocalDateTime startTime, LocalDateTime endTime) {
        public Long offset() {
            BigInteger offset = BigInteger.valueOf(page).subtract(BigInteger.ONE).multiply(BigInteger.valueOf(size));
            return offset.bitLength() > 63 ? null : offset.longValueExact();
        }
    }

    private static final class Validation {
        private final Map<String, List<String>> errors = new LinkedHashMap<>();
        private final JsonNode body;
        private boolean unknown;

        private Validation() { body = null; }

        private Validation(JsonNode body, Set<String> allowed) {
            if (body == null || !body.isObject()) { throw new BusinessException(CommonErrorCode.INVALID_PARAMETER); }
            this.body = body;
            body.fieldNames().forEachRemaining(name -> {
                if (!allowed.contains(name) && PROTECTED.contains(name)) { throw new AuthFailure(AuthErrorCode.FORBIDDEN); }
            });
            body.fieldNames().forEachRemaining(name -> { if (!allowed.contains(name)) { unknown = true; } });
        }

        private String string(String name, boolean optional) {
            return string(body, name, optional, null);
        }

        private String string(JsonNode body, String name, boolean optional, String prefix) {
            JsonNode node = body == null ? null : body.get(name);
            if (node == null || node.isNull()) {
                if (!optional) { add(field(prefix, name), "该字段不能为空"); }
                return null;
            }
            if (!node.isTextual()) { add(field(prefix, name), "该字段必须为字符串"); return null; }
            return node.textValue();
        }

        private String text(String name, int max, boolean optional) {
            String value = string(name, optional);
            if (value == null) { return null; }
            value = trim(value);
            int length = value.codePointCount(0, value.length());
            if (!optional && length == 0) { add(name, "该字段不能为空"); }
            else if (length > max) { add(name, "长度不能超过" + max + "个字符"); }
            return value;
        }

        private String uuid(String name) {
            String value = string(name, false);
            if (value == null) { return null; }
            value = trim(value);
            if (!value.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")) {
                add(name, "请求号必须为UUID");
                return null;
            }
            return value.toLowerCase(java.util.Locale.ROOT);
        }

        private BigInteger identifier(String name) {
            return identifier(body, name, null);
        }

        private BigInteger identifier(JsonNode body, String name, String prefix) {
            String value = string(body, name, false, prefix);
            if (value == null) { return null; }
            value = trim(value);
            if (!value.matches("[1-9][0-9]{0,19}")) {
                add(field(prefix, name), "ID必须为有效的正十进制字符串");
                return null;
            }
            BigInteger parsed = new BigInteger(value);
            if (parsed.bitLength() > 64) { add(field(prefix, name), "ID超出允许范围"); return null; }
            return parsed;
        }

        private Integer integer(String name, int min, int max, String message) {
            return integer(body, name, min, max, message, null);
        }

        private Integer integer(JsonNode body, String name, int min, int max, String message, String prefix) {
            JsonNode node = body == null ? null : body.get(name);
            if (node == null || node.isNull()) { add(field(prefix, name), "该字段不能为空"); return null; }
            if (!node.isIntegralNumber() || !node.canConvertToInt()) { add(field(prefix, name), message); return null; }
            int value = node.intValue();
            if (value < min || value > max) { add(field(prefix, name), message); return null; }
            return value;
        }

        private void add(String field, String message) { errors.put(field, List.of(message)); }

        private void finish() {
            if (!errors.isEmpty()) { throw new FieldValidationException(errors); }
            if (unknown) { throw new BusinessException(CommonErrorCode.INVALID_PARAMETER); }
        }

        private static String field(String prefix, String name) { return prefix == null ? name : prefix; }
    }
}
