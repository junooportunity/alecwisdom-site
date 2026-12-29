import {
  active,
  background,
  check,
  day,
  emailOf,
  equal,
  generic,
  id,
  json,
  mac,
  notify,
  one,
  rate,
  run,
  str,
  send,
} from "./common.js";
import { getPacket, mintScriptAccess } from "./packets.js";
export async function link(c, a) {
  return (
    c.env.ORIGIN +
    "/" +
    a.film +
    "/screener#invite=" +
    a.id +
    "." +
    (await mac(c, "invite", a.film, a.id))
  );
}
async function resolveInvite(c, email) {
  const token = c.body.token;
  if (token) {
    const rawTok = str(token, 150);
    let key = rawTok;
    if (rawTok.includes(".")) {
      const [k, sig] = rawTok.split(".");
      if (rawTok !== k + "." + sig || !equal(sig, await mac(c, "invite", c.scope, k)))
        return null;
      key = k;
    } else if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawTok)) {
      return null;
    }
    const a = await one(
      c,
      "SELECT * FROM invites WHERE id=? AND film=?",
      key,
      c.scope,
    );
    if (
      !active(a, c.now) ||
      (!a.email && c.film.mode !== "link") ||
      (a.email && email && a.email !== email)
    )
      return null;
    return a;
  }
  if (email)
    return one(
      c,
      "SELECT * FROM invites WHERE film=? AND email=? AND revoked IS NULL AND expires>? ORDER BY created DESC LIMIT 1",
      c.scope,
      email,
      c.now,
    );
}
const cookieName = (c) =>
  (c.mail && c.env.ORIGIN.startsWith("http:") ? "local_" : "__Host-") +
  (c.admin ? "admin_session" : "screen_" + c.scope);
function cookie(c, val, seconds) {
  return {
    "Set-Cookie":
      cookieName(c) +
      "=" +
      val +
      "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
      seconds +
      (c.mail && c.env.ORIGIN.startsWith("http:") ? "" : "; Secure"),
  };
}
export async function session(c) {
  const raw = c.req.headers
    .get("Cookie")
    ?.split(/;\s*/)
    .find((t) => t.startsWith(cookieName(c) + "="))
    ?.split("=")[1];
  if (!raw) return;
  const sid = await mac(c, "session", raw);
  if (c.admin)
    return one(
      c,
      "SELECT id,email,expires FROM sessions WHERE id=? AND scope=? AND email=? AND expires>?",
      sid,
      c.scope,
      c.env.ADMIN_EMAIL,
      c.now,
    );
  return one(
    c,
    `SELECT s.id,s.viewer,s.invite,s.email,s.expires,v.position,i.max_views,v.first,v.last,i.packet_feature,i.director_note
 FROM sessions s JOIN viewers v ON v.id=s.viewer JOIN invites i ON i.id=s.invite
 WHERE s.id=? AND s.scope=? AND s.expires>? AND v.blocked IS NULL AND i.revoked IS NULL
 AND i.expires>? AND i.film=s.scope AND (i.email=s.email OR (i.email IS NULL AND ?='link'))`,
    sid,
    c.scope,
    c.now,
    c.now,
    c.film.mode,
  );
}
export async function state(c) {
  const s = c.session;
  if (c.admin) return json({ verified: !!s });
  const a = c.body.token ? await resolveInvite(c) : null;
  const ok = s && (!c.body.token || s.invite === a?.id);
  if (ok) {
    await run(c, "UPDATE viewers SET accessed=? WHERE id=?", c.now, s.viewer);
    const has720 = !!(
      c.film.media &&
      (await c.env.MEDIA.head(c.film.media.replace(/\.mp4$/, "-720p.mp4")))
    );
    let packet = null;
    if (s.packet_feature) {
      const pkt = getPacket(s.packet_feature);
      if (pkt) {
        const [scriptRow, deckRow] = await Promise.all([
          one(c, "SELECT slug,pages,r2_key FROM scripts WHERE slug=?", pkt.scriptSlug),
          one(c, "SELECT slug,pages,r2_key FROM scripts WHERE slug=?", pkt.deckSlug),
        ]);
        packet = {
          slug: pkt.slug,
          title: pkt.title,
          facts: pkt.facts,
          status: pkt.status,
          logline: pkt.logline,
          directorNote: s.director_note || pkt.defaultDirectorNote,
          poster: pkt.poster,
          scriptSlug: pkt.scriptSlug,
          deckSlug: pkt.deckSlug,
          hasScript: !!scriptRow?.r2_key,
          hasDeck: !!deckRow?.r2_key,
          scriptPages: scriptRow?.pages || pkt.pages,
          deckUrl: "/scripts/" + pkt.deckSlug,
          scriptUrl: "/scripts/" + pkt.scriptSlug,
        };
      }
    }
    return json({
      verified: true,
      position: s.position,
      seconds: c.film.seconds,
      captioned: !!c.film.captions,
      qualities: has720 ? ["1080p", "720p"] : ["1080p"],
      packet,
    });
  }
  if (!ok && a && a.email) {
    const v = await one(
      c,
      `INSERT INTO viewers(id,film,email,first,last,invite,verified,accessed)
       VALUES (?,?,?,?,?,?,?,?)
       ON CONFLICT(film,email) DO UPDATE SET first=excluded.first,last=excluded.last,invite=excluded.invite,accessed=excluded.accessed
       WHERE viewers.blocked IS NULL RETURNING id,position`,
      id(),
      c.scope,
      a.email,
      a.first || "",
      a.last || "",
      a.id,
      c.now,
      c.now,
    );
    if (v) {
      const raw = id() + id();
      const expires = Math.min(c.now + 30 * day, a.expires);
      await run(
        c,
        "INSERT INTO sessions VALUES (?,?,?,?,?,?)",
        await mac(c, "session", raw),
        c.scope,
        a.email,
        v.id,
        a.id,
        expires,
      );
      const has720 = !!(
        c.film.media &&
        (await c.env.MEDIA.head(c.film.media.replace(/\.mp4$/, "-720p.mp4")))
      );
      let packet = null;
      if (a.packet_feature) {
        const pkt = getPacket(a.packet_feature);
        if (pkt) {
          const [scriptRow, deckRow] = await Promise.all([
            one(c, "SELECT slug,pages,r2_key FROM scripts WHERE slug=?", pkt.scriptSlug),
            one(c, "SELECT slug,pages,r2_key FROM scripts WHERE slug=?", pkt.deckSlug),
          ]);
          packet = {
            slug: pkt.slug,
            title: pkt.title,
            facts: pkt.facts,
            status: pkt.status,
            logline: pkt.logline,
            directorNote: a.director_note || pkt.defaultDirectorNote,
            poster: pkt.poster,
            scriptSlug: pkt.scriptSlug,
            deckSlug: pkt.deckSlug,
            hasScript: !!scriptRow?.r2_key,
            hasDeck: !!deckRow?.r2_key,
            scriptPages: scriptRow?.pages || pkt.pages,
            deckUrl: "/scripts/" + pkt.deckSlug,
            scriptUrl: "/scripts/" + pkt.scriptSlug,
          };
        }
      }
      const maxAge = Math.max(60, Math.floor((expires - c.now) / 1000));
      return json(
        {
          verified: true,
          position: v.position || 0,
          seconds: c.film.seconds,
          captioned: !!c.film.captions,
          qualities: has720 ? ["1080p", "720p"] : ["1080p"],
          packet,
        },
        cookie(c, raw, maxAge),
      );
    }
  }
  return json({
    verified: false,
    prefill: a?.email ? { first: a.first, last: a.last, email: a.email } : null,
  });
}
export async function openPacket(c) {
  const s = c.session;
  check(s && s.packet_feature, 404, "No feature packet is attached to this screening.");
  const pkt = getPacket(s.packet_feature);
  check(pkt, 404, "Feature packet unavailable.");
  const target = str(c.body?.target || "script", 20);
  check(target === "script" || target === "deck", 400);
  const viewer = {
    email: s.email,
    first: s.first,
    last: s.last,
    viewer: s.viewer,
    invite: s.invite,
    expires: s.expires,
  };
  const minted = await mintScriptAccess(
    c,
    target === "deck" ? pkt.deckSlug : pkt.scriptSlug,
    viewer,
  );
  return json({ ok: true, url: minted.url }, minted.cookieHeader);
}
export async function logout(c) {
  if (c.session) await run(c, "DELETE FROM sessions WHERE id=?", c.session.id);
  return json({}, cookie(c, "", 0));
}
function randomCode() {
  let n;
  do {
    n = crypto.getRandomValues(new Uint32Array(1))[0];
  } while (n >= 4294000000);
  return String(n % 1000000).padStart(6, "0");
}
export async function authenticate(c, verify) {
  const b = c.body,
    email = emailOf(b.email);
  const first = c.admin ? "" : str(b.first, 70),
    last = c.admin ? "" : str(b.last, 70);
  const kind = verify ? "try" : "request";
  await rate(c, kind + "IP", c.ip, verify ? 60 : 25, 600000);
  await rate(c, kind + "Email", email, verify ? 12 : 5, 600000);
  const invitation = c.admin ? null : await resolveInvite(c, email);
  const allowed = c.admin ? email === c.env.ADMIN_EMAIL : !!invitation;
  const key = await mac(c, "otp", c.scope, email);
  const hash = (code) =>
    mac(c, "challenge", key, invitation?.id || "", first, last, code);
  if (!verify) {
    const code = randomCode();
    const row = await one(
      c,
      `INSERT INTO codes VALUES(?,?,?,0) ON CONFLICT(key) DO UPDATE SET digest=excluded.digest,created=excluded.created,tries=0
  WHERE codes.created<=? RETURNING created`,
      key,
      allowed ? await hash(code) : await mac(c, id()),
      c.now,
      c.now - 60000,
    );
    if (row && allowed) {
      const title = c.admin ? "Admin" : c.film.title;
      background(
        c,
        send(
          c,
          email,
          title + " · Verification code",
          title +
            "\n\n" +
            code +
            "\n\nEnter this single-use code within 10 minutes. If you did not request it, ignore this message. Never share this code.\n\nAlec Wisdom",
          id(),
        ),
      );
    }
    return json({
      cooldown: 60,
      ...(c.mail && c.env.PREVIEW_END && row && allowed
        ? { previewCode: code }
        : {}),
    });
  }
  check(/^\d{6}$/.test(b.code), 401, generic);
  const digest = await hash(b.code);
  // Compare and invalidate in one database write. Competing requests cannot both win.
  const row = await one(
    c,
    `UPDATE codes SET tries=CASE WHEN digest=? THEN 6 ELSE tries+1 END
 WHERE key=? AND created>? AND tries<5 RETURNING tries`,
    digest,
    key,
    c.now - 600000,
  );
  check(allowed && row?.tries === 6, 401, generic);
  let viewer = null,
    expires = c.now + 30 * day;
  if (!c.admin) {
    expires = Math.min(expires, invitation.expires);
    const v = await one(
      c,
      `INSERT INTO viewers(id,film,email,first,last,invite,verified,accessed)
  SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM invites WHERE id=? AND revoked IS NULL AND expires>?)
  ON CONFLICT(film,email) DO UPDATE SET first=excluded.first,last=excluded.last,invite=excluded.invite,accessed=excluded.accessed
  WHERE viewers.blocked IS NULL RETURNING id`,
      id(),
      c.scope,
      email,
      first,
      last,
      invitation.id,
      c.now,
      c.now,
      invitation.id,
      c.now,
    );
    check(v, 401, generic);
    viewer = v.id;
  }
  const raw = id() + id();
  await run(
    c,
    "INSERT INTO sessions VALUES (?,?,?,?,?,?)",
    await mac(c, "session", raw),
    c.scope,
    email,
    viewer,
    invitation?.id || null,
    expires,
  );
  if (viewer) background(c, notify(c, viewer, "verify", invitation.id));
  return json(
    { verified: true },
    cookie(c, raw, Math.floor((expires - c.now) / 1000)),
  );
}
export async function directWatch(c, token) {
  const [key, sig] = str(token, 150).split(".");
  check(
    key && sig && token === key + "." + sig && equal(sig, await mac(c, "invite", c.scope, key)),
    403,
    "This screening link is invalid or expired.",
  );
  const a = await one(
    c,
    "SELECT * FROM invites WHERE id=? AND film=? AND revoked IS NULL AND expires>? AND email IS NOT NULL",
    key,
    c.scope,
    c.now,
  );
  check(a, 403, "This screening link is invalid or expired.");
  const expires = Math.min(c.now + 30 * day, a.expires);
  const v = await one(
    c,
    `INSERT INTO viewers(id,film,email,first,last,invite,verified,accessed)
  SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM invites WHERE id=? AND revoked IS NULL AND expires>?)
  ON CONFLICT(film,email) DO UPDATE SET first=excluded.first,last=excluded.last,invite=excluded.invite,accessed=excluded.accessed
  WHERE viewers.blocked IS NULL RETURNING id`,
    id(),
    c.scope,
    a.email,
    a.first || "Guest",
    a.last || "",
    a.id,
    c.now,
    c.now,
    a.id,
    c.now,
  );
  check(v, 403, "This screening link is invalid or expired.");
  const raw = id() + id();
  await run(
    c,
    "INSERT INTO sessions VALUES (?,?,?,?,?,?)",
    await mac(c, "session", raw),
    c.scope,
    a.email,
    v.id,
    a.id,
    expires,
  );
  return new Response(null, {
    status: 302,
    headers: {
      Location: c.base,
      ...cookie(c, raw, Math.floor((expires - c.now) / 1000)),
    },
  });
}
