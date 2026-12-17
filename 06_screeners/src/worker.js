import { authenticate, directWatch, session, state, logout } from "./auth.js";
import { media, begin, event, renew } from "./play.js";
import { manage, cleanup } from "./admin.js";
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
import { check, json, one, rate } from "./common.js";

const security = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; media-src 'self'; img-src 'self' data: blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};

async function routeScript(c, url, slug, path) {
  const { req, env } = c;
  c.script = await one(c, "SELECT * FROM scripts WHERE slug=?", slug);
  check(c.script, 404);
  c.base = "/scripts/" + slug;
  const get = ["GET", "HEAD"].includes(req.method);

  if (
    get &&
    [
      "",
      "style.css",
      "script-reader.js",
      "vendor/pdf.min.mjs",
      "vendor/pdf.worker.min.mjs",
    ].includes(path)
  ) {
    const assetPath = path || "script.html";
    const res = await env.ASSETS.fetch(new Request(url.origin + "/" + assetPath));
    check(res.ok, 404);
    if (path) return res;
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
    const html = (await res.text())
      .replaceAll("@@BASE@@", c.base)
      .replaceAll("@@TITLE@@", safeTitle)
      .replaceAll("@@SUBTITLE@@", safeSub)
      .replaceAll("@@RETURN@@", returnHref)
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
  check(
    req.headers.get("Origin") === env.ORIGIN &&
      req.headers.get("X-Screening") === "1" &&
      req.headers.get("Content-Type")?.split(";")[0] === "application/json",
    403,
  );
  check(Number(req.headers.get("Content-Length") ?? Infinity) <= 16384, 413);
  try {
    c.body = await req.json();
  } catch {
    check(false);
  }
  check(c.body && typeof c.body === "object" && !Array.isArray(c.body));
  const action = path.slice(4);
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
  if (url.pathname === "/api/t") return ingest(c);
  if (url.pathname === "/api/request") return submitRequest(c);

  const scriptMatch = url.pathname.match(/^\/scripts\/([a-z0-9-]+)(?:\/(.*))?$/);
  if (scriptMatch) {
    return routeScript(c, url, scriptMatch[1], scriptMatch[2] || "");
  }

  const parts = url.pathname.match(
    /^\/(admin\/screeners|admin\/scripts|admin\/requests|admin|([a-z0-9-]+)\/screener)(?:\/(.*))?$/,
  );
  check(parts, 404);
  c.admin = parts[1] === "admin" || parts[1].startsWith("admin/");
  c.view =
    parts[1] === "admin/screeners"
      ? "screeners"
      : parts[1] === "admin/scripts"
        ? "scripts"
        : parts[1] === "admin/requests"
          ? "requests"
          : "activity";
  c.base = "/" + parts[1];
  c.scope = c.admin ? "@admin" : parts[2];
  const path = parts[3] || "";
  if (!c.admin) {
    c.film = await one(c, "SELECT * FROM films WHERE slug=?", c.scope);
    check(c.film, 404);
  }
  const get = ["GET", "HEAD"].includes(req.method);
  if (
    get &&
    [
      "",
      "style.css",
      "app.js",
      "dusk.webp",
      "poster.webp",
      "title.png",
      "og.jpg",
      "houston.woff2",
      "dashboard.js",
      "metrics.js",
      "vendor/pdf.min.mjs",
      "vendor/pdf.worker.min.mjs",
    ].includes(path)
  ) {
    if (["dashboard.js", "metrics.js"].includes(path))
      check(c.admin && (await session(c)), 401);
    const res = await env.ASSETS.fetch(
      new Request(url.origin + "/" + (path || "index.html")),
    );
    check(res.ok, 404);
    if (path) return res;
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
  check(Number(req.headers.get("Content-Length") ?? Infinity) <= 16384, 413);
  try {
    c.body = await req.json();
  } catch {
    check(false);
  }
  check(c.body && typeof c.body === "object" && !Array.isArray(c.body));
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
  check(false, 404);
}
export async function serve(req, env, ctx, mail) {
  let res;
  try {
    res = await route({ req, env, ctx, mail, now: Date.now() });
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
  return result;
}
export default {
  fetch: (req, env, ctx) => serve(req, env, ctx),
  scheduled: (_, env, ctx) => ctx.waitUntil(cleanup(env)),
};
