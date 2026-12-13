const API_BASE="https://api.zeffy.com/api/v1";
const SYNC_KEY="campaign_sync";
export default {
 async fetch(request,env){
  const url=new URL(request.url),origin=request.headers.get("Origin")||"";
  const allowed=env.PUBLIC_ORIGIN||"";
  const cors=allowed&&origin===allowed?allowed:"null";
  const headers={"Access-Control-Allow-Origin":cors,"Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Cache-Control":"public, max-age=60, s-maxage=60","Vary":"Origin"};
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="GET")return json({error:"Method not allowed"},405,headers);
  if(url.pathname==="/health"){
   const state=await env.DB.prepare("SELECT value FROM sync_state WHERE key = ?").bind(SYNC_KEY).first();
   return json({ok:true,lastSync:state?.value||null},200,headers);
  }
  if(url.pathname!=="/api/site-data")return json({error:"Not found"},404,headers);
  const rows=await env.DB.prepare("SELECT data_json FROM campaigns ORDER BY title").all();
  const state=await env.DB.prepare("SELECT value FROM sync_state WHERE key = ?").bind(SYNC_KEY).first();
  const campaigns=(rows.results||[]).map(r=>{try{return JSON.parse(r.data_json)}catch{return null}}).filter(Boolean);
  const now=Math.floor(Date.now()/1000),isEvent=c=>c.category==="Event";
  const eventEnded=c=>{const a=(c.occurrences||[]).map(o=>Number(o.end||o.end_date||0)).filter(Boolean);const e=a.length?Math.max(...a):Number(c.end_date||0);return e>0&&e<now;};
  const active=campaigns.filter(c=>c.status==="active"&&!c.is_archived);
  const events=campaigns.filter(isEvent);
  const upcoming=events.filter(c=>!c.is_archived&&!eventEnded(c)&&(c.status==="active"||c.status==="published"));
  const past=events.filter(c=>c.is_archived||eventEnded(c)||c.status==="archived");
  return json({campaigns:active,upcomingEvents:upcoming.sort((a,b)=>eventStart(a)-eventStart(b)),pastEvents:past.sort((a,b)=>eventStart(b)-eventStart(a)),memberships:active.filter(c=>c.category==="MembershipV2"),donations:active.filter(c=>c.category==="DonationForm"||c.category==="PeerToPeerCampaign"),shops:active.filter(c=>c.category==="Shop"),syncedAt:state?.value||null,refreshMinutes:5},200,headers);
 },
 async scheduled(controller,env,ctx){ctx.waitUntil(syncCampaigns(env));}
};
function eventStart(c){const a=(c.occurrences||[]).map(o=>Number(o.start||o.start_date||0)).filter(Boolean);return a.length?Math.min(...a):Number(c.start_date||0);}
async function syncCampaigns(env){
 if(!env.ZEFFY_API_KEY)throw Error("Missing ZEFFY_API_KEY secret");
 const all=[];let cursor=null;
 do{
  const u=new URL(API_BASE+"/campaigns");u.searchParams.set("limit","100");if(cursor)u.searchParams.set("starting_after",cursor);
  const page=await zeffyGet(u,env),items=Array.isArray(page)?page:(page.data||page.results||page.campaigns||[]);
  all.push(...items);cursor=page.has_more?(page.next_cursor||items.at(-1)?.id||null):null;
  if(page.has_more&&!cursor)throw Error("Zeffy pagination did not return a cursor");
 }while(cursor);
 const now=new Date().toISOString(),stmt=env.DB.prepare(`INSERT INTO campaigns(id,category,type,title,status,is_archived,url,start_date,end_date,data_json,synced_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET category=excluded.category,type=excluded.type,title=excluded.title,status=excluded.status,is_archived=excluded.is_archived,url=excluded.url,start_date=excluded.start_date,end_date=excluded.end_date,data_json=excluded.data_json,synced_at=excluded.synced_at`);
 const writes=[];
 for(const summary of all){
  if(!summary?.id)continue;let c=summary;
  try{c=await zeffyGet(API_BASE+"/campaigns/"+encodeURIComponent(summary.id),env)}catch(e){console.warn("Campaign detail unavailable",summary.id,String(e))}
  c=c.data||c;
  writes.push(stmt.bind(c.id||summary.id,c.category||summary.category||null,c.type||summary.type||null,c.title||summary.title||"Untitled campaign",c.status||summary.status||"unknown",(c.is_archived||c.deleted_at)?1:0,c.url||summary.url||null,Number(c.start_date||0)||null,Number(c.end_date||0)||null,JSON.stringify(c),now));
 }
 for(let i=0;i<writes.length;i+=50)await env.DB.batch(writes.slice(i,i+50));
 await env.DB.prepare("INSERT INTO sync_state(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(SYNC_KEY,now).run();
}
async function zeffyGet(input,env){
 const r=await fetch(input,{headers:{Authorization:"Bearer "+env.ZEFFY_API_KEY,Accept:"application/json"}});
 if(!r.ok)throw Error("Zeffy API "+r.status+": "+(await r.text()).slice(0,250));
 return r.json();
}
function json(data,status=200,headers={}){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8",...headers}});}
