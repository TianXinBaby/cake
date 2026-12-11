<!-- 本文件由 scripts/measure-api.mjs 从 raw-results.json 生成，勿手工编辑原始计时 -->
# Phase 13.1 NFR-01 万单性能测试原始结果

- 生成时间：2026-12-11T22:44:25.812+08:00
- 目标后端：http://127.0.0.1:8082（JAR 独立实例，dev profile，JDK 18.0.2.1）
- 数据库：MySQL 8.0.19 @ 127.0.0.1:3319 / cake_order_system_phase13_1_perf（隔离实例，六表 6/2/8/32/10000/25000）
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
| 07-page1-default | API-07 | 26.455 | 26.464 | 28.333 | 9.828 | 24.995 | 9.828 | 26.455 | 28.333 | PASS |
| 07-status3-filtered | API-07 | 26.218 | 27.383 | 24.415 | 25.263 | 22.763 | 22.763 | 25.263 | 27.383 | PASS |
| 07-create-range-status3 | API-07 | 33.449 | 31.418 | 29.054 | 29.621 | 28.029 | 28.029 | 29.621 | 33.449 | PASS |
| 07-page-deep | API-07 | 28.671 | 29.658 | 60.318 | 27.778 | 25.750 | 25.750 | 28.671 | 60.318 | PASS |
| 42-page1-default | API-42 | 66.167 | 64.427 | 64.170 | 66.035 | 63.536 | 63.536 | 64.427 | 66.167 | PASS |
| 42-merchant-filtered | API-42 | 25.665 | 25.307 | 25.597 | 26.800 | 24.927 | 24.927 | 25.597 | 26.800 | PASS |
| 42-create-range-status3 | API-42 | 33.812 | 59.024 | 50.058 | 45.942 | 49.891 | 33.812 | 49.891 | 59.024 | PASS |
| 42-page-deep | API-42 | 65.666 | 81.419 | 79.913 | 65.401 | 79.395 | 65.401 | 79.395 | 81.419 | PASS |
| 23-page1-default | API-23 | 48.723 | 44.126 | 45.651 | 43.173 | 45.248 | 43.173 | 45.248 | 48.723 | PASS |
| 23-status3-filtered | API-23 | 39.698 | 44.102 | 26.139 | 38.005 | 38.864 | 26.139 | 38.864 | 44.102 | PASS |
| 23-page-deep | API-23 | 49.107 | 46.405 | 47.237 | 47.390 | 46.605 | 46.405 | 47.237 | 49.107 | PASS |
| 09-sales-day-361 | API-09 | 30.360 | 30.817 | 29.859 | 14.969 | 28.953 | 14.969 | 29.859 | 30.817 | PASS |
| 09-sales-month-12 | API-09 | 28.989 | 27.897 | 29.987 | 27.694 | 26.767 | 26.767 | 27.897 | 29.987 | PASS |
| 44-sales-all-day-361 | API-44 | 34.427 | 31.762 | 31.698 | 30.647 | 29.342 | 29.342 | 31.698 | 34.427 | PASS |
| 44-sales-all-month-12 | API-44 | 31.414 | 28.749 | 29.769 | 30.490 | 30.384 | 28.749 | 30.384 | 31.414 | PASS |
| 44-sales-merchant-month-12 | API-44 | 28.208 | 29.431 | 32.934 | 27.472 | 27.497 | 27.472 | 28.208 | 32.934 | PASS |
| 32-hot-full-361 | API-32 | 102.137 | 145.388 | 111.814 | 96.213 | 123.424 | 96.213 | 111.814 | 145.388 | PASS |
| 32-hot-recent | API-32 | 42.532 | 49.598 | 40.894 | 41.134 | 41.607 | 40.894 | 41.607 | 49.598 | PASS |
| 45-hot-all-full-361 | API-45 | 162.869 | 130.086 | 115.245 | 138.702 | 153.191 | 115.245 | 138.702 | 162.869 | PASS |
| 45-hot-merchant-full-361 | API-45 | 120.314 | 84.772 | 106.321 | 112.162 | 92.856 | 84.772 | 106.321 | 120.314 | PASS |
| 27-merchant-detail | API-27 | 25.640 | 22.624 | 23.508 | 21.741 | 23.266 | 21.741 | 23.266 | 25.640 | PASS |
| 43-admin-detail | API-43 | 22.991 | 25.588 | 22.155 | 22.626 | 21.433 | 21.433 | 22.626 | 25.588 | PASS |
| 24-customer-detail | API-24 | 24.049 | 26.099 | 23.253 | 24.057 | 21.758 | 21.758 | 24.049 | 26.099 | PASS |
| 04-merchant-products | API-04 | 24.862 | 23.127 | 23.348 | 23.352 | 23.545 | 23.127 | 23.352 | 24.862 | PASS |
| 02-public-products | API-02 | 22.753 | 22.652 | 20.338 | 21.858 | 20.033 | 20.033 | 21.858 | 22.753 | PASS |
| 16-public-merchants | API-16 | 21.266 | 20.737 | 20.392 | 4.468 | 20.653 | 4.468 | 20.653 | 21.266 | PASS |

## 3. 每轮 TTFB（首字节/响应头，ms）与响应大小

| 场景 | R1 ttfb | R2 ttfb | R3 ttfb | R4 ttfb | R5 ttfb | 响应字节 | 响应校验 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 07-page1-default | 26.292 | 26.307 | 28.106 | 9.617 | 24.766 | 8908 | 全部通过 |
| 07-status3-filtered | 26.039 | 27.187 | 24.252 | 25.023 | 22.588 | 10379 | 全部通过 |
| 07-create-range-status3 | 33.025 | 31.104 | 28.615 | 29.318 | 27.723 | 25826 | 全部通过 |
| 07-page-deep | 28.481 | 29.405 | 60.156 | 27.481 | 25.506 | 10219 | 全部通过 |
| 42-page1-default | 65.753 | 64.234 | 63.933 | 65.876 | 63.396 | 8702 | 全部通过 |
| 42-merchant-filtered | 25.468 | 25.089 | 25.338 | 26.622 | 24.760 | 8748 | 全部通过 |
| 42-create-range-status3 | 33.558 | 58.772 | 49.520 | 45.557 | 49.588 | 25780 | 全部通过 |
| 42-page-deep | 65.493 | 81.212 | 79.708 | 65.151 | 79.212 | 10173 | 全部通过 |
| 23-page1-default | 48.518 | 43.877 | 45.447 | 43.029 | 44.974 | 8561 | 全部通过 |
| 23-status3-filtered | 39.554 | 43.850 | 25.942 | 37.843 | 38.654 | 9940 | 全部通过 |
| 23-page-deep | 48.943 | 46.258 | 47.049 | 47.166 | 46.434 | 9722 | 全部通过 |
| 09-sales-day-361 | 30.099 | 30.477 | 29.624 | 14.569 | 28.716 | 23222 | 全部通过 |
| 09-sales-month-12 | 28.838 | 27.619 | 29.845 | 27.545 | 26.626 | 966 | 全部通过 |
| 44-sales-all-day-361 | 34.153 | 31.581 | 31.324 | 30.429 | 29.130 | 23295 | 全部通过 |
| 44-sales-all-month-12 | 31.271 | 28.611 | 29.577 | 30.351 | 30.257 | 959 | 全部通过 |
| 44-sales-merchant-month-12 | 28.082 | 29.302 | 32.764 | 27.316 | 27.373 | 966 | 全部通过 |
| 32-hot-full-361 | 101.935 | 145.128 | 111.655 | 95.842 | 123.240 | 2084 | 全部通过 |
| 32-hot-recent | 42.368 | 49.478 | 40.708 | 40.948 | 41.438 | 2065 | 全部通过 |
| 45-hot-all-full-361 | 162.683 | 128.349 | 115.032 | 138.439 | 153.048 | 2077 | 全部通过 |
| 45-hot-merchant-full-361 | 120.113 | 84.541 | 106.169 | 112.005 | 92.707 | 2084 | 全部通过 |
| 27-merchant-detail | 25.448 | 22.494 | 23.379 | 21.586 | 23.086 | 927 | 全部通过 |
| 43-admin-detail | 22.864 | 25.414 | 21.989 | 22.434 | 21.210 | 927 | 全部通过 |
| 24-customer-detail | 23.868 | 25.891 | 23.084 | 23.850 | 21.631 | 906 | 全部通过 |
| 04-merchant-products | 24.686 | 22.984 | 23.196 | 23.159 | 23.296 | 5984 | 全部通过 |
| 02-public-products | 22.543 | 22.429 | 20.198 | 21.616 | 19.893 | 4544 | 全部通过 |
| 16-public-merchants | 21.093 | 20.512 | 20.241 | 4.339 | 20.494 | 425 | 全部通过 |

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
| 07-page1-default | 62.558 | 28.687 | 59.716 | 28.508 |
| 07-status3-filtered | 35.821 | 27.939 | 35.481 | 27.741 |
| 07-create-range-status3 | 45.184 | 32.187 | 43.873 | 31.562 |
| 07-page-deep | 37.099 | 30.273 | 36.870 | 30.086 |
| 42-page1-default | 80.998 | 81.621 | 80.815 | 81.452 |
| 42-merchant-filtered | 33.151 | 29.305 | 32.904 | 29.013 |
| 42-create-range-status3 | 64.059 | 55.755 | 62.905 | 55.440 |
| 42-page-deep | 82.126 | 66.130 | 81.882 | 65.973 |
| 23-page1-default | 53.490 | 49.724 | 53.263 | 49.565 |
| 23-status3-filtered | 46.449 | 43.014 | 46.291 | 42.797 |
| 23-page-deep | 52.971 | 53.848 | 52.843 | 53.626 |
| 09-sales-day-361 | 43.971 | 32.907 | 43.505 | 32.644 |
| 09-sales-month-12 | 31.819 | 29.079 | 31.663 | 28.757 |
| 44-sales-all-day-361 | 37.349 | 33.508 | 36.916 | 33.244 |
| 44-sales-all-month-12 | 34.069 | 31.926 | 33.942 | 31.551 |
| 44-sales-merchant-month-12 | 33.016 | 28.744 | 32.862 | 28.481 |
| 32-hot-full-361 | 102.048 | 96.558 | 101.863 | 96.347 |
| 32-hot-recent | 47.258 | 42.467 | 47.127 | 42.317 |
| 45-hot-all-full-361 | 127.436 | 131.249 | 127.277 | 131.082 |
| 45-hot-merchant-full-361 | 99.839 | 102.167 | 99.665 | 101.982 |
| 27-merchant-detail | 33.082 | 25.386 | 32.945 | 25.255 |
| 43-admin-detail | 26.368 | 24.272 | 26.242 | 24.134 |
| 24-customer-detail | 29.217 | 24.422 | 29.051 | 24.253 |
| 04-merchant-products | 33.358 | 25.330 | 33.098 | 25.148 |
| 02-public-products | 27.381 | 22.972 | 27.249 | 22.795 |
| 16-public-merchants | 22.572 | 22.456 | 22.385 | 22.298 |

## 6. 结论数据

- 场景数：26；测量请求数：26 × 5 = 130（另有 warmup 52 次）
- 全部场景每轮 ≤2000ms 且断言通过：**是**
- 观测到的最大客户端总耗时：162.869 ms（45-hot-all-full-361）
- 未达标场景：无

## 7. 耗时排序（按最大轮次）

| 排名 | 场景 | API | 最小 | 中位 | 最大 | 每轮≤2000ms |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 45-hot-all-full-361 | API-45 | 115.245 | 138.702 | 162.869 | PASS |
| 2 | 32-hot-full-361 | API-32 | 96.213 | 111.814 | 145.388 | PASS |
| 3 | 45-hot-merchant-full-361 | API-45 | 84.772 | 106.321 | 120.314 | PASS |
| 4 | 42-page-deep | API-42 | 65.401 | 79.395 | 81.419 | PASS |
| 5 | 42-page1-default | API-42 | 63.536 | 64.427 | 66.167 | PASS |
| 6 | 07-page-deep | API-07 | 25.750 | 28.671 | 60.318 | PASS |
| 7 | 42-create-range-status3 | API-42 | 33.812 | 49.891 | 59.024 | PASS |
| 8 | 32-hot-recent | API-32 | 40.894 | 41.607 | 49.598 | PASS |
| 9 | 23-page-deep | API-23 | 46.405 | 47.237 | 49.107 | PASS |
| 10 | 23-page1-default | API-23 | 43.173 | 45.248 | 48.723 | PASS |
| 11 | 23-status3-filtered | API-23 | 26.139 | 38.864 | 44.102 | PASS |
| 12 | 44-sales-all-day-361 | API-44 | 29.342 | 31.698 | 34.427 | PASS |
| 13 | 07-create-range-status3 | API-07 | 28.029 | 29.621 | 33.449 | PASS |
| 14 | 44-sales-merchant-month-12 | API-44 | 27.472 | 28.208 | 32.934 | PASS |
| 15 | 44-sales-all-month-12 | API-44 | 28.749 | 30.384 | 31.414 | PASS |
| 16 | 09-sales-day-361 | API-09 | 14.969 | 29.859 | 30.817 | PASS |
| 17 | 09-sales-month-12 | API-09 | 26.767 | 27.897 | 29.987 | PASS |
| 18 | 07-page1-default | API-07 | 9.828 | 26.455 | 28.333 | PASS |
| 19 | 07-status3-filtered | API-07 | 22.763 | 25.263 | 27.383 | PASS |
| 20 | 42-merchant-filtered | API-42 | 24.927 | 25.597 | 26.800 | PASS |
| 21 | 24-customer-detail | API-24 | 21.758 | 24.049 | 26.099 | PASS |
| 22 | 27-merchant-detail | API-27 | 21.741 | 23.266 | 25.640 | PASS |
| 23 | 43-admin-detail | API-43 | 21.433 | 22.626 | 25.588 | PASS |
| 24 | 04-merchant-products | API-04 | 23.127 | 23.352 | 24.862 | PASS |
| 25 | 02-public-products | API-02 | 20.033 | 21.858 | 22.753 | PASS |
| 26 | 16-public-merchants | API-16 | 4.468 | 20.653 | 21.266 | PASS |

