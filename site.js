(() => {
  const apiBase = (window.SHGS_API_BASE || "").replace(/\/$/, "");
  const AUD = new Intl.NumberFormat("en-AU", {style:"currency",currency:"AUD",maximumFractionDigits:2});
  const dateFmt = new Intl.DateTimeFormat("en-AU",{dateStyle:"medium",timeZone:"Australia/Sydney"});
  const timeFmt = new Intl.DateTimeFormat("en-AU",{dateStyle:"medium",timeStyle:"short",timeZone:"Australia/Sydney"});
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const plain = html => {const d=new DOMParser().parseFromString(String(html||""),"text/html");return (d.body.textContent||"").replace(/\s+/g," ").trim();};
  const date = s => s ? dateFmt.format(new Date(Number(s)*1000)) : "Date to be announced";
  const dateTime = s => s ? timeFmt.format(new Date(Number(s)*1000)) : "";
  const link = c => c.url || "https://www.zeffy.com/en-AU/organizations/southern-highlands-gujarati-samaj";
  const image = c => c.banner_url || c.logo_url || "";
  const start = c => {const a=(c.occurrences||[]).map(o=>Number(o.start||o.start_date||0)).filter(Boolean);return a.length?Math.min(...a):Number(c.start_date||0);};
  const end = c => {const a=(c.occurrences||[]).map(o=>Number(o.end||o.end_date||0)).filter(Boolean);return a.length?Math.max(...a):Number(c.end_date||0);};
  const rates = c => (c.reporting?.rates||c.rates||[]).filter(r=>!r.archived&&!r.hidden&&!r.is_add_on);
  const empty = s => '<div class="empty-state">'+esc(s)+'</div>';
  function card(c,overrides,kind){
    const o=overrides[c.id]||{},title=o.title||c.title||"SHGS campaign",desc=o.displayDescription||plain(c.description)||"Visit Zeffy for campaign details.";
    const img=o.banner||image(c),rs=rates(c),when=kind==="event"?(start(c)?dateTime(start(c)):"Upcoming event"):"Current campaign";
    const chips=rs.length?'<div class="price-list">'+rs.map(r=>'<span class="price-chip">'+esc(r.title)+' · '+AUD.format(Number(r.amount_cents||0)/100)+'</span>').join("")+'</div>':"";
    const photo=img?'<img src="'+esc(img)+'" alt="'+esc(title)+' — Southern Highlands Gujarati Samaj campaign banner" loading="lazy" decoding="async" onerror="this.remove()">':'<div class="banner-fallback"></div>';
    const cta=kind==="event"||kind==="past"?"View event details":kind==="membership"?"Join / renew membership":kind==="donation"?"Donate to SHGS":"Visit SHGS shop";
    const meta=kind==="event"?(esc(when)+(end(c)?" – "+esc(date(end(c))):"")):esc(o.eyebrow||c.category||"SHGS");
    return '<article class="dynamic-card '+(kind==="past"?"past":"")+'">'+photo+'<div class="dynamic-card-body"><span class="meta">'+meta+'</span><h3>'+esc(title)+'</h3>'+(kind==="event"||kind==="past"?"":'<p>'+esc(desc)+'</p>')+chips+'<a class="btn" href="'+esc(link(c))+'" target="_blank" rel="noopener noreferrer">'+cta+' ↗</a></div></article>';
  }
  async function init(){
    let overrides={};try{const r=await fetch("site-content.json",{cache:"no-store"});if(r.ok)overrides=await r.json();}catch{}
    const ids=["shgs-upcoming-events","shgs-past-events","shgs-membership-list","shgs-donation-list","shgs-shop-list"];
    if(!apiBase||apiBase.includes("REPLACE-WITH")){ids.forEach(id=>{if($(id))$(id).innerHTML=empty("Live Zeffy campaigns will appear here once the secure integration service is configured.");});return;}
    try{
      const r=await fetch(apiBase+"/api/site-data",{headers:{Accept:"application/json"},cache:"no-store"});if(!r.ok)throw Error("Integration service returned "+r.status);
      const d=await r.json(),ov=overrides.campaignOverrides||{};
      const render=(id,list,kind,msg)=>{if($(id))$(id).innerHTML=list.length?list.map(c=>card(c,ov,kind)).join(""):empty(msg);};
      render("shgs-upcoming-events",d.upcomingEvents||[],"event","There are no upcoming events listed at the moment.");
      render("shgs-past-events",d.pastEvents||[],"past","Past events will appear here after they conclude.");
      render("shgs-membership-list",d.memberships||[],"membership","No active membership campaign is listed.");
      render("shgs-donation-list",d.donations||[],"donation","No active donation campaign is listed.");
      render("shgs-shop-list",d.shops||[],"shop","Our shop is being prepared.");
      const stamp=d.syncedAt?new Date(d.syncedAt).toLocaleString("en-AU",{timeZone:"Australia/Sydney"}):"not yet synchronised";
      ["shgs-events-sync","shgs-membership-sync"].forEach(id=>{if($(id))$(id).textContent="Last Zeffy synchronisation: "+stamp+". Refresh interval: five minutes.";});
    }catch(e){console.error("SHGS Zeffy integration",e);ids.forEach(id=>{if($(id))$(id).innerHTML=empty("Live campaign information is temporarily unavailable. Visit the official SHGS Zeffy page for current details.");});}
  }
  document.addEventListener("DOMContentLoaded",init);
})();