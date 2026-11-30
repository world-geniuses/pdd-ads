import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const SELF = path.dirname(fileURLToPath(import.meta.url));
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (!a.startsWith("--")) continue;
  const k = a.slice(2);
  const v = process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[++i] : true;
  args[k] = v;
}
const ids = String(args["goods-id"] || "").split(/[\s,，]+/).map((x) => x.trim()).filter(Boolean);
if (!ids.length) { console.error('用法: node discover-goods.mjs --goods-id <ID>[,<ID>...] [--stores-config <stores.json>] [--root <输出目录>]'); process.exit(2); }
const root = String(args.root || process.env.PDD_ADS_ROOT || path.join(process.cwd(), "ads-output")).replace(/\\/g, "/").replace(/\/$/, "");
const storesPath = String(args["stores-config"] || process.env.PDD_STORES_CONFIG || path.join(os.homedir(), ".config", "pdd", "stores.json")).replace(/\\/g, "/");
let rows = [];
try {
  const j = JSON.parse((await fs.readFile(storesPath, "utf8")).replace(/^\uFEFF/, ""));
  rows = Array.isArray(j) ? j : (Array.isArray(j.stores) ? j.stores : []);
} catch (e) {
  console.error("stores_config_invalid: " + storesPath + " | " + String(e && e.message || e));
  process.exit(3);
}
const shops = rows.filter((x) => x && x.shop && x.profile && x.enabled !== false).map((x) => ({ shop: String(x.shop), profile: String(x.profile) }));
if (!shops.length) { console.error("stores_empty: " + storesPath); process.exit(3); }
const profileByShop = new Map(shops.map((x) => [x.shop, x.profile]));
const runId = "discover-" + new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
const runDir = path.join(root, "_runs", runId);
const cfgPath = path.join(runDir, "config.json");
await fs.mkdir(runDir, { recursive: true });
await fs.writeFile(cfgPath, JSON.stringify({ mode: "plan-list", root, storesConfig: storesPath, shops, runId }, null, 1), "utf8");
const child = spawn(process.execPath, [path.join(SELF, "run.mjs"), cfgPath], { stdio: "ignore", windowsHide: true });
const code = await new Promise((r) => child.on("exit", r));
let report = null;
try { report = JSON.parse(await fs.readFile(path.join(runDir, "report.json"), "utf8")); } catch {}
if (!report) { console.error("discover_report_missing: " + path.join(runDir, "report.json")); process.exit(5); }
if ((report.stores || []).some((x) => x.status === "failed")) { console.log(JSON.stringify({ ok:false, status:"failed", error:(report.stores.find((x)=>x.status==="failed")||{}).error || "store_failed", report:path.join(runDir,"report.json") },null,1)); process.exit(5); }
const found = [];
const missing = [];
for (const id of ids) {
  let hit = null;
  for (const store of report.stores || []) {
    const plan = (store.plans || []).find((p) => String(p.goodsId) === String(id));
    if (plan) { hit = { goodsId: String(id), shop: store.shop, profile: profileByShop.get(store.shop) || null, adId: plan.adId || null, title: plan.title || null, status: plan.status || null, roi: plan.roi || null, budget: plan.budget || null }; break; }
  }
  if (hit) found.push(hit); else missing.push(String(id));
}
const ok = missing.length === 0;
console.log(JSON.stringify({
  ok,
  status: ok ? "found" : (found.length ? "partial" : "not_found"),
  storesConfig: storesPath,
  report: path.join(runDir, "report.json"),
  found,
  missing,
  next: found.map((x) => `node index.mjs add --shop ${x.shop} --goods-id ${x.goodsId}`),
}, null, 1));
process.exit(ok ? 0 : 3);
