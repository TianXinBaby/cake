package com.cake.platform.controller.merchant;

import com.cake.platform.common.ApiResponse;
import com.cake.platform.dto.PublicMerchantRequests;
import com.cake.platform.service.merchant.PublicMerchantService;
import com.cake.platform.vo.PageView;
import com.cake.platform.vo.PublicMerchantView;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.Parameters;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** API-33/34: anonymous public merchant list and detail. */
@Tag(name = "2. 公开商家与商品浏览")
@RestController
@Profile({"dev", "prod", "mysql-test"})
@RequestMapping("/api/merchants")
public class PublicMerchantController {
    private final PublicMerchantService service;

    public PublicMerchantController(PublicMerchantService service) { this.service = service; }

    @Operation(operationId = "API-33", summary = "匿名分页查询启用店铺",
            description = "鉴权：公开接口，无需 JWT。只返回店铺启用且绑定商家账号启用的店铺；page 默认 1，size 默认 10 且最大 100。"
                    + "业务错误码：40001 参数错误、50001 系统错误。")
    @SecurityRequirements
    @Parameters({
            @Parameter(name = "page", in = ParameterIn.QUERY, description = "页码：正整数，默认 1", example = "1",
                    schema = @Schema(type = "integer", format = "int64", minimum = "1")),
            @Parameter(name = "size", in = ParameterIn.QUERY, description = "每页条数：1-100 的整数，默认 10",
                    example = "10", schema = @Schema(type = "integer", minimum = "1", maximum = "100")),
            @Parameter(name = "keyword", in = ParameterIn.QUERY, description = "店铺名称关键字：最长 60 个字符，可省略",
                    example = "奶油", schema = @Schema(type = "string", maxLength = 60))
    })
    @GetMapping
    public ApiResponse<PageView<PublicMerchantView>> merchants(@RequestBody(required = false) JsonNode body,
                                                               HttpServletRequest request) {
        PublicMerchantRequests.noBody(body);
        return ApiResponse.success(service.merchants(PublicMerchantRequests.list(request.getParameterMap())));
    }

    @Operation(operationId = "API-34", summary = "匿名查看启用店铺详情",
            description = "鉴权：公开接口，无需 JWT。只返回店铺启用且绑定商家账号启用的店铺。"
                    + "业务错误码：40001 参数错误（ID 非法）、40404 商家不存在或不可用。")
    @SecurityRequirements
    @GetMapping("/{id}")
    public ApiResponse<PublicMerchantView> merchant(@PathVariable String id,
                                                    @RequestBody(required = false) JsonNode body,
                                                    HttpServletRequest request) {
        PublicMerchantRequests.noBody(body);
        PublicMerchantRequests.noQuery(request.getParameterMap());
        return ApiResponse.success(service.merchant(PublicMerchantRequests.id(id)));
    }
}
