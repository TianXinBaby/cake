package com.cake.platform.vo;

import java.time.LocalDate;
import java.util.List;

/** Shared Sales contract; an unfiltered platform response has merchantId=null. */
public record SalesView(String merchantId, String granularity, LocalDate startDate, LocalDate endDate,
                        Totals totals, List<Period> series) {
    public SalesView { series = List.copyOf(series); }
    public record Totals(String salesAmount, long orderCount) { }
    public record Period(String period, String salesAmount, long orderCount) { }
}
