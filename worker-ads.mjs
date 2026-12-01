const fs=await import("node:fs/promises");
const os=await import("node:os");
const path=await import("node:path");
const JOB=globalThis.__JOB||{};
const { recordResult } = await import(new URL("./product-ledger.mjs", import.meta.url).href);
async function logLedger(action,targetId,before,after,result,goodsName){if(!JOB.ledgerRoot||!JOB.goodsId)return null;try{return await recordResult({root:JOB.ledgerRoot,skill:"pdd-ads",shop:JOB.shop,goodsId:JOB.goodsId,goodsName:goodsName||"",action,targetId,target:"推广计划",before,after,result,runId:JOB.runId,evidence:JOB.resultPath});}catch(e){return {error:String(e&&e.message||e)};}}
const t0=Date.now();
async function write(obj){const out={...obj,shop:JOB.shop,mode:JOB.mode,elapsedSec:Number(((Date.now()-t0)/1000).toFixed(1))};await fs.writeFile(JOB.resultPath,JSON.stringify(out,null,1),"utf8");return out;}
let task=null,page=null;
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
function spaceKey(s){let h=0;for(const c of String(s||""))h=(h*31+c.codePointAt(0))>>>0;return h.toString(36);}
async function withProfileLock(fn){
 const dir=path.join(os.tmpdir(),"pdd-ads-space-lock-"+spaceKey(JOB.profile));
 const deadline=Date.now()+90000;
 for(;;){
  try{await fs.mkdir(dir);break;}catch(e){
   if(e.code!=="EEXIST")throw e;
   let st=null;try{st=await fs.stat(dir);}catch{}
   if(st&&Date.now()-st.mtimeMs>120000){await fs.rm(dir,{recursive:true,force:true});continue;}
   if(Date.now()>deadline)throw new Error("space_create_lock_timeout:"+JOB.profile);
   await sleep(400);
  }
 }
 try{return await fn();}finally{await fs.rm(dir,{recursive:true,force:true}).catch(()=>{});}
}
async function ensurePage(){
 page=(await task.pages())[0]||null;
 if(!page)page=await task.newPage();
 if(!page)throw new Error("space_page_create_failed");
 await page.goto("about:blank",{timeout:15000});
 return page;
}
async function open(){
 const ps=await profiles();
 const prof=ps.find(x=>String(x.name||"")===String(JOB.profile||""));
 if(!prof)throw new Error("shop_not_logged_in:"+(JOB.profile||""));
 if(JOB.spaceName){
  const spaces=await listTaskSpaces();
  const hit=spaces.find(x=>String(x.name||"")===String(JOB.spaceName)&&String(x.profileName||"")===String(JOB.profile||"")&&String(x.ownership)==="agent");
  if(hit){task=await taskSpace(hit.id);await ensurePage();return;}
  await withProfileLock(async()=>{
   const again=await listTaskSpaces();
   const row=again.find(x=>String(x.name||"")===String(JOB.spaceName)&&String(x.profileName||"")===String(JOB.profile||"")&&String(x.ownership)==="agent");
   task=row?await taskSpace(row.id):await taskSpace(JOB.spaceName,{profileId:prof.id});
   await ensurePage();
  });
  return;
 }
 const spaces=await listTaskSpaces();
 const entry=spaces.find(x=>String(x.name||"").startsWith("pdd-ads-main")&&String(x.profileName||"")===String(JOB.profile||"")&&String(x.ownership)==="agent");
 if(entry)task=await taskSpace(entry.id);
 else task=await taskSpace("pdd-ads-main-"+Date.now(),{profileId:prof.id});
 page=(await task.pages())[0]||await task.newPage();
}
async function closeTask(){if(!task)return;if(JOB.cleanupSpace===true){await task.finish({keep:[]});return;}if(JOB.keepOpen==="user")await task.handOff();else if(JOB.keepOpen===false)await task.finish({keep:[]});}
function today(){return new Date(Date.now()+8*3600*1000).toISOString().slice(0,10);}
function weekAgo(){return new Date(Date.now()+8*3600*1000-6*86400000).toISOString().slice(0,10);}
function urlFor(mode){
 if(mode==="plan-list")return "https://yingxiao.pinduoduo.com/goods/promotion/list";
 if(mode==="report")return "https://yingxiao.pinduoduo.com/goods/report/promotion/overView?beginDate="+(JOB.from||weekAgo())+"&endDate="+(JOB.to||today());
 return "https://yingxiao.pinduoduo.com/mains/promotionOverview";
}

async function createOpen(pg){
 await pg.goto("https://yingxiao.pinduoduo.com/goods/promotion/list",{timeout:60000}); await pg.waitForTimeout(6000);
 for(let attempt=0;attempt<5;attempt++){
  const ready=await pg.evaluate(()=>!![...document.querySelectorAll("input")].find(e=>e.offsetParent&&(e.placeholder||"").includes("商品名/ID")));
  if(ready)return;
  await pg.evaluate(()=>{const t=e=>String(e.innerText||e.textContent||"").trim();const b=[...document.querySelectorAll("button,span,div,a")].filter(e=>e.offsetParent&&t(e)==="添加推广商品").pop();if(b)b.click();});
  await pg.waitForTimeout(4000);
  await checkLogin(pg);
 }
 throw new Error("create_dialog_not_found");
}
async function createSelect(pg,id){
 for(let attempt=0;attempt<5;attempt++){
  const filled=await pg.evaluate((id)=>{const i=[...document.querySelectorAll("input")].find(e=>e.offsetParent&&(e.placeholder||"").includes("商品名/ID"));if(!i)return false;const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;set.call(i,id);i.dispatchEvent(new Event("input",{bubbles:true}));const b=[...document.querySelectorAll("button,span,div,a")].filter(e=>e.offsetParent&&String(e.innerText||e.textContent||"").trim()==="查询").pop();if(b)b.click();return true;},id);
  if(!filled){await pg.waitForTimeout(1500);continue;}
  await pg.waitForTimeout(5000);
  const picked=await pg.evaluate((id)=>{const t=e=>String(e.innerText||e.textContent||"").trim();const row=[...document.querySelectorAll("div,li,tr")].filter(e=>e.offsetParent&&t(e).includes(id)).sort((a,b)=>t(a).length-t(b).length)[0];if(!row)return false;let n=row;for(let i=0;i<8&&n;i++){const cb=n.querySelector("input[type=checkbox]");if(cb){if(!cb.checked)cb.click();return true;}n=n.parentElement;}return false;},id);
  if(picked){await pg.waitForTimeout(2500);return true;}
  await pg.waitForTimeout(1500);
 }
 return false;
}
async function readCreateProduct(pg,id){
 return await pg.evaluate((id)=>{const t=e=>String(e.innerText||e.textContent||"").replace(/\s+/g," ").trim();const row=[...document.querySelectorAll("div,li,tr")].filter(e=>e.offsetParent&&t(e).includes(id)&&t(e).includes("净目标投产比")).sort((a,b)=>t(a).length-t(b).length)[0];return row?{text:t(row)}:null;},id);
}
async function setCreateBudget(pg,gid,budget){
 for(let attempt=0;attempt<5;attempt++){
  const hasPopover=await pg.evaluate(()=>{const vis=x=>{const r=x.getBoundingClientRect();return r.width>0&&r.height>0};const t=x=>String(x.innerText||x.textContent||"").replace(/\s+/g," ").trim();return [...document.querySelectorAll("div")].some(x=>vis(x)&&t(x).includes("预算日限额")&&t(x).includes("确定"));});
  if(!hasPopover){
   const opened=await pg.evaluate((gid)=>{const el=[...document.querySelectorAll('[data-testid^="create_goods_max_cost_edit_"]')].filter(x=>x.offsetParent&&String(x.getAttribute("data-testid")||"").includes(gid)).pop();if(el){el.click();return true;}return false;},gid);
   if(!opened){await pg.waitForTimeout(1200);continue;}
   await pg.waitForTimeout(1500);
  }
  const res=await pg.evaluate((v)=>{
   const vis=x=>{const r=x.getBoundingClientRect();return r.width>0&&r.height>0};
   const t=x=>String(x.innerText||x.textContent||"").replace(/\s+/g," ").trim();
   const box=[...document.querySelectorAll("div")].filter(x=>vis(x)&&t(x).includes("预算日限额")&&t(x).includes("确定")).sort((a,b)=>t(a).length-t(b).length)[0];
   if(!box)return {ok:false,error:"budget_popover_not_found"};
   if(String(v)==="不限"){const el=[...box.querySelectorAll("span,[class*=noLimit]")].filter(x=>vis(x)&&t(x)==="不限").pop();if(el)el.click();}
   else{const i=[...box.querySelectorAll("input")].find(x=>vis(x)&&x.type==="text");if(!i)return {ok:false,error:"budget_input_not_found"};const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;set.call(i,String(v));i.dispatchEvent(new Event("input",{bubbles:true}));i.dispatchEvent(new Event("change",{bubbles:true}));}
   return {ok:true};
  },budget);
  if(!res.ok){await pg.waitForTimeout(1000);continue;}
  await pg.waitForTimeout(500);
  const clicked=await pg.evaluate(()=>{const vis=x=>{const r=x.getBoundingClientRect();return r.width>0&&r.height>0};const t=x=>String(x.innerText||x.textContent||"").replace(/\s+/g," ").trim();const box=[...document.querySelectorAll("div")].filter(x=>vis(x)&&t(x).includes("预算日限额")&&t(x).includes("确定")).sort((a,b)=>t(a).length-t(b).length)[0];const b=box?[...box.querySelectorAll("button,span,div")].filter(x=>vis(x)&&t(x)==="确定").pop():null;if(b){b.click();return true;}return false;});
  await pg.waitForTimeout(1500);
  if(clicked)return true;
  await pg.waitForTimeout(800);
 }
 return false;
}
async function openRoi(pg,id){
 for(let i=0;i<3;i++){
  const has=await pg.evaluate(()=>!![...document.querySelectorAll("input")].find(x=>x.offsetParent&&x.placeholder==="请输入"&&x.value));
  if(has)return true;
  const clicked=await pg.evaluate((id)=>{const el=[...document.querySelectorAll('[data-testid^="editBid_"]')].filter(e=>e.offsetParent&&String(e.getAttribute("data-testid")||"").includes(id)).pop();if(el){el.click();return true;}return false;},id);
  if(!clicked){await pg.waitForTimeout(1200);continue;}
  await pg.waitForTimeout(1800);
 }
 return await pg.evaluate(()=>!![...document.querySelectorAll("input")].find(x=>x.offsetParent&&x.placeholder==="请输入"&&x.value));
}
async function readRoi(pg,original){
 const setVal=async(v)=>pg.evaluate((v)=>{const i=[...document.querySelectorAll("input")].find(e=>e.offsetParent&&e.placeholder==="请输入"&&e.value);if(!i)return null;const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;set.call(i,String(v));i.dispatchEvent(new Event("input",{bubbles:true}));i.dispatchEvent(new Event("change",{bubbles:true}));i.dispatchEvent(new Event("blur",{bubbles:true}));return i.value;},v);
 const errors={};
 let ready=false;
 for(let i=0;i<15;i++){ready=await pg.evaluate(()=>!![...document.querySelectorAll("input")].find(e=>e.offsetParent&&e.placeholder==="请输入"&&e.value));if(ready)break;await pg.waitForTimeout(200);}
 if(!ready)return null;
 const typeVal=async(v)=>{const r=await pg.evaluate(()=>{const i=[...document.querySelectorAll("input")].find(e=>e.offsetParent&&e.placeholder==="请输入"&&e.value);if(!i)return null;const b=i.getBoundingClientRect();return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)};});if(!r)return false;await pg.mouse.click(r.x,r.y);await pg.keyboard.press("Control+A");await pg.keyboard.type(String(v));await pg.keyboard.press("Tab");return true;};
 const readErr=(src)=>pg.evaluate((s)=>{const re=new RegExp(s);const b=document.body.innerText||"";return b.split(String.fromCharCode(10)).map(x=>x.trim()).filter(x=>re.test(x)).slice(-3);},src);
 const probe=async(v,src)=>{await typeVal(String(v));const deadline=Date.now()+3000;while(Date.now()<deadline){const lines=await readErr(src);if(lines.length)return lines;await pg.waitForTimeout(200);}return [];};
 let lowLines=await probe("0.1","需 ≥|净目标投产比需");
 let highLines=await probe("1000","降低至|及以下");
 if(!lowLines.length) lowLines=await probe("0.1","需 ≥|净目标投产比需");
 if(!highLines.length) highLines=await probe("1000","降低至|及以下");
 errors.low=lowLines; errors.high=highLines;
 const invalidConfirm=await pg.evaluate(()=>{const t=e=>String(e.innerText||e.textContent||"").trim();const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};const box=[...document.querySelectorAll("div")].filter(e=>vis(e)&&t(e).includes("预计曝光")&&t(e).includes("确定")).sort((a,b)=>t(a).length-t(b).length)[0];const b=box?[...box.querySelectorAll("button,span,div")].filter(e=>e.offsetParent&&t(e)==="确定").pop():null;const pc=String(b&&b.parentElement&&b.parentElement.className||"");return b?{disabled:!!b.disabled||b.getAttribute("aria-disabled")==="true"||String(b.className||"").includes("disabled")||pc.includes("disabled"),className:String(b.className||""),aria:b.getAttribute("aria-disabled"),parentClass:pc}:null;});
 await setVal(original); await pg.waitForTimeout(800);
 const meta=await pg.evaluate(()=>{const t=e=>String(e.innerText||e.textContent||"").replace(/\s+/g," ").trim();const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};let box=[...document.querySelectorAll("div")].filter(e=>vis(e)&&t(e).includes("预计曝光")&&t(e).includes("确定")).sort((a,b)=>t(a).length-t(b).length)[0];for(let i=0;i<8&&box;i++){if(t(box).includes("净目标投产比"))break;box=box.parentElement;}const input=[...document.querySelectorAll("input")].find(e=>e.offsetParent&&e.placeholder==="请输入"&&e.value);const btn=(label)=>{const b=[...(box||document).querySelectorAll("button,span,div")].filter(e=>e.offsetParent&&t(e)===label).pop();return b?{disabled:!!b.disabled||String(b.className||"").includes("disabled")}:null;};const sw=[...(box||document).querySelectorAll("[role=switch],button[aria-checked],input[type=checkbox]")].filter(e=>e.offsetParent).pop();return {raw:box?t(box):"",inputValue:input?input.value:null,confirm:btn("确定"),cancel:btn("取消"),moreLink:[...document.querySelectorAll("span,a")].some(e=>e.offsetParent&&t(e)==="了解更多"),switchChecked:sw?(sw.getAttribute("aria-checked")||String(sw.checked)):null};});
 const lines=(meta.raw||"").split(String.fromCharCode(10)).map(x=>x.trim()).filter(Boolean);
 const suggestions=[]; const re=/([\d.]+)\s+([\d.]+)\s+预计曝光\s*([+\-]?[\d.]+)(%?)\s*~\s*([+\-]?[\d.]+)(%?)/g; let m;
 while((m=re.exec(meta.raw||""))) suggestions.push({roi:Number(m[2]),baseRoi:Number(m[1]),exposureMin:Number(m[3]),exposureMax:Number(m[5]),exposureUnit:m[4]||m[6]||""});
 const low=(errors.low.join(" ").match(/需 ≥\s*([\d.]+)/)||[])[1]||(meta.raw.match(/需 ≥\s*([\d.]+)/)||[])[1]||null;
 const high=(errors.high.join(" ").match(/降低至\s*([\d.]+)\s*及以下/)||[])[1]||(meta.raw.match(/降低至\s*([\d.]+)\s*及以下/)||[])[1]||null;
 const note=(meta.raw.match(/\* 预估数据[\s\S]*?绝对值数据/)||[])[0]||null;
 const desc=(meta.raw.match(/功能生效中；[^0-9]*|开启享系统智能出价[^0-9]*/)||[])[0]?.trim()||null;
 const error=[...errors.low,...errors.high].join(" ")||null;
 return {title:"净目标投产比",helpIcon:meta.raw.includes("净目标投产比"),error,errorMoreLink:(meta.moreLink||(error&&error.includes("降低至")))?"了解更多":null,currentValue:meta.inputValue,validRange:{min:low?Number(low):null,max:high?Number(high):null},errors,suggestions:suggestions.map(x=>({...x,selected:false})),fastStart:{enabled:meta.switchChecked==="true",switchText:meta.raw.includes("切换")?"切换":null,description:desc},note,buttons:{confirm:meta.confirm,confirmAtInvalid:invalidConfirm,cancel:meta.cancel},rawText:meta.raw};
}

async function setFastStart(pg,gid,desired){
 const sel='[data-testid="bidPop-'+gid+'-assist-switch"]';
 const state=()=>pg.evaluate((sel)=>{const el=document.querySelector(sel);if(!el)return null;const aria=el.getAttribute("aria-checked");if(aria==="true")return true;if(aria==="false")return false;const cls=String(el.className||"");return /(^|\s)(checked|anq-switch-checked)(\s|$)/.test(cls)&&!/unchecked/.test(cls);},sel);
 for(let attempt=0;attempt<4;attempt++){
  const before=await state();
  if(before===null){await openRoi(pg,gid);await pg.waitForTimeout(1500);continue;}
  if(before===desired)return true;
  const clicked=await pg.evaluate((sel)=>{const el=document.querySelector(sel);if(el){el.click();return true;}return false;},sel);
  if(!clicked){await openRoi(pg,gid);await pg.waitForTimeout(1000);continue;}
  await pg.waitForTimeout(1500);
  await pg.evaluate((desired)=>{const t=x=>String(x.innerText||x.textContent||"").trim();const label=desired?"确定开启":"确定关闭";const b=[...document.querySelectorAll("button,span,div")].filter(x=>x.offsetParent&&t(x)===label).pop();if(b)b.click();},desired);
  await pg.waitForTimeout(2000);
  if((await state())===desired)return true;
  await openRoi(pg,gid);
  await pg.waitForTimeout(1000);
 }
 return false;
}
async function checkLogin(pg){
 const x=await pg.evaluate(()=>({url:location.href,title:document.title,body:(document.body.innerText||"").slice(0,4000)}));
 const loginUrl=/login|passport|signin/i.test(x.url);
 const loginPage=/扫码登录|账号登录|请登录/.test(x.body)&&!/商品推广|推广数据|商家后台/.test(x.body);
 if(loginUrl||loginPage)throw new Error("login_required:"+x.url);
}
async function searchPlan(pg,id){
 await checkLogin(pg);
 const ok=await pg.evaluate((id)=>{const i=[...document.querySelectorAll("input")].find(x=>x.offsetParent&&(x.placeholder||"").includes("推广名称/商品名称"));if(!i)return false;const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;set.call(i,String(id));i.dispatchEvent(new Event("input",{bubbles:true}));const b=[...document.querySelectorAll("button,span,div,a")].filter(x=>x.offsetParent&&String(x.innerText||x.textContent||"").trim()==="查询").pop();if(b)b.click();return true;},id);
 await pg.waitForTimeout(5000); return ok;
}
async function findSwitchByScroll(pg,adId){
 await pg.evaluate(()=>window.scrollTo(0,0));
 await pg.waitForTimeout(1000);
 for(let i=0;i<40;i++){
  const found=await pg.evaluate((aid)=>{const el=document.querySelector('[data-testid="adStatusSwitch-'+aid+'"]');if(el){el.scrollIntoView({block:"center"});return true;}const sw=[...document.querySelectorAll("[data-testid^=adStatusSwitch]")];const last=sw[sw.length-1];if(last)last.scrollIntoView({block:"end"});window.scrollBy(0,500);return false;},adId);
  if(found){await pg.waitForTimeout(800);return true;}
  await pg.waitForTimeout(500);
 }
 return false;
}
async function collectPlanRows(pg){
 const map=new Map();
 const readRows=()=>pg.evaluate(()=>{
   const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
   const txt=e=>(e?String(e.innerText||e.textContent||"").replace(/\s+/g," ").trim():"");
   return [...document.querySelectorAll("tr,[role=row]")].filter(vis).map(tr=>({text:txt(tr),cells:[...tr.querySelectorAll("td,th")].map(txt),switchId:(tr.querySelector("[data-testid^=adStatusSwitch]")||{}).getAttribute?tr.querySelector("[data-testid^=adStatusSwitch]").getAttribute("data-testid"):null,dataAdId:tr.getAttribute("data-adid")||(tr.querySelector("[data-adid]")||{}).getAttribute?.("data-adid")||null})).filter(r=>/商品 ID：\d+/.test(r.text));
  });
 for(let i=0;i<30;i++){
  const rows=await readRows();
  let added=false;
  for(const r of rows){const id=(r.text.match(/商品 ID：(\d+)/)||[])[1];if(id&&!map.has(id)){map.set(id,r);added=true;}}
  await pg.evaluate(()=>{const rows=[...document.querySelectorAll("tr,[role=row]")].filter(e=>/商品 ID：\d+/.test(e.innerText||""));const last=rows[rows.length-1];if(last)last.scrollIntoView({block:"end"});window.scrollBy(0,700);});
  await pg.waitForTimeout(500);
  if(!added&&i>5)break;
 }
 for(let k=0;k<2;k++){
  await pg.evaluate(()=>{const rows=[...document.querySelectorAll("tr,[role=row]")].filter(e=>/商品 ID：\d+/.test(e.innerText||""));const last=rows[rows.length-1];if(last)last.scrollIntoView({block:"end"});window.scrollBy(0,900);});
  await pg.waitForTimeout(800);
  const rows=await readRows();
  const has=x=>!!(x&&(x.switchId||x.dataAdId));
  for(const r of rows){const id=(r.text.match(/商品 ID：(\d+)/)||[])[1];if(!id)continue;const old=map.get(id);if(!old){map.set(id,r);continue;}if(!has(old)&&has(r))map.set(id,r);}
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
  const status=["审核中","审核通过","推广受限","推广中","手动暂停","暂停","审核驳回","已删除","余额不足","到达日限额"].find(x=>text.includes(x))||"未知";
  const budget=(text.match(/预算日限额\s*：?\s*([^\s]+(?:\s*元)?|不限)/)||[])[1]||null;
  const roi=(text.match(/净目标投产比\s*：?\s*([\d.]+)/)||[])[1]||null;
  const metrics={};
  PLAN_METRICS.forEach((name,i)=>{metrics[name]=(r.cells||[])[5+i]||null;});
  const adId=(r.dataAdId||null)||(r.switchId?String(r.switchId).replace("adStatusSwitch-",""):null)||((text.match(/adId[=:](\d+)/)||[])[1]||null);
  return {goodsId,adId,adIdUnavailable:!adId,title,status,budget,roi,metrics,cells:r.cells||[],text};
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
  const drawer=el?txt(el):(document.body.innerText||"");
  return {url:location.href,body:(document.body.innerText||""),drawer,buttons:[...document.querySelectorAll("button,[role=button]")].filter(vis).map(txt).filter(Boolean)};
 });
}
function parseDetail(d){
 const b=String(d.drawer||d.body||"");
 const st=(b.match(/基本信息\s+(推广中|推广受限|手动暂停|审核驳回|余额不足|到达日限额)/)||[])[1]||null;
 const tm=b.match(/基本信息\s+(?:推广中|推广受限|手动暂停|审核驳回|余额不足|到达日限额)\s+(.+?)\s+商品 ID：(\d+)/);
 const line=(re)=>{const m=b.match(re);return m?m[1]:null;};
 return {adId:(String(d.url||"").match(/adId=(\d+)/)||[])[1]||null,title:tm?tm[1]:null,goodsId:tm?tm[2]:line(/商品 ID：(\d+)/),category:line(/分类：(.+?)\s+拼单价/),price:line(/拼单价：([\d.]+\s*元)/),budget:line(/预算日限额 \(元\)\s*(不限|[\d.,]+\s*元)/),roi:line(/净目标投产比[\s\S]*?\s([\d.]+)\s+数据总览/),status:st,basic:b};
}
function parse(body){
 const num=(re)=>{const m=body.match(re);return m?m[1]:null;};
 const findings=[];
 for(const line of body.split(/\n+/).map(x=>x.trim()).filter(Boolean)){
  if(/个推广.*(出价过低|手动暂停|预算不足)|余额不足|到达日限额/.test(line) && !/^(余额不足|到达日限额|审核驳回)$/.test(line))findings.push(line);
 }
 return {balance:num(/总余额 \(元\)\s*([\d,]+\.?\d*)/),todaySpend:num(/今日花费 \(元\)\s*([\d,]+\.?\d*)/),active:num(/推广中\s*(\d+)/),paused:num(/手动暂停\s*(\d+)/),rejected:num(/审核驳回\s*(\d+)/),spend:num(/成交花费\(元\)\s*([\d,]+\.?\d*)/),netRevenue:num(/净交易额\(元\)\s*([\d,]+\.?\d*)/),netRoi:num(/净实际投产比\s*([\d.]+)/),netOrders:num(/净成交笔数\s*(\d+)/),findings};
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
    if(await clickTab(page,tab)){await page.waitForTimeout(3000);const x=await readDrawer(page);item[tab]=String(x.drawer||x.body||"");}
   }
   details.push(item);
  }
  await write({status:"done",details,planCount:rows.length,detailCount:details.length});
  await closeTask();
 }

 else if(JOB.mode==="plan-pause"||JOB.mode==="plan-resume"){
  if(!JOB.goodsId)throw new Error("goodsId_required");
  await page.goto(urlFor("plan-list"),{timeout:60000}); await page.waitForTimeout(6000);
  await searchPlan(page,JOB.goodsId);
  const rows0=await collectPlanRows(page); const plans0=parsePlans(rows0);
  const hit0=plans0.find(x=>x.goodsId===String(JOB.goodsId));
  if(!hit0)throw new Error("plan_not_found:"+JOB.goodsId);
  const target=JOB.mode==="plan-pause"?"手动暂停":"推广中";
  if(JOB.confirmWrite!==true){await write({status:"needs_user_input",mode:JOB.mode,operation:JOB.mode,goodsId:JOB.goodsId,adId:hit0.adId||JOB.adId||null,before:hit0.status,current:{status:hit0.status,budget:hit0.budget,roi:hit0.roi},requested:{action:JOB.mode},willWrite:false,message:"预览：未执行；确认后加 confirmWrite:true"});await closeTask();process.exit(0);}
  if(hit0.status===target){await write({status:"done",mode:JOB.mode,operation:JOB.mode,goodsId:JOB.goodsId,before:hit0.status,after:hit0.status,noop:true});await closeTask();process.exit(0);}
  const rowRect=await page.evaluate((gid)=>{const t=x=>String(x.innerText||x.textContent||"").trim();const row=[...document.querySelectorAll("tr,[role=row]")].find(x=>x.offsetParent&&t(x).includes(gid));if(!row)return null;row.scrollIntoView({block:"center"});const r=row.getBoundingClientRect();return {x:Math.round(r.x+20),y:Math.round(r.y+r.height/2)};},JOB.goodsId);
  await page.waitForTimeout(1500);
  if(rowRect)await page.mouse.move(rowRect.x,rowRect.y);
  await page.waitForTimeout(1500);
  if(JOB.adId)await findSwitchByScroll(page,JOB.adId);
  const info=await page.evaluate((gid,aid)=>{const t=x=>String(x.innerText||x.textContent||"").trim();let sw=aid?document.querySelector('[data-testid="adStatusSwitch-'+aid+'"]'):null;if(!sw){const tr=[...document.querySelectorAll("tr,[role=row]")].find(x=>t(x).includes(gid));sw=tr?[...tr.querySelectorAll("[data-testid^=adStatusSwitch]")][0]:null;}if(!sw)return null;const ad=sw.getAttribute("data-testid").replace("adStatusSwitch-","");sw.click();return {ad};},JOB.goodsId,JOB.adId);
  if(!info){const dbg=await page.evaluate(()=>({url:location.href,switches:[...document.querySelectorAll("[data-testid^=adStatusSwitch]")].map(x=>({id:x.getAttribute("data-testid"),vis:!!x.offsetParent,cls:String(x.className||"")})),tail:(document.body.innerText||"").slice(-1200)}));throw new Error("status_switch_not_found:"+JSON.stringify(dbg));}
  await page.waitForTimeout(1500);
  if(JOB.mode==="plan-pause")await page.evaluate(()=>{const t=x=>String(x.innerText||x.textContent||"").trim();const b=[...document.querySelectorAll("button,span,div")].filter(x=>x.offsetParent&&t(x)==="确定暂停").pop();if(b)b.click();});
  else await page.evaluate(()=>{const t=x=>String(x.innerText||x.textContent||"").trim();for(const label of ["确定开启","确定恢复","恢复推广","确定"]){const b=[...document.querySelectorAll("button,span,div")].filter(x=>x.offsetParent&&t(x)===label).pop();if(b){b.click();return;}}});
  await page.waitForTimeout(3000);
  await searchPlan(page,JOB.goodsId);
  await page.waitForTimeout(2000);
  const rows1=await collectPlanRows(page); const plans1=parsePlans(rows1);
  const hit1=plans1.find(x=>x.goodsId===String(JOB.goodsId))||null;
  const body=await page.evaluate(()=>document.body.innerText||"");
  const limited=/操作频繁|稍后再尝试/.test(body);
  await write({status:limited?"rate_limited":(hit1&&hit1.status===target?"done":"unknown"),mode:JOB.mode,operation:JOB.mode,goodsId:JOB.goodsId,adId:info.ad,before:hit0.status,after:hit1?hit1.status:null,noop:false,message:limited?"操作频繁，请稍后再尝试":(hit1?`状态：${hit1.status}`:"未回读到计划")});
  await logLedger(JOB.mode==="plan-pause"?"ads-pause":"ads-resume",info.ad,{status:hit0.status},hit1?{status:hit1.status}:null,limited?"failed":(hit1&&hit1.status===target?"success":"unknown"),hit0.title);
  await closeTask();process.exit(0);
 }

 else if(JOB.mode==="plan-budget"){
  if(!JOB.goodsId||JOB.budget===undefined)throw new Error("goodsId_and_budget_required");
  await page.goto(urlFor("plan-list"),{timeout:60000}); await page.waitForTimeout(6000); await searchPlan(page,JOB.goodsId);
  const rows0=await collectPlanRows(page); const plans0=parsePlans(rows0); const hit0=plans0.find(x=>x.goodsId===String(JOB.goodsId));
  if(!hit0)throw new Error("plan_not_found:"+JOB.goodsId);
  const before={status:hit0.status,budget:hit0.budget,roi:hit0.roi};
  if(JOB.confirmWrite!==true){await write({status:"needs_user_input",mode:"plan-budget",operation:"plan-budget",goodsId:JOB.goodsId,adId:hit0.adId||JOB.adId||null,before,current:{budget:hit0.budget,roi:hit0.roi},requested:{budget:JOB.budget},willWrite:false,message:"预览：未执行；确认后加 confirmWrite:true"});await closeTask();process.exit(0);}
  const opened=await page.evaluate((gid)=>{const t=x=>String(x.innerText||x.textContent||"").trim();const tr=[...document.querySelectorAll("tr,[role=row]")].find(x=>t(x).includes(gid));if(!tr)return false;const b=tr.querySelector("[data-testid=editBudget1],[class*=DayLimitPop_triggerNode]");if(b){b.click();return true;}return false;},JOB.goodsId);
  if(!opened)throw new Error("budget_editor_not_found");
  await page.waitForTimeout(1500);
  const current=await page.evaluate(()=>{const i=[...document.querySelectorAll("input")].find(x=>x.offsetParent&&x.type==="text"&&!String(x.placeholder||"").includes("推广名称")&&x.placeholder!=="开始日期"&&(x.value==="不限"||/^\d+(\.\d+)?$/.test(x.value)||x.placeholder==="不限"));return i?i.value:null;});
  const setv=await page.evaluate((v)=>{if(String(v)==="不限"){const el=[...document.querySelectorAll("span,[class*=noLimit]")].filter(x=>x.offsetParent&&String(x.innerText||x.textContent||"").trim()==="不限").pop();if(el){el.click();return "不限";}return null;}const i=[...document.querySelectorAll("input")].find(x=>x.offsetParent&&x.type==="text"&&!String(x.placeholder||"").includes("推广名称")&&x.placeholder!=="开始日期"&&(x.value==="不限"||/^\d+(\.\d+)?$/.test(x.value)||x.placeholder==="不限"));if(!i)return null;const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;set.call(i,String(v));i.dispatchEvent(new Event("input",{bubbles:true}));i.dispatchEvent(new Event("change",{bubbles:true}));return i.value;},JOB.budget);
  await page.waitForTimeout(500);
  await page.evaluate(()=>{const t=x=>String(x.innerText||x.textContent||"").trim();const b=[...document.querySelectorAll("button")].filter(x=>x.offsetParent&&t(x)==="确定");const pick=b.find(x=>String(x.className||"").includes("anq-btn-primary"))||b.pop();if(pick)pick.click();});
  await page.waitForTimeout(3000);
  await searchPlan(page,JOB.goodsId);
  await page.waitForTimeout(2000);
  const rows1=await collectPlanRows(page); const plans1=parsePlans(rows1); const hit1=plans1.find(x=>x.goodsId===String(JOB.goodsId))||null;
  const wantB=String(JOB.budget)==="不限"?"不限":Number(JOB.budget);
  const gotB=hit1?.budget;
  const appliedB=wantB==="不限"?gotB==="不限":(gotB!=null&&Number(String(gotB).replace(/[^\d.]/g,""))===wantB);
  await write({status:appliedB?"done":"failed",error:appliedB?null:"budget_not_applied",mode:"plan-budget",operation:"plan-budget",goodsId:JOB.goodsId,adId:hit0.adId||JOB.adId||null,requested:{budget:JOB.budget},current,before,after:hit1?{status:hit1.status,budget:hit1.budget,roi:hit1.roi}:null,message:appliedB?`预算：${hit1.budget}`:`预算未生效，当前仍为 ${gotB||"未知"}`});
  await logLedger("ads-budget",hit0.adId||JOB.adId||null,before,hit1?{status:hit1.status,budget:hit1.budget,roi:hit1.roi}:null,appliedB?"success":"failed",hit1?.title||hit0.title);
  await closeTask();process.exit(0);
 }

 else if(JOB.mode==="plan-roi"){
  if(!JOB.goodsId||JOB.roi===undefined)throw new Error("goodsId_and_roi_required");
  await page.goto(urlFor("plan-list"),{timeout:60000}); await page.waitForTimeout(6000); await searchPlan(page,JOB.goodsId);
  const rows0=await collectPlanRows(page); const plans0=parsePlans(rows0); const hit0=plans0.find(x=>x.goodsId===String(JOB.goodsId));
  if(!hit0)throw new Error("plan_not_found:"+JOB.goodsId);
  const before={status:hit0.status,budget:hit0.budget,roi:hit0.roi};
  const opened=await page.evaluate((gid)=>{const el=[...document.querySelectorAll('[data-testid^="editBid_"]')].filter(x=>x.offsetParent&&String(x.getAttribute("data-testid")||"").includes(gid)).pop();if(el){el.click();return true;}return false;},JOB.goodsId);
  if(!opened)throw new Error("roi_editor_not_found");
  await page.waitForTimeout(1500);
  let roiEditor = await readRoi(page, hit0.roi).catch(() => null);
  let rmin = roiEditor && roiEditor.validRange ? roiEditor.validRange.min : null;
  let rmax = roiEditor && roiEditor.validRange ? roiEditor.validRange.max : null;
  if (!roiEditor || (rmin == null && rmax == null)) {
    await page.evaluate(()=>{const t=x=>String(x.innerText||x.textContent||"").trim();const b=[...document.querySelectorAll("button")].filter(x=>x.offsetParent&&t(x)==="取消").pop();if(b)b.click();});
    await page.waitForTimeout(800);
    const reopened=await page.evaluate((gid)=>{const el=[...document.querySelectorAll('[data-testid^="editBid_"]')].filter(x=>x.offsetParent&&String(x.getAttribute("data-testid")||"").includes(gid)).pop();if(el){el.click();return true;}return false;},JOB.goodsId);
    if (reopened) {
      await page.waitForTimeout(1500);
      roiEditor = await readRoi(page, hit0.roi).catch(() => null);
      rmin = roiEditor && roiEditor.validRange ? roiEditor.validRange.min : null;
      rmax = roiEditor && roiEditor.validRange ? roiEditor.validRange.max : null;
    }
  }
  const outOfRange = (rmin != null && Number(JOB.roi) < rmin) || (rmax != null && Number(JOB.roi) > rmax);
  const rangeInfo = { validRange: { min: rmin, max: rmax }, rangeUnavailable: !roiEditor || (rmin == null && rmax == null) };
  if (outOfRange) {
    await write({status:"needs_user_decision",mode:"plan-roi",operation:"plan-roi",goodsId:JOB.goodsId,adId:hit0.adId||JOB.adId||null,before,requested:{roi:JOB.roi},constraint:{min:rmin,max:rmax},options:(roiEditor.suggestions||[]).map(x=>({value:x.roi,label:String(x.roi),exposureMin:x.exposureMin,exposureMax:x.exposureMax,unit:x.exposureUnit||""})),roiEditor,willWrite:false,message:`ROI ${JOB.roi} 超出平台范围 ${rmin??"?"}~${rmax??"?"}；请选择建议值或调整`});
    await closeTask(); process.exit(0);
  }
  if (JOB.confirmWrite !== true) {
    await write({status:"needs_user_input",mode:"plan-roi",operation:"plan-roi",goodsId:JOB.goodsId,adId:hit0.adId||JOB.adId||null,before,current:{budget:hit0.budget,roi:hit0.roi},requested:{roi:JOB.roi},rangeInfo,willWrite:false,message:"预览：未执行；确认后加 confirmWrite:true"});
    await closeTask(); process.exit(0);
  }
  const setv=await page.evaluate((v)=>{const i=[...document.querySelectorAll("input")].find(x=>x.offsetParent&&x.placeholder==="请输入"&&x.value);if(!i)return null;const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;set.call(i,String(v));i.dispatchEvent(new Event("input",{bubbles:true}));i.dispatchEvent(new Event("change",{bubbles:true}));return i.value;},JOB.roi);
  await page.waitForTimeout(500);
  await page.evaluate(()=>{const t=x=>String(x.innerText||x.textContent||"").trim();const b=[...document.querySelectorAll("button")].filter(x=>x.offsetParent&&t(x)==="确定");const pick=b.find(x=>String(x.className||"").includes("anq-btn-primary"))||b.pop();if(pick)pick.click();});
  await page.waitForTimeout(1200);
  await page.evaluate(()=>{const t=x=>String(x.innerText||x.textContent||"").trim();const b=[...document.querySelectorAll("button")].filter(x=>x.offsetParent&&/仍要设置|仍要修改|确认修改|继续修改/.test(t(x))).pop();if(b)b.click();});
  await page.waitForTimeout(1200);
  await page.evaluate(()=>{const t=x=>String(x.innerText||x.textContent||"").trim();const b=[...document.querySelectorAll("button")].filter(x=>x.offsetParent&&/暂不升级|仅修改|不升级/.test(t(x))).pop();if(b)b.click();});
  await page.waitForTimeout(3000);
  await searchPlan(page,JOB.goodsId);
  await page.waitForTimeout(2000);
  const rows1=await collectPlanRows(page); const plans1=parsePlans(rows1); const hit1=plans1.find(x=>x.goodsId===String(JOB.goodsId))||null;
  const appliedR=hit1!=null&&Number(hit1.roi)===Number(JOB.roi);
  await write({status:appliedR?"done":"failed",error:appliedR?null:"roi_not_applied",mode:"plan-roi",operation:"plan-roi",goodsId:JOB.goodsId,adId:hit0.adId||JOB.adId||null,requested:{roi:JOB.roi},before,after:hit1?{status:hit1.status,budget:hit1.budget,roi:hit1.roi}:null,message:appliedR?`ROI：${hit1.roi}`:`ROI 未生效，当前仍为 ${hit1?.roi||"未知"}`});
  await logLedger("ads-roi",hit0.adId||JOB.adId||null,before,hit1?{status:hit1.status,budget:hit1.budget,roi:hit1.roi}:null,appliedR?"success":"failed",hit1?.title||hit0.title);
  await closeTask();process.exit(0);
 }

 else if(JOB.mode==="plan-delete"){
  if(!JOB.goodsId)throw new Error("goodsId_required");
  await page.goto(urlFor("plan-list"),{timeout:60000}); await page.waitForTimeout(6000); await searchPlan(page,JOB.goodsId);
  const rows0=await collectPlanRows(page); const plans0=parsePlans(rows0); const hit0=plans0.find(x=>x.goodsId===String(JOB.goodsId));
  if(!hit0){await write({status:"done",mode:"plan-delete",operation:"plan-delete",goodsId:JOB.goodsId,noop:true,message:"未找到计划，可能已删除"});await closeTask();process.exit(0);}
  const before={status:hit0.status,budget:hit0.budget,roi:hit0.roi}; const adId=hit0.adId||JOB.adId||null;
  const more=await page.evaluate((gid)=>{const t=x=>String(x.innerText||x.textContent||"").trim();const tr=[...document.querySelectorAll("tr,[role=row]")].find(x=>t(x).includes(gid));if(!tr)return false;const b=[...tr.querySelectorAll("button,span,div,a")].filter(x=>x.offsetParent&&t(x)==="更多").pop();if(b){b.click();return true;}return false;},JOB.goodsId);
  if(!more)throw new Error("more_menu_not_found");
  await page.waitForTimeout(1200);
  const del=await page.evaluate(()=>{const t=x=>String(x.innerText||x.textContent||"").trim();const b=[...document.querySelectorAll("button,span,div,a,li")].filter(x=>x.offsetParent&&t(x)==="删除").pop();if(b){b.click();return true;}return false;});
  if(!del)throw new Error("delete_menu_not_found");
  await page.waitForTimeout(1500);
  const dialog=await page.evaluate(()=>{const t=x=>String(x.innerText||x.textContent||"").trim();return {tail:(document.body.innerText||"").slice(-1200),buttons:[...document.querySelectorAll("button,[role=button]")].filter(x=>x.offsetParent).map(t).filter(Boolean).slice(-20)};});
  if(JOB.confirmDelete!==true){await write({status:"done",mode:"plan-delete",operation:"plan-delete",goodsId:JOB.goodsId,adId,before,dialog,willDelete:false,note:"preview：未点确定删除"});await closeTask();process.exit(0);}
  const clicked=await page.evaluate(()=>{const t=x=>String(x.innerText||x.textContent||"").trim();const b=[...document.querySelectorAll("button,span,div")].filter(x=>x.offsetParent&&t(x)==="确定删除").pop();if(b){b.click();return true;}return false;});
  await page.waitForTimeout(6000);
  await searchPlan(page,JOB.goodsId);
  const rows1=await collectPlanRows(page); const plans1=parsePlans(rows1); const hit1=plans1.find(x=>x.goodsId===String(JOB.goodsId))||null;
  const deleted=!hit1;
  await write({status:deleted?"done":"unknown",mode:"plan-delete",operation:"plan-delete",goodsId:JOB.goodsId,adId,before,after:deleted?{status:"已删除"}:{status:hit1.status,budget:hit1.budget,roi:hit1.roi},clicked,deleted,message:deleted?"已删除并回读不到计划":"删除后仍能回读到计划"});
  await logLedger("ads-delete",adId,before,deleted?{status:"已删除"}:{status:hit1.status},deleted?"success":"unknown",hit0.title);
  await closeTask();process.exit(0);
 }
 else if(JOB.mode==="plan-create"){
  if(!JOB.goodsId)throw new Error("goodsId_required");
  await createOpen(page);
  const selected=await createSelect(page,JOB.goodsId);
  if(!selected)throw new Error("product_select_failed");
  const prod=await readCreateProduct(page,JOB.goodsId);
  const existing=prod?(prod.text.match(/(推广中|手动暂停|审核中|推广受限|审核驳回)/)||[])[1]:null;
  if(existing){
   await write({status:"blocked",mode:"plan-create",operation:"plan-create",error:"already_promoted",existingStatus:existing,product:prod.text,message:`该商品已有推广（${existing}），不重复创建；如需调整请用 pause/resume/budget/roi。`,willCreate:false});
   await closeTask();process.exit(0);
  }
  if(JOB.budget!==undefined){const okB=await setCreateBudget(page,JOB.goodsId,JOB.budget);if(!okB)throw new Error("budget_editor_not_found");}
  await page.waitForTimeout(2000);
  const opened=await openRoi(page,JOB.goodsId); await page.waitForTimeout(2000);
  if(!opened){await write({status:"failed",mode:"plan-create",operation:"plan-create",error:"roi_editor_not_found",goodsId:JOB.goodsId,willCreate:false});await closeTask();process.exit(5);}
  let roiEditor=opened?await readRoi(page,"2.51"):null;
  await page.evaluate(()=>{const t=e=>String(e.innerText||e.textContent||"").trim();const b=[...document.querySelectorAll("button,span,div")].filter(e=>e.offsetParent&&t(e)==="取消").pop();if(b)b.click();});
  if(JOB.fastStart!==true&&JOB.fastStart!==false){
   const msg=`是否开启「极速起量·高级版」？开启：系统智能出价、快速跑量、无订单不收费，当前建议 1.93/2.18/2.51 的预计曝光为 382~860 / 287~669 / 191~478。关闭：出价方式变化，同样 1.93/2.18/2.51 的预计曝光为 287~669 / 191~478 / 96~287。两者不一样，请先选择。`;
   await write({status:"needs_user_decision",mode:"plan-create",operation:"plan-create",decision:"fast_start",current:roiEditor?.fastStart?.enabled??null,options:[{value:true,label:"开启极速起量",description:"系统智能出价、快速跑量、无订单不收费"},{value:false,label:"关闭极速起量",description:"出价方式变化，预计曝光会变小"}],message:msg,roiEditor,willCreate:false});
   await closeTask(); process.exit(0);
  }
  if(roiEditor&&roiEditor.fastStart&&roiEditor.fastStart.enabled!==JOB.fastStart){
   await page.evaluate(()=>{const t=e=>String(e.innerText||e.textContent||"").trim();const b=[...document.querySelectorAll("button,span,div")].filter(e=>e.offsetParent&&t(e)==="取消").pop();if(b)b.click();});
   await page.waitForTimeout(1000);
   await openRoi(page,JOB.goodsId);
   await page.waitForTimeout(1500);
   const ok=await setFastStart(page,JOB.goodsId,JOB.fastStart);
   if(!ok)throw new Error("fast_start_switch_failed");
   const hasInput=await page.evaluate(()=>!![...document.querySelectorAll("input")].find(e=>e.offsetParent&&e.placeholder==="请输入"&&e.value));
   if(!hasInput)await openRoi(page,JOB.goodsId);
   await page.waitForTimeout(1000);
   roiEditor=await readRoi(page,"2.51");
  }
  const requested=JOB.roi===undefined||JOB.roi===null||JOB.roi===""?null:Number(JOB.roi);
  const min=roiEditor?.validRange?.min, max=roiEditor?.validRange?.max;
  const valid=requested===null||(Number.isFinite(requested)&&requested>=min&&requested<=max);
  if(!valid){
   const opts=[];
   for(const x of (roiEditor?.suggestions||[]))opts.push({roi:x.roi,exposure:`${x.exposureMin}~${x.exposureMax}`});
   if(max!=null&&!opts.some(x=>x.roi===max))opts.push({roi:max,label:"平台上限"});
   if(roiEditor?.currentValue!=null&&!opts.some(x=>x.roi===Number(roiEditor.currentValue)))opts.push({roi:Number(roiEditor.currentValue),label:"页面默认"});
   const pm=requested>max?(roiEditor?.errors?.high||[]).join(" "):requested<min?(roiEditor?.errors?.low||[]).join(" "):(roiEditor?.error||"超出范围");
   const message=`你要求 ROI ${requested}，平台限制为 ${min}~${max}。平台原文：${pm}。请选择：${opts.map(x=>`${x.roi}${x.label?`(${x.label})`:""}${x.exposure?` 预计曝光 ${x.exposure}`:""}`).join("；")}`;
   await write({status:"needs_user_decision",mode:"plan-create",operation:"plan-create",product:prod?prod.text:null,requested:{roi:requested},constraint:{min,max},platformMessage:pm,options:opts,roiEditor,message,willCreate:false});
  } else if(JOB.confirmCreate===true){
   const before={goodsId:JOB.goodsId,budget:(prod?.text.match(/预算日限额\s*(不限|[\d.,]+\s*元)/)||[])[1]||null,roi:requested,fastStart:JOB.fastStart};
   await page.evaluate((v)=>{const i=[...document.querySelectorAll("input")].find(e=>e.offsetParent&&e.placeholder==="请输入"&&e.value);if(!i)return;const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;set.call(i,String(v));i.dispatchEvent(new Event("input",{bubbles:true}));i.dispatchEvent(new Event("change",{bubbles:true}));},requested);
   await page.waitForTimeout(500);
   await page.evaluate(()=>{const t=e=>String(e.innerText||e.textContent||"").trim();const b=[...document.querySelectorAll("button,span,div")].filter(e=>e.offsetParent&&t(e)==="确定").pop();if(b)b.click();});
   await page.waitForTimeout(1200);
   const clicked=await page.evaluate(()=>{const t=e=>String(e.innerText||e.textContent||"").trim();const b=[...document.querySelectorAll("button,span,div")].filter(e=>e.offsetParent&&/^开启推广/.test(t(e))).pop();if(b){b.click();return true;}return false;});
   await page.waitForTimeout(2500);
   const onlyPromo=await page.evaluate(()=>{const t=e=>String(e.innerText||e.textContent||"").trim();const b=[...document.querySelectorAll("button,span,div")].filter(e=>e.offsetParent&&t(e)==="仅开启推广").pop();if(b){b.click();return true;}return false;});
   await page.waitForTimeout(2000);
   if(!onlyPromo)await page.evaluate(()=>{const t=e=>String(e.innerText||e.textContent||"").trim();const b=[...document.querySelectorAll("button,span,div")].filter(e=>e.offsetParent&&/^(确认开启|确定|确认)$/.test(t(e))).pop();if(b)b.click();});
   await page.waitForTimeout(8000);
   await page.goto(urlFor("plan-list"),{timeout:60000}).catch(()=>{});
   await page.waitForTimeout(6000);
   let rows=await collectPlanRows(page); let plans=parsePlans(rows);
   let hit=plans.find(x=>x.goodsId===String(JOB.goodsId))||null;
   if(!hit){
    await searchPlan(page,JOB.goodsId);
    await page.waitForTimeout(5000);
    rows=await collectPlanRows(page); plans=parsePlans(rows);
    hit=plans.find(x=>x.goodsId===String(JOB.goodsId))||null;
   }
   await write({status:hit?"done":"unknown",mode:"plan-create",operation:"plan-create",created:!!hit,clicked,onlyPromo,before,after:hit,requested:{roi:requested,fastStart:JOB.fastStart},planCount:plans.length,message:hit?`已创建并回读：${JOB.goodsId} ${hit.status}`:`点击开启后未在列表回读到 ${JOB.goodsId}，请人工核实`});
   await logLedger("ads-create",hit?.adId||JOB.adId||null,before,hit?{status:hit.status,budget:hit.budget,roi:hit.roi,fastStart:JOB.fastStart}:null,hit?"success":"unknown",hit?.title||null);
  } else {
   await write({status:"done",mode:"plan-create",operation:"plan-create",product:prod?prod.text:null,requested:{roi:requested},roiEditor,willCreate:false,note:"dryRun：只读预览，未点开启推广"});
  }
  await closeTask();
 }
 else {
 const url=urlFor(JOB.mode);
 await page.goto(url,{timeout:60000}).catch(()=>{});
 await page.waitForTimeout(7000);
 await checkLogin(page);
 const data=await page.evaluate(()=>{
  const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const txt=e=>(e?String(e.innerText||e.textContent||"").replace(/\s+/g," ").trim():"");
  return {url:location.href,title:document.title,body:(document.body.innerText||""),
   links:[...document.querySelectorAll("a")].filter(vis).map(a=>({text:txt(a),href:a.href})).filter(x=>x.href),
   buttons:[...document.querySelectorAll("button,[role=button]")].filter(vis).map(txt).filter(Boolean),
   tables:[...document.querySelectorAll("table")].filter(vis).map(t=>txt(t)),
   planRows:[...document.querySelectorAll("tr,[role=row]")].filter(vis).map(tr=>({text:txt(tr),cells:[...tr.querySelectorAll("td,th")].map(txt),switchId:(tr.querySelector("[data-testid^=adStatusSwitch]")||{}).getAttribute?tr.querySelector("[data-testid^=adStatusSwitch]").getAttribute("data-testid"):null})).filter(r=>/商品 ID：\d+/.test(r.text))};
 });
 const metrics=parse(data.body);
 const collected=JOB.mode==="plan-list"?await collectPlanRows(page):(data.planRows||[]);
 const plans=parsePlans(collected);
 const reportProducts=JOB.mode==="report"?parseReportRows(data.planRows||[]):[];
 const totalMatch=(data.body||"").match(/合计数据（(\d+) 条）/);
 const total=totalMatch?Number(totalMatch[1]):null;
 await write({status:"done",...data,metrics,plans,reportProducts,planCount:plans.length,reportCount:reportProducts.length,totalDeclared:total,countMatch:total===null?null:(JOB.mode==="report"?total===reportProducts.length:total===plans.length)});
 if(JOB.keepOpen)await task.handOff();else await closeTask();
}
}catch(e){await write({status:"failed",error:String(e&&e.message||e)});try{if(task)await closeTask();}catch{}}
