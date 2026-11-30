import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolveLedgerRoot, resolveShopByGoodsId, readState } from "./product-ledger.mjs";
import { resolveShops } from "./stores.mjs";

const SELF = path.dirname(fileURLToPath(import.meta.url));
const CFG_PATH = process.argv[2];
if (!CFG_PATH) { console.error("用法: node run-batch-roi.mjs <config.json>"); process.exit(2); }
async function readConfig(file) {
  let text;
  try { text = await fs.readFile(file, "utf8"); }
  catch (e) { console.error((e && e.code === "ENOENT" ? "配置文件不存在: " : "配置读取失败: ") + file); process.exit(2); }
  text = text.replace(/^\uFEFF/, "");
  try { return JSON.parse(text); }
  catch (e) { console.error("配置 JSON 解析失败: " + file + " | " + e.message); process.exit(2); }
}
const CFG = await readConfig(CFG_PATH);
const root = String(CFG.root || process.env.PDD_ADS_ROOT || path.join(process.cwd(), "ads-output")).replace(/\\/g, "/").replace(/\/$/, "");
const ledgerRoot = resolveLedgerRoot(CFG);
const ids = [...new Set((CFG.goodsIds || []).map(String))];
const roi = Number(CFG.roi);
if (!ids.length) { console.error("goodsIds_missing"); process.exit(3); }
if (!Number.isFinite(roi)) { console.error("roi_missing"); process.exit(3); }
if (!ledgerRoot) { console.error("ledger_root_required"); process.exit(3); }

const unknown = [];
const byShop = new Map();
for (const id of ids) {
  const r = await resolveShopByGoodsId(ledgerRoot, id);
  if (!r.shop) { unknown.push(id); continue; }
  if (r.conflict) console.error("WARN 多店命中 " + id + ": " + r.matches.map((x) => x.shop).join(","));
  if (!byShop.has(r.shop)) byShop.set(r.shop, []);
  byShop.get(r.shop).push(id);
}
if (unknown.length) {
  console.log(JSON.stringify({
    ok: false,
    status: "unknown_shop",
    goodsIds: unknown,
    hint: "先建档：node index.mjs add --shop <店铺> --goods-id " + unknown.join(","),
  }, null, 1));
  process.exit(3);
}
const storeRes = await resolveShops([...byShop.keys()], { cfg: CFG, recordRoot: root });
if (storeRes.unresolved.length) {
  console.log(JSON.stringify({ ok: false, status: "stores_not_found", shops: storeRes.unresolved, available: storeRes.mapping }, null, 1));
  process.exit(3);
}
const profileByShop = new Map(storeRes.shops.map((s) => [s.shop, s.profile]));
if (CFG.confirmWrite !== true) {
  const items = [];
  for (const [shop, goodsIds] of byShop) for (const goodsId of goodsIds) {
    const st = await readState(ledgerRoot, shop, goodsId).catch(() => null);
    items.push({ shop, goodsId, currentRoi: st?.ads?.roi ?? null, status: st?.ads?.status ?? null, lastVerifiedAt: st?.ads?.lastVerifiedAt ?? null, stale: st?.stale ?? null });
  }
  console.log(JSON.stringify({ ok: true, status: "preview", willWrite: false, roi, grouped: [...byShop.entries()].map(([shop, goodsIds]) => ({ shop, goodsIds })), items, concurrency: Number(CFG.concurrency || 2), hint: "确认执行请加 confirmWrite:true" }, null, 1));
  process.exit(3);
}
const jobs = [];
for (const [shop, goodsIds] of byShop) {
  for (const goodsId of goodsIds) jobs.push({ shop, profile: profileByShop.get(shop), mode: "plan-roi", goodsId, roi, confirmWrite: true });
}
const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
const dir = path.join(root, "_runs", "batch-roi-" + stamp + "-" + process.pid);
await fs.mkdir(dir, { recursive: true });
const cfgPath = path.join(dir, "config.json");
const outCfg = {
  root,
  ledgerRoot,
  storesConfig: CFG.storesConfig,
  concurrency: Number(CFG.concurrency || 2),
  staggerMs: Number(CFG.staggerMs || 1500),
  jobTimeoutSec: Number(CFG.jobTimeoutSec || 220),
  jobs,
};
await fs.writeFile(cfgPath, JSON.stringify(outCfg, null, 1), "utf8");
console.log("BATCH_ROI_CONFIG=" + cfgPath);
console.log("BATCH_ROI_JOBS=" + JSON.stringify(jobs));
const child = spawn(process.execPath, [path.join(SELF, "run-concurrent.mjs"), cfgPath], { stdio: "inherit", windowsHide: true });
const code = await new Promise((r) => child.on("exit", r));
console.log("BATCH_ROI_EXIT=" + code);
process.exit(code || 0);
