# 实现

- `run.mjs`：读配置、串行 spawn ego worker、汇总 report。
- `worker-ads.mjs`：找 profile space，打开推广后台，读 body/links/buttons/tables。
- URL：
  - 概况 `https://yingxiao.pinduoduo.com/mains/promotionOverview`
  - 计划 `https://yingxiao.pinduoduo.com/goods/promotion/list`
  - 报表 `https://yingxiao.pinduoduo.com/goods/report/promotion/overView`
- 只读，不点击保存/提交/暂停/改价。

- `plan-detail`：点击行内「详情」打开 `?adId=...&drawerTab=unit` 抽屉，读基本信息，再点创意/推广诊断/操作记录。
- `report`：逐商品行 cells[1..34] 对应 34 个指标。

- `plan-create` dryRun：添加推广商品 → 搜索/勾选 → `editBid_<goodsId>_create_create` 打开 ROI 弹层 → 读全量 `roiEditor`；不点开启推广。
