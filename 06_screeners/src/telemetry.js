import {
  all,
  background,
  check,
  day,
  device,
  id,
  json,
  one,
  rate,
  run,
  send,
  stmt,
  str,
} from "./common.js";
import { session } from "./auth.js";
import { merge, seconds } from "./play.js";

const BOT_RE =
  /bot|crawl|spider|slurp|facebookexternalhit|twitterbot|linkedinbot|embedly|quora|pinterest|slackbot|discordbot|telegrambot|whatsapp|preview|curl|wget|python-requests|go-http-client|lighthouse/i;

const ID_RE = /^[a-zA-Z0-9_-]{6,64}$/;

const FEATURE_PATHS = new Set([
  "/jewel-of-the-silent-plain",
  "/groundwater",
  "/knox-city",
  "/whispers-of-heavenly-death",
  "/used-auto",
  "/ousia",
  "/golden-arrow",
  "/poimandres",
  "/long-dark-home",
]);

export const SCENE_MAP = {
  "/an-unsaying": [
    { id: "unsaying", label: "Poster" },
    { id: "film-story", label: "Synopsis" },
    { id: "stills", label: "Stills" },
    { id: "cast-gallery", label: "Cast" },
    { id: "film-bts", label: "BTS Video" },
    { id: "film-bts-photos", label: "BTS Photos" },
    { id: "credits", label: "Credits" },
  ],
  "/an-unsaying/press": [
    { id: "press-hero", label: "Header" },
    { id: "overview", label: "Overview" },
    { id: "statement", label: "Statement" },
    { id: "interview", label: "Interview" },
    { id: "cast", label: "Cast" },
    { id: "stills", label: "Stills" },
    { id: "credits", label: "Credits" },
  ],
  "/features": [
    { id: "feature-hero", label: "Poster" },
    { id: "story", label: "Story" },
  ],
  "/": [
    { id: "bio-section", label: "Bio" },
    { id: "unsaying", label: "An Unsaying" },
    { id: "narrative", label: "Features" },
    { id: "corpus", label: "Henōsis" },
    { id: "monos-logo-section", label: "Monos" },
    { id: "archive", label: "Archive" },
  ],
  "/henosis": [
    { id: "book-top", label: "Cover" },
    { id: "on-monism", label: "I · Monism" },
    { id: "on-gnosis", label: "II · Gnosis" },
    { id: "on-logos", label: "III · Logos" },
    { id: "on-negation", label: "IV · Negation" },
    { id: "on-absence", label: "V · Absence" },
    { id: "on-death", label: "VI · Death" },
    { id: "on-form", label: "VII · Form" },
    { id: "on-myth", label: "VIII · Myth" },
    { id: "on-cinema", label: "IX · Cinema" },
    { id: "closing-quotation", label: "Closing" },
  ],
};

function cleanText(v, max = 120) {
  if (typeof v !== "string") return "";
  return v
    .replace(/[\x00-\x1f\x7f]/g, "")
    .trim()
    .slice(0, max);
}

export function normalizePath(raw) {
  let p = cleanText(raw, 160);
  if (!p) return "/";
  try {
    if (p.startsWith("http://") || p.startsWith("https://")) {
      p = new URL(p).pathname;
    }
  } catch {
    return "/";
  }
  p = p.split(/[?#]/)[0] || "/";
  if (!p.startsWith("/")) p = "/" + p;
  p = p.replace(/\/index\.html$/i, "/").replace(/\.html$/i, "");
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  if (p === "/bio" || p === "/narrative") return "/";
  if (p === "/on-monism") return "/henosis";
  if (p === "/an-unsaying-press") return "/an-unsaying/press";
  return p || "/";
}

function parseReferrer(raw, originHost) {
  const s = cleanText(raw, 400);
  if (!s) return ["", ""];
  try {
    const u = new URL(s);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    if (!host || host === originHost || host === "www." + originHost) {
      return ["", ""];
    }
    return [host.slice(0, 120), (u.pathname || "/").slice(0, 160)];
  } catch {
    return ["", ""];
  }
}

export function referrerLabel(host) {
  if (!host) return "Direct";
  const h = host.toLowerCase();
  if (h.includes("instagram.com")) return "Instagram";
  if (h === "t.co" || h.includes("twitter.com") || h.includes("x.com")) return "X";
  if (h.includes("google.")) return "Google";
  if (h.includes("imdb.com")) return "IMDb";
  if (h.includes("facebook.com") || h === "fb.com") return "Facebook";
  if (h.includes("linkedin.com") || h === "lnkd.in") return "LinkedIn";
  if (h.includes("youtube.com") || h === "youtu.be") return "YouTube";
  if (h.includes("vimeo.com")) return "Vimeo";
  if (h.includes("letterboxd.com")) return "Letterboxd";
  if (h.includes("monosprosmonon.com")) return "Monos Pros Monon";
  if (h.includes("bing.com")) return "Bing";
  if (h.includes("duckduckgo.com")) return "DuckDuckGo";
  return h;
}

function locationLabel(city, region, country) {
  if (city && region && country === "US") return `${city}, ${region}`;
  if (city && country) return `${city}, ${country}`;
  if (region && country) return `${region}, ${country}`;
  if (country) return country;
  return "Unknown";
}

function parseScenes(raw) {
  try {
    const arr = JSON.parse(raw || "[]");
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function measureVideo(row, b, now, duration) {
  const intervals = JSON.parse(row.intervals || "[]");
  const pos = b.position;
  const from = b.state === "seek" ? b.from : pos;
  const elapsed = Math.max(0, (now - row.updated) / 1000);
  const delta = from - row.position;
  let active = row.active || 0;
  if (
    row.state === "playing" &&
    delta > 0 &&
    delta <= elapsed + 1.2 &&
    delta <= 20 &&
    elapsed < 25
  ) {
    intervals.push([row.position, from]);
    active += Math.min(elapsed, delta);
  }
  const merged = merge(intervals);
  const covered = seconds(merged);
  check(merged.length <= 2048);
  return {
    intervals: JSON.stringify(merged),
    covered,
    active,
    furthest: Math.max(row.furthest || 0, pos, from),
    duration: Math.max(row.duration || 0, duration || 0),
  };
}

export async function ingest(c) {
  const { req, env } = c;
  check(req.method === "POST", 405);
  const origin = req.headers.get("Origin");
  const referer = req.headers.get("Referer");
  const sameOrigin =
    origin === env.ORIGIN ||
    (!origin && referer && referer.startsWith(env.ORIGIN + "/"));
  check(sameOrigin, 403);

  const ua = req.headers.get("User-Agent") || "";
  if (!c.mail && BOT_RE.test(ua)) return json({ ok: true, ignored: true });

  // Skip recording Alec's own browsing while signed into /admin.
  const adminCheck = { ...c, admin: true, scope: "@admin" };
  if (await session(adminCheck)) return json({ ok: true, ignored: true });

  check(Number(req.headers.get("Content-Length") ?? 0) <= 8192, 413);
  const text = await req.text();
  check(text.length > 0 && text.length <= 8192, 400);
  let b;
  try {
    b = JSON.parse(text);
  } catch {
    check(false);
  }
  check(b && typeof b === "object" && !Array.isArray(b));

  c.ip = req.headers.get("CF-Connecting-IP") || "local";
  await rate(c, "telemetry", c.ip, 240, 60000);

  const visitId = cleanText(b.visit, 64);
  const visitorId = cleanText(b.visitor, 64);
  check(ID_RE.test(visitId) && ID_RE.test(visitorId), 400);

  const kind = cleanText(b.kind, 24);
  check(["view", "scene", "ping", "action", "video"].includes(kind), 400);

  const path = normalizePath(b.path);
  const [dev, browser] = device(ua);
  const cf = req.cf || {};
  const city = cleanText(cf.city || (c.mail ? b.city : "") || "", 80);
  const region = cleanText(
    cf.regionCode || cf.region || (c.mail ? b.region : "") || "",
    40,
  );
  const country = cleanText(cf.country || (c.mail ? b.country : "") || "", 16);

  const originHost = new URL(env.ORIGIN).hostname.toLowerCase().replace(/^www\./, "");
  const [refHost, refPath] = parseReferrer(b.referrer, originHost);
  const campaign = cleanText(b.campaign || "", 48)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");

  const activeSec =
    Number.isFinite(b.active) && b.active >= 0
      ? Math.min(7200, Math.round(b.active * 10) / 10)
      : 0;
  const depth =
    Number.isFinite(b.depth) && b.depth >= 0
      ? Math.min(100, Math.round(b.depth * 10) / 10)
      : 0;
  const target = cleanText(b.target, 80);
  const detail = cleanText(b.detail, 160);
  const val = Number.isFinite(b.value) ? b.value : null;

  const existing = await one(c, "SELECT * FROM site_visits WHERE id=?", visitId);

  if (!existing) {
    const initialScenes =
      kind === "scene" && target
        ? [target]
        : cleanText(b.scene, 64)
          ? [cleanText(b.scene, 64)]
          : [];
    const lastScene = initialScenes.at(-1) || "";
    const statements = [
      stmt(
        c,
        `INSERT INTO site_visits
         (id,visitor,started,updated,path,referrer_host,referrer_path,city,region,country,device,browser,active_sec,scenes,last_scene,max_depth,actions,campaign)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        visitId,
        visitorId,
        c.now,
        c.now,
        path,
        refHost,
        refPath,
        city,
        region,
        country,
        dev,
        browser,
        activeSec,
        JSON.stringify(initialScenes),
        lastScene,
        depth,
        kind === "action" ? 1 : 0,
        campaign,
      ),
    ];
    if (kind === "view" || kind === "scene" || kind === "action") {
      statements.push(
        stmt(
          c,
          "INSERT INTO site_events (visit,at,path,kind,target,detail,value) VALUES (?,?,?,?,?,?,?)",
          visitId,
          c.now,
          path,
          kind,
          target || lastScene,
          detail,
          val,
        ),
      );
    }
    await env.DB.batch(statements);

    if (campaign) {
      const camp = await one(
        c,
        "SELECT * FROM site_campaigns WHERE slug=? AND notify=1 AND last_notified<=?",
        campaign,
        c.now - 30 * 60000,
      );
      if (camp) {
        const updated = await one(
          c,
          "UPDATE site_campaigns SET last_notified=? WHERE slug=? AND last_notified<=? RETURNING slug",
          c.now,
          campaign,
          c.now - 30 * 60000,
        );
        if (updated) {
          const loc = locationLabel(city, region, country);
          background(
            c,
            send(
              c,
              env.ADMIN_EMAIL,
              `Campaign visit · ${camp.label}`,
              `${camp.label} (${campaign}) opened ${path}\nLocation: ${loc}\nDevice: ${dev} · ${browser}\n\n${env.ORIGIN}/admin`,
              id(),
            ),
          );
        }
      }
    }
  } else {
    const scenes = parseScenes(existing.scenes);
    let lastScene = existing.last_scene || "";
    const sceneName = kind === "scene" ? target : cleanText(b.scene, 64);
    if (sceneName && scenes.length < 40) {
      if (!scenes.includes(sceneName)) scenes.push(sceneName);
      lastScene = sceneName;
    }
    const nextActive = Math.max(
      existing.active_sec || 0,
      Math.min((existing.active_sec || 0) + 120, activeSec),
    );
    const nextDepth = Math.max(existing.max_depth || 0, depth);
    const nextActions = (existing.actions || 0) + (kind === "action" ? 1 : 0);

    const statements = [
      stmt(
        c,
        `UPDATE site_visits SET updated=?,active_sec=?,scenes=?,last_scene=?,max_depth=?,actions=? WHERE id=?`,
        c.now,
        nextActive,
        JSON.stringify(scenes),
        lastScene,
        nextDepth,
        nextActions,
        visitId,
      ),
    ];
    if (kind === "scene" || kind === "action") {
      statements.push(
        stmt(
          c,
          "INSERT INTO site_events (visit,at,path,kind,target,detail,value) VALUES (?,?,?,?,?,?,?)",
          visitId,
          c.now,
          path,
          kind,
          target,
          detail,
          val,
        ),
      );
    }
    await env.DB.batch(statements);
  }

  if (kind === "video") {
    const playId = cleanText(b.play, 64);
    const videoKey = cleanText(b.target || "an-unsaying-bts", 64);
    const state = cleanText(b.state, 16);
    const duration =
      Number.isFinite(b.duration) && b.duration > 0 && b.duration <= 7200
        ? b.duration
        : 0;
    const position =
      Number.isFinite(b.position) && b.position >= 0 && b.position <= 7200
        ? b.position
        : 0;
    const from =
      Number.isFinite(b.from) && b.from >= 0 && b.from <= 7200 ? b.from : position;
    check(
      ID_RE.test(playId) &&
        ["playing", "beat", "pause", "seek", "ended", "close"].includes(state),
      400,
    );
    const row = await one(c, "SELECT * FROM site_video WHERE id=?", playId);
    const nextState =
      {
        playing: "playing",
        pause: "paused",
        seek: "paused",
        ended: "closed",
        close: "closed",
      }[state] || row?.state || "ready";

    if (!row) {
      await env.DB.batch([
        stmt(
          c,
          `INSERT INTO site_video (id,visit,video_key,duration,created,updated,position,furthest,active,intervals,covered,state)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          playId,
          visitId,
          videoKey,
          duration,
          c.now,
          c.now,
          position,
          position,
          0,
          "[]",
          0,
          nextState,
        ),
        stmt(
          c,
          "INSERT INTO site_events (visit,at,path,kind,target,detail,value) VALUES (?,?,?,?,?,?,?)",
          visitId,
          c.now,
          path,
          "video",
          videoKey,
          state === "playing" ? "start" : state,
          Math.round(position * 10) / 10,
        ),
      ]);
    } else if (row.state !== "closed") {
      const m = measureVideo(row, { state, position, from }, c.now, duration);
      const statements = [
        stmt(
          c,
          `UPDATE site_video SET duration=?,updated=?,position=?,furthest=?,active=?,intervals=?,covered=?,state=? WHERE id=?`,
          m.duration,
          c.now,
          position,
          m.furthest,
          m.active,
          m.intervals,
          m.covered,
          nextState,
          playId,
        ),
      ];
      if (state !== "beat") {
        statements.push(
          stmt(
            c,
            "INSERT INTO site_events (visit,at,path,kind,target,detail,value) VALUES (?,?,?,?,?,?,?)",
            visitId,
            c.now,
            path,
            "video",
            videoKey,
            state,
            Math.round(position * 10) / 10,
          ),
        );
      }
      await env.DB.batch(statements);
    }
  }

  return json({ ok: true });
}

function rangeStart(range, now) {
  if (range === "24h") return now - day;
  if (range === "7d") return now - 7 * day;
  if (range === "30d") return now - 30 * day;
  return 0;
}

function buildVideoRetention(plays, segments = 60) {
  const real = plays.filter(
    (p) => p.duration > 0 && (p.covered > 0 || p.furthest > 0 || p.state !== "ready"),
  );
  if (!real.length) {
    return { starts: 0, duration: 0, avgCoveredPct: 0, avgActiveSec: 0, bins: [] };
  }
  const duration = Math.max(...real.map((p) => p.duration));
  const width = duration / segments;
  const parsed = real.map((p) => {
    let ranges = [];
    try {
      ranges = merge(JSON.parse(p.intervals || "[]"));
    } catch {}
    return { ...p, ranges };
  });
  const bins = Array.from({ length: segments }, (_, i) => {
    const a = i * width;
    const b = a + width;
    let seen = 0;
    let stops = 0;
    for (const p of parsed) {
      for (const [l, r] of p.ranges) {
        seen += Math.max(0, Math.min(b, r) - Math.max(l, a)) / width;
      }
      if (p.position >= a && (p.position < b || i === segments - 1)) stops++;
    }
    return {
      a,
      b,
      pct: Math.min(100, (100 * seen) / parsed.length),
      stops,
    };
  });
  const avgCoveredPct =
    parsed.reduce((s, p) => s + Math.min(100, (100 * p.covered) / duration), 0) /
    parsed.length;
  const avgActiveSec =
    parsed.reduce((s, p) => s + (p.active || 0), 0) / parsed.length;
  return {
    starts: parsed.length,
    duration,
    avgCoveredPct,
    avgActiveSec,
    bins,
  };
}

export async function activity(c) {
  const b = c.body || {};
  const range = ["24h", "7d", "30d", "all"].includes(b.range) ? b.range : "30d";
  const since = rangeStart(range, c.now);

  const [visits, events, videos, registeredCampaigns, pendingReqs] =
    await Promise.all([
      all(
        c,
        "SELECT * FROM site_visits WHERE started>=? ORDER BY started DESC LIMIT 2000",
        since,
      ),
      all(
        c,
        "SELECT visit,at,path,kind,target,detail,value FROM site_events WHERE at>=? AND kind IN ('action','scene','video') ORDER BY at DESC LIMIT 4000",
        since,
      ),
      all(
        c,
        "SELECT * FROM site_video WHERE created>=? ORDER BY created DESC LIMIT 1000",
        since,
      ),
      all(c, "SELECT * FROM site_campaigns ORDER BY created DESC LIMIT 100"),
      one(c, "SELECT count(*) AS n FROM site_requests WHERE status='new'"),
    ]);

  const visitorCounts = new Map();
  for (const v of visits) {
    visitorCounts.set(v.visitor, (visitorCounts.get(v.visitor) || 0) + 1);
  }

  let totalSec = 0;
  let anUnsayingViews = 0;
  let henosisOpens = 0;
  const pageMap = new Map();
  const refMap = new Map();
  const locMap = new Map();

  for (const v of visits) {
    totalSec += v.active_sec || 0;
    if (v.path === "/an-unsaying") anUnsayingViews++;
    if (v.path === "/henosis") henosisOpens++;

    const pEntry = pageMap.get(v.path) || { path: v.path, visits: 0, sec: 0 };
    pEntry.visits++;
    pEntry.sec += v.active_sec || 0;
    pageMap.set(v.path, pEntry);

    const ref = referrerLabel(v.referrer_host);
    refMap.set(ref, (refMap.get(ref) || 0) + 1);

    const loc = locationLabel(v.city, v.region, v.country);
    locMap.set(loc, (locMap.get(loc) || 0) + 1);
  }

  let epkDownloads = 0;
  let screenerClicks = 0;
  const actionMap = new Map();
  for (const e of events) {
    if (e.kind !== "action") continue;
    if (e.target === "download" && /epk/i.test(e.detail)) epkDownloads++;
    if (e.target === "screener") screenerClicks++;
    const label = formatActionLabel(e.target, e.detail);
    actionMap.set(label, (actionMap.get(label) || 0) + 1);
  }

  // Scene-by-scene attention per major page
  const sceneAttention = {};
  for (const [pagePath, defs] of Object.entries(SCENE_MAP)) {
    const pageVisits =
      pagePath === "/features"
        ? visits.filter((v) => FEATURE_PATHS.has(v.path))
        : visits.filter((v) => v.path === pagePath);
    const total = pageVisits.length;
    const reachedCounts = new Map(defs.map((d) => [d.id, 0]));
    const stopCounts = new Map(defs.map((d) => [d.id, 0]));
    for (const v of pageVisits) {
      const seen = new Set(parseScenes(v.scenes));
      // The entry scene is always reached when a visit lands on the page
      if (defs[0]) seen.add(defs[0].id);
      for (const d of defs) {
        if (seen.has(d.id)) reachedCounts.set(d.id, reachedCounts.get(d.id) + 1);
      }
      const stop = v.last_scene || defs[0]?.id;
      if (stopCounts.has(stop)) stopCounts.set(stop, stopCounts.get(stop) + 1);
    }
    sceneAttention[pagePath] = {
      visits: total,
      scenes: defs.map((d) => {
        const reached = reachedCounts.get(d.id) || 0;
        return {
          id: d.id,
          label: d.label,
          reached,
          stops: stopCounts.get(d.id) || 0,
          pct: total ? Math.round((1000 * reached) / total) / 10 : 0,
        };
      }),
    };
  }

  const btsVideos = videos.filter((x) => x.video_key === "an-unsaying-bts");
  const btsRetention = buildVideoRetention(btsVideos, 60);

  const henosisAudio = videos.filter(
    (x) => x.video_key === "henosis-audio" || x.video_key.startsWith("henosis-audio:"),
  );
  const henosisRetention = buildVideoRetention(henosisAudio, 60);

  // Campaign aggregation (combining registered campaigns and any ad-hoc ?ref= visits)
  const visitById = new Map(visits.map((v) => [v.id, v]));
  const campStats = new Map();
  for (const rc of registeredCampaigns) {
    campStats.set(rc.slug, {
      slug: rc.slug,
      label: rc.label,
      target_path: rc.target_path,
      notify: !!rc.notify,
      registered: true,
      notes: rc.notes || "",
      visits: 0,
      epk: 0,
      screener: 0,
      bts: 0,
      sec: 0,
    });
  }
  for (const v of visits) {
    if (!v.campaign) continue;
    if (!campStats.has(v.campaign)) {
      campStats.set(v.campaign, {
        slug: v.campaign,
        label: v.campaign,
        target_path: v.path,
        notify: false,
        registered: false,
        notes: "",
        visits: 0,
        epk: 0,
        screener: 0,
        bts: 0,
        sec: 0,
      });
    }
    const cs = campStats.get(v.campaign);
    cs.visits++;
    cs.sec += v.active_sec || 0;
  }
  for (const e of events) {
    const v = visitById.get(e.visit);
    if (!v?.campaign || !campStats.has(v.campaign)) continue;
    const cs = campStats.get(v.campaign);
    if (e.kind === "action" && e.target === "download" && /epk/i.test(e.detail))
      cs.epk++;
    if (e.kind === "action" && e.target === "screener") cs.screener++;
  }
  for (const bv of btsVideos) {
    const v = visitById.get(bv.visit);
    if (v?.campaign && campStats.has(v.campaign)) campStats.get(v.campaign).bts++;
  }
  const campaigns = [...campStats.values()]
    .map((cs) => ({
      ...cs,
      avgSec: cs.visits ? cs.sec / cs.visits : 0,
    }))
    .sort((a, b) => b.visits - a.visits || a.label.localeCompare(b.label));

  const topPages = [...pageMap.values()]
    .map((p) => ({
      path: p.path,
      visits: p.visits,
      avgSec: p.visits ? p.sec / p.visits : 0,
    }))
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 8);

  const topReferrers = [...refMap.entries()]
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const topLocations = [...locMap.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const topActions = [...actionMap.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const recent = visits.slice(0, 120).map((v) => ({
    id: v.id,
    started: v.started,
    updated: v.updated,
    path: v.path,
    source: v.campaign ? v.campaign : referrerLabel(v.referrer_host),
    campaign: v.campaign || "",
    referrer_host: v.referrer_host,
    location: locationLabel(v.city, v.region, v.country),
    device: v.device,
    browser: v.browser,
    active_sec: v.active_sec || 0,
    scenes: parseScenes(v.scenes),
    last_scene: v.last_scene || "",
    max_depth: v.max_depth || 0,
    actions: v.actions || 0,
    returning: (visitorCounts.get(v.visitor) || 0) > 1,
  }));

  return json({
    range,
    summary: {
      visits: visits.length,
      visitors: visitorCounts.size,
      avgSec: visits.length ? totalSec / visits.length : 0,
      anUnsayingViews,
      btsStarts: btsRetention.starts,
      epkDownloads,
      screenerClicks,
      henosisOpens,
      pendingRequests: pendingReqs?.n || 0,
    },
    sceneAttention,
    btsRetention,
    henosisRetention,
    campaigns,
    topPages,
    topReferrers,
    topLocations,
    topActions,
    recent,
  });
}

export async function saveCampaign(c) {
  const b = c.body || {};
  const slug = str(b.slug || "", 48)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  check(slug.length >= 2, 400, "Choose a short slug (letters, numbers, hyphens).");
  const label = str(b.label || slug, 80);
  const targetPath = normalizePath(b.target_path || "/an-unsaying");
  const notify = b.notify ? 1 : 0;
  const notes = cleanText(b.notes || "", 500);
  await run(
    c,
    `INSERT INTO site_campaigns (slug,label,target_path,notify,created,last_notified,notes)
     VALUES (?,?,?,?,?,0,?)
     ON CONFLICT(slug) DO UPDATE SET label=excluded.label,target_path=excluded.target_path,notify=excluded.notify,notes=excluded.notes`,
    slug,
    label,
    targetPath,
    notify,
    c.now,
    notes,
  );
  return json({
    ok: true,
    url: `${c.env.ORIGIN}${targetPath}?ref=${slug}`,
  });
}

export async function deleteCampaign(c) {
  const slug = str(c.body?.slug || "", 48);
  await run(c, "DELETE FROM site_campaigns WHERE slug=?", slug);
  return json({ ok: true });
}

function formatActionLabel(target, detail) {
  if (target === "screener") return "Private Screener · " + (detail || "An Unsaying");
  if (target === "download") return "Download · " + (detail || "Asset");
  if (target === "press_copy") return "Press Copy · " + (detail || "Text");
  if (target === "script_request") return "Script Request · " + (detail || "Submitted");
  if (target === "pitch_deck") return "Pitch Deck · " + (detail || "Opened");
  if (target === "screenplay") return "Screenplay · " + (detail || "Opened");
  if (target === "script_modal") return "Read Script · " + (detail || "Opened");
  if (target === "modal") return "Project · " + (detail || "Opened");
  if (target === "henosis_listen") return "Henōsis · Audio Listen";
  if (target === "henosis_open") return "Henōsis · Book Opened";
  if (target === "archive_video") return "Archive Reel · " + (detail || "Played");
  if (target === "outbound") return "Outbound · " + (detail || "Link");
  return (target || "Action") + (detail ? " · " + detail : "");
}

export async function visitDetail(c) {
  const visitId = cleanText(c.body?.visit, 64);
  check(ID_RE.test(visitId), 400);
  const visit = await one(c, "SELECT * FROM site_visits WHERE id=?", visitId);
  check(visit, 404);
  const [events, videos] = await Promise.all([
    all(
      c,
      "SELECT at,path,kind,target,detail,value FROM site_events WHERE visit=? ORDER BY at ASC LIMIT 250",
      visitId,
    ),
    all(
      c,
      "SELECT id,video_key,duration,created,updated,position,furthest,active,intervals,covered,state FROM site_video WHERE visit=? ORDER BY created ASC",
      visitId,
    ),
  ]);
  return json({
    visit: {
      ...visit,
      source: referrerLabel(visit.referrer_host),
      location: locationLabel(visit.city, visit.region, visit.country),
      scenes: parseScenes(visit.scenes),
    },
    events,
    videos,
  });
}
