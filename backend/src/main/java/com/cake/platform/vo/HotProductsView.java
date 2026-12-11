package com.cake.platform.vo;

import java.time.LocalDate;
import java.util.List;

/** Shared top-ten contract; merchantName is the current merchant name approved by REQ-Q08. */
public record HotProductsView(String merchantId, LocalDate startDate, LocalDate endDate, List<Item> items) {
    public HotProductsView { items = List.copyOf(items); }
    public record Item(int rank, String merchantId, String merchantName, String productId,
                       String productName, String productSpec, long quantity, String salesAmount) { }
}
