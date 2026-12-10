package com.cake.platform.dto;

import java.math.BigInteger;
import java.util.LinkedHashMap;
import java.util.Map;
import com.cake.platform.exception.FieldValidationException;

/** API-42 adds optional platform ownership filters to the unchanged public QOrder contract. */
public final class AdminOrderRequests {
    private AdminOrderRequests() { }

    public static Query list(Map<String, String[]> parameters) {
        Map<String, String[]> common = new LinkedHashMap<>(parameters);
        String[] merchant = common.remove("merchantId");
        String[] user = common.remove("userId");
        OrderRequests.OrderQuery filters = OrderRequests.list(common);
        return new Query(filters, identifier("merchantId", merchant), identifier("userId", user));
    }

    private static BigInteger identifier(String field, String[] values) {
        if (values == null) { return null; }
        if (values.length != 1 || values[0] == null) {
            throw FieldValidationException.forField(field, "参数只允许提供一次");
        }
        try {
            return OrderRequests.id(values[0]);
        } catch (FieldValidationException invalid) {
            throw FieldValidationException.forField(field, "ID必须为有效的正十进制字符串");
        }
    }

    public record Query(OrderRequests.OrderQuery filters, BigInteger merchantId, BigInteger userId) { }
}
