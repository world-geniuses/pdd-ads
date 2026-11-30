import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import os from "node:os";
import path from "node:path";
import { resolveShops } from "./stores.mjs";
import { resolveLedgerRoot, saveLedgerRoot } from "./product-ledger.mjs";
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const stamp=new Date().toISOString().replace(/[-:T]/g,"").slice(0,14);
if (process.argv.includes("--check")) {
  const checkArg = process.argv.slice(2).find((x) => x !== "--check" && !x.startsWith("--")) || "";
  const { runCheck } = await import("./check.mjs");
  process.exit(await runCheck(checkArg));
}
const CFG_PATH=process.argv[2];
if(!CFG_PATH){console.error("用法: node run.mjs <config.json>");process.exit(2);}
async function readConfig(file) {
  let text;
  try { text = await fs.readFile(file, "utf8"); }
  catch (e) { console.error((e && e.code === "ENOENT" ? "配置文件不存在: " : "配置读取失败: ") + file + (e && e.code !== "ENOENT" ? " | " + e.message : "")); process.exit(2); }
  text = text.replace(/^﻿/, "");
  try { return JSON.parse(text); }
  catch (e) { console.error("配置 JSON 解析失败: " + file + " | " + e.message); process.exit(2); }
}
const CFG = await readConfig(CFG_PATH);
const BRIEF = process.argv.includes("--brief") || CFG.brief === true;
const HOME=os.homedir(), SELF_DIR=path.dirname(fileURLToPath(import.meta.url));
const WORKER=path.join(SELF_DIR,"worker-ads.mjs").replaceAll("\\","/");
function findEgo(){for(const c of [path.join(HOME,".local","share","ego","active_version_dir","ego-browser.exe"),path.join(HOME,".local","bin","ego-browser.exe")])if(existsSync(c))return c;return "ego-browser";}
const EGO=String(CFG.ego||process.env.PDD_EGO_BROWSER||findEgo()).replaceAll("\\","/");
if(/[\\/]/.test(EGO)&&!existsSync(EGO)){console.error("ego_not_found: "+EGO);process.exit(3);}
const ROOT=String(CFG.root||process.env.PDD_ADS_ROOT||path.join(process.cwd(),"ads-output")).replaceAll("\\","/").replace(/\/$/,"");
const MODE=String(CFG.mode||"account-overview");
const LEDGER_ROOT=resolveLedgerRoot(CFG);
try{if(CFG.ledgerRoot&&CFG.persistLedgerRoot!==false)saveLedgerRoot(LEDGER_ROOT);}catch{}
const RUN_ID=CFG.runId||"ads-"+stamp, RUN_DIR=ROOT+"/_runs/"+RUN_ID;
const WRITE_MODES=["plan-create","plan-pause","plan-resume","plan-budget","plan-roi","plan-delete"];
if(WRITE_MODES.includes(MODE)&&!LEDGER_ROOT){console.error("ledger_root_required: 写操作前请配置 ledgerRoot");process.exit(3);}
if(["plan-pause","plan-resume","plan-budget","plan-roi","plan-delete"].includes(MODE)&&!CFG.goodsId){console.error("goodsId_required: 该模式需要单个 goodsId；批量 ROI 用 run-batch-roi.mjs");process.exit(2);}
if(MODE==="plan-roi"&&CFG.roi===undefined){console.error("roi_required");process.exit(2);}
if(MODE==="plan-budget"&&CFG.budget===undefined){console.error("budget_required");process.exit(2);}
let shops=(CFG.shops||[]).map(s=>typeof s==="string"?{shop:s}:s).filter(s=>s&&s.shop);
const storeRes = await resolveShops(shops, { cfg: CFG, recordRoot: ROOT });
shops = storeRes.shops;
const explicitStoreErr = storeRes.errors.find((e) => e.explicit);
if (explicitStoreErr) { console.error("stores_config_invalid: " + explicitStoreErr.path + " | " + explicitStoreErr.message); process.exit(3); }
for (const e of storeRes.errors) if (!e.explicit) console.error("WARN storesConfig 读取失败: " + e.path + " | " + e.message);
if (storeRes.unresolved.length) { console.error("stores_not_found: " + storeRes.unresolved.join(", ") + "；可用映射：" + (storeRes.mapping.map((x) => x.shop + " → " + x.profile).join("; ") || "无") + "；请配置 storesConfig 或 <root>/_stores.json"); process.exit(3); }
if(!shops.length){console.error("shops_missing: config 需要 shops");process.exit(3);}
await fs.mkdir(RUN_DIR,{recursive:true});
const done=[];
for(let i=0;i<shops.length;i++){
 const s=shops[i], resultPath=RUN_DIR+"/"+s.shop+".json";
 const job={shop:s.shop,profile:s.profile||"",mode:MODE,ledgerRoot:LEDGER_ROOT,runId:RUN_ID,from:CFG.from||"",to:CFG.to||"",goodsIds:CFG.goodsIds||[],goodsId:CFG.goodsId||"",adId:CFG.adId||"",budget:CFG.budget,roi:CFG.roi,fastStart:CFG.fastStart,spaceId:CFG.spaceId,spaceName:CFG.spaceName,cleanupSpace:CFG.cleanupSpace===true,confirmCreate:CFG.confirmCreate===true,confirmDelete:CFG.confirmDelete===true,confirmWrite:CFG.confirmWrite===true,resultPath,keepOpen:CFG.keepOpen};
 const wrapper=RUN_DIR+"/job-"+i+".mjs";
 await fs.writeFile(wrapper,"globalThis.__JOB = "+JSON.stringify(job)+";\nawait import('file:///"+WORKER+"');","utf8");
 const t0=Date.now();
 const child=spawn(EGO,["nodejs","-e","await import('file:///"+wrapper.replaceAll("\\","/")+"')"],{stdio:"ignore",windowsHide:true});
 let spawnError=null;
 child.on("error",(e)=>{spawnError=e;});
 const timer=setTimeout(()=>{try{child.kill();}catch{}},Number(CFG.jobTimeoutSec||180)*1000);
 await new Promise(r=>{child.on("exit",r);child.on("error",r);}); clearTimeout(timer);
 if(spawnError){console.error("ego_not_found: "+EGO+" | "+spawnError.message);process.exit(3);}
 let result=null; for(let k=0;k<15&&!result;k++){try{result=JSON.parse(await fs.readFile(resultPath,"utf8"));}catch{await sleep(300);}}
 if(!result)result={status:"failed",error:"no_result_file"};
 const wallSec=Number(((Date.now()-t0)/1000).toFixed(1));
 done.push({shop:s.shop,wallSec,...result});
 console.log("DONE "+s.shop+" status="+(result.status||"?")+" wall="+wallSec+"s"+(result.error?" err="+result.error:""));
 if(BRIEF){
  if((Array.isArray(result.plans)&&result.plans.length)||MODE==="plan-list"){
   console.log("RESULT_BRIEF="+JSON.stringify({shop:s.shop,status:result.status,planCount:result.planCount,plans:(result.plans||[]).map(p=>({goodsId:p.goodsId,title:p.title,status:p.status,budget:p.budget,roi:p.roi,adId:p.adId,adIdUnavailable:!!p.adIdUnavailable}))}));
  } else if(MODE==="report"){
   console.log("RESULT_BRIEF="+JSON.stringify({shop:s.shop,status:result.status,products:result.reportProducts||[]}));
  } else {
   console.log("RESULT_BRIEF="+JSON.stringify({shop:s.shop,status:result.status,mode:result.mode,goodsId:result.goodsId,adId:result.adId,requested:result.requested,before:result.before,after:result.after,constraint:result.constraint,message:result.message}));
  } } else console.log("RESULT_JSON="+JSON.stringify(result));
}
const report={runId:RUN_ID,mode:MODE,root:ROOT,stores:done};
await fs.writeFile(RUN_DIR+"/report.json",JSON.stringify(report,null,1),"utf8");
console.log("REPORT="+RUN_DIR+"/report.json");
if(done.some(s=>s.status==="failed"))process.exit(5);
if(done.some(s=>s.status==="unknown"||s.status==="rate_limited"))process.exit(5);
if(done.some(s=>s.status==="blocked"))process.exit(4);
if(done.some(s=>["needs","needs_user_input","needs_user_action","needs_user_decision"].includes(s.status)))process.exit(4);
