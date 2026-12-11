package com.cake.platform.dto;

import java.math.BigInteger;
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

/** Merchant inputs extend QOrder without changing the customer query whitelist. */
public final class MerchantOrderRequests {
    private MerchantOrderRequests() { }

    private static final Set<String> PROTECTED = Set.of("id", "userId", "merchantId", "merchantName",
            "orderNo", "requestHash", "totalAmount", "amount", "price", "subtotal", "status", "statusName",
            "payTime", "acceptTime", "startTime", "deliveryTime", "readyTime", "completeTime",
            "cancelTime", "cancelReason", "allowedActions", "role", "tokenVersion", "createTime", "updateTime",
            "expireTime", "deleted", "replayed", "dispatchTime");

    public static Query list(Map<String, String[]> parameters) {
        Map<String, String[]> common = new LinkedHashMap<>(parameters);
        String[] user = common.remove("userId");
        // Validate the shared filters first, including protected merchantId and unknown parameters.
        OrderRequests.OrderQuery filters = OrderRequests.list(common);
        BigInteger userId = null;
        if (user != null) {
            if (user.length != 1 || user[0] == null) {
                throw FieldValidationException.forField("userId", "参数只允许提供一次");
            }
            try {
                userId = OrderRequests.id(user[0]);
            } catch (FieldValidationException invalid) {
                throw FieldValidationException.forField("userId", "ID必须为有效的正十进制字符串");
            }
        }
        return new Query(filters, userId);
    }

    public static int accept(JsonNode body) {
        expect(body, Set.of("expectedStatus"));
        Map<String, List<String>> errors = new LinkedHashMap<>();
        Integer expected = status(body, "expectedStatus", errors);
        if (expected != null && expected != 7) {
            errors.put("expectedStatus", List.of("接单的原状态必须为7（待接单）"));
        }
        finish(errors);
        return expected;
    }

    public static Transition transition(JsonNode body) {
        expect(body, Set.of("expectedStatus", "status"));
        Map<String, List<String>> errors = new LinkedHashMap<>();
        Integer expected = status(body, "expectedStatus", errors);
        Integer target = status(body, "status", errors);
        finish(errors);
        return new Transition(expected, target);
    }

    private static Integer status(JsonNode body, String field, Map<String, List<String>> errors) {
        JsonNode value = body.get(field);
        if (value == null || value.isNull()) {
            errors.put(field, List.of("该字段不能为空"));
            return null;
        }
        if (!value.isIntegralNumber() || !value.canConvertToInt() || value.intValue() < 0 || value.intValue() > 7) {
            errors.put(field, List.of("状态必须为0、1、2、3、4、5、6或7的整数"));
            return null;
        }
        return value.intValue();
    }

    private static void expect(JsonNode body, Set<String> allowed) {
        if (body == null || !body.isObject()) { throw new BusinessException(CommonErrorCode.INVALID_PARAMETER); }
        body.fieldNames().forEachRemaining(name -> {
            if (!allowed.contains(name) && PROTECTED.contains(name)) {
                throw new AuthFailure(AuthErrorCode.FORBIDDEN);
            }
        });
        body.fieldNames().forEachRemaining(name -> {
            if (!allowed.contains(name)) { throw new BusinessException(CommonErrorCode.INVALID_PARAMETER); }
        });
    }

    private static void finish(Map<String, List<String>> errors) {
        if (!errors.isEmpty()) { throw new FieldValidationException(errors); }
    }

    public record Query(OrderRequests.OrderQuery filters, BigInteger userId) { }
    public record Transition(int expectedStatus, int status) { }
}
