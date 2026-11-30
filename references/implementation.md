# 实现

- `run.mjs`：读配置、串行 spawn ego worker、汇总 report。
- `worker-ads.mjs`：按 `profile` 找/建 space，打开推广后台，读 body/links/buttons/tables。
- URL：
  - 概况 `https://yingxiao.pinduoduo.com/mains/promotionOverview`
  - 计划 `https://yingxiao.pinduoduo.com/goods/promotion/list`
  - 报表 `https://yingxiao.pinduoduo.com/goods/report/promotion/overView`

## space / page

- `profile` = 店铺登录身份；`space` = 执行容器；`page` = space 内操作页。
- 同一 space 的多个标签页不能并发；一个并发 job 必须独占一个 space + 一个 page。
- 串行模式复用固定 `pdd-ads-main-*` space。
- `run-concurrent.mjs` 为每个 job 传独立 `spaceName`，`worker-ads.open()` 优先使用它，不再抢同一个 `pdd-ads-main`。
- 同 profile 的 space/page 创建用 `%TEMP%/pdd-ads-space-lock-<profile hash>` 目录锁串行；创建后 `page.goto("about:blank")` 确认 page 可用，再释放锁并发跑任务。
- `cleanupSpace:true` 时任务结束 `task.finish({keep:[]})`，临时 space 不堆积。

## 写操作回读

- 创建：`createOpen` 轮询「添加推广商品」直到搜索框出现；`createSelect` 轮询搜索/勾选；预算编辑器、ROI 弹层都带重试。
- 极速起量开关：精确选择 `bidPop-<goodsId>-assist-switch`；状态优先读 `aria-checked`，避免 `unchecked` 被 `includes("checked")` 误判；点完确认后再读一次。
- 创建后先全量收集列表，未命中再按商品 ID 搜索兜底，避免并发下列表未加载完误报 `unknown`。
- 删除：搜索 → 更多 → 删除 → 确定删除 → 重新搜索回读，列表不存在才算 `deleted`。

## 只读

- `plan-detail`：点击行内「详情」打开 `?adId=...&drawerTab=unit` 抽屉，读基本信息，再点创意/推广诊断/操作记录。
- `report`：逐商品行 cells[1..34] 对应 34 个指标。

## 创建 dryRun

- `plan-create` dryRun：添加推广商品 → 搜索/勾选 → `editBid_<goodsId>_create_create` 打开 ROI 弹层 → 读全量 `roiEditor`；不点开启推广。
