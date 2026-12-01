import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const SELF = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || path.join(SELF, ".."));
const names = ["pdd-marketing", "pdd-ads", "pdd-edit-goods", "pdd-delist"];
const rows = [];
for (const n of names) {
  const f = path.join(root, n, "product-ledger.mjs");
  try {
    const text = fs.readFileSync(f, "utf8");
    const start = text.indexOf("async function updateIndex");
    const end = start >= 0 ? text.indexOf("\r\n}", start) : -1;
    const body = start >= 0 && end >= 0 ? text.slice(start, end + 3) : "";
    const sig = (text.includes("const withIndexLock") ? "lock\n" : "") + body;
    rows.push({ file: f, sha: crypto.createHash("sha256").update(sig).digest("hex").slice(0, 16), size: sig.length });
  } catch (e) {
    rows.push({ file: f, error: String(e && e.message || e) });
  }
}
const ok = rows.every((r) => r.sha && r.sha === rows[0].sha);
console.log(JSON.stringify({ ok, root, files: rows }, null, 1));
process.exit(ok ? 0 : 1);
