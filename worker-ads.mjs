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
async function collectPlanRows(pg){
 const map=new Map();
 for(let i=0;i<30;i++){
  const rows=await pg.evaluate(()=>{
   const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
   const txt=e=>(e?String(e.innerText||e.textContent||"").replace(/\s+/g," ").trim():"");
   return [...document.querySelectorAll("tr,[role=row]")].filter(vis).map(tr=>({text:txt(tr).slice(0,4000),cells:[...tr.querySelectorAll("td,th")].map(txt).slice(0,50)})).filter(r=>/商品 ID：\d+/.test(r.text)).slice(0,300);
  });
  let added=false;
  for(const r of rows){const id=(r.text.match(/商品 ID：(\d+)/)||[])[1];if(id&&!map.has(id)){map.set(id,r);added=true;}}
  await pg.evaluate(()=>{const rows=[...document.querySelectorAll("tr,[role=row]")].filter(e=>/商品 ID：\d+/.test(e.innerText||""));const last=rows[rows.length-1];if(last)last.scrollIntoView({block:"end"});window.scrollBy(0,700);});
  await pg.waitForTimeout(500);
  if(!added&&i>5)break;
 }
 return [...map.values()];
}
const PLAN_METRICS=["成交花费(元)","净交易额(元)","净实际投产比","净成交笔数","交易额(元)","实际投产比","总花费(元)","每笔净成交花费(元)","净交易额占比","净成交笔数占比","结算交易额(元)","结算投产比","结算成交笔数","每笔结算成交花费(元)","交易额结算率","订单结算率","成交笔数","每笔成交花费(元)","直接交易额(元)","间接交易额(元)","直接成交笔数","间接成交笔数","曝光量","点击量","询单花费(元)","询单量","平均询单成本(元)","收藏花费(元)","收藏量","平均收藏成本(元)","关注花费(元)","关注量","平均关注成本(元)"];
const REPORT_METRICS=["成交花费(元)","交易额(元)","实际投产比","总花费(元)","净交易额(元)","净实际投产比","净成交笔数","每笔净成交花费(元)","净交易额占比","净成交笔数占比","结算交易额(元)","结算投产比","结算成交笔数","交易额结算率","订单结算率","每笔结算成交花费(元)","成交笔数","每笔成交花费(元)","直接交易额(元)","间接交易额(元)","直接成交笔数","间接成交笔数","曝光量","点击量","询单花费(元)","询单量","平均询单成本(元)","收藏花费(元)","收藏量","平均收藏成本(元)","关注花费(元)","关注量","平均关注成本(元)","推广曝光量"];
function parseReportRows(rows){return (rows||[]).map(r=>{const text=String(r.text||"");const title=(text.match(/商品名：(.+?)\s+商品 ID：/)||[])[1]||null;const goodsId=(text.match(/商品 ID：(\d+)/)||[])[1]||null;const price=(text.match(/拼单价：([\d.]+\s*元)/)||[])[1]||null;const bidType=(text.match(/(稳定成本推广|全店托管)/)||[])[1]||null;const targetRoi=(text.match(/净目标投产比\s+([\d.]+)/)||[])[1]||null;const metrics={};REPORT_METRICS.forEach((name,i)=>{metrics[name]=(r.cells||[])[1+i]||null;});return {goodsId,title,price,bidType,targetRoi,metrics,cells:r.cells||[]};}).filter(x=>x.goodsId);}
function parsePlans(rows){
 return (rows||[]).map(r=>{
  const text=String(r.text||"").replace(/\s+/g," ").trim();
  const goodsId=(text.match(/商品 ID：(\d+)/)||[])[1]||null;
  const title=text.split("商品 ID：")[0].split(/	| {2,}/).map(x=>x.trim()).filter(Boolean).pop()||null;
  const status=["推广受限","推广中","手动暂停","暂停","审核驳回","已删除","余额不足","到达日限额"].find(x=>text.includes(x))||"未知";
  const budget=(text.match(/预算日限额\s*：?\s*([^\s]+(?:\s*元)?|不限)/)||[])[1]||null;
  const roi=(text.match(/净目标投产比\s*：?\s*([\d.]+)/)||[])[1]||null;
  const metrics={};
  PLAN_METRICS.forEach((name,i)=>{metrics[name]=(r.cells||[])[5+i]||null;});
  return {goodsId,title,status,budget,roi,metrics,cells:r.cells||[],text:text.slice(0,1000)};
 }).filter(x=>x.goodsId);
}

async function clickDetail(pg,id){
 return await pg.evaluate((id)=>{
  const t=e=>String(e.innerText||e.textContent||"").trim();
  const tr=[...document.querySelectorAll("tr,[role=row]")].find(x=>t(x).includes(id));
  if(!tr)return false;
  const b=[...tr.querySelectorAll("button,span,div,a")].filter(e=>e.offsetParent&&t(e)==="详情").pop();
  if(b){b.click();return true;} return false;
 },id);
}
async function clickTab(pg,label){
 return await pg.evaluate((label)=>{
  const t=e=>String(e.innerText||e.textContent||"").trim();
  const b=[...document.querySelectorAll("button,span,div,a,[role=tab]")].filter(e=>e.offsetParent&&t(e)===label).pop();
  if(b){b.click();return true;} return false;
 },label);
}
async function readDrawer(pg){
 return await pg.evaluate(()=>{
  const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
  const txt=e=>(e?String(e.innerText||e.textContent||"").replace(/\s+/g," ").trim():"");
  const label=[...document.querySelectorAll("*")].find(e=>vis(e)&&!e.children.length&&txt(e)==="推广详情");
  let el=label;
  for(let i=0;i<10&&el;i++){const x=txt(el);if(x.includes("基本信息")&&x.includes("操作记录"))break;el=el.parentElement;}
  const drawer=el?txt(el):(document.body.innerText||"").slice(-12000);
  return {url:location.href,body:(document.body.innerText||"").slice(-12000),drawer,buttons:[...document.querySelectorAll("button,[role=button]")].filter(vis).map(txt).filter(Boolean).slice(0,60)};
 });
}
function parseDetail(d){
 const b=String(d.drawer||d.body||"");
 const st=(b.match(/基本信息\s+(推广中|推广受限|手动暂停|审核驳回|余额不足|到达日限额)/)||[])[1]||null;
 const tm=b.match(/基本信息\s+(?:推广中|推广受限|手动暂停|审核驳回|余额不足|到达日限额)\s+(.+?)\s+商品 ID：(\d+)/);
 const line=(re)=>{const m=b.match(re);return m?m[1]:null;};
 return {adId:(String(d.url||"").match(/adId=(\d+)/)||[])[1]||null,title:tm?tm[1]:null,goodsId:tm?tm[2]:line(/商品 ID：(\d+)/),category:line(/分类：(.+?)\s+拼单价/),price:line(/拼单价：([\d.]+\s*元)/),budget:line(/预算日限额 \(元\)\s*(不限|[\d.,]+\s*元)/),roi:line(/净目标投产比[\s\S]*?\s([\d.]+)\s+数据总览/),status:st,basic:b.slice(0,1200)};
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

 if(JOB.mode==="plan-detail"){
  await page.goto(urlFor("plan-list"),{timeout:60000}).catch(()=>{});
  await page.waitForTimeout(6000);
  const rows=await collectPlanRows(page);
  const ids=(JOB.goodsIds||[]).map(String);
  const targets=ids.length?rows.filter(r=>ids.includes((r.text.match(/商品 ID：(\d+)/)||[])[1])):rows;
  const details=[];
  for(const r of targets){
   const id=(r.text.match(/商品 ID：(\d+)/)||[])[1];
   await page.goto(urlFor("plan-list"),{timeout:60000}).catch(()=>{});
   await page.waitForTimeout(5000);
   if(!await clickDetail(page,id)){details.push({goodsId:id,error:"detail_button_not_found"});continue;}
   await page.waitForTimeout(5000);
   const d=await readDrawer(page); const item={goodsId:id,...parseDetail(d)};
   for(const tab of ["创意","推广诊断","操作记录"]){
    if(await clickTab(page,tab)){await page.waitForTimeout(3000);const x=await readDrawer(page);item[tab]=String(x.drawer||x.body||"").slice(-5000);}
   }
   details.push(item);
  }
  await write({status:"done",details,planCount:rows.length,detailCount:details.length});
  await task.finish({keep:[]});
 } else {
 const url=urlFor(JOB.mode);
 await page.goto(url,{timeout:60000}).catch(()=>{});
 await page.waitForTimeout(7000);
 const data=await page.evaluate(()=>{
  const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const txt=e=>(e?String(e.innerText||e.textContent||"").replace(/\s+/g," ").trim():"");
  return {url:location.href,title:document.title,body:(document.body.innerText||"").slice(0,20000),
   links:[...document.querySelectorAll("a")].filter(vis).map(a=>({text:txt(a).slice(0,80),href:a.href})).filter(x=>x.href).slice(0,100),
   buttons:[...document.querySelectorAll("button,[role=button]")].filter(vis).map(txt).filter(Boolean).slice(0,80),
   tables:[...document.querySelectorAll("table")].filter(vis).map(t=>txt(t).slice(0,5000)).slice(0,10),
   planRows:[...document.querySelectorAll("tr,[role=row]")].filter(vis).map(tr=>({text:txt(tr).slice(0,4000),cells:[...tr.querySelectorAll("td,th")].map(txt).slice(0,50)})).filter(r=>/商品 ID：\d+/.test(r.text)).slice(0,300)};
 });
 const metrics=parse(data.body);
 const collected=JOB.mode==="plan-list"?await collectPlanRows(page):(data.planRows||[]);
 const plans=parsePlans(collected);
 const reportProducts=JOB.mode==="report"?parseReportRows(data.planRows||[]):[];
 const totalMatch=(data.body||"").match(/合计数据（(\d+) 条）/);
 const total=totalMatch?Number(totalMatch[1]):null;
 await write({status:"done",...data,metrics,plans,reportProducts,planCount:plans.length,reportCount:reportProducts.length,totalDeclared:total,countMatch:total===null?null:(JOB.mode==="report"?total===reportProducts.length:total===plans.length)});
 if(JOB.keepOpen)await task.handOff();else await task.finish({keep:[]});
}
}catch(e){await write({status:"failed",error:String(e&&e.message||e)});try{if(task)await task.finish({keep:[]});}catch{}}
