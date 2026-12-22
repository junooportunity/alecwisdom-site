import { authenticate, directWatch, session, state, logout, openPacket } from "./auth.js";
import { media, begin, event, renew } from "./play.js";
import { manage, cleanup } from "./admin.js";
import { scheduledPersonalSync } from "./personal.js";
import { ingest } from "./telemetry.js";
import { submitRequest } from "./requests.js";
import {
  scriptSession,
  scriptState,
  scriptAuth,
  scriptUnlock,
  scriptLogout,
  scriptPdf,
  scriptRead,
  adminScriptUpload,
} from "./scripts.js";
import { check, json, one, rate, readBoundedJson } from "./common.js";

const security = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self' https://phone.nb.alecwisdom.com:8443; media-src 'self'; img-src 'self' data: blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};

async function routeScript(c, url, slug, path) {
  const { req, env } = c;
  c.base = "/scripts/" + slug;
  const get = ["GET", "HEAD"].includes(req.method);

  if (
    get &&
    [
      "style.css",
      "theme.js",
      "script-reader.js",
      "vendor/pdf.min.mjs",
      "vendor/pdf.worker.min.mjs",
    ].includes(path)
  ) {
    const res = await env.ASSETS.fetch(new Request(url.origin + "/" + path));
    check(res.ok, 404);
    c.staticAsset = true;
    return res;
  }

  c.script = await one(c, "SELECT * FROM scripts WHERE slug=?", slug);
  check(c.script, 404);

  if (get && path === "") {
    const res = await env.ASSETS.fetch(new Request(url.origin + "/script.html"));
    check(res.ok, 404);
    const safeTitle = c.script.title.replace(/[&<>"']/g, "");
    const safeSub = (c.script.subtitle || "Feature Screenplay").replace(
      /[&<>"']/g,
      "",
    );
    const returnHref =
      slug === "jewel-pitch-deck" || slug === "jewel-of-the-silent-plain"
        ? "/jewel-of-the-silent-plain"
        : slug === "knox-city" || slug === "knox-city-pitch-deck"
          ? "/knox-city"
          : slug === "groundwater" || slug === "groundwater-pitch-deck"
            ? "/groundwater"
            : slug === "whispers-of-heavenly-death" || slug === "whispers-pitch-deck"
              ? "/whispers-of-heavenly-death"
              : slug === "used-auto" || slug === "used-auto-pitch-deck"
                ? "/used-auto"
                : slug === "ousia" || slug === "ousia-pitch-deck"
                  ? "/ousia"
                  : slug === "golden-arrow" || slug === "golden-arrow-pitch-deck"
                    ? "/golden-arrow"
                    : slug === "poimandres" || slug === "poimandres-pitch-deck"
                      ? "/poimandres"
                      : slug === "long-dark-home" || slug === "long-dark-home-pitch-deck"
                        ? "/long-dark-home"
                        : "/";
    const ogImagePath =
      returnHref !== "/"
        ? `${env.ORIGIN}/01_images/OG${returnHref}.jpg?v=3`
        : `${env.ORIGIN}/01_images/og-preview.jpg?v=4`;
    const ogBlock = `<meta property="og:type" content="website" />\n    <meta property="og:url" content="${env.ORIGIN}${c.base}" />\n    <meta property="og:site_name" content="Alec Wisdom" />\n    <meta property="og:title" content="${safeTitle}" />\n    <meta property="og:description" content="${safeSub} · Private Material" />\n    <meta property="og:image" content="${ogImagePath}" />\n    <meta property="og:image:type" content="image/jpeg" />\n    <meta property="og:image:width" content="1200" />\n    <meta property="og:image:height" content="630" />\n    <meta name="twitter:card" content="summary_large_image" />\n    <meta name="twitter:title" content="${safeTitle}" />\n    <meta name="twitter:description" content="${safeSub} · Private Material" />\n    <meta name="twitter:image" content="${ogImagePath}" />`;
    const html = (await res.text())
      .replaceAll("@@BASE@@", c.base)
      .replaceAll("@@TITLE@@", safeTitle)
      .replaceAll("@@SUBTITLE@@", safeSub)
      .replaceAll("@@RETURN@@", returnHref)
      .replace("@@OG@@", ogBlock)
      .replaceAll("@@DEMO@@", c.mail ? "true" : "false");
    return new Response(html, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  c.session = await scriptSession(c);
  if (get && path === "pdf") {
    return scriptPdf(c);
  }

  check(req.method === "POST" && path.startsWith("api/"), 405);
  const action = path.slice(4);
  check(
    req.headers.get("Origin") === env.ORIGIN &&
      req.headers.get("X-Screening") === "1" &&
      req.headers.get("Content-Type")?.split(";")[0] === "application/json",
    403,
  );
  const maxBody = c.admin && action === "personal-tx-import" ? 131072 : 16384;
  c.body = await readBoundedJson(req, maxBody);
  c.ip = req.headers.get("CF-Connecting-IP") || "local";

  if (action === "state") {
    if (!c.session) await rate(c, "sOpen", c.ip, 100, 60000);
    return scriptState(c);
  }
  if (action === "request" || action === "verify")
    return scriptAuth(c, action === "verify");
  if (action === "unlock") return scriptUnlock(c);
  if (action === "logout") return scriptLogout(c);
  if (action === "read") return scriptRead(c);
  check(false, 404);
}

async function route(c) {
  const { req, env } = c,
    url = new URL(req.url);
  if (url.hostname === "www.alecwisdom.com") {
    const dest = new URL(url.toString());
    dest.protocol = "https:";
    dest.hostname = "alecwisdom.com";
    return Response.redirect(dest.toString(), 301);
  }
  check(
    env.SECRET?.length >= 32 &&
      env.ADMIN_EMAIL &&
      env.ORIGIN &&
      (c.mail || (env.RESEND_API_KEY && env.FROM && url.protocol === "https:")),
    503,
    "Screenings are unavailable.",
  );
  check(url.origin === env.ORIGIN, 403);
  if (url.pathname === "/api/t") {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204 });
    }
    return ingest(c);
  }
  if (url.pathname === "/api/request") return submitRequest(c);

  const scriptMatch = url.pathname.match(/^\/scripts\/([a-z0-9-]+)(?:\/(.*))?$/);
  if (scriptMatch) {
    return routeScript(c, url, scriptMatch[1], scriptMatch[2] || "");
  }

  const parts = url.pathname.match(
    /^\/(admin\/screeners|admin\/scripts|admin\/festivals|admin\/requests|admin\/monos|admin\/personal|admin\/finance|admin\/habits|admin\/journal|admin|([a-z0-9-]+)\/screener)(?:\/(.*))?$/,
  );
  check(parts, 404);
  c.admin = parts[1] === "admin" || parts[1].startsWith("admin/");
  c.view =
    parts[1] === "admin/screeners"
      ? "screeners"
      : parts[1] === "admin/scripts"
        ? "scripts"
        : parts[1] === "admin/festivals"
          ? "festivals"
          : parts[1] === "admin/requests"
            ? "requests"
            : parts[1] === "admin/monos"
              ? "monos"
              : parts[1] === "admin/personal" || parts[1] === "admin/finance"
                ? "finance"
                : parts[1] === "admin/habits"
                  ? "habits"
                  : parts[1] === "admin/journal"
                    ? "journal"
                    : "activity";
  c.base = "/" + parts[1];
  c.scope = c.admin ? "@admin" : parts[2];
  const path = parts[3] || "";
  const get = ["GET", "HEAD"].includes(req.method);
  if (
    get &&
    ([
      "style.css",
      "theme.js",
      "app.js",
      "dusk.webp",
      "poster.webp",
      "title.png",
      "mpm-logo.png",
      "og.jpg",
      "houston.woff2",
      "vendor/pdf.min.mjs",
      "vendor/pdf.worker.min.mjs",
    ].includes(path) ||
      /^logos\/[a-z0-9-]+\.png$/.test(path))
  ) {
    const res = await env.ASSETS.fetch(new Request(url.origin + "/" + path));
    check(res.ok, 404);
    c.staticAsset = true;
    return res;
  }
  if (get && ["dashboard.js", "metrics.js", "personal-ui.js", "mobile-scenes.js"].includes(path)) {
    check(c.admin && (await session(c)), 401);
    const res = await env.ASSETS.fetch(new Request(url.origin + "/" + path));
    check(res.ok, 404);
    return res;
  }
  if (!c.admin) {
    c.film = await one(c, "SELECT * FROM films WHERE slug=?", c.scope);
    check(c.film, 404);
  }
  if (get && path === "") {
    const res = await env.ASSETS.fetch(new Request(url.origin + "/index.html"));
    check(res.ok, 404);
    let html = (await res.text())
      .replaceAll("@@BASE@@", c.base)
      .replaceAll("@@ADMIN@@", c.admin ? "true" : "false")
      .replaceAll("@@VIEW@@", c.admin ? c.view : "")
      .replaceAll(
        "@@TITLE@@",
        c.admin ? "Admin" : c.film.title.replace(/[&<>"']/g, ""),
      )
      .replaceAll("@@DEMO@@", c.mail ? "true" : "false")
      .replace(
        "@@OG@@",
        !c.admin && c.scope === "an-unsaying"
          ? `<meta property="og:type" content="website" />\n    <meta property="og:title" content="An Unsaying" />\n    <meta property="og:description" content="Private screening" />\n    <meta property="og:image" content="${env.ORIGIN}/an-unsaying/screener/og.jpg?v=1" />\n    <meta property="og:image:type" content="image/jpeg" />\n    <meta property="og:image:width" content="1200" />\n    <meta property="og:image:height" content="630" />\n    <meta property="og:image:alt" content="An Unsaying" />\n    <meta name="twitter:card" content="summary_large_image" />\n    <meta name="twitter:title" content="An Unsaying" />\n    <meta name="twitter:image" content="${env.ORIGIN}/an-unsaying/screener/og.jpg?v=1" />`
          : "",
      );
    if (!c.admin && c.scope !== "an-unsaying")
      html = html
        .replace(
          /<img [^>]*(?:poster\.webp|title\.png)[^>]*>/,
          "<h1>" + c.film.title.replace(/[&<>"']/g, "") + "</h1>",
        )
        .replace(/poster="[^"]+"/, "");
    return new Response(html, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  if (req.method === "GET" && !c.admin && path.startsWith("watch/")) {
    return directWatch(c, path.slice(6));
  }
  c.session = await session(c);
  if (get && !c.admin && path.startsWith("media/")) {
    check(c.session, 401);
    return media(c, path.split("/").slice(1));
  }
  check(req.method === "POST" && path.startsWith("api/"), 405);
  const action = path.slice(4);
  if (c.admin && action === "script-upload") {
    check(
      req.headers.get("Origin") === env.ORIGIN &&
        req.headers.get("X-Screening") === "1",
      403,
    );
    check(c.session, 401, "Please verify your email again.");
    return adminScriptUpload(c);
  }
  check(
    req.headers.get("Origin") === env.ORIGIN &&
      req.headers.get("X-Screening") === "1" &&
      req.headers.get("Content-Type")?.split(";")[0] === "application/json",
    403,
  );
  const maxBody = c.admin && action === "personal-tx-import" ? 131072 : 16384;
  c.body = await readBoundedJson(req, maxBody);
  c.ip = req.headers.get("CF-Connecting-IP") || "local";
  if (action === "state") {
    if (!c.session) await rate(c, "open", c.ip, 100, 60000);
    return state(c);
  }
  if (action === "request" || action === "verify")
    return authenticate(c, action === "verify");
  if (action === "logout") return logout(c);
  check(c.session, 401, "Please verify your email again.");
  if (c.admin) return manage(c, action);
  if (action === "begin") return begin(c);
  if (action === "event") return event(c);
  if (action === "renew") return renew(c);
  if (action === "packet-open") return openPacket(c);
  check(false, 404);
}
export async function serve(req, env, ctx, mail) {
  const c = { req, env, ctx, mail, now: Date.now() };
  let res;
  try {
    res = await route(c);
  } catch (e) {
    if (!e.status) console.error("Screening request failed", e.name);
    res = new Response(
      JSON.stringify({
        error: e.status ? e.message : "Please try again later.",
      }),
      {
        status: e.status || 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
  const result = new Response(req.method === "HEAD" ? null : res.body, res);
  for (const [k, v] of Object.entries(security)) result.headers.set(k, v);
  const url = new URL(req.url);
  if (c.staticAsset && res.ok) {
    result.headers.set(
      "Cache-Control",
      url.searchParams.has("v")
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600",
    );
  }
  if (url.pathname === "/api/t") {
    const reqOrigin = req.headers.get("Origin") || "";
    const allowed = new Set([
      env.ORIGIN,
      env.MPM_ORIGIN || "https://monosprosmonon.com",
      "https://www.monosprosmonon.com",
    ]);
    if (allowed.has(reqOrigin)) {
      result.headers.set("Access-Control-Allow-Origin", reqOrigin);
      result.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
      result.headers.set("Access-Control-Allow-Headers", "Content-Type");
      result.headers.set("Vary", "Origin");
      result.headers.set("Cross-Origin-Resource-Policy", "cross-origin");
    }
  }
  return result;
}
export default {
  fetch: (req, env, ctx) => serve(req, env, ctx),
  scheduled: (_, env, ctx) =>
    ctx.waitUntil(Promise.all([cleanup(env), scheduledPersonalSync(env)])),
};
