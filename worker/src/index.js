const API_BASE = "https://api.zeffy.com/api/v1";
const CACHE_TTL = 300;
const CACHE_KEY = "https://shgs-internal-cache.invalid/api/site-data";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const allowedOrigin = env.PUBLIC_ORIGIN || "https://gujaratisamajsh.github.io";
    const corsOrigin = origin === allowedOrigin ? allowedOrigin : "null";
    const headers = {
      "Access-Control-Allow-Origin": corsOrigin,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
      "X-Content-Type-Options": "nosniff"
    };

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, headers);

    if (url.pathname === "/health") {
      return json({
        worker: "SHGS",
        status: "running",
        zeffySecretConfigured: Boolean(env.ZEFFY_API_KEY)
      }, 200, headers);
    }

    if (url.pathname !== "/api/site-data") return json({ error: "Not found" }, 404, headers);
    if (!env.ZEFFY_API_KEY) return json({ error: "Zeffy connection is not configured" }, 503, headers);

    const cache = caches.default;
    const cacheRequest = new Request(CACHE_KEY, { method: "GET" });
    const cached = await cache.match(cacheRequest);
    if (cached) {
      const response = new Response(cached.body, cached);
      Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      response.headers.set("X-SHGS-Cache", "HIT");
      return response;
    }

    try {
      const payload = await buildSiteData(env);
      const response = json(payload, 200, { ...headers, "Cache-Control": "public, max-age=60", "X-SHGS-Cache": "MISS" });
      ctx.waitUntil(cache.put(cacheRequest, response.clone()));
      return response;
    } catch (error) {
      console.error("SHGS campaign refresh failed", String(error));
      return json({ error: "Unable to retrieve SHGS campaign information. Please try again shortly." }, 502, headers);
    }
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil((async () => {
      try {
        const payload = await buildSiteData(env);
        const response = json(payload, 200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" });
        await caches.default.put(new Request(CACHE_KEY, { method: "GET" }), response);
        console.log("SHGS public campaign cache refreshed", payload.syncedAt);
      } catch (error) {
        console.error("SHGS scheduled refresh failed", String(error));
      }
    })());
  }
};

async function buildSiteData(env) {
  const campaigns = await listAllCampaigns(env);
  const now = Math.floor(Date.now() / 1000);
  const active = campaigns.filter(c => c && c.id && c.status === "active" && !c.is_archived && !c.deleted_at);
  const events = campaigns.filter(c => c && c.category === "Event");
  const upcomingEvents = events.filter(c => !isEventEnded(c, now) && !c.is_archived && !c.deleted_at && (c.status === "active" || c.status === "published"));
  const pastEvents = events.filter(c => c.is_archived || c.deleted_at || isEventEnded(c, now) || c.status === "archived");

  return {
    campaigns: active.map(publicCampaign),
    upcomingEvents: upcomingEvents.sort((a, b) => eventStart(a) - eventStart(b)).map(publicCampaign),
    pastEvents: pastEvents.sort((a, b) => eventStart(b) - eventStart(a)).map(publicCampaign),
    memberships: active.filter(c => c.category === "MembershipV2").map(publicCampaign),
    donations: active.filter(c => c.category === "DonationForm" || c.category === "PeerToPeerCampaign").map(publicCampaign),
    shops: active.filter(c => c.category === "Shop").map(publicCampaign),
    syncedAt: new Date().toISOString(),
    refreshMinutes: 5
  };
}

async function listAllCampaigns(env) {
  const all = [];
  let cursor = null;
  let pages = 0;
  do {
    const url = new URL(API_BASE + "/campaigns");
    url.searchParams.set("limit", "100");
    if (cursor) url.searchParams.set("starting_after", cursor);
    const page = await zeffyGet(url, env);
    const items = Array.isArray(page) ? page : (page.data || page.results || page.campaigns || []);
    all.push(...items);
    pages += 1;
    if (pages > 20) throw new Error("Campaign pagination safety limit reached");
    cursor = page.has_more ? (page.next_cursor || items.at(-1)?.id || null) : null;
    if (page.has_more && !cursor) throw new Error("Zeffy pagination cursor missing");
  } while (cursor);
  return all;
}

function publicCampaign(c) {
  return {
    id: c.id,
    title: c.title || "Untitled campaign",
    description: c.description || "",
    type: c.type || null,
    category: c.category || null,
    status: c.status || null,
    isArchived: Boolean(c.is_archived || c.deleted_at),
    url: c.url || null,
    banner_url: c.banner_url || null,
    logo_url: c.logo_url || null,
    currency: c.currency || "aud",
    rates: (c.reporting?.rates || c.rates || []).filter(r => !r.archived && !r.hidden && !r.is_add_on).map(r => ({\n      title: r.title || "Option",\n      amount_cents: Number(r.amount_cents || 0),\n      currency: r.currency || c.currency || "aud"\n    })),\n    occurrences: (c.occurrences || []).map(o => ({
      id: o.id || null,
      start: Number(o.start || o.start_date || 0) || null,
      end: Number(o.end || o.end_date || 0) || null
    })),
    start_date: Number(c.start_date || 0) || null,\n    end_date: Number(c.end_date || 0) || null
  };
}

function eventStart(c) {
  const starts = (c.occurrences || []).map(o => Number(o.start || o.start_date || 0)).filter(Boolean);
  return starts.length ? Math.min(...starts) : Number(c.start_date || 0);
}

function isEventEnded(c, now) {
  const ends = (c.occurrences || []).map(o => Number(o.end || o.end_date || 0)).filter(Boolean);
  const end = ends.length ? Math.max(...ends) : Number(c.end_date || 0);
  return end > 0 && end < now;
}

async function zeffyGet(input, env) {
  const response = await fetch(input, {
    headers: {
      Authorization: "Bearer " + env.ZEFFY_API_KEY,
      Accept: "application/json"
    }
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 200);
    throw new Error("Zeffy API returned " + response.status + ": " + detail);
  }
  return response.json();
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers }
  });
}
