// Isolated preview entry point. Never bind production data or a mail provider.
import { serve } from "../src/worker.js";
import { link } from "../src/auth.js";
import { mac, equal } from "../src/common.js";
const headers = {
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow",
  "referrer-policy": "no-referrer",
  "content-security-policy":
    "default-src 'none'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
};
const deny = () =>
  new Response("Private preview unavailable.", { status: 404, headers });
const base = "/an-unsaying/screener";
const launch = base + "/preview";
const boot = `const key=location.hash.slice(1);history.replaceState(null,'',location.pathname);fetch(location.pathname,{method:'POST',headers:{'X-Preview':key}}).then(async r=>{if(r.ok)location.replace(await r.text());else document.body.textContent='Private preview unavailable.'})`;
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const left = Math.floor((Number(env.PREVIEW_END) - Date.now()) / 1000);
    if (
      !(left > 0) ||
      url.origin !== env.ORIGIN ||
      !env.SECRET ||
      env.RESEND_API_KEY ||
      env.ADMIN_EMAIL !== "director@example.test"
    )
      return deny();
    const page = url.pathname;
    if (page === launch && req.method === "GET")
      return new Response(
        '<!doctype html><meta name="color-scheme" content="dark"><title>Private screening</title><body><script src="' +
          launch +
          '.js"></script>',
        { headers: { ...headers, "content-type": "text/html" } },
      );
    if (page === launch + ".js")
      return new Response(boot, {
        headers: { ...headers, "content-type": "text/javascript" },
      });
    const gate = await mac({ env }, "preview-cookie", env.PREVIEW_END);
    if (
      page === launch &&
      req.method === "POST" &&
      req.headers.get("origin") === env.ORIGIN
    ) {
      const key = req.headers.get("X-Preview");
      const admin = equal(
        key,
        await mac({ env }, "admin-test", env.PREVIEW_END),
      );
      if (
        !admin &&
        !equal(key, await mac({ env }, "viewer-test", env.PREVIEW_END))
      )
        return deny();
      const signed = admin
        ? await mac({ env }, "admin-cookie", env.PREVIEW_END)
        : gate;
      return new Response(
        admin
          ? "/admin/screeners"
          : await link({ env }, { film: "an-unsaying", id: "sample" }),
        {
          headers: {
            ...headers,
            "set-cookie":
              "__Host-" +
              (admin ? "admin_test" : "viewer_test") +
              "=" +
              signed +
              "; Max-Age=" +
              left +
              "; Path=/; Secure; HttpOnly; SameSite=Lax",
          },
        },
      );
    }
    const cookies = req.headers.get("Cookie")?.split(/;\s*/) || [];
    const admin = cookies.includes(
      "__Host-admin_test=" +
        (await mac({ env }, "admin-cookie", env.PREVIEW_END)),
    );
    if (
      !admin &&
      ((!page.startsWith(base + "/") && page !== base) ||
        !cookies.includes("__Host-viewer_test=" + gate))
    )
      return deny();
    if (req.method === "POST" && /\/api\/(request|verify|create)$/.test(page)) {
      if (Number(req.headers.get("Content-Length") ?? Infinity) > 16384)
        return deny();
      const data = await req
        .clone()
        .json()
        .catch(() => null);
      if (
        !data ||
        (data.email && !String(data.email).toLowerCase().endsWith(".test"))
      )
        return Response.json(
          { error: "Use a fictional .test address for this preview." },
          { status: 400, headers },
        );
    }
    return serve(req, env, ctx, async () => {});
  },
};
