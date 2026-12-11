package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-03 documentation-only request body; mirrors the CatalogRequests.productCreation allowlist. */
@Schema(name = "ProductCreateRequest", description = "商家新增本店商品请求体：新建商品默认为下架状态，库存可在创建时指定",
        example = "{\"categoryId\":\"1\",\"name\":\"草莓蛋糕\",\"spec\":\"6寸\",\"price\":\"128.00\",\"stock\":10,"
                + "\"image\":\"/images/strawberry.jpg\",\"description\":\"当季草莓\"}")
public record ProductCreateRequest(
        @Schema(description = "分类 ID：十进制字符串，必须属于本店", example = "1",
                pattern = "[1-9][0-9]{0,19}", requiredMode = Schema.RequiredMode.REQUIRED) String categoryId,
        @Schema(description = "商品名称：去除首尾空白后 1-60 个字符", example = "草莓蛋糕",
                requiredMode = Schema.RequiredMode.REQUIRED) String name,
        @Schema(description = "规格：去除首尾空白后 1-30 个字符", example = "6寸",
                requiredMode = Schema.RequiredMode.REQUIRED) String spec,
        @Schema(description = "单价：大于 0 且最多两位小数的金额字符串，上限 99999999.99", example = "128.00",
                requiredMode = Schema.RequiredMode.REQUIRED) String price,
        @Schema(description = "初始库存：0-2147483647 的整数，省略时默认 0", example = "10") Integer stock,
        @Schema(description = "图片地址：/ 开头的站内路径或 http(s) 链接，长度不超过 255；可省略",
                example = "/images/strawberry.jpg") String image,
        @Schema(description = "商品描述：最长 500 个字符；可省略", example = "当季草莓") String description) {
}
