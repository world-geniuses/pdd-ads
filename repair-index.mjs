import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createLock } from "./lock-utils.mjs";

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (!a.startsWith("--")) continue;
  const k = a.slice(2);
  const v = process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[++i] : true;
  args[k] = v;
}
const root = String(args.root || process.env.PDD_LEDGER_ROOT || path.join(os.homedir(), ".config", "pdd", "ledger.json")).replace(/\\/g, "/").replace(/\/$/, "");
if (!root || root.endsWith("ledger.json")) { console.error("用法: node repair-index.mjs --root <店铺运营日志> [--dry-run|--apply]"); process.exit(2); }
const apply = args.apply === true;
const lock = createLock("pdd-shared-index", "index_lock_timeout", (r) => Buffer.from(String(r).replace(/\\/g, "/").toLowerCase()).toString("hex"));
const indexFile = path.join(root, "索引", "商品索引.json");

async function scanStates() {
  const out = [];
  let shops = [];
  try { shops = await fs.readdir(path.join(root, "商品")); } catch { return out; }
  for (const shop of shops) {
    let ids = [];
    try { ids = await fs.readdir(path.join(root, "商品", shop)); } catch { continue; }
    for (const id of ids) {
      try {
        const st = JSON.parse(await fs.readFile(path.join(root, "商品", shop, id, "商品档案.json"), "utf8"));
        if (st && st.goodsId) out.push(st);
      } catch {}
    }
  }
  return out;
}

const states = await scanStates();
const diffs = [];
await lock(root, async () => {
  let index = { updatedAt: "", entries: [] };
  try { index = JSON.parse(await fs.readFile(indexFile, "utf8")); } catch {}
  if (!Array.isArray(index.entries)) index.entries = [];
  for (const st of states) {
    const hit = index.entries.find((x) => x.shop === st.shop && String(x.goodsId) === String(st.goodsId));
    const want = { shop: st.shop, goodsId: String(st.goodsId), goodsName: st.goodsName || "", lifecycleStatus: st.lifecycleStatus, lastAction: st.lastAction, lastTime: st.lastTime, activeActivities: (st.activeActivities || []).length, lastEventId: st.lastEventId };
    if (!hit) { diffs.push({ shop: st.shop, goodsId: st.goodsId, reason: "missing" }); index.entries.push(want); continue; }
    const changed = Object.keys(want).filter((k) => String(hit[k] ?? "") !== String(want[k] ?? ""));
    if (changed.length) { diffs.push({ shop: st.shop, goodsId: st.goodsId, changed }); Object.assign(hit, want); }
  }
  if (apply && diffs.length) {
    index.updatedAt = new Date().toISOString();
    await fs.mkdir(path.dirname(indexFile), { recursive: true });
    await fs.writeFile(indexFile, JSON.stringify(index, null, 1), "utf8");
  }
});
console.log(JSON.stringify({ ok: true, root, apply, diffs: diffs.length, items: diffs }, null, 1));
process.exit(0);
