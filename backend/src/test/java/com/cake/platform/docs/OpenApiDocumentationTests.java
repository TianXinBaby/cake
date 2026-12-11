package com.cake.platform.docs;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Real HTTP (MockMvc) verification of the generated Knife4j/OpenAPI artifact against the authoritative
 * 45-interface matrix. Runs only when the isolated real-MySQL suite is explicitly enabled.
 */
@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("mysql-test")
@EnabledIfEnvironmentVariable(named = "CAKE_MYSQL_TEST_ENABLED", matches = "true")
class OpenApiDocumentationTests {
    private static final String TEST_SECRET = randomSecret();
    private static final String DOC_PATH = "/v3/api-docs";
    private static final List<String> MODULE_TAGS = List.of(
            "1. 用户认证与个人资料", "2. 公开商家与商品浏览", "3. 顾客订单及模拟支付",
            "4. 商家商品、分类和库存", "5. 商家订单履约", "6. 商家销售统计",
            "7. 平台商家管理", "8. 平台用户管理", "9. 平台订单查询", "10. 平台销售统计");
    private static final Map<String, String> EXPECTED_OPERATIONS = expectedOperations();
    private static final Map<String, String> EXPECTED_MODULE_BY_OPERATION = expectedModules();
    private static final Set<String> PUBLIC_OPERATIONS = Set.of(
            "API-01", "API-02", "API-10", "API-15", "API-16", "API-33", "API-34");
    private static final Map<String, Set<String>> EXPECTED_REQUEST_BODY_FIELDS = expectedRequestBodyFields();
    private static final Map<String, Set<String>> EXPECTED_QUERY_PARAMETERS = expectedQueryParameters();
    private static final Map<String, Set<String>> EXPECTED_REQUIRED_QUERY_PARAMETERS = expectedRequiredQueryParameters();
    private static final Set<String> CREATED_ONLY_OPERATIONS = Set.of("API-03", "API-10", "API-20", "API-36");
    private static final List<String> COMMON_ERROR_RESPONSES = List.of(
            "400", "401", "403", "404", "409", "423", "500");

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    private JsonNode document;
    private Map<String, OperationEntry> operations;

    @DynamicPropertySource
    static void isolatedTestDatabaseAndEphemeralSigningKey(DynamicPropertyRegistry properties) {
        String testName = System.getenv("DB_TEST_NAME");
        String devName = System.getenv().getOrDefault("DB_NAME", "cake_order_system");
        if (testName == null || !testName.matches("[A-Za-z][A-Za-z0-9_]*_test") || testName.equals(devName)) {
            throw new IllegalStateException("接口文档测试只允许独立 DB_TEST_NAME，名称须以 _test 结尾且不同于 DB_NAME。");
        }
        properties.add("cake.security.jwt-secret-base64", () -> TEST_SECRET);
    }

    @BeforeEach
    void fetchGeneratedDocument() throws Exception {
        String body = mvc.perform(get(DOC_PATH))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        document = json.readTree(body);
        operations = collectOperations(document);
    }

    @Test
    void servesOpenApiDocumentWithRequiredInfoAndServer() {
        assertThat(document.hasNonNull("openapi")).isTrue();
        assertThat(document.path("info").path("title").asText()).isEqualTo("蛋糕店订单管理系统 API");
        assertThat(document.path("info").path("version").asText()).isEqualTo("V1.1");
        assertThat(document.path("info").path("description").asText())
                .contains("ADMIN").contains("MERCHANT").contains("CUSTOMER")
                .contains("bearerAuth").contains("40001").contains("42301").contains("50001")
                .contains("Authorization: Bearer");
        assertThat(document.path("servers").findValuesAsText("url")).containsExactly("http://127.0.0.1:8080");
        assertThat(document.path("tags")).hasSize(10);
        List<String> tags = new ArrayList<>();
        document.path("tags").forEach(tag -> tags.add(tag.path("name").asText()));
        assertThat(tags).containsExactlyElementsOf(MODULE_TAGS);
    }

    @Test
    void documentsExactlyThe45OperationMatrix() {
        assertThat(operations).hasSize(45);
        Map<String, String> actual = new LinkedHashMap<>();
        operations.forEach((operationId, entry) -> actual.put(operationId, entry.method() + " " + entry.path()));
        assertThat(actual).isEqualTo(EXPECTED_OPERATIONS);
    }

    @Test
    void assignsExactlyOneChineseModuleTagAndNonEmptyTextPerOperation() {
        operations.forEach((operationId, entry) -> {
            JsonNode operation = entry.operation();
            assertThat(operation.path("tags")).as(operationId + " tags").hasSize(1);
            assertThat(operation.path("tags").get(0).asText())
                    .as(operationId + " tag").isEqualTo(EXPECTED_MODULE_BY_OPERATION.get(operationId));
            assertThat(operation.path("summary").asText()).as(operationId + " summary").isNotBlank();
            assertThat(operation.path("description").asText()).as(operationId + " description")
                    .contains("鉴权：").contains("业务错误码：");
        });
    }

    @Test
    void requiresBearerTokenForProtectedOperationsOnly() {
        assertThat(effectiveSecurity(document.path("security")))
                .as("global security requirement").containsExactly("bearerAuth");
        operations.forEach((operationId, entry) -> {
            List<String> schemes = effectiveSecurity(entry.operation().has("security")
                    ? entry.operation().path("security") : document.path("security"));
            if (PUBLIC_OPERATIONS.contains(operationId)) {
                assertThat(schemes).as(operationId + " security").isEmpty();
            } else {
                assertThat(schemes).as(operationId + " security").contains("bearerAuth");
            }
        });
        JsonNode scheme = document.path("components").path("securitySchemes").path("bearerAuth");
        assertThat(scheme.path("type").asText()).isEqualTo("http");
        assertThat(scheme.path("scheme").asText()).isEqualTo("bearer");
        assertThat(scheme.path("bearerFormat").asText()).isEqualTo("JWT");
    }

    @Test
    void documentsRequestBodySchemasAndRequiredFields() {
        operations.forEach((operationId, entry) -> {
            JsonNode requestBody = entry.operation().path("requestBody");
            Set<String> expected = EXPECTED_REQUEST_BODY_FIELDS.get(operationId);
            if (expected == null) {
                assertThat(requestBody.isMissingNode() || requestBody.isNull())
                        .as(operationId + " must not document a request body").isTrue();
                return;
            }
            assertThat(requestBody.isMissingNode() || requestBody.isNull())
                    .as(operationId + " request body").isFalse();
            assertThat(requestBody.path("required").asBoolean()).as(operationId + " body required").isTrue();
            JsonNode schema = resolveSchema(requestBody.path("content").path("application/json").path("schema"));
            Set<String> required = new LinkedHashSet<>();
            schema.path("required").forEach(field -> required.add(field.asText()));
            assertThat(required).as(operationId + " required body fields").isEqualTo(expected);
        });
    }

    @Test
    void documentsQueryParameterAllowlistsOnly() {
        operations.forEach((operationId, entry) -> {
            Set<String> expectedQuery = EXPECTED_QUERY_PARAMETERS.getOrDefault(operationId, Set.of());
            Set<String> actualQuery = new LinkedHashSet<>();
            Set<String> requiredQuery = new LinkedHashSet<>();
            entry.operation().path("parameters").forEach(parameter -> {
                if ("query".equals(parameter.path("in").asText())) {
                    actualQuery.add(parameter.path("name").asText());
                    if (parameter.path("required").asBoolean()) {
                        requiredQuery.add(parameter.path("name").asText());
                    }
                }
            });
            assertThat(actualQuery).as(operationId + " query parameters").isEqualTo(expectedQuery);
            assertThat(requiredQuery).as(operationId + " required query parameters")
                    .isEqualTo(EXPECTED_REQUIRED_QUERY_PARAMETERS.getOrDefault(operationId, Set.of()));
            if (entry.path().contains("{id}")) {
                boolean pathId = false;
                for (JsonNode parameter : entry.operation().path("parameters")) {
                    if ("path".equals(parameter.path("in").asText()) && "id".equals(parameter.path("name").asText())) {
                        assertThat(parameter.path("required").asBoolean()).isTrue();
                        pathId = true;
                    }
                }
                assertThat(pathId).as(operationId + " id path parameter").isTrue();
            }
        });
    }

    @Test
    void documentsSuccessAndCommonErrorResponses() {
        operations.forEach((operationId, entry) -> {
            JsonNode responses = entry.operation().path("responses");
            boolean hasSuccess = responses.has("200") || responses.has("201");
            assertThat(hasSuccess).as(operationId + " success response").isTrue();
            COMMON_ERROR_RESPONSES.forEach(code -> assertThat(responses.has(code))
                    .as(operationId + " response " + code).isTrue());
            JsonNode error = responses.path("400").path("content").path("application/json").path("schema");
            assertThat(error.path("$ref").asText()).isEqualTo("#/components/schemas/ErrorResponse");
        });
        assertThat(operations.get("API-06").operation().path("responses").has("200"))
                .as("replayed creation keeps HTTP 200").isTrue();
        assertThat(operations.get("API-06").operation().path("responses").has("201"))
                .as("first creation keeps HTTP 201").isTrue();
        CREATED_ONLY_OPERATIONS.forEach(operationId -> {
            JsonNode responses = operations.get(operationId).operation().path("responses");
            assertThat(responses.has("201")).as(operationId + " created response").isTrue();
            assertThat(responses.has("200")).as(operationId + " must not advertise HTTP 200").isFalse();
        });
        JsonNode errorSchema = document.path("components").path("schemas").path("ErrorResponse");
        assertThat(errorSchema.path("properties").has("code")).isTrue();
        assertThat(errorSchema.path("properties").has("msg")).isTrue();
        assertThat(errorSchema.path("properties").has("data")).isTrue();
        assertThat(errorSchema.path("properties").path("data").path("properties").has("fieldErrors")).isTrue();
        assertThat(errorSchema.path("properties").path("data").path("properties").has("requestId")).isTrue();
    }

    @Test
    void servesKnife4jUiAndSpringdocSwaggerConfiguration() throws Exception {
        var page = mvc.perform(get("/doc.html")).andExpect(status().isOk()).andReturn().getResponse();
        assertThat(page.getContentType()).contains("text/html");
        assertThat(page.getContentAsString(StandardCharsets.UTF_8).toLowerCase(Locale.ROOT)).contains("knife4j");
        var config = mvc.perform(get(DOC_PATH + "/swagger-config")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        JsonNode swaggerConfig = json.readTree(config);
        assertThat(swaggerConfig.isObject()).isTrue();
        assertThat(swaggerConfig.size()).isGreaterThan(0);
    }

    @Test
    void keepsBusinessEndpointsProtectedWhileDocumentationStaysAnonymous() throws Exception {
        mvc.perform(get("/api/admin/merchants")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/users/me")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/orders")).andExpect(status().isUnauthorized());
        // The anonymous product list reaches parameter validation (40001) instead of the authentication entry point.
        mvc.perform(get("/api/products")).andExpect(status().isBadRequest());
    }

    private JsonNode resolveSchema(JsonNode schema) {
        String ref = schema.path("$ref").asText();
        assertThat(ref).startsWith("#/components/schemas/");
        String name = ref.substring(ref.lastIndexOf('/') + 1);
        JsonNode resolved = document.path("components").path("schemas").path(name);
        assertThat(resolved.isMissingNode()).as("missing component " + name).isFalse();
        return resolved;
    }

    private static List<String> effectiveSecurity(JsonNode requirements) {
        List<String> schemes = new ArrayList<>();
        if (requirements != null && requirements.isArray()) {
            requirements.forEach(requirement -> requirement.fieldNames().forEachRemaining(schemes::add));
        }
        return schemes;
    }

    private static Map<String, OperationEntry> collectOperations(JsonNode document) {
        Map<String, OperationEntry> collected = new LinkedHashMap<>();
        document.path("paths").fields().forEachRemaining(path -> path.getValue().fields().forEachRemaining(method -> {
            String verb = method.getKey().toUpperCase(Locale.ROOT);
            if (!Set.of("GET", "POST", "PUT", "PATCH", "DELETE").contains(verb)) {
                return;
            }
            JsonNode operation = method.getValue();
            String operationId = operation.path("operationId").asText();
            OperationEntry previous = collected.put(operationId,
                    new OperationEntry(verb, path.getKey(), operation));
            assertThat(previous).as("duplicate operationId " + operationId).isNull();
        }));
        return collected;
    }

    private record OperationEntry(String method, String path, JsonNode operation) { }

    private static Map<String, String> expectedOperations() {
        Map<String, String> expected = new LinkedHashMap<>();
        expected.put("API-01", "POST /api/auth/login");
        expected.put("API-02", "GET /api/products");
        expected.put("API-03", "POST /api/merchant/products");
        expected.put("API-04", "PUT /api/merchant/products/{id}");
        expected.put("API-05", "DELETE /api/merchant/products/{id}");
        expected.put("API-06", "POST /api/orders");
        expected.put("API-07", "GET /api/merchant/orders");
        expected.put("API-08", "PATCH /api/merchant/orders/{id}/status");
        expected.put("API-09", "GET /api/merchant/stats/sales");
        expected.put("API-10", "POST /api/auth/register");
        expected.put("API-11", "POST /api/auth/logout");
        expected.put("API-12", "GET /api/users/me");
        expected.put("API-13", "PATCH /api/users/me");
        expected.put("API-14", "PATCH /api/users/me/password");
        expected.put("API-15", "GET /api/products/{id}");
        expected.put("API-16", "GET /api/categories");
        expected.put("API-17", "GET /api/merchant/products");
        expected.put("API-18", "GET /api/merchant/products/{id}");
        expected.put("API-19", "GET /api/merchant/categories");
        expected.put("API-20", "POST /api/merchant/categories");
        expected.put("API-21", "PUT /api/merchant/categories/{id}");
        expected.put("API-22", "DELETE /api/merchant/categories/{id}");
        expected.put("API-23", "GET /api/orders");
        expected.put("API-24", "GET /api/orders/{id}");
        expected.put("API-25", "POST /api/orders/{id}/payment");
        expected.put("API-26", "POST /api/orders/{id}/cancel");
        expected.put("API-27", "GET /api/merchant/orders/{id}");
        expected.put("API-28", "POST /api/merchant/orders/{id}/cancel");
        expected.put("API-29", "PATCH /api/merchant/products/{id}/stock");
        expected.put("API-30", "PATCH /api/merchant/products/{id}/status");
        expected.put("API-31", "PATCH /api/merchant/categories/{id}/status");
        expected.put("API-32", "GET /api/merchant/stats/hot-products");
        expected.put("API-33", "GET /api/merchants");
        expected.put("API-34", "GET /api/merchants/{id}");
        expected.put("API-35", "GET /api/admin/merchants");
        expected.put("API-36", "POST /api/admin/merchants");
        expected.put("API-37", "PUT /api/admin/merchants/{id}");
        expected.put("API-38", "PATCH /api/admin/merchants/{id}/status");
        expected.put("API-39", "GET /api/admin/users");
        expected.put("API-40", "PATCH /api/admin/users/{id}/status");
        expected.put("API-41", "POST /api/merchant/orders/{id}/accept");
        expected.put("API-42", "GET /api/admin/orders");
        expected.put("API-43", "GET /api/admin/orders/{id}");
        expected.put("API-44", "GET /api/admin/stats/sales");
        expected.put("API-45", "GET /api/admin/stats/hot-products");
        return expected;
    }

    private static Map<String, String> expectedModules() {
        Map<String, String> modules = new LinkedHashMap<>();
        for (String id : List.of("API-01", "API-10", "API-11", "API-12", "API-13", "API-14")) {
            modules.put(id, MODULE_TAGS.get(0));
        }
        for (String id : List.of("API-02", "API-15", "API-16", "API-33", "API-34")) {
            modules.put(id, MODULE_TAGS.get(1));
        }
        for (String id : List.of("API-06", "API-23", "API-24", "API-25", "API-26")) {
            modules.put(id, MODULE_TAGS.get(2));
        }
        for (String id : List.of("API-03", "API-04", "API-05", "API-17", "API-18", "API-19", "API-20",
                "API-21", "API-22", "API-29", "API-30", "API-31")) {
            modules.put(id, MODULE_TAGS.get(3));
        }
        for (String id : List.of("API-07", "API-08", "API-27", "API-28", "API-41")) {
            modules.put(id, MODULE_TAGS.get(4));
        }
        for (String id : List.of("API-09", "API-32")) {
            modules.put(id, MODULE_TAGS.get(5));
        }
        for (String id : List.of("API-35", "API-36", "API-37", "API-38")) {
            modules.put(id, MODULE_TAGS.get(6));
        }
        for (String id : List.of("API-39", "API-40")) {
            modules.put(id, MODULE_TAGS.get(7));
        }
        for (String id : List.of("API-42", "API-43")) {
            modules.put(id, MODULE_TAGS.get(8));
        }
        for (String id : List.of("API-44", "API-45")) {
            modules.put(id, MODULE_TAGS.get(9));
        }
        return modules;
    }

    private static Map<String, Set<String>> expectedRequestBodyFields() {
        Map<String, Set<String>> bodies = new LinkedHashMap<>();
        bodies.put("API-01", Set.of("username", "password"));
        bodies.put("API-10", Set.of("phone", "nickname", "password"));
        bodies.put("API-13", Set.of("nickname"));
        bodies.put("API-14", Set.of("oldPassword", "newPassword"));
        bodies.put("API-03", Set.of("categoryId", "name", "spec", "price"));
        bodies.put("API-04", Set.of("categoryId", "name", "spec", "price"));
        bodies.put("API-20", Set.of("name"));
        bodies.put("API-21", Set.of("name", "sort"));
        bodies.put("API-29", Set.of("delta", "expectedStock"));
        bodies.put("API-30", Set.of("status"));
        bodies.put("API-31", Set.of("status"));
        bodies.put("API-06", Set.of("requestId", "merchantId", "items", "orderType", "receiver", "phone"));
        bodies.put("API-25", Set.of("result"));
        bodies.put("API-26", Set.of("reason"));
        bodies.put("API-08", Set.of("expectedStatus", "status"));
        bodies.put("API-28", Set.of("reason"));
        bodies.put("API-41", Set.of("expectedStatus"));
        bodies.put("API-36", Set.of("accountPhone", "nickname", "password", "name", "phone", "address"));
        bodies.put("API-37", Set.of("name", "phone", "address"));
        bodies.put("API-38", Set.of("status"));
        bodies.put("API-40", Set.of("status"));
        return bodies;
    }

    private static Map<String, Set<String>> expectedQueryParameters() {
        Map<String, Set<String>> query = new LinkedHashMap<>();
        query.put("API-02", Set.of("merchantId", "page", "size", "categoryId", "keyword"));
        query.put("API-16", Set.of("merchantId"));
        query.put("API-33", Set.of("page", "size", "keyword"));
        query.put("API-17", Set.of("page", "size", "categoryId", "keyword", "status"));
        query.put("API-19", Set.of("status"));
        query.put("API-23", Set.of("page", "size", "orderNo", "status", "orderType", "startTime", "endTime"));
        query.put("API-07", Set.of("page", "size", "orderNo", "status", "orderType", "startTime", "endTime",
                "userId"));
        query.put("API-42", Set.of("page", "size", "orderNo", "status", "orderType", "startTime", "endTime",
                "merchantId", "userId"));
        query.put("API-09", Set.of("granularity", "startDate", "endDate"));
        query.put("API-32", Set.of("startDate", "endDate"));
        query.put("API-44", Set.of("granularity", "startDate", "endDate", "merchantId"));
        query.put("API-45", Set.of("startDate", "endDate", "merchantId"));
        query.put("API-35", Set.of("page", "size", "keyword", "status"));
        query.put("API-39", Set.of("page", "size", "keyword", "status"));
        return query;
    }

    private static Map<String, Set<String>> expectedRequiredQueryParameters() {
        Map<String, Set<String>> required = new LinkedHashMap<>();
        required.put("API-02", Set.of("merchantId"));
        required.put("API-16", Set.of("merchantId"));
        required.put("API-09", Set.of("granularity", "startDate", "endDate"));
        required.put("API-44", Set.of("granularity", "startDate", "endDate"));
        required.put("API-32", Set.of("startDate", "endDate"));
        required.put("API-45", Set.of("startDate", "endDate"));
        return required;
    }

    private static String randomSecret() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return Base64.getEncoder().encodeToString(bytes);
    }
}
