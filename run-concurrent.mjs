import fs from "node:fs/promises";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
const CFG_PATH=process.argv[2];
if(!CFG_PATH){console.error("用法: node run-concurrent.mjs <config.json>");process.exit(2);}
const CFG=JSON.parse(await fs.readFile(CFG_PATH,"utf8"));
const SELF=path.dirname(fileURLToPath(import.meta.url));
const RUN=path.join(SELF,"run.mjs");
const stamp=new Date().toISOString().replace(/[-:T]/g,"").slice(0,14);
const ROOT=String(CFG.root||process.env.PDD_ADS_ROOT||path.join(process.cwd(),"ads-output"));
const shops=(CFG.shops||[]).map(s=>typeof s==="string"?{shop:s}:s).filter(s=>s&&s.shop);
const limit=Math.max(1,Number(CFG.concurrency||2));
if(!shops.length){console.error("shops_missing");process.exit(3);}
const dir=path.join(ROOT,"_runs","concurrent-"+stamp); await fs.mkdir(dir,{recursive:true});
async function runShop(s,i){
 const runId="ads-concurrent-"+stamp+"-"+i;
 const sub={...CFG,shops:[s],runId}; delete sub.concurrency;
 const cfg=path.join(dir,"shop-"+i+".json"); await fs.writeFile(cfg,JSON.stringify(sub,null,1),"utf8");
 const t0=Date.now(); const child=spawn(process.execPath,[RUN,cfg],{stdio:"inherit",windowsHide:true});
 await new Promise(r=>child.on("exit",r));
 const reportPath=path.join(ROOT,"_runs",runId,"report.json");
 let sres=null; try{sres=JSON.parse(await fs.readFile(reportPath,"utf8")).stores[0];}catch{}
 return sres?{...sres,wallSec:Number(((Date.now()-t0)/1000).toFixed(1))}:{shop:s.shop,status:"failed",error:"no_report",wallSec:Number(((Date.now()-t0)/1000).toFixed(1))};
}
const results=new Array(shops.length); let next=0;
async function worker(){while(true){const i=next++;if(i>=shops.length)return;results[i]=await runShop(shops[i],i);console.log("CONCURRENT_ITEM="+JSON.stringify({shop:results[i].shop,status:results[i].status,wallSec:results[i].wallSec,error:results[i].error||null}));}}
await Promise.all(Array.from({length:Math.min(limit,shops.length)},()=>worker()));
const ok=results.every(r=>r.status==="done");
const final={batchId:"concurrent-"+stamp,concurrency:limit,ok,results};
await fs.writeFile(path.join(dir,"concurrent-report.json"),JSON.stringify(final,null,1),"utf8");
console.log("CONCURRENT_REPORT="+path.join(dir,"concurrent-report.json"));
console.log("CONCURRENT_RESULT_JSON="+JSON.stringify(final));
process.exit(ok?0:(results.some(r=>["needs","needs_user_input","needs_user_action","needs_user_decision"].includes(r.status))?4:5));
