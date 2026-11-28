---
name: pdd-ads
description: 拼多多多店铺「推广投放」只读版。打开 yingxiao.pinduoduo.com，读取账户概况、推广计划列表、商品推广报表，输出余额/花费/ROI/成交/异常诊断；默认只读，不改预算、不改出价、不新建计划。Use when 用户要看拼多多推广数据、推广计划、花费/ROI，或诊断低出价、暂停、预算不足。Negative：不自动改预算/出价、不暂停/恢复、不新建计划、不代登录。
---

# pdd-ads — 拼多多推广投放（只读）

## 前置

- Windows + ego-browser + Node.js
- 店铺 profile 已登录
- 配置 `shops`（shop + profile）

## 模式

- `account-overview`：账户余额、今日花费、推广中/暂停/驳回
- `plan-list`：逐计划结构化，返回 `plans[]`（商品ID/标题/状态/预算/ROI + 33 个指标）和 `countMatch`
- `report`：商品推广报表，返回 `reportProducts[]` 逐商品行，需 `from`/`to`
- `plan-detail`：逐计划详情，返回 `details[]`（基本信息 + 创意/推广诊断/操作记录）
- `plan-create`：新建推广
- `plan-pause` / `plan-resume`：暂停/恢复，按商品 ID 搜索定位，需 confirmWrite
- `plan-budget`：改日预算
- `plan-roi`：改净目标投产比
- `plan-delete`：删除推广，confirmDelete:true 才执行 dryRun，返回商品信息 + `roiEditor` 全量快照；超范围返回 `needs_user_decision`（含限制/原文/可选档），真实创建需 `confirmCreate:true`，创建后回读 adId/状态/预算/ROI
- `diagnose`：概况 + 异常提示（低出价/暂停/预算/余额）

## 批量删除

```bash
node run-batch-delete.mjs batch.json
```

`items:[{goodsId,adId}]` 先预览再逐条删除，失败即停。

## 并发

```bash
node run-concurrent.mjs config.json
```

按 `concurrency` 并发跑多个店铺，每店独立 space/结果。

## 批量创建

```bash
node run-batch.mjs batch.json
```

`goodsIds` 先全量预检，全部通过后逐条创建；预检失败不写，创建失败即停，默认每条间隔 15 秒。

## 用法

```bash
node run.mjs ads-config.json
```

```json
{
  "mode": "account-overview",
  "root": "D:/ads-output",
  "shops": [{ "shop": "<店铺>", "profile": "<profile>" }]
}
```

report 额外给 `from`/`to`（YYYY-MM-DD）。plan-detail 可给 `goodsIds` 限定， 不给则全部计划。

## 账本

写操作必须配置 `ledgerRoot`，落 `商品/<店铺>/<商品ID>/` 的档案、操作记录和历史。

## 输出

`<root>/_runs/<runId>/<店铺>.json` + `report.json`；CLI 同时输出完整 `RESULT_JSON=`，不截断。plan-list 的 `plans[]` 含逐计划全字段。

## 安全边界

- 只读，不点击提交/保存/暂停/改价。
- 页面登录失效返回 `failed`，让用户登录后重跑。

## 多店铺约定

- 一个 `profile` 只对应一个店铺，`profile` 是唯一身份。
- `shop` 只用于展示和账本/产物目录，不用于定位登录态。
- 配置必须显式给 `{ shop, profile }`，不按店铺名猜 profile。
- 登录、space、操作都按 profile 隔离。
- profile 缺失/失效 → `shop_not_logged_in` / `login_required`，不自动映射。
- 账本/产物路径按 shop 分：`<root>/<shop>/...`。
