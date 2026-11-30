import fs from "node:fs/promises";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const CFG_PATH=process.argv[2];
if(!CFG_PATH){console.error("用法: node run-batch-delete.mjs <config.json>");process.exit(2);}
async function readConfig(file) {
 let text;
 try { text = await fs.readFile(file, "utf8"); }
 catch (e) { console.error((e && e.code === "ENOENT" ? "配置文件不存在: " : "配置读取失败: ") + file + (e && e.code !== "ENOENT" ? " | " + e.message : "")); process.exit(2); }
 text = text.replace(/^﻿/, "");
 try { return JSON.parse(text); }
 catch (e) { console.error("配置 JSON 解析失败: " + file + " | " + e.message); process.exit(2); }
}
const CFG = await readConfig(CFG_PATH);
const SELF=path.dirname(fileURLToPath(import.meta.url));
const RUN=path.join(SELF,"run.mjs");
const stamp=new Date().toISOString().replace(/[-:T]/g,"").slice(0,14);
const batchKey=stamp+"-"+process.pid;
const ROOT=String(CFG.root||process.env.PDD_ADS_ROOT||path.join(process.cwd(),"ads-output"));
const items=(CFG.items||[]).map(x=>typeof x==="string"?{goodsId:x}:x).filter(x=>x&&x.goodsId);
if(!items.length){console.error("items_missing");process.exit(3);}
const batchDir=path.join(ROOT,"_runs","batch-delete-"+batchKey); await fs.mkdir(batchDir,{recursive:true});
async function runOne(item,confirmDelete,phase,idx){
 const runId="ads-batch-del-"+batchKey+"-"+phase+"-"+idx;
 const sub={...CFG,mode:"plan-delete",goodsId:item.goodsId,adId:item.adId||"",runId,confirmDelete}; delete sub.items;
 const cfg=path.join(batchDir,phase+"-"+item.goodsId+".json"); await fs.writeFile(cfg,JSON.stringify(sub,null,1),"utf8");
 const child=spawn(process.execPath,[RUN,cfg],{stdio:"inherit",windowsHide:true});
 await new Promise(r=>child.on("exit",r));
 const reportPath=path.join(ROOT,"_runs",runId,"report.json");
 let s=null; try{s=JSON.parse(await fs.readFile(reportPath,"utf8")).stores[0];}catch{}
 return s?{goodsId:item.goodsId,adId:item.adId||s.adId||null,status:s.status,deleted:!!s.deleted,error:s.error||null,message:s.message||null}:{goodsId:item.goodsId,adId:item.adId||null,status:"failed",deleted:false,error:"no_report",message:null};
}
const pre=[];
for(let i=0;i<items.length;i++){
 const r=await runOne(items[i],false,"preflight",i); pre.push(r); console.log("PREFLIGHT_ITEM="+JSON.stringify(r));
 if(!(r.status==="done")){const final={batchId:"batch-delete-"+batchKey,requested:items,writesStarted:false,preflight:{ok:false,results:pre},results:[],succeeded:[],failed:[{...r,phase:"preflight"}],notRun:items.slice(i+1).map(x=>x.goodsId),ok:false}; await fs.writeFile(path.join(batchDir,"batch-report.json"),JSON.stringify(final,null,1),"utf8"); console.log("BATCH_RESULT_JSON="+JSON.stringify(final)); process.exit(r.status==="blocked"?4:5);}
 if(i<items.length-1)await sleep(Number(CFG.preflightDelaySec||2)*1000);
}
if(CFG.confirmBatch!==true){
 const final={batchId:"batch-delete-"+batchKey,requested:items,writesStarted:false,requiresConfirm:"confirmBatch",preflight:{ok:true,results:pre},results:[],succeeded:[],failed:[],notRun:items.map(x=>x.goodsId),ok:false};
 await fs.writeFile(path.join(batchDir,"batch-report.json"),JSON.stringify(final,null,1),"utf8");
 console.log("BATCH_CONFIRM_REQUIRED=confirmBatch");
 console.log("BATCH_RESULT_JSON="+JSON.stringify(final));
 process.exit(3);
}
const results=[];
for(let i=0;i<items.length;i++){
 const r=await runOne(items[i],true,"delete",i); results.push(r); console.log("BATCH_ITEM="+JSON.stringify(r));
 if(!(r.status==="done"&&r.deleted))break;
 if(i<items.length-1)await sleep(Number(CFG.batchDelaySec||15)*1000);
}
const succeeded=results.filter(x=>x.deleted), failed=results.filter(x=>!x.deleted);
const final={batchId:"batch-delete-"+batchKey,requested:items,writesStarted:true,preflight:{ok:true,results:pre},results,succeeded,failed:failed.map(x=>({...x,phase:"delete"})),notRun:items.filter(x=>!results.some(r=>r.goodsId===x.goodsId)).map(x=>x.goodsId),ok:failed.length===0&&succeeded.length===items.length};
await fs.writeFile(path.join(batchDir,"batch-report.json"),JSON.stringify(final,null,1),"utf8"); console.log("BATCH_REPORT="+path.join(batchDir,"batch-report.json")); console.log("BATCH_RESULT_JSON="+JSON.stringify(final)); process.exit(final.ok?0:5);
