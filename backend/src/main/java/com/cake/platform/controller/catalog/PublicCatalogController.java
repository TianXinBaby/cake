package com.cake.platform.controller.catalog;

import com.cake.platform.common.ApiResponse;
import com.cake.platform.dto.CatalogRequests;
import com.cake.platform.service.catalog.PublicCatalogService;
import com.cake.platform.vo.CategoryView;
import com.cake.platform.vo.PageView;
import com.cake.platform.vo.ProductView;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.Parameters;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** API-02, API-15, API-16: anonymous reads of the selected shop's enabled categories and listed products. */
@Tag(name = "2. 公开商家与商品浏览")
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api")
public class PublicCatalogController {
    private final PublicCatalogService service;

    public PublicCatalogController(PublicCatalogService service) { this.service = service; }

    @Operation(operationId = "API-02", summary = "匿名分页浏览所选店铺的上架商品",
            description = "鉴权：公开接口，无需 JWT。只返回启用店铺、启用分类下的上架商品；售罄商品仍可见。"
                    + "merchantId 必填，page 默认 1，size 默认 10 且最大 100。"
                    + "业务错误码：40001 参数错误、40404 商家不存在或不可用。")
    @SecurityRequirements
    @Parameters({
            @Parameter(name = "merchantId", in = ParameterIn.QUERY, required = true,
                    description = "商家 ID：十进制字符串，必须为启用店铺", example = "1",
                    schema = @Schema(type = "string", pattern = "[1-9][0-9]{0,19}")),
            @Parameter(name = "page", in = ParameterIn.QUERY, description = "页码：正整数，默认 1", example = "1",
                    schema = @Schema(type = "integer", format = "int64", minimum = "1")),
            @Parameter(name = "size", in = ParameterIn.QUERY, description = "每页条数：1-100 的整数，默认 10",
                    example = "10", schema = @Schema(type = "integer", minimum = "1", maximum = "100")),
            @Parameter(name = "categoryId", in = ParameterIn.QUERY, description = "分类 ID：十进制字符串，可省略",
                    example = "1", schema = @Schema(type = "string", pattern = "[1-9][0-9]{0,19}")),
            @Parameter(name = "keyword", in = ParameterIn.QUERY, description = "商品名称关键字：最长 60 个字符，可省略",
                    example = "蛋糕", schema = @Schema(type = "string", maxLength = 60))
    })
    @GetMapping("/products")
    public ApiResponse<PageView<ProductView>> products(@RequestBody(required = false) JsonNode body,
                                                       HttpServletRequest request) {
        CatalogRequests.noBody(body);
        return ApiResponse.success(service.products(CatalogRequests.publicList(request.getParameterMap())));
    }

    @Operation(operationId = "API-15", summary = "匿名查看上架商品详情",
            description = "鉴权：公开接口，无需 JWT。仅当所属店铺启用、分类启用且商品上架时可见。"
                    + "业务错误码：40001 参数错误（ID 非法）、40401 商品不存在或已下架。")
    @SecurityRequirements
    @GetMapping("/products/{id}")
    public ApiResponse<ProductView> product(@PathVariable String id,
                                            @RequestBody(required = false) JsonNode body,
                                            HttpServletRequest request) {
        CatalogRequests.noBody(body);
        CatalogRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.product(CatalogRequests.id(id)));
    }

    @Operation(operationId = "API-16", summary = "匿名查询所选店铺的启用分类",
            description = "鉴权：公开接口，无需 JWT。merchantId 必填，只返回启用店铺的启用分类。"
                    + "业务错误码：40001 参数错误、40404 商家不存在或不可用。")
    @SecurityRequirements
    @Parameters(@Parameter(name = "merchantId", in = ParameterIn.QUERY, required = true,
            description = "商家 ID：十进制字符串，必须为启用店铺", example = "1",
            schema = @Schema(type = "string", pattern = "[1-9][0-9]{0,19}")))
    @GetMapping("/categories")
    public ApiResponse<List<CategoryView>> categories(@RequestBody(required = false) JsonNode body,
                                                      HttpServletRequest request) {
        CatalogRequests.noBody(body);
        return ApiResponse.success(service.categories(CatalogRequests.publicMerchant(request.getParameterMap())));
    }
}
