# Changelog

## 0.3.0 — 2026-11-28

- 新增 plan-detail：逐计划打开详情抽屉，读 adId、标题、商品ID、分类、拼单价、预算、ROI、状态。
- 详情三个页签：创意、推广诊断、操作记录，原文入 JSON。
- report 增加逐商品行 reportProducts：商品ID/标题/拼单价/出价方式/目标ROI + 34 指标。
- 实测店铺B：计划 12/12；报表 10/10；详情 1 条三页签通过。

## 0.2.0 — 2026-11-28

- plan-list 逐计划结构化：商品ID、标题、状态、预算、净目标投产比、33 个指标列。
- 虚拟滚动逐屏收集，`planCount` 与页面「合计数据（N 条）」交叉校验。
- 实测店铺B 12/12，countMatch=true。

## 0.1.0 — 2026-11-28

- 首个只读版：account-overview / plan-list / report / diagnose。
- 支持多店铺串行，输出 JSON + report.json。
