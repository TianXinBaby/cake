package com.cake.platform.controller.catalog;

import com.cake.platform.common.ApiResponse;
import com.cake.platform.docs.schemas.CategoryCreateRequest;
import com.cake.platform.docs.schemas.CategoryEditRequest;
import com.cake.platform.docs.schemas.ProductCreateRequest;
import com.cake.platform.docs.schemas.ProductEditRequest;
import com.cake.platform.docs.schemas.StatusUpdateRequest;
import com.cake.platform.docs.schemas.StockAdjustmentRequest;
import com.cake.platform.dto.CatalogRequests;
import com.cake.platform.security.AuthPrincipal;
import com.cake.platform.service.catalog.MerchantCatalogService;
import com.cake.platform.vo.DeletionView;
import com.cake.platform.vo.MerchantCategoryView;
import com.cake.platform.vo.MerchantProductView;
import com.cake.platform.vo.PageView;
import com.cake.platform.vo.StockView;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.Parameters;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** API-03~05, 17~22, 29~31: own-store product, category and stock maintenance. */
@Tag(name = "4. 商家商品、分类和库存")
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/merchant")
@PreAuthorize("hasRole('MERCHANT')")
public class MerchantCatalogController {
    private final MerchantCatalogService service;

    public MerchantCatalogController(MerchantCatalogService service) { this.service = service; }

    @Operation(operationId = "API-17", summary = "商家分页查询本店商品",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT 且只能查询本店商品（含下架商品）。"
                    + "page 默认 1，size 默认 10 且最大 100，status 可省略。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、50001 系统错误。")
    @Parameters({
            @Parameter(name = "page", in = ParameterIn.QUERY, description = "页码：正整数，默认 1", example = "1",
                    schema = @Schema(type = "integer", format = "int64", minimum = "1")),
            @Parameter(name = "size", in = ParameterIn.QUERY, description = "每页条数：1-100 的整数，默认 10",
                    example = "10", schema = @Schema(type = "integer", minimum = "1", maximum = "100")),
            @Parameter(name = "categoryId", in = ParameterIn.QUERY, description = "分类 ID：十进制字符串，可省略",
                    example = "1", schema = @Schema(type = "string", pattern = "[1-9][0-9]{0,19}")),
            @Parameter(name = "keyword", in = ParameterIn.QUERY, description = "商品名称关键字：最长 60 个字符，可省略",
                    example = "蛋糕", schema = @Schema(type = "string", maxLength = 60)),
            @Parameter(name = "status", in = ParameterIn.QUERY, description = "状态：0 下架，1 上架，可省略",
                    example = "1", schema = @Schema(type = "integer", allowableValues = {"0", "1"}))
    })
    @GetMapping("/products")
    public ApiResponse<PageView<MerchantProductView>> products(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody(required = false) JsonNode body, HttpServletRequest request) {
        CatalogRequests.noBody(body);
        return ApiResponse.success(service.products(principal,
                CatalogRequests.merchantList(request.getParameterMap())));
    }

    @Operation(operationId = "API-03", summary = "商家新增本店商品",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT 且只能维护本店数据。请求体只接受 categoryId、name、spec、"
                    + "price、stock、image、description；价格与库存由服务端校验，新建商品默认下架。成功返回 HTTP 201。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40403 分类不存在或无权访问、50001 系统错误。")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "201",
            description = "创建成功（HTTP 201），data 为商家商品对象，新建商品默认下架")
    @PostMapping("/products")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<MerchantProductView> create(@AuthenticationPrincipal AuthPrincipal principal,
                                                    @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                            description = "商家新增本店商品请求体", required = true,
                                                            content = @Content(schema = @Schema(implementation = ProductCreateRequest.class)))
                                                    @RequestBody JsonNode body, HttpServletRequest request) {
        CatalogRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.create(principal, CatalogRequests.productCreation(body)));
    }

    @Operation(operationId = "API-18", summary = "商家查看本店商品详情",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT 且只能查看本店商品。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40401 商品不存在或已下架、50001 系统错误。")
    @GetMapping("/products/{id}")
    public ApiResponse<MerchantProductView> product(@AuthenticationPrincipal AuthPrincipal principal,
                                                     @PathVariable String id,
                                                     @RequestBody(required = false) JsonNode body,
                                                     HttpServletRequest request) {
        CatalogRequests.noBody(body);
        CatalogRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.product(principal, CatalogRequests.id(id)));
    }

    @Operation(operationId = "API-04", summary = "商家编辑本店商品基本信息",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT。编辑分类、名称、规格、价格、图片与描述，不改库存、"
                    + "上架状态与归属；上架商品只能迁移到启用分类。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40401 商品不存在或已下架、40403 分类不存在或无权访问、40913 请先启用商品分类、50001 系统错误。")
    @PutMapping("/products/{id}")
    public ApiResponse<MerchantProductView> edit(@AuthenticationPrincipal AuthPrincipal principal,
                                                  @PathVariable String id,
                                                  @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                          description = "商家编辑本店商品请求体", required = true,
                                                          content = @Content(schema = @Schema(implementation = ProductEditRequest.class)))
                                                  @RequestBody JsonNode body,
                                                  HttpServletRequest request) {
        CatalogRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.edit(principal, CatalogRequests.id(id),
                CatalogRequests.productEdit(body)));
    }

    @Operation(operationId = "API-05", summary = "商家删除无历史订单引用的商品",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT。只允许删除无历史订单引用的商品，已有关联订单时请改用下架。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40401 商品不存在或已下架、40910 商品已有历史订单，请使用下架、50001 系统错误。")
    @DeleteMapping("/products/{id}")
    public ApiResponse<DeletionView> delete(@AuthenticationPrincipal AuthPrincipal principal,
                                             @PathVariable String id,
                                             @RequestBody(required = false) JsonNode body,
                                             HttpServletRequest request) {
        CatalogRequests.noBody(body);
        CatalogRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.delete(principal, CatalogRequests.id(id)));
    }

    @Operation(operationId = "API-29", summary = "商家按增减量条件调整本店库存",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT。请求体只接受 delta 与 expectedStock，按 "
                    + "stock = expectedStock + delta 条件更新；不接收直接覆盖库存。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40401 商品不存在或已下架、40911 库存已变化，请刷新后重试、50001 系统错误。")
    @PatchMapping("/products/{id}/stock")
    public ApiResponse<StockView> stock(@AuthenticationPrincipal AuthPrincipal principal,
                                        @PathVariable String id,
                                        @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                description = "商家条件调整本店库存请求体", required = true,
                                                content = @Content(schema = @Schema(implementation = StockAdjustmentRequest.class)))
                                        @RequestBody JsonNode body,
                                        HttpServletRequest request) {
        CatalogRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.stock(principal, CatalogRequests.id(id),
                CatalogRequests.stockAdjustment(body)));
    }

    @Operation(operationId = "API-30", summary = "商家上架/下架本店商品",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT。请求体只接受 status（0 下架，1 上架）；上架时商品分类必须启用。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40401 商品不存在或已下架、40403 分类不存在或无权访问、40911 商品信息已变化，请刷新后重试、"
                    + "40913 请先启用商品分类、50001 系统错误。")
    @PatchMapping("/products/{id}/status")
    public ApiResponse<MerchantProductView> productStatus(@AuthenticationPrincipal AuthPrincipal principal,
                                                           @PathVariable String id,
                                                           @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                                   description = "商品上架/下架请求体", required = true,
                                                                   content = @Content(schema = @Schema(implementation = StatusUpdateRequest.class)))
                                                           @RequestBody JsonNode body,
                                                           HttpServletRequest request) {
        CatalogRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.productStatus(principal, CatalogRequests.id(id),
                CatalogRequests.status(body)));
    }

    @Operation(operationId = "API-19", summary = "商家查询本店全部分类",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT。status 可省略，0 表示禁用，1 表示启用。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、50001 系统错误。")
    @Parameters(@Parameter(name = "status", in = ParameterIn.QUERY,
            description = "状态：0 禁用，1 启用，可省略", example = "1",
            schema = @Schema(type = "integer", allowableValues = {"0", "1"})))
    @GetMapping("/categories")
    public ApiResponse<List<MerchantCategoryView>> categories(@AuthenticationPrincipal AuthPrincipal principal,
                                                               @RequestBody(required = false) JsonNode body,
                                                               HttpServletRequest request) {
        CatalogRequests.noBody(body);
        return ApiResponse.success(service.categories(principal,
                CatalogRequests.categoryStatusFilter(request.getParameterMap())));
    }

    @Operation(operationId = "API-20", summary = "商家新增本店分类",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT。请求体只接受 name 与 sort（sort 可省略，默认 0）；"
                    + "分类名称本店范围内唯一，成功返回 HTTP 201。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40901 分类名称已存在、50001 系统错误。")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "201",
            description = "创建成功（HTTP 201），data 为商家分类对象")
    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<MerchantCategoryView> createCategory(@AuthenticationPrincipal AuthPrincipal principal,
                                                             @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                                     description = "商家新增本店分类请求体", required = true,
                                                                     content = @Content(schema = @Schema(implementation = CategoryCreateRequest.class)))
                                                             @RequestBody JsonNode body,
                                                             HttpServletRequest request) {
        CatalogRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.createCategory(principal, CatalogRequests.categoryCreation(body)));
    }

    @Operation(operationId = "API-21", summary = "商家编辑本店分类名称与排序",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT。请求体只接受 name 与 sort，名称本店范围内唯一。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40403 分类不存在或无权访问、40901 分类名称已存在、50001 系统错误。")
    @PutMapping("/categories/{id}")
    public ApiResponse<MerchantCategoryView> editCategory(@AuthenticationPrincipal AuthPrincipal principal,
                                                           @PathVariable String id,
                                                           @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                                   description = "商家编辑本店分类请求体", required = true,
                                                                   content = @Content(schema = @Schema(implementation = CategoryEditRequest.class)))
                                                           @RequestBody JsonNode body,
                                                           HttpServletRequest request) {
        CatalogRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.editCategory(principal, CatalogRequests.id(id),
                CatalogRequests.categoryEdit(body)));
    }

    @Operation(operationId = "API-22", summary = "商家删除本店空分类",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT。只允许删除没有任何商品的分类。"
                    + "业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、40302 无权访问、"
                    + "40403 分类不存在或无权访问、40909 分类仍有商品，请先处理所属商品、50001 系统错误。")
    @DeleteMapping("/categories/{id}")
    public ApiResponse<DeletionView> deleteCategory(@AuthenticationPrincipal AuthPrincipal principal,
                                                     @PathVariable String id,
                                                     @RequestBody(required = false) JsonNode body,
                                                     HttpServletRequest request) {
        CatalogRequests.noBody(body);
        CatalogRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.deleteCategory(principal, CatalogRequests.id(id)));
    }

    @Operation(operationId = "API-31", summary = "商家启用/禁用本店分类",
            description = "鉴权：需要 bearerAuth，仅 MERCHANT。请求体只接受 status（0 禁用，1 启用）；禁用前须先下架"
                    + "该分类全部上架商品。业务错误码：40001 参数错误、40102 登录已失效、40301 账号已禁用、"
                    + "40302 无权访问、40403 分类不存在或无权访问、40909 分类仍有上架商品，请先下架、50001 系统错误。")
    @PatchMapping("/categories/{id}/status")
    public ApiResponse<MerchantCategoryView> categoryStatus(@AuthenticationPrincipal AuthPrincipal principal,
                                                             @PathVariable String id,
                                                             @io.swagger.v3.oas.annotations.parameters.RequestBody(
                                                                     description = "分类启用/禁用请求体", required = true,
                                                                     content = @Content(schema = @Schema(implementation = StatusUpdateRequest.class)))
                                                             @RequestBody JsonNode body,
                                                             HttpServletRequest request) {
        CatalogRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.categoryStatus(principal, CatalogRequests.id(id),
                CatalogRequests.status(body)));
    }
}
