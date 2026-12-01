# Changelog

## 0.4.47 — 2026-12-01

- 文档修正：`run-batch-roi` 实际已透传 `perProfileLimit`（默认 2，可设 4）；SKILL 不再写“不透传”。无代码逻辑变更。

## 0.4.47 — 2026-12-01

- `run-batch-roi` 透传 `perProfileLimit`（默认 2），批量 ROI 可调同 profile 并发上限；SKILL 参数表/批量段同步。
- 文档清理：去掉并发段重复 bullet（perProfileLimit 默认值、jobTimeoutSec 生效），README 常用入口注释对齐。

## 0.4.46 — 2026-12-01

- 文档：SKILL 并发段补参数表（concurrency/perProfileLimit/staggerMs/jobTimeoutSec/staleSpaceMinAgeMs/cleanupSpace）与读写并发建议；补 `run-batch-roi` 不透传 perProfileLimit、并发产物、`job_timeout` 退出码；README 补并发入口；补全 `run-concurrent` 示例。无代码逻辑变更。

## 0.4.45 — 2026-12-01

- 新增 `check-ledger-sync.mjs`：比较 4 份 `product-ledger.mjs` 的 `withIndexLock` + `updateIndex` 签名，防未来同步漂移。
- CHANGELOG 字面 BOM 改为 `﻿` 文本。

## 0.4.44 — 2026-12-01

- E1 补强：`plan-roi` 范围探测为空时取消并重开 ROI 弹窗再读一次；T5 连跑 5 次 `validRange` 均为 `{min:1,max:100}`。

## 0.4.43 — 2026-11-30

- E1 `readRoi` 范围探测改条件轮询 + 低/高分别重试；`rangeUnavailable` 按 min/max 判断；`validRange` 可从 rawText 兜底解析。

## 0.4.42 — 2026-11-30

- D5 `run-concurrent` BOM 正则改为 `﻿` 转义。
- D3 `collectPlanRows` 末尾补采 2 轮，捞懒加载后的 adId。

## 0.4.41 — 2026-11-30

- D1 建议档 ROI 取第二列（递增档）；D2 resolver 合并到 product-ledger，stores re-export；D3 adId 兜底 data-adid/文本/adIdUnavailable；D4 SKILL 补 degraded/ledger_root_required；D5 待办（0.4.42 完成）；D6 补 perProfileLimit 轮询说明。

## 0.4.40 — 2026-11-30

- F01 索引更新加锁；F01b `repair-index.mjs`；F02 run-concurrent BOM；F03 批量 ROI 预览；F04 plan-roi 预览范围；F05 建议档百分比；F06 去重/默认并发/perProfileLimit；F07 discover profile/失败透传；F08 多店冲突告警；F09 check degraded/ledgerRoot 守卫；F10 `--brief` 按模式；F11 adId 兜底。

## 0.4.39 — 2026-11-30

- 并发文档口径改为“写操作避免同 profile 高并发；遇到 rate_limited 不自动重试”，去掉固定 1~2 条建议值。

## 0.4.38 — 2026-11-30

- 新增 `discover-goods.mjs`：只读跑 plan-list，按 goodsId 反查店铺/标题/adId/ROI；未找到 exit 3，不猜店。

## 0.4.37 — 2026-11-30

- `--check` 支持 goodsIds-only 自动分店；`stores.mjs` 补 `resolveShopByGoodsId`；并发汇总已含前后值。

## 0.4.36 — 2026-11-30

- 新增 `run-batch-roi.mjs`、`index.mjs`、`goodsId → shop` 索引解析；`plan-roi` 填值前校验平台范围；预算/ROI 回写 `hit0.adId`；`--check` 输出 stores 候选；并发汇总补 `requested/before/after/message`；`--brief` 精简 plan-list 输出；补 plan-roi/batch-roi 示例。

## 0.4.35 — 2026-11-30

- 新增 ego 存在性预检与 child `error` 兜底：假绝对路径/假裸命令都报 `ego_not_found` exit 3，不再 spawn ENOENT 堆栈。`storesConfig` 读取错误不再静默。SKILL 前置改为“可只写店铺名”。

## 0.4.34 — 2026-11-30

- 退出码统一：同批既有 failed 又有 needs 时，failed=5 优先。

## 0.4.33 — 2026-11-30

- 新增 `stores.mjs`：`shops` 可只写店名，按 `storesConfig` / `PDD_STORES_CONFIG` / `~/.config/pdd/stores.json` / `<root>/_stores.json` 精确解析 profile；未知店名 exit 3。新增 `check.mjs` 与 `node run.mjs --check`；补 `examples/quickstart.json`。

## 0.4.32 — 2026-11-30

- `run-batch.mjs` / `run-batch-delete.mjs` 配置读取去 BOM，缺文件/坏 JSON 单行提示 exit 2。主示例补 `ledgerRoot`。实测 BOM 批量配置进入 preflight。

## 0.4.31 — 2026-11-30

- 修复写操作无确认门：`plan-pause` / `plan-resume` / `plan-budget` / `plan-roi` 需 `confirmWrite:true`，否则只预览；批量脚本需 `confirmBatch:true`。`blocked` 映射 4，`unknown` / `rate_limited` 映射 5。配置读取去 BOM；README/SKILL 同步。

## 0.4.30 — 2026-11-30

- 新增 `watchdog-self-test.mjs`：fake 父进程强杀和 `run.done` 两种场景，验证登记表读取、清理请求、`attempts=1`。实测 `ok:true`。

## 0.4.29 — 2026-11-30

- 修复活锁误删：同机持有 PID 活着时不再按 TTL/年龄过期。run-concurrent 执行 jobTimeoutSec；超时杀进程树、清理登记 space、返回 job_timeout。实测 5 秒超时 5.9 秒返回 job_timeout，锁释放、无临时 space。

## 0.4.28 — 2026-11-30

- 新增 `cleanup-self-test.mjs`：不打开商品页，只验证死锁回收、临时 space 创建/清理。

## 0.4.27 — 2026-11-30

- 新增 `space.mjs`：list / clean / sweep；补 `references/concurrency-recovery.md`。

## 0.4.26 — 2026-11-30

- run-concurrent 商品锁写入 pid/host；强杀后下一次同商品任务立即回收，不再等 180 秒。watchdog 首次清理成功即退出；无 owner 的旧锁 60 秒视为残留。实测强杀后重跑 48.7 秒完成、watchdog attempts=1。

## 0.4.25 — 2026-11-30

- 商品锁增加持有者 pid/host；冲突时若持有进程已死立即回收，不再等 10 分钟 TTL；活进程仍阻塞。

## 0.4.24 — 2026-11-30

- 并发异常恢复：run-concurrent 为每个临时 space 写登记表；独立 watchdog 在父进程被强杀后按登记清理；启动时清扫超过 15 分钟的僵尸 space。实测 plan-create 20 秒 SIGTERM 强杀后无残留。

## 0.4.23 — 2026-11-30

- 公开 CHANGELOG 脱敏：真实店铺/profile、商品 ID、adId、余额/花费替换为占位符。

## 0.4.22 — 2026-11-30

- 修复同 profile 并发：`run-concurrent` 生成的独立 `spaceName` 现在真正被 `worker-ads.open()` 使用，不再抢同一个 `pdd-ads-main` space。
- 新增按 profile 的 space/page 创建锁：创建阶段串行，page 就绪后释放锁，任务执行仍并发。
- 修正并发模型：一个 job 一个 space + 一个 page；同一 space 内标签页不并发。
- 修复极速起量状态误判：优先读 `aria-checked`，避免 `unchecked` 被 `includes("checked")` 当成开启。
- 修复创建弹窗/商品选择/预算编辑器/ROI 弹层在并发下的时序：全部改为轮询确认。
- 创建后回读增加按商品 ID 搜索兜底，避免列表未加载完误报 `unknown`。
- 同一 `goodsId` 的并发 job 加文件锁串行执行，避免两个 space 同时改同一条计划。
- `run-concurrent` 的 job 不再强制要求 `goodsId`，只读 account-overview 也能并发。
- 实测 4 条并发创建全部 `done`：店铺A 3 条 + 店铺B 1 条，预算 100/500、ROI 4/4.2、onlyPromo=true；全局优选起量未开启。
- 四条测试计划已全部删除并回读：店铺A 12 条、店铺B 12 条，目标均不存在。
- 实测双店 account-overview 并发：店铺B/店铺A均 done，各 8.7s。

## 0.4.21 — 2026-11-28

- 新增 run-batch-delete：先逐条删除预览，再逐条真删，失败即停，输出 succeeded/failed/notRun。
- 新增 run-concurrent：按店铺并发执行 run.mjs，独立 space/结果。
- 实测删除店铺A 3 条、店铺B 1 条测试计划，均回读不到。
- 实测登录失效：profile <profile> → login_required，退出 5。
- 实测双店并发 account-overview：店铺B 10.6s、店铺A 8.9s，均 done。

## 0.4.20 — 2026-11-28

- 修复 setCreateBudget：预算编辑器限定在弹层内找输入框，创建时 budget 真正生效。
- 新增 onlyPromo：开启推广遇到「全店优选起量」弹窗只点「仅开启推广」，不开启全局优选。
- 重测三条店铺A：<商品ID-A>/<商品ID-B>/<商品ID-C>，均 onlyPromo=true、预算 100、ROI 4、状态推广中；全局优选仍为立即开启。

## 0.4.19 — 2026-11-28

- 新增 plan-delete：搜索 → 更多 → 删除 → 确定删除 → 回读，默认 preview，confirmDelete:true 才真删。
- 删除落 ads-delete 账本，after.status=已删除。
- 实测删除店铺A三条：<adId-A>/<adId-B>/<adId-C>，计划数 15→12，目标均回读不到。

## 0.4.18 — 2026-11-28

- plan-list 自动提取 adId（adStatusSwitch-<adId>）。
- run-batch 改为先全量预检，全部通过才写；预检失败 writesStarted=false。
- 批量报告增加 succeeded/failed/notRun，区分预检失败与创建部分成功。
- 实测三商品批量：第一条 already_promoted，后两条 notRun，未写。

## 0.4.17 — 2026-11-28

- plan-create 支持 budget 参数，创建前设置日预算（不再忽略成页面默认不限）。
- 新增 run-batch.mjs：goodsIds 批量逐条创建，失败即停，默认间隔 15 秒，每条独立落账。
- 实测批量重复：第一条 already_promoted 后停止，后两条 notRun，退出 4。
- 实测三条店铺A推广已创建；初始漏 budget 导致不限，已逐条改为 100 元。

## 0.4.16 — 2026-11-28

- space 改为按 profile hash 固定：一个 profile/店铺一个 pdd-ads-* space，不再共用 pdd-ads-main。
- 实测店铺A独立读取：账户余额 <余额>、今日花费 <花费>、推广中 9、暂停 3。
- 实测店铺A商品 <商品ID-C> dryRun：默认预算不限、默认 ROI 2.46、关闭极速起量范围 1~6.64。

## 0.4.15 — 2026-11-28

- 新增 checkLogin：URL 含 login/passport/signin 或页面出现扫码/账号/请登录时返回 login_required。
- 列表搜索、新建弹窗、常规页面进入前都检查登录。
- 实测 profile 不存在：shop_not_logged_in，退出 5，不写。

## 0.4.14 — 2026-11-28

- plan-create 增加已有推广拦截：推广中/暂停/审核中等返回 blocked already_promoted。
- plan-budget/plan-roi 增加“请求值是否真正生效”校验，不生效返回 failed。
- 实测预算 0：budget_not_applied，预算仍 500.00 元，未写成功。

## 0.4.13 — 2026-11-28

- 接入统一商品账本：写操作必须 ledgerRoot，写 商品档案.json / 操作记录.jsonl / 商品历史.md / 商品索引.json。
- ads-create / ads-pause / ads-resume / ads-budget / ads-roi 均落 before/after。
- 实测 ads-roi 4.30→4.20：事件 result=success，商品档案 ads.roi=4.20。

## 0.4.12 — 2026-11-28

- 优化操作后回读：pause/resume/budget/roi 不再整页 goto，改为重新搜索 + 原地读。
- 实测预算 500.00 元、ROI 4.30、状态推广中。
- 实测暂停→15秒→恢复，无整页刷新仍通过。

## 0.4.11 — 2026-11-28

- 修复 plan-budget 设置「不限」：预算是单选项，不是输入值；改为点预算弹层「不限」再确定。
- 实测：预算 200.00→不限；ROI 4.20；状态推广中。

## 0.4.10 — 2026-11-28

- 修复 plan-budget 在已有数值预算时输入框定位失败；改为可见文本输入框+数值/不限匹配。
- 实测：预算 100.00→200.00 元；ROI 4.50→4.20；状态推广中。

## 0.4.9 — 2026-11-28

- 新增 plan-budget：搜索 → editBudget1 → 改预算 → 确定 → 回读。
- 新增 plan-roi：搜索 → editBid_<goodsId>_list_edit → 改 ROI → 确定 → 回读。
- 实测 <商品ID-D>：预算 不限→100.00 元；ROI 4.00→4.50；状态保持推广中。

## 0.4.8 — 2026-11-28

- 新增 plan-pause / plan-resume：按商品 ID 搜索 → adStatusSwitch-<adId> → 确认 → 回读。
- 不再打开详情；搜索定位稳定且更快。
- 实测：推广中→手动暂停；等 15 秒→推广中；noop 判断正常。
- 操作频繁返回 rate_limited，不自动重试。

## 0.4.7 — 2026-11-28

- plan-create 支持 confirmCreate:true 真实创建，创建后回读列表和详情。
- 状态枚举补 审核中/审核通过/推广中。
- 实测创建 <商品ID-D>：adId <adId-D>，预算不限，ROI 4.00，fastStart=false，状态推广中，计划数 12→13。

## 0.4.6 — 2026-11-28

- fastStart:false 真实切换：关闭 ROI 弹层→重开→点开关→确定关闭→重读。
- 实测关闭态：范围 1~5.07，原文“请降低至 5.07 及以下”，建议曝光 287~669/191~478/96~287。
- 实测开启态：范围 1~2.84，原文“请降低至 2.84 及以下”，建议曝光 382~860/287~669/191~478。
- 两种状态 ROI 8 均返回 needs_user_decision，未创建。

## 0.4.5 — 2026-11-28

- 固定 agent-owned space：pdd-ads-main，默认不 handOff。
- 修复 fastStart 决策门写完后继续覆盖为 done：现在写完即退出。
- 实测：无 fastStart → needs_user_decision(fast_start)，退出 4。
- 实测：fastStart:true + ROI 8 → needs_user_decision，范围 1~2.84，退出 4，未创建。

## 0.4.4 — 2026-11-28

- 修正默认 handOff 导致控制权被交给用户：默认保持 agent 控制，不 handOff。
- 仅 keepOpen:"user" 才 handOff；keepOpen:false 才 finish。

## 0.4.3 — 2026-11-28

- 固定 space：`pdd-ads-<店铺>`，默认 keepOpen，结束用 handOff。
- 新增 fastStart 必选决策门：未给返回 needs_user_decision，开关不一致返回 fast_start_switch。
- 回归被 space 控制权硬停，未创建计划。

## 0.4.2 — 2026-11-28

- plan-create 支持 requested ROI 校验：超范围返回 needs_user_decision（退出码 4）。
- 返回 requested、constraint、平台原文、建议档+曝光预估、平台上限，让用户抉择。
- 实测 ROI 8：1~2.84，原文“请降低至 2.84 及以下”，未创建。

## 0.4.1 — 2026-11-28

- 去掉 body/tables/planRows/detail/rawText 的截断，全部落盘。
- run.mjs 每个店输出完整 `RESULT_JSON=`，不再只给路径。
- 实测 plan-list：12/12，33 指标、38 cells，CLI 完整 JSON 44KB。

## 0.4.0 — 2026-11-28

- 新增 plan-create dryRun：搜索商品、勾选、读取默认预算/ROI。
- roiEditor 全量快照：标题、帮助、当前值、范围 1.00~2.84、上下限报错、了解更多、建议档及曝光预估、极速起量开关/说明、底部说明、确定/取消及无效值 disabled。
- 实测 <商品ID-D>：范围 1~2.84，建议 1.93/2.18/2.51，confirmAtInvalid.disabled=true。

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
