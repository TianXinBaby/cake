package com.cake.platform.docs;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import com.cake.platform.docs.schemas.CancelOrderRequest;
import com.cake.platform.docs.schemas.CategoryCreateRequest;
import com.cake.platform.docs.schemas.CategoryEditRequest;
import com.cake.platform.docs.schemas.LoginRequest;
import com.cake.platform.docs.schemas.MerchantAcceptRequest;
import com.cake.platform.docs.schemas.MerchantCreateRequest;
import com.cake.platform.docs.schemas.MerchantEditRequest;
import com.cake.platform.docs.schemas.MerchantTransitionRequest;
import com.cake.platform.docs.schemas.NicknameUpdateRequest;
import com.cake.platform.docs.schemas.OrderCreateRequest;
import com.cake.platform.docs.schemas.OrderItemRequest;
import com.cake.platform.docs.schemas.PasswordChangeRequest;
import com.cake.platform.docs.schemas.PaymentRequest;
import com.cake.platform.docs.schemas.ProductCreateRequest;
import com.cake.platform.docs.schemas.ProductEditRequest;
import com.cake.platform.docs.schemas.RegisterRequest;
import com.cake.platform.docs.schemas.StatusUpdateRequest;
import com.cake.platform.docs.schemas.StockAdjustmentRequest;

/**
 * Single source of truth for the documentation-only operation metadata: the 45 operation IDs from the
 * acceptance interface matrix, their Chinese module tags, public-access set, query-parameter allowlists
 * and request-body schema names. Controllers still carry the human-readable annotations; this catalog
 * keeps the generated OpenAPI artifact machine-consistent with the 45-interface matrix.
 */
public final class OpenApiOperationCatalog {
    private OpenApiOperationCatalog() { }

    public static final String TAG_AUTH = "1. 用户认证与个人资料";
    public static final String TAG_PUBLIC = "2. 公开商家与商品浏览";
    public static final String TAG_CUSTOMER_ORDER = "3. 顾客订单及模拟支付";
    public static final String TAG_MERCHANT_CATALOG = "4. 商家商品、分类和库存";
    public static final String TAG_MERCHANT_ORDER = "5. 商家订单履约";
    public static final String TAG_MERCHANT_STATS = "6. 商家销售统计";
    public static final String TAG_ADMIN_MERCHANT = "7. 平台商家管理";
    public static final String TAG_ADMIN_USER = "8. 平台用户管理";
    public static final String TAG_ADMIN_ORDER = "9. 平台订单查询";
    public static final String TAG_ADMIN_STATS = "10. 平台销售统计";

    /** Requirement order of the ten modules. */
    public static final List<String> MODULE_TAGS = List.of(TAG_AUTH, TAG_PUBLIC, TAG_CUSTOMER_ORDER,
            TAG_MERCHANT_CATALOG, TAG_MERCHANT_ORDER, TAG_MERCHANT_STATS, TAG_ADMIN_MERCHANT,
            TAG_ADMIN_USER, TAG_ADMIN_ORDER, TAG_ADMIN_STATS);

    /** API-01/02/10/15/16/33/34 are the seven documented anonymous operations. */
    public static final Set<String> PUBLIC_OPERATIONS = Set.of(
            "API-01", "API-02", "API-10", "API-15", "API-16", "API-33", "API-34");

    /** The operationId to required module tag mapping used by the generated document. */
    public static final Map<String, String> MODULE_BY_OPERATION = moduleTags();

    /** Query parameters explicitly accepted by each operation; unlisted operations accept none. */
    public static final Map<String, List<String>> QUERY_PARAMETERS = queryParameters();

    /** Operations whose controller accepts a required request body. */
    public static final Map<String, BodyDoc> REQUEST_BODIES = requestBodies();

    /** Operations whose path contains the single {id} path variable. */
    public static final Set<String> PATH_ID_OPERATIONS = Set.of(
            "API-04", "API-05", "API-08", "API-15", "API-18", "API-21", "API-22", "API-24", "API-25",
            "API-26", "API-27", "API-28", "API-29", "API-30", "API-31", "API-34", "API-37", "API-38",
            "API-40", "API-41", "API-43");

    /** Operations that only ever return HTTP 201; a replayable create additionally offers HTTP 200. */
    public static final Set<String> CREATED_ONLY_OPERATIONS = Set.of("API-03", "API-10", "API-20", "API-36");
    public static final Set<String> CREATED_OR_REPLAYED_OPERATIONS = Set.of("API-06");

    /** Documentation-only request schema types, registered as OpenAPI components. */
    public static final List<Class<?>> REQUEST_SCHEMA_TYPES = List.of(
            LoginRequest.class, RegisterRequest.class, NicknameUpdateRequest.class, PasswordChangeRequest.class,
            ProductCreateRequest.class, ProductEditRequest.class, CategoryCreateRequest.class,
            CategoryEditRequest.class, StockAdjustmentRequest.class, StatusUpdateRequest.class,
            OrderCreateRequest.class, OrderItemRequest.class, PaymentRequest.class, CancelOrderRequest.class,
            MerchantAcceptRequest.class, MerchantTransitionRequest.class, MerchantCreateRequest.class,
            MerchantEditRequest.class);

    private static Map<String, String> moduleTags() {
        Map<String, String> modules = new LinkedHashMap<>();
        for (String id : List.of("API-01", "API-10", "API-11", "API-12", "API-13", "API-14")) {
            modules.put(id, TAG_AUTH);
        }
        for (String id : List.of("API-02", "API-15", "API-16", "API-33", "API-34")) {
            modules.put(id, TAG_PUBLIC);
        }
        for (String id : List.of("API-06", "API-23", "API-24", "API-25", "API-26")) {
            modules.put(id, TAG_CUSTOMER_ORDER);
        }
        for (String id : List.of("API-03", "API-04", "API-05", "API-17", "API-18", "API-19", "API-20",
                "API-21", "API-22", "API-29", "API-30", "API-31")) {
            modules.put(id, TAG_MERCHANT_CATALOG);
        }
        for (String id : List.of("API-07", "API-08", "API-27", "API-28", "API-41")) {
            modules.put(id, TAG_MERCHANT_ORDER);
        }
        for (String id : List.of("API-09", "API-32")) {
            modules.put(id, TAG_MERCHANT_STATS);
        }
        for (String id : List.of("API-35", "API-36", "API-37", "API-38")) {
            modules.put(id, TAG_ADMIN_MERCHANT);
        }
        for (String id : List.of("API-39", "API-40")) {
            modules.put(id, TAG_ADMIN_USER);
        }
        for (String id : List.of("API-42", "API-43")) {
            modules.put(id, TAG_ADMIN_ORDER);
        }
        for (String id : List.of("API-44", "API-45")) {
            modules.put(id, TAG_ADMIN_STATS);
        }
        return Map.copyOf(modules);
    }

    private static Map<String, List<String>> queryParameters() {
        Map<String, List<String>> query = new LinkedHashMap<>();
        query.put("API-02", List.of("merchantId", "page", "size", "categoryId", "keyword"));
        query.put("API-16", List.of("merchantId"));
        query.put("API-33", List.of("page", "size", "keyword"));
        query.put("API-17", List.of("page", "size", "categoryId", "keyword", "status"));
        query.put("API-19", List.of("status"));
        query.put("API-23", List.of("page", "size", "orderNo", "status", "orderType", "startTime", "endTime"));
        query.put("API-07", List.of("page", "size", "orderNo", "status", "orderType", "startTime", "endTime",
                "userId"));
        query.put("API-42", List.of("page", "size", "orderNo", "status", "orderType", "startTime", "endTime",
                "merchantId", "userId"));
        query.put("API-09", List.of("granularity", "startDate", "endDate"));
        query.put("API-32", List.of("startDate", "endDate"));
        query.put("API-44", List.of("granularity", "startDate", "endDate", "merchantId"));
        query.put("API-45", List.of("startDate", "endDate", "merchantId"));
        query.put("API-35", List.of("page", "size", "keyword", "status"));
        query.put("API-39", List.of("page", "size", "keyword", "status"));
        return Map.copyOf(query);
    }

    private static Map<String, BodyDoc> requestBodies() {
        Map<String, BodyDoc> bodies = new LinkedHashMap<>();
        bodies.put("API-01", new BodyDoc("LoginRequest", "登录请求体：username 为 11 位手机号，password 不能为空"));
        bodies.put("API-10", new BodyDoc("RegisterRequest", "公开注册请求体：固定注册为 CUSTOMER"));
        bodies.put("API-13", new BodyDoc("NicknameUpdateRequest", "修改本人昵称请求体"));
        bodies.put("API-14", new BodyDoc("PasswordChangeRequest", "修改本人密码请求体，成功后旧 JWT 失效"));
        bodies.put("API-03", new BodyDoc("ProductCreateRequest", "商家新增本店商品请求体"));
        bodies.put("API-04", new BodyDoc("ProductEditRequest", "商家编辑本店商品请求体"));
        bodies.put("API-20", new BodyDoc("CategoryCreateRequest", "商家新增本店分类请求体"));
        bodies.put("API-21", new BodyDoc("CategoryEditRequest", "商家编辑本店分类请求体"));
        bodies.put("API-29", new BodyDoc("StockAdjustmentRequest", "商家条件调整本店库存请求体"));
        bodies.put("API-30", new BodyDoc("StatusUpdateRequest", "商品上架/下架请求体"));
        bodies.put("API-31", new BodyDoc("StatusUpdateRequest", "分类启用/禁用请求体"));
        bodies.put("API-06", new BodyDoc("OrderCreateRequest", "顾客下单请求体，价格、金额与事件时间由服务端计算"));
        bodies.put("API-25", new BodyDoc("PaymentRequest", "顾客模拟支付请求体"));
        bodies.put("API-26", new BodyDoc("CancelOrderRequest", "顾客取消订单请求体"));
        bodies.put("API-08", new BodyDoc("MerchantTransitionRequest", "商家推进订单状态请求体"));
        bodies.put("API-28", new BodyDoc("CancelOrderRequest", "商家取消订单请求体"));
        bodies.put("API-41", new BodyDoc("MerchantAcceptRequest", "商家接单请求体"));
        bodies.put("API-36", new BodyDoc("MerchantCreateRequest", "平台创建商家请求体"));
        bodies.put("API-37", new BodyDoc("MerchantEditRequest", "平台编辑商家资料请求体"));
        bodies.put("API-38", new BodyDoc("StatusUpdateRequest", "商家启停请求体"));
        bodies.put("API-40", new BodyDoc("StatusUpdateRequest", "顾客账号启停请求体"));
        return Map.copyOf(bodies);
    }

    /** Documentation-only request body descriptor; schema is the OpenAPI component name. */
    public record BodyDoc(String schema, String description) { }
}
