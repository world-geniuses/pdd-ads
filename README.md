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
