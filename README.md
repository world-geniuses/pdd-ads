# pdd-ads

拼多多推广投放只读 skill：账户概况、逐计划列表（状态/预算/ROI/33 指标）、计划详情三页签、新建推广 dryRun、报表逐商品行、异常诊断。

## 安装

```bash
git clone https://github.com/world-geniuses/pdd-ads.git ~/.agents/skills/pdd-ads
```

## 配置

见 `examples/ads-config.example.json`。真实店铺/profile 放用户数据目录，不提交。

## 边界

当前只读；改预算、改出价、暂停/恢复、新建计划后续版本再做，且必须显式确认。
