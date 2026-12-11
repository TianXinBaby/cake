<!-- 本文件由 scripts/measure-api.mjs 从 raw-results.json 生成，勿手工编辑原始计时 -->
# Phase 13 NFR-01 万单性能测试原始结果

- 生成时间：2026-12-11T20:47:03.470+08:00
- 目标后端：http://127.0.0.1:8082（JAR 独立实例，dev profile，JDK 18.0.2.1）
- 数据库：MySQL 8.0.19 @ 127.0.0.1:3319 / cake_order_system_phase13_perf（隔离实例，六表 6/2/8/32/10000/25000）
- 测量方式：单客户端串行；每场景先 2 轮 warmup，再 5 轮计时；原始值逐轮列出，不只看平均。
- 计时口径：客户端 wall clock：fetch 发起 -> 响应体全部读取完成（totalMs）；ttfbMs 为 fetch 返回响应头时刻。单客户端串行，无并发请求。
- 判定阈值：每场景每一轮客户端总耗时 ≤ 2000 ms 且响应断言全部通过，才记“达标”。

## 1. 固定查询条件

| 场景 | API | 角色 | 固定请求（GET，127.0.0.1:8082） |
| --- | --- | --- | --- |
| 07-page1-default | API-07 | merchant | `/api/merchant/orders?page=1&size=20` |
| 07-status3-filtered | API-07 | merchant | `/api/merchant/orders?page=1&size=20&status=3` |
| 07-create-range-status3 | API-07 | merchant | `/api/merchant/orders?page=1&size=50&status=3&startTime=2026-01-01T00%3A00%3A00%2B08%3A00&endTime=2026-12-11T00%3A00%3A00%2B08%3A00` |
| 07-page-deep | API-07 | merchant | `/api/merchant/orders?page=100&size=20` |
| 42-page1-default | API-42 | admin | `/api/admin/orders?page=1&size=20` |
| 42-merchant-filtered | API-42 | admin | `/api/admin/orders?page=1&size=20&merchantId=920000001` |
| 42-create-range-status3 | API-42 | admin | `/api/admin/orders?page=1&size=50&status=3&startTime=2026-01-01T00%3A00%3A00%2B08%3A00&endTime=2026-12-11T00%3A00%3A00%2B08%3A00` |
| 42-page-deep | API-42 | admin | `/api/admin/orders?page=100&size=20` |
| 23-page1-default | API-23 | customer | `/api/orders?page=1&size=20` |
| 23-status3-filtered | API-23 | customer | `/api/orders?page=1&size=20&status=3` |
| 23-page-deep | API-23 | customer | `/api/orders?page=100&size=20` |
| 09-sales-day-361 | API-09 | merchant | `/api/merchant/stats/sales?granularity=day&startDate=2025-12-15&endDate=2026-12-11` |
| 09-sales-month-12 | API-09 | merchant | `/api/merchant/stats/sales?granularity=month&startDate=2026-01-01&endDate=2027-01-01` |
| 44-sales-all-day-361 | API-44 | admin | `/api/admin/stats/sales?granularity=day&startDate=2025-12-15&endDate=2026-12-11` |
| 44-sales-all-month-12 | API-44 | admin | `/api/admin/stats/sales?granularity=month&startDate=2026-01-01&endDate=2027-01-01` |
| 44-sales-merchant-month-12 | API-44 | admin | `/api/admin/stats/sales?granularity=month&startDate=2026-01-01&endDate=2027-01-01&merchantId=920000001` |
| 32-hot-full-361 | API-32 | merchant | `/api/merchant/stats/hot-products?startDate=2025-12-15&endDate=2026-12-11` |
| 32-hot-recent | API-32 | merchant | `/api/merchant/stats/hot-products?startDate=2026-11-01&endDate=2027-01-01` |
| 45-hot-all-full-361 | API-45 | admin | `/api/admin/stats/hot-products?startDate=2025-12-15&endDate=2026-12-11` |
| 45-hot-merchant-full-361 | API-45 | admin | `/api/admin/stats/hot-products?startDate=2025-12-15&endDate=2026-12-11&merchantId=920000001` |
| 27-merchant-detail | API-27 | merchant | `/api/merchant/orders/950000001` |
| 43-admin-detail | API-43 | admin | `/api/admin/orders/950000001` |
| 24-customer-detail | API-24 | customer | `/api/orders/950000001` |
| 04-merchant-products | API-04 | merchant | `/api/merchant/products?page=1&size=20` |
| 02-public-products | API-02 | anonymous | `/api/products?merchantId=920000001&page=1&size=20` |
| 16-public-merchants | API-16 | anonymous | `/api/merchants?page=1&size=20` |

## 2. 每场景原始计时（客户端总耗时 ms）

| 场景 | API | R1 | R2 | R3 | R4 | R5 | 最小 | 中位 | 最大 | 每轮≤2000ms 且断言通过 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 07-page1-default | API-07 | 29.098 | 25.942 | 28.025 | 23.810 | 24.208 | 23.810 | 25.942 | 29.098 | PASS |
| 07-status3-filtered | API-07 | 26.541 | 26.377 | 25.421 | 24.114 | 22.454 | 22.454 | 25.421 | 26.541 | PASS |
| 07-create-range-status3 | API-07 | 28.174 | 28.305 | 26.550 | 26.600 | 26.819 | 26.550 | 26.819 | 28.305 | PASS |
| 07-page-deep | API-07 | 29.200 | 28.214 | 26.202 | 25.929 | 25.606 | 25.606 | 26.202 | 29.200 | PASS |
| 42-page1-default | API-42 | 80.236 | 80.631 | 80.665 | 78.954 | 78.424 | 78.424 | 80.236 | 80.665 | PASS |
| 42-merchant-filtered | API-42 | 25.449 | 26.037 | 23.019 | 24.741 | 25.025 | 23.019 | 25.025 | 26.037 | PASS |
| 42-create-range-status3 | API-42 | 50.195 | 48.230 | 46.088 | 47.608 | 43.550 | 43.550 | 47.608 | 50.195 | PASS |
| 42-page-deep | API-42 | 78.825 | 80.211 | 78.997 | 78.037 | 80.117 | 78.037 | 78.997 | 80.211 | PASS |
| 23-page1-default | API-23 | 40.741 | 43.498 | 43.192 | 44.575 | 42.254 | 40.741 | 43.192 | 44.575 | PASS |
| 23-status3-filtered | API-23 | 40.863 | 40.617 | 37.449 | 37.647 | 40.796 | 37.449 | 40.617 | 40.863 | PASS |
| 23-page-deep | API-23 | 46.225 | 47.832 | 44.646 | 51.618 | 46.029 | 44.646 | 46.225 | 51.618 | PASS |
| 09-sales-day-361 | API-09 | 29.316 | 28.807 | 27.860 | 28.422 | 12.148 | 12.148 | 28.422 | 29.316 | PASS |
| 09-sales-month-12 | API-09 | 40.175 | 29.083 | 26.303 | 27.441 | 26.031 | 26.031 | 27.441 | 40.175 | PASS |
| 44-sales-all-day-361 | API-44 | 32.901 | 29.874 | 28.541 | 29.504 | 29.892 | 28.541 | 29.874 | 32.901 | PASS |
| 44-sales-all-month-12 | API-44 | 29.714 | 28.947 | 28.238 | 28.788 | 28.406 | 28.238 | 28.788 | 29.714 | PASS |
| 44-sales-merchant-month-12 | API-44 | 28.527 | 27.698 | 28.120 | 26.474 | 28.132 | 26.474 | 28.120 | 28.527 | PASS |
| 32-hot-full-361 | API-32 | 91.254 | 99.829 | 94.571 | 95.818 | 101.533 | 91.254 | 95.818 | 101.533 | PASS |
| 32-hot-recent | API-32 | 42.108 | 39.520 | 37.941 | 147.507 | 41.144 | 37.941 | 41.144 | 147.507 | PASS |
| 45-hot-all-full-361 | API-45 | 117.152 | 117.943 | 114.922 | 104.684 | 124.008 | 104.684 | 117.152 | 124.008 | PASS |
| 45-hot-merchant-full-361 | API-45 | 96.529 | 83.314 | 87.135 | 104.527 | 100.285 | 83.314 | 96.529 | 104.527 | PASS |
| 27-merchant-detail | API-27 | 25.814 | 23.403 | 22.439 | 24.788 | 21.372 | 21.372 | 23.403 | 25.814 | PASS |
| 43-admin-detail | API-43 | 22.698 | 22.072 | 22.372 | 22.639 | 21.261 | 21.261 | 22.372 | 22.698 | PASS |
| 24-customer-detail | API-24 | 21.806 | 23.480 | 6.472 | 28.130 | 21.831 | 6.472 | 21.831 | 28.130 | PASS |
| 04-merchant-products | API-04 | 23.701 | 22.286 | 21.904 | 23.186 | 23.851 | 21.904 | 23.186 | 23.851 | PASS |
| 02-public-products | API-02 | 23.551 | 20.872 | 21.283 | 20.662 | 21.809 | 20.662 | 21.283 | 23.551 | PASS |
| 16-public-merchants | API-16 | 20.846 | 20.544 | 19.748 | 20.726 | 20.067 | 19.748 | 20.544 | 20.846 | PASS |

## 3. 每轮 TTFB（首字节/响应头，ms）与响应大小

| 场景 | R1 ttfb | R2 ttfb | R3 ttfb | R4 ttfb | R5 ttfb | 响应字节 | 响应校验 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 07-page1-default | 28.934 | 25.734 | 27.755 | 23.675 | 24.047 | 8908 | 全部通过 |
| 07-status3-filtered | 26.384 | 26.198 | 25.244 | 23.972 | 22.280 | 10379 | 全部通过 |
| 07-create-range-status3 | 27.734 | 27.874 | 26.343 | 26.349 | 26.592 | 25826 | 全部通过 |
| 07-page-deep | 29.006 | 28.084 | 26.074 | 25.772 | 25.456 | 10219 | 全部通过 |
| 42-page1-default | 80.031 | 80.452 | 80.530 | 78.811 | 78.281 | 8702 | 全部通过 |
| 42-merchant-filtered | 25.281 | 25.887 | 22.854 | 24.598 | 24.884 | 8748 | 全部通过 |
| 42-create-range-status3 | 49.898 | 48.005 | 45.870 | 47.410 | 43.343 | 25780 | 全部通过 |
| 42-page-deep | 78.672 | 80.046 | 78.844 | 77.894 | 79.965 | 10173 | 全部通过 |
| 23-page1-default | 40.562 | 43.341 | 43.052 | 44.435 | 42.108 | 8561 | 全部通过 |
| 23-status3-filtered | 40.722 | 40.397 | 37.311 | 37.489 | 40.630 | 9940 | 全部通过 |
| 23-page-deep | 46.076 | 47.685 | 44.460 | 51.457 | 45.894 | 9722 | 全部通过 |
| 09-sales-day-361 | 29.105 | 28.598 | 27.661 | 28.204 | 11.968 | 23222 | 全部通过 |
| 09-sales-month-12 | 39.984 | 28.953 | 26.141 | 27.280 | 25.921 | 966 | 全部通过 |
| 44-sales-all-day-361 | 32.692 | 29.702 | 28.347 | 29.314 | 29.681 | 23295 | 全部通过 |
| 44-sales-all-month-12 | 29.594 | 28.785 | 28.025 | 28.675 | 28.247 | 959 | 全部通过 |
| 44-sales-merchant-month-12 | 28.340 | 27.568 | 28.002 | 26.355 | 27.993 | 966 | 全部通过 |
| 32-hot-full-361 | 91.117 | 99.663 | 94.388 | 95.681 | 101.347 | 2084 | 全部通过 |
| 32-hot-recent | 41.948 | 39.379 | 37.802 | 147.375 | 41.017 | 2065 | 全部通过 |
| 45-hot-all-full-361 | 117.029 | 115.794 | 114.779 | 104.537 | 123.884 | 2077 | 全部通过 |
| 45-hot-merchant-full-361 | 96.406 | 83.002 | 86.953 | 104.377 | 100.101 | 2084 | 全部通过 |
| 27-merchant-detail | 25.678 | 23.280 | 22.314 | 24.584 | 21.253 | 927 | 全部通过 |
| 43-admin-detail | 22.539 | 21.928 | 22.226 | 22.487 | 21.138 | 927 | 全部通过 |
| 24-customer-detail | 21.696 | 23.344 | 6.343 | 27.737 | 21.712 | 906 | 全部通过 |
| 04-merchant-products | 23.476 | 22.129 | 21.736 | 23.028 | 23.703 | 5984 | 全部通过 |
| 02-public-products | 23.370 | 20.709 | 21.135 | 20.483 | 21.669 | 4544 | 全部通过 |
| 16-public-merchants | 20.654 | 20.421 | 19.628 | 20.601 | 19.934 | 425 | 全部通过 |

## 4. 原始观测值（用于复核断言）

| 场景 | 每轮观测（R1..Rn） | 断言失败轮次 |
| --- | --- | --- |
| 07-page1-default | {"total":6000,"records":20,"page":1,"size":20}<br>{"total":6000,"records":20,"page":1,"size":20}<br>{"total":6000,"records":20,"page":1,"size":20}<br>{"total":6000,"records":20,"page":1,"size":20}<br>{"total":6000,"records":20,"page":1,"size":20} | 无 |
| 07-status3-filtered | {"total":4000,"records":20,"page":1,"size":20}<br>{"total":4000,"records":20,"page":1,"size":20}<br>{"total":4000,"records":20,"page":1,"size":20}<br>{"total":4000,"records":20,"page":1,"size":20}<br>{"total":4000,"records":20,"page":1,"size":20} | 无 |
| 07-create-range-status3 | {"total":3816,"records":50,"page":1,"size":50}<br>{"total":3816,"records":50,"page":1,"size":50}<br>{"total":3816,"records":50,"page":1,"size":50}<br>{"total":3816,"records":50,"page":1,"size":50}<br>{"total":3816,"records":50,"page":1,"size":50} | 无 |
| 07-page-deep | {"total":6000,"records":20,"page":100,"size":20}<br>{"total":6000,"records":20,"page":100,"size":20}<br>{"total":6000,"records":20,"page":100,"size":20}<br>{"total":6000,"records":20,"page":100,"size":20}<br>{"total":6000,"records":20,"page":100,"size":20} | 无 |
| 42-page1-default | {"total":10000,"records":20,"page":1,"size":20}<br>{"total":10000,"records":20,"page":1,"size":20}<br>{"total":10000,"records":20,"page":1,"size":20}<br>{"total":10000,"records":20,"page":1,"size":20}<br>{"total":10000,"records":20,"page":1,"size":20} | 无 |
| 42-merchant-filtered | {"total":6000,"records":20,"page":1,"size":20}<br>{"total":6000,"records":20,"page":1,"size":20}<br>{"total":6000,"records":20,"page":1,"size":20}<br>{"total":6000,"records":20,"page":1,"size":20}<br>{"total":6000,"records":20,"page":1,"size":20} | 无 |
| 42-create-range-status3 | {"total":5724,"records":50,"page":1,"size":50}<br>{"total":5724,"records":50,"page":1,"size":50}<br>{"total":5724,"records":50,"page":1,"size":50}<br>{"total":5724,"records":50,"page":1,"size":50}<br>{"total":5724,"records":50,"page":1,"size":50} | 无 |
| 42-page-deep | {"total":10000,"records":20,"page":100,"size":20}<br>{"total":10000,"records":20,"page":100,"size":20}<br>{"total":10000,"records":20,"page":100,"size":20}<br>{"total":10000,"records":20,"page":100,"size":20}<br>{"total":10000,"records":20,"page":100,"size":20} | 无 |
| 23-page1-default | {"total":5000,"records":20,"page":1,"size":20}<br>{"total":5000,"records":20,"page":1,"size":20}<br>{"total":5000,"records":20,"page":1,"size":20}<br>{"total":5000,"records":20,"page":1,"size":20}<br>{"total":5000,"records":20,"page":1,"size":20} | 无 |
| 23-status3-filtered | {"total":3500,"records":20,"page":1,"size":20}<br>{"total":3500,"records":20,"page":1,"size":20}<br>{"total":3500,"records":20,"page":1,"size":20}<br>{"total":3500,"records":20,"page":1,"size":20}<br>{"total":3500,"records":20,"page":1,"size":20} | 无 |
| 23-page-deep | {"total":5000,"records":20,"page":100,"size":20}<br>{"total":5000,"records":20,"page":100,"size":20}<br>{"total":5000,"records":20,"page":100,"size":20}<br>{"total":5000,"records":20,"page":100,"size":20}<br>{"total":5000,"records":20,"page":100,"size":20} | 无 |
| 09-sales-day-361 | {"merchantId":"920000001","granularity":"day","series":361,"orderCount":4000,"salesAmount":"1477147.05"}<br>{"merchantId":"920000001","granularity":"day","series":361,"orderCount":4000,"salesAmount":"1477147.05"}<br>{"merchantId":"920000001","granularity":"day","series":361,"orderCount":4000,"salesAmount":"1477147.05"}<br>{"merchantId":"920000001","granularity":"day","series":361,"orderCount":4000,"salesAmount":"1477147.05"}<br>{"merchantId":"920000001","granularity":"day","series":361,"orderCount":4000,"salesAmount":"1477147.05"} | 无 |
| 09-sales-month-12 | {"merchantId":"920000001","granularity":"month","series":12,"orderCount":3825,"salesAmount":"1411160.40"}<br>{"merchantId":"920000001","granularity":"month","series":12,"orderCount":3825,"salesAmount":"1411160.40"}<br>{"merchantId":"920000001","granularity":"month","series":12,"orderCount":3825,"salesAmount":"1411160.40"}<br>{"merchantId":"920000001","granularity":"month","series":12,"orderCount":3825,"salesAmount":"1411160.40"}<br>{"merchantId":"920000001","granularity":"month","series":12,"orderCount":3825,"salesAmount":"1411160.40"} | 无 |
| 44-sales-all-day-361 | {"merchantId":null,"granularity":"day","series":361,"orderCount":6000,"salesAmount":"2034237.15"}<br>{"merchantId":null,"granularity":"day","series":361,"orderCount":6000,"salesAmount":"2034237.15"}<br>{"merchantId":null,"granularity":"day","series":361,"orderCount":6000,"salesAmount":"2034237.15"}<br>{"merchantId":null,"granularity":"day","series":361,"orderCount":6000,"salesAmount":"2034237.15"}<br>{"merchantId":null,"granularity":"day","series":361,"orderCount":6000,"salesAmount":"2034237.15"} | 无 |
| 44-sales-all-month-12 | {"merchantId":null,"granularity":"month","series":12,"orderCount":5736,"salesAmount":"1942826.10"}<br>{"merchantId":null,"granularity":"month","series":12,"orderCount":5736,"salesAmount":"1942826.10"}<br>{"merchantId":null,"granularity":"month","series":12,"orderCount":5736,"salesAmount":"1942826.10"}<br>{"merchantId":null,"granularity":"month","series":12,"orderCount":5736,"salesAmount":"1942826.10"}<br>{"merchantId":null,"granularity":"month","series":12,"orderCount":5736,"salesAmount":"1942826.10"} | 无 |
| 44-sales-merchant-month-12 | {"merchantId":"920000001","granularity":"month","series":12,"orderCount":3825,"salesAmount":"1411160.40"}<br>{"merchantId":"920000001","granularity":"month","series":12,"orderCount":3825,"salesAmount":"1411160.40"}<br>{"merchantId":"920000001","granularity":"month","series":12,"orderCount":3825,"salesAmount":"1411160.40"}<br>{"merchantId":"920000001","granularity":"month","series":12,"orderCount":3825,"salesAmount":"1411160.40"}<br>{"merchantId":"920000001","granularity":"month","series":12,"orderCount":3825,"salesAmount":"1411160.40"} | 无 |
| 32-hot-full-361 | {"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}}<br>{"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}}<br>{"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}}<br>{"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}}<br>{"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}} | 无 |
| 32-hot-recent | {"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000016","productName":"P13B1-商品116","productSpec":"标准份","quantity":248,"salesAmount":"18786.00"}}<br>{"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000016","productName":"P13B1-商品116","productSpec":"标准份","quantity":248,"salesAmount":"18786.00"}}<br>{"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000016","productName":"P13B1-商品116","productSpec":"标准份","quantity":248,"salesAmount":"18786.00"}}<br>{"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000016","productName":"P13B1-商品116","productSpec":"标准份","quantity":248,"salesAmount":"18786.00"}}<br>{"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000016","productName":"P13B1-商品116","productSpec":"标准份","quantity":248,"salesAmount":"18786.00"}} | 无 |
| 45-hot-all-full-361 | {"merchantId":null,"items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}}<br>{"merchantId":null,"items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}}<br>{"merchantId":null,"items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}}<br>{"merchantId":null,"items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}}<br>{"merchantId":null,"items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}} | 无 |
| 45-hot-merchant-full-361 | {"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}}<br>{"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}}<br>{"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}}<br>{"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}}<br>{"merchantId":"920000001","items":10,"top1":{"rank":1,"merchantId":"920000001","merchantName":"P13B1-甜心蛋糕店A","productId":"940000013","productName":"P13B1-商品113","productSpec":"6寸","quantity":2003,"salesAmount":"94942.20"}} | 无 |
| 27-merchant-detail | {"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"}<br>{"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"}<br>{"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"}<br>{"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"}<br>{"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"} | 无 |
| 43-admin-detail | {"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"}<br>{"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"}<br>{"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"}<br>{"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"}<br>{"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"} | 无 |
| 24-customer-detail | {"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"}<br>{"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"}<br>{"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"}<br>{"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"}<br>{"orderNo":"P13B1000000","status":3,"items":1,"totalAmount":"28.50"} | 无 |
| 04-merchant-products | {"total":16,"records":16}<br>{"total":16,"records":16}<br>{"total":16,"records":16}<br>{"total":16,"records":16}<br>{"total":16,"records":16} | 无 |
| 02-public-products | {"total":16,"records":16}<br>{"total":16,"records":16}<br>{"total":16,"records":16}<br>{"total":16,"records":16}<br>{"total":16,"records":16} | 无 |
| 16-public-merchants | {"total":2,"records":2}<br>{"total":2,"records":2}<br>{"total":2,"records":2}<br>{"total":2,"records":2}<br>{"total":2,"records":2} | 无 |

## 5. Warmup 轮（不计入判定）

| 场景 | Warmup 原始总耗时 ms（按轮） | Warmup TTFB ms |
| --- | --- | --- |
| 07-page1-default | 28.645 | 26.664 | 28.281 | 26.486 |
| 07-status3-filtered | 26.616 | 28.130 | 26.328 | 27.943 |
| 07-create-range-status3 | 30.904 | 30.567 | 30.108 | 30.281 |
| 07-page-deep | 28.227 | 29.194 | 27.970 | 28.998 |
| 42-page1-default | 79.562 | 79.448 | 79.384 | 79.278 |
| 42-merchant-filtered | 28.253 | 24.369 | 28.048 | 24.218 |
| 42-create-range-status3 | 49.315 | 49.064 | 48.963 | 48.835 |
| 42-page-deep | 80.924 | 79.111 | 80.738 | 78.945 |
| 23-page1-default | 168.232 | 51.146 | 168.018 | 51.016 |
| 23-status3-filtered | 40.987 | 43.526 | 40.813 | 43.253 |
| 23-page-deep | 47.142 | 50.397 | 47.007 | 50.244 |
| 09-sales-day-361 | 30.270 | 30.181 | 30.096 | 29.989 |
| 09-sales-month-12 | 30.168 | 29.380 | 29.990 | 29.218 |
| 44-sales-all-day-361 | 32.079 | 31.062 | 31.913 | 30.899 |
| 44-sales-all-month-12 | 30.810 | 30.430 | 30.629 | 30.289 |
| 44-sales-merchant-month-12 | 29.752 | 27.633 | 29.509 | 27.511 |
| 32-hot-full-361 | 90.641 | 83.297 | 90.484 | 83.149 |
| 32-hot-recent | 40.016 | 41.272 | 39.877 | 41.152 |
| 45-hot-all-full-361 | 122.289 | 118.077 | 122.030 | 117.728 |
| 45-hot-merchant-full-361 | 122.624 | 102.173 | 122.455 | 101.968 |
| 27-merchant-detail | 25.129 | 23.759 | 24.989 | 23.634 |
| 43-admin-detail | 24.625 | 26.850 | 24.425 | 26.658 |
| 24-customer-detail | 25.264 | 25.306 | 25.095 | 25.165 |
| 04-merchant-products | 30.852 | 25.130 | 30.648 | 24.979 |
| 02-public-products | 26.018 | 22.084 | 25.873 | 21.912 |
| 16-public-merchants | 21.428 | 21.547 | 21.285 | 21.407 |

## 6. 结论数据

- 场景数：26；测量请求数：26 × 5 = 130（另有 warmup 52 次）
- 全部场景每轮 ≤2000ms 且断言通过：**是**
- 观测到的最大客户端总耗时：147.507 ms（32-hot-recent）
- 未达标场景：无

## 7. 耗时排序（按最大轮次）

| 排名 | 场景 | API | 最小 | 中位 | 最大 | 每轮≤2000ms |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 32-hot-recent | API-32 | 37.941 | 41.144 | 147.507 | PASS |
| 2 | 45-hot-all-full-361 | API-45 | 104.684 | 117.152 | 124.008 | PASS |
| 3 | 45-hot-merchant-full-361 | API-45 | 83.314 | 96.529 | 104.527 | PASS |
| 4 | 32-hot-full-361 | API-32 | 91.254 | 95.818 | 101.533 | PASS |
| 5 | 42-page1-default | API-42 | 78.424 | 80.236 | 80.665 | PASS |
| 6 | 42-page-deep | API-42 | 78.037 | 78.997 | 80.211 | PASS |
| 7 | 23-page-deep | API-23 | 44.646 | 46.225 | 51.618 | PASS |
| 8 | 42-create-range-status3 | API-42 | 43.550 | 47.608 | 50.195 | PASS |
| 9 | 23-page1-default | API-23 | 40.741 | 43.192 | 44.575 | PASS |
| 10 | 23-status3-filtered | API-23 | 37.449 | 40.617 | 40.863 | PASS |
| 11 | 09-sales-month-12 | API-09 | 26.031 | 27.441 | 40.175 | PASS |
| 12 | 44-sales-all-day-361 | API-44 | 28.541 | 29.874 | 32.901 | PASS |
| 13 | 44-sales-all-month-12 | API-44 | 28.238 | 28.788 | 29.714 | PASS |
| 14 | 09-sales-day-361 | API-09 | 12.148 | 28.422 | 29.316 | PASS |
| 15 | 07-page-deep | API-07 | 25.606 | 26.202 | 29.200 | PASS |
| 16 | 07-page1-default | API-07 | 23.810 | 25.942 | 29.098 | PASS |
| 17 | 44-sales-merchant-month-12 | API-44 | 26.474 | 28.120 | 28.527 | PASS |
| 18 | 07-create-range-status3 | API-07 | 26.550 | 26.819 | 28.305 | PASS |
| 19 | 24-customer-detail | API-24 | 6.472 | 21.831 | 28.130 | PASS |
| 20 | 07-status3-filtered | API-07 | 22.454 | 25.421 | 26.541 | PASS |
| 21 | 42-merchant-filtered | API-42 | 23.019 | 25.025 | 26.037 | PASS |
| 22 | 27-merchant-detail | API-27 | 21.372 | 23.403 | 25.814 | PASS |
| 23 | 04-merchant-products | API-04 | 21.904 | 23.186 | 23.851 | PASS |
| 24 | 02-public-products | API-02 | 20.662 | 21.283 | 23.551 | PASS |
| 25 | 43-admin-detail | API-43 | 21.261 | 22.372 | 22.698 | PASS |
| 26 | 16-public-merchants | API-16 | 19.748 | 20.544 | 20.846 | PASS |

