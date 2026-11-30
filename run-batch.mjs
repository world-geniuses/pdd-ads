import fs from "node:fs/promises";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const CFG_PATH=process.argv[2];
if(!CFG_PATH){console.error("用法: node run-batch.mjs <config.json>");process.exit(2);}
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
const ids=(CFG.goodsIds||[]).map(String);
if(!ids.length){console.error("goodsIds_missing");process.exit(3);}
const batchDir=path.join(ROOT,"_runs","batch-"+batchKey); await fs.mkdir(batchDir,{recursive:true});
async function runOne(id,confirmCreate,phase,idx){
 const runId="ads-batch-"+batchKey+"-"+phase+"-"+idx;
 const sub={...CFG,mode:"plan-create",goodsId:id,runId,confirmCreate}; delete sub.goodsIds;
 const cfg=path.join(batchDir,phase+"-"+id+".json"); await fs.writeFile(cfg,JSON.stringify(sub,null,1),"utf8");
 const child=spawn(process.execPath,[RUN,cfg],{stdio:"inherit",windowsHide:true});
 await new Promise(r=>child.on("exit",r));
 const reportPath=path.join(ROOT,"_runs",runId,"report.json");
 let s=null; try{s=JSON.parse(await fs.readFile(reportPath,"utf8")).stores[0];}catch{}
 return s?{goodsId:id,status:s.status,created:!!s.created,error:s.error||null,after:s.after||null,message:s.message||null}:{goodsId:id,status:"failed",created:false,error:"no_report",after:null,message:null};
}
const pre=[];
let preOk=true;
for(let i=0;i<ids.length;i++){
 const r=await runOne(ids[i],false,"preflight",i); pre.push(r);
 console.log("PREFLIGHT_ITEM="+JSON.stringify(r));
 if(!(r.status==="done"&&!r.created)){preOk=false;break;}
 if(i<ids.length-1)await sleep(Number(CFG.preflightDelaySec||2)*1000);
}
if(!preOk){
 const failed=pre[pre.length-1];
 const final={batchId:"batch-"+batchKey,requested:ids,writesStarted:false,preflight:{ok:false,results:pre},results:[],succeeded:[],failed:[{...failed,phase:"preflight"}],notRun:ids.filter(x=>x!==failed.goodsId&&!pre.some(p=>p.goodsId===x)),ok:false};
 await fs.writeFile(path.join(batchDir,"batch-report.json"),JSON.stringify(final,null,1),"utf8");
 console.log("BATCH_REPORT="+path.join(batchDir,"batch-report.json"));
 console.log("BATCH_RESULT_JSON="+JSON.stringify(final));
 process.exit(failed.status==="blocked"||failed.status==="needs_user_decision"?4:5);
}
if(CFG.confirmBatch!==true){
 const final={batchId:"batch-"+batchKey,requested:ids,writesStarted:false,requiresConfirm:"confirmBatch",preflight:{ok:true,results:pre},results:[],succeeded:[],failed:[],notRun:ids,ok:false};
 await fs.writeFile(path.join(batchDir,"batch-report.json"),JSON.stringify(final,null,1),"utf8");
 console.log("BATCH_CONFIRM_REQUIRED=confirmBatch");
 console.log("BATCH_RESULT_JSON="+JSON.stringify(final));
 process.exit(3);
}
const results=[];
let ok=true;
for(let i=0;i<ids.length;i++){
 const r=await runOne(ids[i],true,"create",i); results.push(r);
 console.log("BATCH_ITEM="+JSON.stringify(r));
 if(!(r.status==="done"&&r.created)){ok=false;break;}
 if(i<ids.length-1)await sleep(Number(CFG.batchDelaySec||15)*1000);
}
const succeeded=results.filter(x=>x.created);
const failed=results.filter(x=>!x.created);
const final={batchId:"batch-"+batchKey,requested:ids,writesStarted:true,preflight:{ok:true,results:pre},results,succeeded,failed:failed.map(x=>({...x,phase:"create"})),notRun:ids.filter(x=>!results.some(r=>r.goodsId===x)),ok:ok&&succeeded.length===ids.length};
await fs.writeFile(path.join(batchDir,"batch-report.json"),JSON.stringify(final,null,1),"utf8");
console.log("BATCH_REPORT="+path.join(batchDir,"batch-report.json"));
console.log("BATCH_RESULT_JSON="+JSON.stringify(final));
process.exit(final.ok?0:(failed.some(x=>x.status==="blocked"||x.status==="needs_user_decision")?4:5));
