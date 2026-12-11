# Phase 13 补充证据目录

范围：Phase 13 补充分项“顾客端我的订单实时更新”（2026-12-11）。所有真实联调证据均来自真实后端 JAR（dev profile，127.0.0.1:8080）+ 真实 MySQL 8.0.19 专用测试库 + 真实 Vite/Chrome/Edge，明确无 Mock adapter。

| 文件/目录 | 内容 |
| --- | --- |
| baseline-tests.json | 修改前基线：34 文件、624 项通过 |
| final-tests.json / final-tests.log / final-tests-summary.json | 最终前端测试：36 文件、662 项通过 |
| build.log | 生产构建成功（2358 模块，7.3s，既有大 chunk 提示保留） |
| scenario-mapping.json | 需求测试要求 1～18 与前端/HTTP/浏览器证据映射 |
| file-protection.json | 186 个受保护文件哈希与本轮变更清单 |
| static-checks.json | 分支/HEAD、Phase 10 报告哈希、链接检查、秘密扫描、最终状态汇总 |
| integration/ | 真实 HTTP 69 项断言、DB before/after/final 审计、清理 SQL、运行清理记录、readiness |
| browser/chrome-checks.json、edge-checks.json | 双浏览器真实联调各 120 项 PASS 证据（含 timings/network/screenshots） |
| browser/*.png | 双浏览器各 35 张截图（1366×768 全流程 + 390×844 顾客端） |
| browser-run.log | 双浏览器真实联调运行日志 |

边界：完整 Phase 13 总验收（TC-01～46 全量、1 万订单性能、生产部署）未执行；3 秒轮询非强实时；页面隐藏为浏览器内 DOM 模拟；Phase 10/11/12 历史 PARTIAL 结论保持原文。详见 ../PHASE_13_REPORT.md。
