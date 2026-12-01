# pdd-ads

> 首次使用：先看 `examples/quickstart.json`，或跑 `node run.mjs --check`。

拼多多推广投放 skill：默认只读/预览；支持账户概况、逐计划列表、计划详情、报表、诊断，以及显式确认后的新建/暂停/恢复/改预算/改 ROI/删除。

## 安装

```bash
git clone https://github.com/world-geniuses/pdd-ads.git ~/.agents/skills/pdd-ads
```

## 配置

见 `examples/ads-config.example.json`。真实店铺/profile 放用户数据目录，不提交。

## 边界

默认只读/预览。写操作必须显式确认：`confirmCreate`（新建）、`confirmWrite`（暂停/恢复/改预算/改 ROI）、`confirmDelete`（删除）、`confirmBatch`（批量写阶段）。不传确认时只输出当前值/计划，不写。

## 常用入口

```bash
node run.mjs config.json --brief          # plan-list 精简输出
node run.mjs plan-roi.json                # 单条 ROI（预览/写）
node run-batch-roi.mjs batch-roi.json     # 批量 ROI
node run-concurrent.mjs config.json      # 多店铺/多 job 并发（同 profile 并发默认 ≤2）
node index.mjs add --shop <店铺> --goods-id <ID>
node discover-goods.mjs --goods-id <ID> --stores-config <stores.json>
```

Windows 下建议用 `node` 读 `report.json`，不要用 PowerShell `Get-Content -Raw | ConvertFrom-Json`；配置文件避免 BOM（skill 会剥，但外部工具未必）。

并发：读可按店并行；同 `profile` 默认最多 2 个 job（`perProfileLimit`，写操作建议保持 2），同 `goodsId` 商品锁串行。
