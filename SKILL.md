---
name: pdd-ads
description: 拼多多多店铺「推广投放」操作版。打开 yingxiao.pinduoduo.com，读取账户概况、推广计划列表、商品推广报表；支持新建/暂停/恢复/改预算/改 ROI/删除推广。默认预览，真实写操作必须显式确认，写前读当前值，写后回读验证。Use when 用户要看拼多多推广数据、推广计划、花费/ROI，或要开推广、暂停/恢复、改预算/ROI、删除推广。Negative：不自动写、不静默截断 ROI、不开启全店优选起量、不代登录。
---

# pdd-ads — 拼多多推广投放（操作版）

## 前置

- Windows + ego-browser + Node.js
- 店铺 profile 已登录
- 配置 `shops`（可只写店铺名；也可显式 `{ shop, profile }`）

## 首次使用（30 秒）

1. 自检：`node run.mjs --check`；也可以 `node run.mjs --check config.json`。
   自检输出说明：未提供店铺/未找到 stores 映射时输出 `degraded:true` 并给 warning，退出码仍为 0；给了 `goodsIds` 但未配置 `ledgerRoot` 时报 `ledger_root_required`，退出码 3。写操作 `ledgerRoot` 必填，只读可缺省。
2. 店铺：`shops` 可以只写店名。按 `storesConfig` → `PDD_STORES_CONFIG` → `~/.config/pdd/stores.json` → `<recordRoot|root>/_stores.json` 精确解析 profile；解析不到会列出可用 `shop → profile` 并 exit 3。
3. 最小只读：复制 `examples/quickstart.json`，填店铺名/目录。
4. 先只读跑一遍，确认清单后再加 `confirm*` 做写操作。

## 模式

- `account-overview`：账户余额、今日花费、推广中/暂停/驳回
- `plan-list`：逐计划结构化，返回 `plans[]`（商品ID/标题/状态/预算/ROI + 33 个指标）和 `countMatch`
- `report`：商品推广报表，返回 `reportProducts[]` 逐商品行，需 `from`/`to`
- `plan-detail`：逐计划详情，返回 `details[]`（基本信息 + 创意/推广诊断/操作记录）
- `plan-pause` / `plan-resume`：暂停/恢复，按商品 ID 搜索定位；`confirmWrite:true` 才执行，否则只预览当前状态
- `plan-budget`：改日预算；`confirmWrite:true` 才执行，否则只预览当前预算
- `plan-roi`：改净目标投产比；`confirmWrite:true` 才执行，否则只预览当前 ROI。填值前读平台范围，超范围返回 `needs_user_decision`
- `plan-create`：新建推广。默认 dryRun，返回商品信息 + `roiEditor` 全量快照；超范围返回 `needs_user_decision`（含限制/原文/可选档），真实创建需 `confirmCreate:true`，创建后回读 adId/状态/预算/ROI。
- `plan-delete`：删除推广，默认只打开删除确认框；`confirmDelete:true` 才真删，删除后重新搜索回读。
- `diagnose`：概况 + 异常提示（低出价/暂停/预算/余额）

## 批量删除

```bash
node run-batch-delete.mjs batch.json
```

`items:[{goodsId,adId}]` 先预览再逐条删除，失败即停；写阶段必须 `confirmBatch:true`，否则只输出预览并 exit 3。

## 并发

```bash
node run-concurrent.mjs config.json
```

并发模型：

```text
profile = 店铺登录身份
space   = 并发单位，一个 job 一个 space
page    = space 内的操作页；同一 space 的标签页不并发
```

并发参数（`run-concurrent.mjs` 配置顶层，除注明的）：

| 键 | 默认 | 说明 |
|---|---|---|
| `concurrency` | `jobs.length`（不配=全开） | 全局同时跑的 job 数；同 profile 还受 `perProfileLimit` 限制 |
| `perProfileLimit` | `2` | 同一 `profile` 同时最多几个 job（200ms 轮询等待；写操作建议保持 2）；`run-batch-roi` **不透传**此键 |
| `staggerMs` | `2000`（`run-batch-roi` 传 `1500`） | 同 profile 第 n 个 job 启动前额外等待 `n × staggerMs` |
| `jobTimeoutSec` | `0`（**不超时**）；`run.mjs` 串行 180；`run-batch-roi` 220 | 超时杀进程树、清理 space、返回 `job_timeout`（failed → exit 5）；**建议写操作显式设 220，读设 180** |
| `staleSpaceMinAgeMs` | `max(15min, jobTimeoutSec×2)` | 启动扫僵尸 space 的年龄阈值 |
| `cleanupSpace` | 固定 `true` | 任务结束删除临时 space，jobs 里写 false 无效 |

并发建议：读操作（`plan-list` 等）可按店铺数并行；写操作同 profile ≤2、不同 profile 可并行；同 `goodsId` 靠商品锁串行（冲突等待上限 180s，超时 `goods_lock_timeout`）。

- 同一个 profile 可以并发，但每个 job 必须独立 `space`。写操作避免同 profile 高并发；`perProfileLimit` 默认 2；遇到 `rate_limited` 不自动重试。
- `perProfileLimit` 是 200ms 轮询实现，单批建议不超过 20 条 job。
- 同一个 space 只跑一个 page/job；不要在一个 space 里开多个标签页并行操作。
- 不同 profile 天然独立 space，也可以并发。
- 同一个 `goodsId` 必须加商品锁，不能两个 job 同时改同一条计划。
- `run-concurrent.mjs` 为每个 job 生成独立 `spaceName`，任务结束 `cleanupSpace:true` 关闭临时 space。
- 同 profile 的 space/page 创建阶段按 profile 文件锁串行，创建完成后再并发执行；避免多个进程抢同一个 space。
- 输出按 job 独立 `runId`/report 路径，batchId 含 PID，避免并发覆盖。
- 强杀/崩溃恢复：临时 space 登记到 `_runs/<batch>/job-N.space.json`；独立 watchdog 在父进程退出后清理；启动时清扫超过 `max(15min, jobTimeoutSec*2)` 的僵尸 space。
- runner 商品锁记录 pid/host；同机活锁不会按时间误删，死锁立即回收。
- 管理命令：`node space.mjs list|clean|sweep`；自测：`node cleanup-self-test.mjs [profile]`。
- watchdog 自测：`node watchdog-self-test.mjs`；验证父进程强杀后清理请求正确，以及 `run.done` 时不误清理。
- 超时：`jobTimeoutSec` 生效；超时杀进程树、清理登记 space、返回 `job_timeout`。
- 恢复细节见 [references/concurrency-recovery.md](references/concurrency-recovery.md)。

## 批量创建

```bash
node run-batch.mjs batch.json
```

`goodsIds` 先全量预检，全部通过后逐条创建；预检失败不写，创建失败即停，默认每条间隔 15 秒。写阶段必须 `confirmBatch:true`，否则只输出预检结果并 exit 3。

## 批量改 ROI

```bash
node run-batch-roi.mjs batch-roi.json
```

```json
{
  "root": "<输出目录>",
  "ledgerRoot": "<店铺运营日志>",
  "storesConfig": "<stores.json>",
  "goodsIds": ["<商品ID>"],
  "roi": 3.5,
  "confirmWrite": true,
  "concurrency": 2
}
```

- 先按 `索引/商品索引.json` 精确反查 `goodsId → shop`；未命中会返回 `unknown_shop` 并给建档命令。
- 按店铺分组，复用 `run-concurrent`，一 job 一 space。
- `confirmWrite:false` 只打印 `preview`（分店、当前 ROI、stale），不启动浏览器，exit 3。
- `confirmWrite:true` 才逐条写；返回 `requested/before/after/adId/status`。
- 并发相关：批量脚本固定 `concurrency` 默认 2、`staggerMs` 1500、`jobTimeoutSec` 220；**不读取/不透传 `perProfileLimit`**（实际按默认 2 生效）。需要调同 profile 上限时，直接写 `run-concurrent.mjs` 配置或改 `run-batch-roi.mjs` 的 `outCfg`。

## 商品建档 / 索引

```bash
node index.mjs add --shop <店铺> --goods-id <ID>[,<ID>...] [--goods-name "<商品名>"]
```

新商品第一次操作前可先建档；写成功后 `recordResult` 也会自动补索引。

## 账本索引

`索引/商品索引.json` 由 `updateIndex` 加锁维护，禁止手改。

## 老链接发现（只读）

索引/档案里没有的老链接，先只读反查店铺：

```bash
node discover-goods.mjs --goods-id <ID>[,<ID>...] --stores-config <stores.json>
```

- 只跑 `plan-list`，不写任何东西。
- 输出 `found[]`：`shop/profile/adId/title/status/roi/budget`；profile 由 stores 映射回填。
- 任一店铺 `failed` 时透传原始 error，exit 5。
- 未找到返回 `not_found` / exit 3，不猜店铺。
- 找到后可再跑 `node index.mjs add --shop <店铺> --goods-id <ID>` 建档。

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

`<root>/_runs/<runId>/<店铺>.json` + `report.json`；CLI 默认输出完整 `RESULT_JSON=`，不截断。plan-list 可加 `--brief`（或配置 `"brief":true`）只输出精简计划表。plan-list 的 `plans[]` 含逐计划全字段。

`run-concurrent` 另产出：`_runs/concurrent-<stamp>-<pid>/concurrent-report.json`（`results[]` 含 `requested/before/after/message/wallSec`）与每 job 的 `_runs/<runId>/<shop>.json`；正常结束写 `run.done`；stdout 逐条 `CONCURRENT_ITEM=`、末尾 `CONCURRENT_REPORT=`。

## 安全边界

- 默认只读/预览；创建、暂停、恢复、改预算、改 ROI、删除都必须显式确认。
- 写前读当前值，写后回读验证；回读不到返回 `unknown`，不当作成功。
- ROI 超出平台范围不静默截断，返回 `needs_user_decision` 让用户选择。
- 创建推广只点「仅开启推广」，不开启「全店优选起量」。
- 页面登录失效返回 `failed` / `login_required`，让用户登录后重跑。
## 退出码
- 同批既有 failed 又有 needs 时，退出码按 failed=5 优先。

| 码 | 含义 |
|---|---|
| 0 | 完成/预览 |
| 2 | 配置或用法错误 |
| 3 | 预检未通过、缺确认门、ledgerRoot 缺失 |
| 4 | needs / blocked / 需要用户决定 |
| 5 | failed / unknown / rate_limited |

`blocked` 不再当成功；`unknown` / `rate_limited` 按失败处理。

`job_timeout` 按 `failed` 处理（exit 5）；`rate_limited` 不自动重试，需人工重跑。

## 多店铺约定

- 一个 `profile` 只对应一个店铺，`profile` 是唯一身份。
- `shop` 只用于展示和账本/产物目录，不用于定位登录态。
- 配置必须显式给 `{ shop, profile }`，不按店铺名猜 profile。
- 登录、space、操作都按 profile 隔离。
- profile 缺失/失效 → `shop_not_logged_in` / `login_required`，不自动映射。
- 账本/产物路径按 shop 分：`<root>/<shop>/...`。
