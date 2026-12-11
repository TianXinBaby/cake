package com.cake.platform.docs;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import com.cake.platform.docs.OpenApiOperationCatalog.BodyDoc;
import io.swagger.v3.core.converter.ModelConverters;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.PathItem;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.ArraySchema;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.IntegerSchema;
import io.swagger.v3.oas.models.media.MapSchema;
import io.swagger.v3.oas.models.media.MediaType;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.media.StringSchema;
import io.swagger.v3.oas.models.parameters.RequestBody;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.responses.ApiResponses;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import io.swagger.v3.oas.models.tags.Tag;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springdoc.core.customizers.OperationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * Documentation-only OpenAPI/Knife4j configuration for the 45 business interfaces. No business
 * behaviour, validation or security rule is declared here: the generated document must match the
 * controllers, DTO allowlists and error codes that already exist.
 */
@Configuration(proxyBeanMethods = false)
@Profile({"dev", "prod", "mysql-test"})
public class OpenApiConfiguration {
    private static final Logger LOG = LoggerFactory.getLogger(OpenApiConfiguration.class);

    public static final String TITLE = "蛋糕店订单管理系统 API";
    public static final String VERSION = "V1.1";
    public static final String SECURITY_SCHEME = "bearerAuth";
    public static final String ERROR_SCHEMA = "ErrorResponse";
    public static final String JSON = "application/json";
    public static final String API_SERVER = "http://127.0.0.1:8080";

    private static final String DESCRIPTION = """
            ## 蛋糕店订单管理系统（多商家）接口文档

            ### 角色与访问范围
            - **ADMIN（平台）**：平台商家管理、平台用户管理、平台订单只读查询与平台销售统计；ADMIN 只读订单，不代商家接单、不维护商品。
            - **MERCHANT（商家）**：仅能访问本店商品、分类、库存、订单履约与销售统计，归属由后端按登录账号绑定关系校验，不接受客户端传入的 merchantId。
            - **CUSTOMER（顾客）**：仅能查看与操作本人订单和本人资料，不能访问商家或平台数据。

            ### 鉴权方式
            除公开接口（API-01、API-02、API-10、API-15、API-16、API-33、API-34）外，所有接口都需要 JWT Bearer 认证：
            请求头携带 `Authorization: Bearer <JWT>`。JWT 由 API-01 登录返回，访问有效期 2 小时；退出（API-11）、
            修改密码（API-14）与顾客账号状态变化会递增 token_version，使该账号旧 JWT 立即失效。

            ### 统一响应结构
            所有接口返回 `code / msg / data` 三个字段：`code=200` 表示业务成功；业务失败返回 HTTP 4xx/5xx 且 `code`
            为下方错误码表业务码；参数校验失败时 `data.fieldErrors` 以字段路径为键给出固定中文提示。
            分页响应的 `data` 为 `{records, total, page, size}`。

            ### 数据格式
            - ID：十进制字符串（避免前端整数精度丢失），路径与请求体中的 ID 均不接受前导 0；
            - 金额：两位小数金额字符串，例如 `128.00`；
            - 时间：`+08:00` 时区的 ISO 8601 字符串，例如 `2026-12-11T10:30:00+08:00`；统计日期为 `YYYY-MM-DD`；
            - 订单状态：0 待付款、7 待接单、1 待制作、5 制作中、2 配送中、6 待自提、3 已完成、4 已取消；
            - 履约方式：1 配送、2 自提；通用启停：0 停用/下架/禁用、1 启用/上架；统计粒度：day、month。

            ### 统一错误码表
            | code | HTTP | 含义 |
            | --- | --- | --- |
            | 40001 | 400 | 参数错误（字段级定位见 data.fieldErrors） |
            | 40101 | 401 | 账号或密码错误 |
            | 40102 | 401 | 登录已失效，请重新登录 |
            | 40301 | 403 | 账号已被禁用，请联系管理员 |
            | 40302 | 403 | 无权执行此操作 |
            | 40401 | 404 | 商品不存在或已下架 |
            | 40402 | 404 | 订单不存在或无权访问 |
            | 40403 | 404 | 分类不存在或无权访问 |
            | 40404 | 404 | 商家不存在或不可用 |
            | 40405 | 404 | 用户不存在或不可管理 |
            | 40901 | 409 | 唯一性冲突：手机号已注册或分类名称已存在（按接口区分） |
            | 40902 | 409 | 商品已下架，请重新选择 |
            | 40903 | 409 | 库存不足，请调整商品数量 |
            | 40904 | 409 | 订单已支付，请刷新查看 |
            | 40905 | 409 | 订单已取消 |
            | 40906 | 409 | 当前状态不允许此操作，请刷新 |
            | 40907 | 409 | 请求号已使用且请求内容不一致 |
            | 40908 | 409 | 订单已超时取消 |
            | 40909 | 409 | 分类仍有商品，请先处理所属商品 |
            | 40910 | 409 | 商品已有历史订单，请使用下架 |
            | 40911 | 409 | 库存或商品信息已变化，请刷新后重试 |
            | 40912 | 409 | 请求处理中，请稍后重试 |
            | 40913 | 409 | 请先启用商品分类 |
            | 40914 | 409 | 模拟支付失败，可在截止前重试 |
            | 40915 | 409 | 商家暂不可下单 |
            | 42301 | 423 | 账号已被临时锁定，请稍后重试 |
            | 50001 | 500 | 操作失败，请稍后重试（data.requestId 可用于追踪） |

            ### 响应示例
            成功响应：
            ```json
            {"code":200,"msg":"success","data":{"id":"1"}}
            ```
            参数校验失败（HTTP 400）：
            ```json
            {"code":40001,"msg":"参数错误","data":{"fieldErrors":{"page":["页码必须为正整数"]}}}
            ```
            业务失败（HTTP 404）：
            ```json
            {"code":40402,"msg":"订单不存在或无权访问","data":null}
            ```

            ### Knife4j 在线调试步骤
            1. 展开「用户认证与个人资料」中的 `API-01 POST /api/auth/login`，点击「调试」，使用测试环境账号登录
               （文档示例中的 `13800000000` / `Admin#Cake2026` 仅为占位测试夹具，若与实际环境不同请替换）；
            2. 复制响应中的 `data.token`；
            3. 点击页面右上角「Authorize」/「鉴权」，在 `bearerAuth` 中粘贴 `<登录返回的 token>`（无需手写 Bearer 前缀）；
            4. 选择任意接口点击「调试」发送请求；公开接口 API-01、API-02、API-10、API-15、API-16、API-33、API-34 无需授权；
            5. 发生业务错误时按上方错误码表与接口说明中的该接口业务错误码排查。
            """;

    @Bean
    OpenAPI cakeDocumentation() {
        return new OpenAPI()
                .info(new Info().title(TITLE).version(VERSION).description(DESCRIPTION))
                .servers(List.of(new Server().url(API_SERVER).description("本地开发与调试")))
                .components(new Components().addSecuritySchemes(SECURITY_SCHEME, new SecurityScheme()
                        .type(SecurityScheme.Type.HTTP)
                        .scheme("bearer")
                        .bearerFormat("JWT")
                        .description("JWT Bearer 认证：登录接口返回 token，放入请求头 Authorization: Bearer <token>")))
                .security(List.of(new SecurityRequirement().addList(SECURITY_SCHEME)))
                .tags(OpenApiOperationCatalog.MODULE_TAGS.stream().map(name -> new Tag().name(name)).toList());
    }

    /**
     * Keeps the generated operations exactly on the 45-interface contract: one required Chinese module
     * tag, no security requirement for the seven public operations, request bodies only where the
     * controller accepts one, and no auto-discovered query parameters (controllers read the parameter
     * map themselves and declare the allowlist through {@code @Parameters}).
     */
    @Bean
    OperationCustomizer cakeOperationCustomizer() {
        return (operation, handlerMethod) -> {
            String operationId = operation.getOperationId();
            if (operationId == null) {
                return operation;
            }
            String tag = OpenApiOperationCatalog.MODULE_BY_OPERATION.get(operationId);
            if (tag == null) {
                return operation;
            }
            operation.setTags(new ArrayList<>(List.of(tag)));
            if (OpenApiOperationCatalog.PUBLIC_OPERATIONS.contains(operationId)) {
                operation.setSecurity(new ArrayList<>());
            } else {
                operation.setSecurity(null);
            }
            BodyDoc body = OpenApiOperationCatalog.REQUEST_BODIES.get(operationId);
            if (body == null) {
                operation.setRequestBody(null);
            } else {
                operation.setRequestBody(new RequestBody().required(true).description(body.description())
                        .content(new Content().addMediaType(JSON, new MediaType()
                                .schema(new Schema<>().$ref(schemaRef(body.schema()))))));
            }
            keepOnlyAllowedParameters(operation, operationId);
            return operation;
        };
    }

    /** Adds the shared business-error responses and normalises the 200/201 create responses. */
    @Bean
    OpenApiCustomizer cakeCommonResponseCustomizer() {
        return openApi -> {
            if (openApi.getComponents() == null) {
                openApi.setComponents(new Components());
            }
            registerDocumentedSchemas(openApi.getComponents());
            if (openApi.getPaths() == null) {
                return;
            }
            openApi.getPaths().forEach((path, pathItem) -> {
                for (Map.Entry<PathItem.HttpMethod, Operation> entry : pathItem.readOperationsMap().entrySet()) {
                    addCommonResponses(entry.getValue());
                }
            });
        };
    }

    private static void keepOnlyAllowedParameters(Operation operation, String operationId) {
        if (operation.getParameters() == null) {
            return;
        }
        List<String> allowed = new ArrayList<>(OpenApiOperationCatalog.QUERY_PARAMETERS.getOrDefault(operationId, List.of()));
        if (OpenApiOperationCatalog.PATH_ID_OPERATIONS.contains(operationId)) {
            allowed.add("id");
        }
        operation.setParameters(operation.getParameters().stream()
                .filter(parameter -> parameter.getName() != null && allowed.contains(parameter.getName()))
                .toList());
    }

    private static void addCommonResponses(Operation operation) {
        String operationId = operation.getOperationId();
        if (operationId == null) {
            return;
        }
        ApiResponses discovered = operation.getResponses();
        if (discovered == null) {
            discovered = new ApiResponses();
            operation.setResponses(discovered);
        }
        final ApiResponses responses = discovered;
        ApiResponse ok = responses.get("200");
        if (OpenApiOperationCatalog.CREATED_OR_REPLAYED_OPERATIONS.contains(operationId)) {
            ApiResponse created = responses.get("201");
            if (created == null) {
                created = new ApiResponse().description(CREATED_DESCRIPTION)
                        .content(ok == null ? null : ok.getContent());
                responses.addApiResponse("201", created);
            } else {
                created.setDescription(CREATED_DESCRIPTION);
                if (created.getContent() == null && ok != null) {
                    created.setContent(ok.getContent());
                }
            }
            if (ok == null) {
                ok = new ApiResponse().description(REPLAYED_DESCRIPTION).content(created.getContent());
                responses.addApiResponse("200", ok);
            } else {
                ok.setDescription(REPLAYED_DESCRIPTION);
            }
        } else if (ok == null) {
            if (responses.keySet().stream().noneMatch(code -> code.startsWith("2"))) {
                responses.addApiResponse("200", new ApiResponse().description(SUCCESS_DESCRIPTION));
            }
        } else if (OpenApiOperationCatalog.CREATED_ONLY_OPERATIONS.contains(operationId)) {
            responses.remove("200");
            responses.addApiResponse("201", new ApiResponse().description(CREATED_DESCRIPTION)
                    .content(ok.getContent()));
        } else if (ok.getDescription() == null || ok.getDescription().isBlank() || "OK".equals(ok.getDescription())) {
            ok.setDescription(SUCCESS_DESCRIPTION);
        }
        ERROR_RESPONSES.forEach((code, description) -> {
            if (!responses.containsKey(code)) {
                responses.addApiResponse(code, errorResponse(description));
            }
        });
    }

    private static void registerDocumentedSchemas(Components components) {
        for (Class<?> type : OpenApiOperationCatalog.REQUEST_SCHEMA_TYPES) {
            try {
                var resolved = ModelConverters.getInstance().readAllAsResolvedSchema(type);
                if (resolved.referencedSchemas != null) {
                    resolved.referencedSchemas.forEach((name, schema) -> {
                        if (components.getSchemas() == null || !components.getSchemas().containsKey(name)) {
                            components.addSchemas(name, schema);
                        }
                    });
                }
            } catch (RuntimeException reflectionFailure) {
                LOG.warn("OpenAPI documentation schema registration skipped for {}: {}",
                        type.getSimpleName(), reflectionFailure.getClass().getSimpleName());
            }
        }
        if (components.getSchemas() == null || !components.getSchemas().containsKey(ERROR_SCHEMA)) {
            components.addSchemas(ERROR_SCHEMA, errorSchema());
        }
    }

    private static ApiResponse errorResponse(String description) {
        return new ApiResponse().description(description)
                .content(new Content().addMediaType(JSON, new MediaType()
                        .schema(new Schema<>().$ref(schemaRef(ERROR_SCHEMA)))));
    }

    private static Schema<?> errorSchema() {
        var fieldErrors = new MapSchema().description("字段级错误：键为请求字段路径，值为固定中文提示数组");
        fieldErrors.setAdditionalProperties(new ArraySchema().items(new StringSchema()));
        var data = new ObjectSchema()
                .description("错误附加数据：参数校验失败时为 fieldErrors，系统错误时为 requestId")
                .addProperty("fieldErrors", fieldErrors)
                .addProperty("requestId", new StringSchema().description("系统错误追踪号"));
        return new ObjectSchema()
                .description("统一错误响应：code 业务错误码、msg 固定中文提示、data 错误附加数据")
                .addProperty("code", new IntegerSchema().description("业务错误码").example(40001))
                .addProperty("msg", new StringSchema().description("固定中文错误提示").example("参数错误"))
                .addProperty("data", data);
    }

    private static String schemaRef(String schema) {
        return "#/components/schemas/" + schema;
    }

    private static final String SUCCESS_DESCRIPTION = "成功：统一响应 code=200、msg=success，data 为返回数据";
    private static final String CREATED_DESCRIPTION = "创建成功（HTTP 201），data 为创建结果";
    private static final String REPLAYED_DESCRIPTION = "同 requestId 同内容重放成功（HTTP 200），data.replayed=true";

    private static final Map<String, String> ERROR_RESPONSES = errorResponses();

    private static Map<String, String> errorResponses() {
        Map<String, String> responses = new LinkedHashMap<>();
        responses.put("400", "参数错误（code=40001；字段定位见 data.fieldErrors）");
        responses.put("401", "未认证或登录已失效（code=40101 或 40102）");
        responses.put("403", "账号禁用或无权执行（code=40301 或 40302）");
        responses.put("404", "资源不存在或不可用（业务码见接口说明）");
        responses.put("409", "业务冲突、状态变化或并发竞争（业务码见接口说明）");
        responses.put("423", "账号已被临时锁定（code=42301）");
        responses.put("500", "系统内部错误（code=50001，data.requestId 可追踪）");
        return java.util.Collections.unmodifiableMap(responses);
    }
}
