import fs from "node:fs/promises";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const CFG_PATH=process.argv[2];
if(!CFG_PATH){console.error("用法: node run-batch.mjs <config.json>");process.exit(2);}
const CFG=JSON.parse(await fs.readFile(CFG_PATH,"utf8"));
const SELF=path.dirname(fileURLToPath(import.meta.url));
const RUN=path.join(SELF,"run.mjs");
const stamp=new Date().toISOString().replace(/[-:T]/g,"").slice(0,14);
const ROOT=String(CFG.root||process.env.PDD_ADS_ROOT||path.join(process.cwd(),"ads-output"));
const ids=(CFG.goodsIds||[]).map(String);
if(!ids.length){console.error("goodsIds_missing");process.exit(3);}
const batchDir=ROOT+"/_runs/batch-"+stamp; await fs.mkdir(batchDir,{recursive:true});
const results=[];
for(let i=0;i<ids.length;i++){
 const id=ids[i], runId="ads-batch-"+stamp+"-"+i;
 const sub={...CFG,mode:"plan-create",goodsId:id,goodsIds:undefined,runId,confirmCreate:CFG.confirmCreate===true};
 delete sub.goodsIds;
 const cfg=batchDir+"/"+id+".json"; await fs.writeFile(cfg,JSON.stringify(sub,null,1),"utf8");
 const child=spawn(process.execPath,[RUN,cfg],{stdio:"inherit",windowsHide:true});
 await new Promise(r=>child.on("exit",r));
 const reportPath=ROOT+"/_runs/"+runId+"/report.json";
 let s=null; try{s=JSON.parse(await fs.readFile(reportPath,"utf8")).stores[0];}catch{}
 const r=s?{goodsId:id,status:s.status,created:!!s.created,error:s.error||null,after:s.after||null,message:s.message||null}:{goodsId:id,status:"failed",error:"no_report"};
 results.push(r);
 console.log("BATCH_ITEM="+JSON.stringify(r));
 if(!(s&&s.status==="done"&&s.created))break;
 if(i<ids.length-1)await sleep(Number(CFG.batchDelaySec||15)*1000);
}
const doneIds=new Set(results.map(x=>x.goodsId));
const final={batchId:"batch-"+stamp,requested:ids,results,notRun:ids.filter(x=>!doneIds.has(x)),ok:results.length===ids.length&&results.every(x=>x.status==="done"&&x.created)};
await fs.writeFile(batchDir+"/batch-report.json",JSON.stringify(final,null,1),"utf8");
console.log("BATCH_REPORT="+batchDir+"/batch-report.json");
console.log("BATCH_RESULT_JSON="+JSON.stringify(final));
process.exit(final.ok?0:(results.some(x=>x.status==="blocked"||x.status==="needs_user_decision")?4:5));
