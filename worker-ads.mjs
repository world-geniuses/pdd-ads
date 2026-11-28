const fs=await import("node:fs/promises");
const JOB=globalThis.__JOB||{};
const t0=Date.now();
async function write(obj){const out={...obj,shop:JOB.shop,mode:JOB.mode,elapsedSec:Number(((Date.now()-t0)/1000).toFixed(1))};await fs.writeFile(JOB.resultPath,JSON.stringify(out,null,1),"utf8");return out;}
let task=null,page=null;
async function open(){
 const spaces=await listTaskSpaces();
 const e=spaces.find(s=>String(s.profileName||"")===String(JOB.profile||""))||spaces.find(s=>String(s.name||"").includes(JOB.shop));
 if(!e)throw new Error("space_not_found_for:"+(JOB.profile||JOB.shop));
 task=e.ownership==="user"?await claimTaskSpace(e.id):e.ownership==="agentDelegatedToUser"?await takeOverTaskSpace(e.id):await taskSpace(e.id);
 page=await task.newPage();
}
function today(){return new Date(Date.now()+8*3600*1000).toISOString().slice(0,10);}
function weekAgo(){return new Date(Date.now()+8*3600*1000-6*86400000).toISOString().slice(0,10);}
function urlFor(mode){
 if(mode==="plan-list")return "https://yingxiao.pinduoduo.com/goods/promotion/list";
 if(mode==="report")return "https://yingxiao.pinduoduo.com/goods/report/promotion/overView?beginDate="+(JOB.from||weekAgo())+"&endDate="+(JOB.to||today());
 return "https://yingxiao.pinduoduo.com/mains/promotionOverview";
}
function parse(body){
 const num=(re)=>{const m=body.match(re);return m?m[1]:null;};
 const findings=[];
 for(const line of body.split(/\n+/).map(x=>x.trim()).filter(Boolean)){
  if(/个推广.*(出价过低|手动暂停|预算不足)|余额不足|到达日限额/.test(line) && !/^(余额不足|到达日限额|审核驳回)$/.test(line))findings.push(line.slice(0,200));
 }
 return {balance:num(/总余额 \(元\)\s*([\d,]+\.?\d*)/),todaySpend:num(/今日花费 \(元\)\s*([\d,]+\.?\d*)/),active:num(/推广中\s*(\d+)/),paused:num(/手动暂停\s*(\d+)/),rejected:num(/审核驳回\s*(\d+)/),spend:num(/成交花费\(元\)\s*([\d,]+\.?\d*)/),netRevenue:num(/净交易额\(元\)\s*([\d,]+\.?\d*)/),netRoi:num(/净实际投产比\s*([\d.]+)/),netOrders:num(/净成交笔数\s*(\d+)/),findings:findings.slice(0,20)};
}
try{
 await open();
 const url=urlFor(JOB.mode);
 await page.goto(url,{timeout:60000}).catch(()=>{});
 await page.waitForTimeout(7000);
 const data=await page.evaluate(()=>{
  const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const txt=e=>(e?String(e.innerText||e.textContent||"").replace(/\s+/g," ").trim():"");
  return {url:location.href,title:document.title,body:(document.body.innerText||"").slice(0,20000),
   links:[...document.querySelectorAll("a")].filter(vis).map(a=>({text:txt(a).slice(0,80),href:a.href})).filter(x=>x.href).slice(0,100),
   buttons:[...document.querySelectorAll("button,[role=button]")].filter(vis).map(txt).filter(Boolean).slice(0,80),
   tables:[...document.querySelectorAll("table")].filter(vis).map(t=>txt(t).slice(0,5000)).slice(0,10)};
 });
 const metrics=parse(data.body);
 await write({status:"done",...data,metrics});
 if(JOB.keepOpen)await task.handOff();else await task.finish({keep:[]});
}catch(e){await write({status:"failed",error:String(e&&e.message||e)});try{if(task)await task.finish({keep:[]});}catch{}}
