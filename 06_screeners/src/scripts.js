import {
  active,
  all,
  background,
  cats,
  check,
  day,
  device,
  emailOf,
  equal,
  generic,
  id,
  json,
  mac,
  one,
  rate,
  run,
  send,
  stmt,
  str,
} from "./common.js";

const cookieName = (c) =>
  (c.mail && c.env.ORIGIN.startsWith("http:") ? "local_" : "__Host-") +
  "script_" +
  c.script.slug;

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

export async function scriptLink(c, inv) {
  return (
    c.env.ORIGIN +
    "/scripts/" +
    inv.script +
    "#invite=" +
    inv.id +
    "." +
    (await mac(c, "script_invite", inv.script, inv.id))
  );
}

async function resolveScriptInvite(c, email) {
  const token = c.body?.token;
  if (token) {
    const rawTok = str(token, 150);
    let key = rawTok;
    if (rawTok.includes(".")) {
      const [k, sig] = rawTok.split(".");
      if (rawTok !== k + "." + sig || !equal(sig, await mac(c, "script_invite", c.script.slug, k)))
        return null;
      key = k;
    } else if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawTok)) {
      return null;
    }
    const inv = await one(
      c,
      "SELECT * FROM script_invites WHERE id=? AND script=?",
      key,
      c.script.slug,
    );
    if (
      !active(inv, c.now) ||
      (!inv.email && c.script.mode !== "link") ||
      (inv.email && email && inv.email !== email)
    )
      return null;
    return inv;
  }
  if (email) {
    return one(
      c,
      "SELECT * FROM script_invites WHERE script=? AND email=? AND revoked IS NULL AND expires>? ORDER BY created DESC LIMIT 1",
      c.script.slug,
      email,
      c.now,
    );
  }
  return null;
}

export async function scriptSession(c) {
  const raw = c.req.headers
    .get("Cookie")
    ?.split(/;\s*/)
    .find((t) => t.startsWith(cookieName(c) + "="))
    ?.split("=")[1];
  if (!raw) return null;
  const sid = await mac(c, "session", raw);
  const scope = "script:" + c.script.slug;
  return one(
    c,
    `SELECT s.id,s.email,s.expires,r.id AS reader,r.first,r.last,r.last_page,r.invite,i.watermark
     FROM sessions s
     JOIN script_readers r ON r.script=? AND r.email=s.email
     JOIN script_invites i ON i.id=r.invite
     WHERE s.id=? AND s.scope=? AND s.expires>? AND r.blocked IS NULL
     AND i.revoked IS NULL AND i.expires>? AND (i.email=s.email OR (i.email IS NULL AND (?='link' OR i.category='password')))`,
    c.script.slug,
    sid,
    scope,
    c.now,
    c.now,
    c.script.mode,
  );
}

function scriptReturnHref(slug) {
  if (slug === "jewel-pitch-deck" || slug === "jewel-of-the-silent-plain") {
    return "/jewel-of-the-silent-plain";
  }
  if (slug === "knox-city" || slug === "knox-city-pitch-deck") return "/knox-city";
  if (slug === "groundwater" || slug === "groundwater-pitch-deck") return "/groundwater";
  if (slug === "whispers-of-heavenly-death" || slug === "whispers-pitch-deck") return "/whispers-of-heavenly-death";
  if (slug === "used-auto" || slug === "used-auto-pitch-deck") return "/used-auto";
  if (slug === "ousia" || slug === "ousia-pitch-deck") return "/ousia";
  if (slug === "golden-arrow" || slug === "golden-arrow-pitch-deck") return "/golden-arrow";
  if (slug === "poimandres" || slug === "poimandres-pitch-deck") return "/poimandres";
  if (slug === "long-dark-home" || slug === "long-dark-home-pitch-deck") return "/long-dark-home";
  return "/";
}

export async function scriptState(c) {
  const s = c.session;
  const inv = c.body?.token ? await resolveScriptInvite(c) : null;
  const ok = s && (!c.body?.token || s.invite === inv?.id);
  if (ok) {
    await run(c, "UPDATE script_readers SET accessed=? WHERE id=?", c.now, s.reader);
    return json({
      verified: true,
      title: c.script.title,
      subtitle: c.script.subtitle,
      pages: c.script.pages,
      hasPdf: !!c.script.r2_key,
      hasPassword: !!c.script.password_hash,
      returnHref: scriptReturnHref(c.script.slug),
      lastPage: s.last_page || 1,
      watermark: s.watermark ? (s.first + " " + s.last).toUpperCase() : "",
    });
  }
  if (!ok && inv && inv.email) {
    const reader = await one(
      c,
      `INSERT INTO script_readers(id,script,email,first,last,invite,verified,accessed,last_page)
       VALUES (?,?,?,?,?,?,?,?,1)
       ON CONFLICT(script,email) DO UPDATE SET first=excluded.first,last=excluded.last,invite=excluded.invite,accessed=excluded.accessed
       WHERE script_readers.blocked IS NULL RETURNING id,last_page`,
      id(),
      c.script.slug,
      inv.email,
      inv.first || "",
      inv.last || "",
      inv.id,
      c.now,
      c.now,
    );
    if (reader) {
      const raw = id() + id();
      const scope = "script:" + c.script.slug;
      const expires = Math.min(c.now + 30 * day, inv.expires);
      await run(
        c,
        "INSERT INTO sessions VALUES (?,?,?,?,?,?)",
        await mac(c, "session", raw),
        scope,
        inv.email,
        null,
        null,
        expires,
      );
      const maxAge = Math.max(60, Math.floor((expires - c.now) / 1000));
      return json(
        {
          verified: true,
          title: c.script.title,
          subtitle: c.script.subtitle,
          pages: c.script.pages,
          hasPdf: !!c.script.r2_key,
          hasPassword: !!c.script.password_hash,
          returnHref: scriptReturnHref(c.script.slug),
          lastPage: reader.last_page || 1,
          watermark: inv.watermark ? (inv.first + " " + inv.last).toUpperCase() : "",
        },
        cookie(c, raw, maxAge),
      );
    }
  }
  return json({
    verified: false,
    title: c.script.title,
    subtitle: c.script.subtitle,
    hasPdf: !!c.script.r2_key,
    hasPassword: !!c.script.password_hash,
    returnHref: scriptReturnHref(c.script.slug),
    prefill: inv?.email
      ? { first: inv.first, last: inv.last, email: inv.email }
      : null,
  });
}

function unavailableMessage(script) {
  const isDeck =
    /deck/i.test(script.subtitle || "") || script.slug.endsWith("-pitch-deck");
  return isDeck
    ? "This pitch deck has not been uploaded yet."
    : "This screenplay has not been uploaded yet.";
}

export async function scriptUnlock(c) {
  const b = c.body || {};
  await rate(c, "sPassIP", c.ip, 20, 900000);
  check(c.script.r2_key, 404, unavailableMessage(c.script));
  check(c.script.password_hash, 403, "Password access is not enabled for this document.");
  const email = emailOf(b.email);
  const first = str(b.first, 70);
  const last = str(b.last, 70);
  const password = str(b.password, 128);
  const expected = await mac(c, "script_password", c.script.slug, password);
  check(equal(expected, c.script.password_hash), 401, "Incorrect password.");

  const pwInviteId = "pw_" + c.script.slug;
  const farExpiry = c.now + 3650 * day;
  await run(
    c,
    `INSERT INTO script_invites (id,script,email,first,last,label,category,notes,created,expires,revoked,watermark)
     VALUES (?,?,NULL,NULL,NULL,'Password access','password','',?,?,NULL,1)
     ON CONFLICT(id) DO UPDATE SET revoked=NULL,expires=excluded.expires`,
    pwInviteId,
    c.script.slug,
    c.now,
    farExpiry,
  );

  const reader = await one(
    c,
    `INSERT INTO script_readers(id,script,email,first,last,invite,verified,accessed,last_page)
     VALUES (?,?,?,?,?,?,?,?,1)
     ON CONFLICT(script,email) DO UPDATE SET first=excluded.first,last=excluded.last,invite=excluded.invite,accessed=excluded.accessed
     WHERE script_readers.blocked IS NULL RETURNING id`,
    id(),
    c.script.slug,
    email,
    first,
    last,
    pwInviteId,
    c.now,
    c.now,
  );
  check(reader, 401, generic);

  const expires = c.now + 14 * day;
  const raw = id() + id();
  const scope = "script:" + c.script.slug;
  await run(
    c,
    "INSERT INTO sessions VALUES (?,?,?,?,?,?)",
    await mac(c, "session", raw),
    scope,
    email,
    null,
    null,
    expires,
  );
  return json(
    { verified: true },
    cookie(c, raw, Math.floor((expires - c.now) / 1000)),
  );
}

function randomCode() {
  let n;
  do {
    n = crypto.getRandomValues(new Uint32Array(1))[0];
  } while (n >= 4294000000);
  return String(n % 1000000).padStart(6, "0");
}

export async function scriptAuth(c, verify) {
  check(c.script.r2_key, 404, unavailableMessage(c.script));
  const b = c.body || {};
  const email = emailOf(b.email);
  const first = str(b.first, 70);
  const last = str(b.last, 70);
  const scope = "script:" + c.script.slug;
  const kind = verify ? "sTry" : "sReq";
  await rate(c, kind + "IP", c.ip, verify ? 60 : 25, 600000);
  await rate(c, kind + "Email", email, verify ? 12 : 5, 600000);

  const invitation = await resolveScriptInvite(c, email);
  const allowed = !!invitation;
  const key = await mac(c, "otp", scope, email);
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
      const isDeck =
        /deck/i.test(c.script.subtitle || "") ||
        c.script.slug.endsWith("-pitch-deck");
      const docLabel = isDeck ? "Pitch Deck" : c.script.subtitle || "Feature Screenplay";
      const subject =
        c.script.title +
        (isDeck ? " · Pitch Deck" : "") +
        " · Verification code";
      const actionLine = isDeck
        ? "Enter this single-use code within 10 minutes to view the private pitch deck. Never share this code."
        : "Enter this single-use code within 10 minutes to read the private screenplay. Never share this code.";
      background(
        c,
        send(
          c,
          email,
          subject,
          c.script.title +
            " · " +
            docLabel +
            "\n\n" +
            code +
            "\n\n" +
            actionLine +
            "\n\nAlec Wisdom",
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
  const row = await one(
    c,
    `UPDATE codes SET tries=CASE WHEN digest=? THEN 6 ELSE tries+1 END
     WHERE key=? AND created>? AND tries<5 RETURNING tries`,
    digest,
    key,
    c.now - 600000,
  );
  check(allowed && row?.tries === 6, 401, generic);

  const expires = Math.min(c.now + 30 * day, invitation.expires);
  const reader = await one(
    c,
    `INSERT INTO script_readers(id,script,email,first,last,invite,verified,accessed,last_page)
     SELECT ?,?,?,?,?,?,?,?,1 WHERE EXISTS(SELECT 1 FROM script_invites WHERE id=? AND revoked IS NULL AND expires>?)
     ON CONFLICT(script,email) DO UPDATE SET first=excluded.first,last=excluded.last,invite=excluded.invite,accessed=excluded.accessed
     WHERE script_readers.blocked IS NULL RETURNING id`,
    id(),
    c.script.slug,
    email,
    first,
    last,
    invitation.id,
    c.now,
    c.now,
    invitation.id,
    c.now,
  );
  check(reader, 401, generic);

  const raw = id() + id();
  await run(
    c,
    "INSERT INTO sessions VALUES (?,?,?,?,?,?)",
    await mac(c, "session", raw),
    scope,
    email,
    null,
    null,
    expires,
  );
  return json(
    { verified: true },
    cookie(c, raw, Math.floor((expires - c.now) / 1000)),
  );
}

export async function scriptLogout(c) {
  if (c.session) await run(c, "DELETE FROM sessions WHERE id=?", c.session.id);
  return json({}, cookie(c, "", 0));
}

export async function scriptPdf(c) {
  check(c.session, 401);
  check(c.script.r2_key, 404, "Script PDF has not been uploaded yet.");
  const obj = await c.env.MEDIA.get(c.script.r2_key);
  check(obj, 404);
  return new Response(obj.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline",
      ETag: obj.httpEtag,
    },
  });
}

export async function scriptRead(c) {
  check(c.session, 401);
  const b = c.body || {};
  const readId = str(b.read || "", 64);
  check(/^[a-zA-Z0-9_-]{6,64}$/.test(readId), 400);
  const page = Number(b.page);
  const delta = Number(b.delta || 0);
  const totalPages = Number(b.totalPages || 0);
  check(Number.isInteger(page) && page >= 1 && page <= 500, 400);
  check(Number.isFinite(delta) && delta >= 0 && delta <= 60, 400);

  await rate(c, "scriptRead", c.session.reader, 240, 60000);

  const [dev, browser] = device(c.req.headers.get("User-Agent") || "");
  const existing = await one(
    c,
    "SELECT * FROM script_reads WHERE id=? AND reader=? AND script=?",
    readId,
    c.session.reader,
    c.script.slug,
  );

  const statements = [];
  if (
    Number.isInteger(totalPages) &&
    totalPages > 0 &&
    totalPages <= 500 &&
    c.script.pages !== totalPages
  ) {
    statements.push(
      stmt(
        c,
        "UPDATE scripts SET pages=? WHERE slug=?",
        totalPages,
        c.script.slug,
      ),
    );
  }

  if (!existing) {
    const pagesMap = { [String(page)]: Math.round(delta * 10) / 10 };
    statements.push(
      stmt(
        c,
        `INSERT INTO script_reads
         (id,reader,script,invite,device,browser,created,updated,last_page,furthest_page,active_sec,pages_json)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        readId,
        c.session.reader,
        c.script.slug,
        c.session.invite,
        dev,
        browser,
        c.now,
        c.now,
        page,
        page,
        Math.round(delta * 10) / 10,
        JSON.stringify(pagesMap),
      ),
    );
  } else {
    let pagesMap = {};
    try {
      pagesMap = JSON.parse(existing.pages_json || "{}");
    } catch {}
    const k = String(page);
    pagesMap[k] = Math.min(3600, Math.round(((pagesMap[k] || 0) + delta) * 10) / 10);
    const furthest = Math.max(existing.furthest_page || 1, page);
    const active = Math.min(28800, Math.round(((existing.active_sec || 0) + delta) * 10) / 10);
    statements.push(
      stmt(
        c,
        `UPDATE script_reads SET updated=?,last_page=?,furthest_page=?,active_sec=?,pages_json=? WHERE id=?`,
        c.now,
        page,
        furthest,
        active,
        JSON.stringify(pagesMap),
        readId,
      ),
    );
  }

  statements.push(
    stmt(
      c,
      "UPDATE script_readers SET accessed=?,last_page=? WHERE id=?",
      c.now,
      page,
      c.session.reader,
    ),
  );
  await c.env.DB.batch(statements);
  return json({ ok: true });
}

/* ==================== ADMIN SCRIPT MANAGEMENT ==================== */

export async function adminScriptUpload(c) {
  const url = new URL(c.req.url);
  const slug = str(url.searchParams.get("slug") || "", 64);
  const pages = Number(url.searchParams.get("pages") || 0);
  const sc = await one(c, "SELECT * FROM scripts WHERE slug=?", slug);
  check(sc, 404, "Script not found.");

  const ct = (c.req.headers.get("Content-Type") || "").toLowerCase();
  check(ct.includes("application/pdf"), 400, "Upload a PDF file.");
  const buf = await c.req.arrayBuffer();
  check(buf.byteLength > 100 && buf.byteLength <= 26214400, 413, "PDF must be under 25 MB.");
  const head = new TextDecoder().decode(new Uint8Array(buf.slice(0, 5)));
  check(head === "%PDF-", 400, "File is not a valid PDF.");

  const key = "scripts/" + sc.slug + ".pdf";
  await c.env.MEDIA.put(key, buf, {
    httpMetadata: { contentType: "application/pdf" },
  });
  await run(
    c,
    "UPDATE scripts SET r2_key=?,pages=?,size=?,uploaded=? WHERE slug=?",
    key,
    Number.isInteger(pages) && pages > 0 && pages <= 500 ? pages : sc.pages,
    buf.byteLength,
    c.now,
    sc.slug,
  );
  return json({ ok: true, size: buf.byteLength, pages });
}

export async function adminScripts(c, action) {
  const b = c.body || {};

  if (action === "script-list") {
    const [rows, readerCounts, inviteCounts] = await Promise.all([
      all(c, "SELECT * FROM scripts ORDER BY title ASC, subtitle ASC"),
      all(c, "SELECT script, COUNT(*) AS n FROM script_readers GROUP BY script"),
      all(c, "SELECT script, COUNT(*) AS n FROM script_invites WHERE revoked IS NULL GROUP BY script"),
    ]);
    const rMap = new Map(readerCounts.map((r) => [r.script, r.n || 0]));
    const iMap = new Map(inviteCounts.map((r) => [r.script, r.n || 0]));
    const scripts = rows.map(({ password_hash, ...rest }) => ({
      ...rest,
      hasPassword: !!password_hash,
      readerCount: rMap.get(rest.slug) || 0,
      inviteCount: iMap.get(rest.slug) || 0,
    }));
    return json({ scripts });
  }

  if (action === "script-create") {
    const title = str(b.title, 100);
    const subtitle = str(b.subtitle || "Feature Screenplay", 80, false) || "Feature Screenplay";
    const slug = (b.slug ? str(b.slug, 64) : title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    check(slug.length >= 2 && slug.length <= 64, 400, "Choose a valid slug.");
    const existing = await one(c, "SELECT slug FROM scripts WHERE slug=?", slug);
    check(!existing, 409, "A script with that slug already exists.");
    await run(
      c,
      "INSERT INTO scripts (slug,title,subtitle) VALUES (?,?,?)",
      slug,
      title,
      subtitle,
    );
    return json({ ok: true, slug });
  }

  const slug = str(b.script, 64);
  const sc = await one(c, "SELECT * FROM scripts WHERE slug=?", slug);
  check(sc, 404, "Script not found.");

  if (action === "script-password") {
    const raw = typeof b.password === "string" ? b.password.trim() : "";
    if (!raw) {
      await c.env.DB.batch([
        stmt(c, "UPDATE scripts SET password_hash=NULL WHERE slug=?", slug),
        stmt(
          c,
          "UPDATE script_invites SET revoked=? WHERE id=?",
          c.now,
          "pw_" + slug,
        ),
      ]);
      return json({ ok: true, hasPassword: false });
    }
    check(raw.length >= 4 && raw.length <= 128, 400, "Password must be 4–128 characters.");
    const hash = await mac(c, "script_password", slug, raw);
    await run(c, "UPDATE scripts SET password_hash=? WHERE slug=?", hash, slug);
    return json({ ok: true, hasPassword: true });
  }

  if (action === "script-analytics") {
    const [invites, readers, reads] = await Promise.all([
      all(c, "SELECT * FROM script_invites WHERE script=? ORDER BY created DESC LIMIT 250", slug),
      all(c, "SELECT * FROM script_readers WHERE script=? ORDER BY accessed DESC LIMIT 250", slug),
      all(c, "SELECT * FROM script_reads WHERE script=? ORDER BY updated DESC LIMIT 500", slug),
    ]);

    const byReader = new Map();
    const byInvite = new Map(invites.map((i) => [i.id, i]));
    let maxSeenPage = sc.pages || 0;
    for (const r of reads) {
      if (!byReader.has(r.reader)) byReader.set(r.reader, []);
      byReader.get(r.reader).push(r);
      if (r.furthest_page > maxSeenPage) maxSeenPage = r.furthest_page;
    }

    const totalPages = Math.max(1, maxSeenPage || sc.pages || 1);
    let started = 0;
    let finished = 0;
    let repeats = 0;
    let sumPct = 0;
    let sumTime = 0;

    const readerRows = readers.map((v) => {
      const history = byReader.get(v.id) || [];
      const mergedPages = {};
      let active = 0;
      let furthest = 0;
      for (const h of history) {
        active += h.active_sec || 0;
        if (h.furthest_page > furthest) furthest = h.furthest_page;
        let m = {};
        try {
          m = JSON.parse(h.pages_json || "{}");
        } catch {}
        for (const [pg, sec] of Object.entries(m)) {
          mergedPages[pg] = (mergedPages[pg] || 0) + (Number(sec) || 0);
        }
      }
      const uniquePages = Object.keys(mergedPages).length;
      const pct = Math.min(100, (100 * uniquePages) / totalPages);
      if (history.length) started++;
      if (history.length > 1) repeats++;
      if (pct >= 90) finished++;
      sumPct += pct;
      sumTime += active;
      const inv = byInvite.get(v.invite);
      return {
        ...v,
        name: v.first + " " + v.last,
        category: inv?.category || "Other",
        inviteLabel: inv?.label || "",
        sessions: history.length,
        active,
        furthest,
        pct,
        pagesMap: mergedPages,
        lastRead: history[0]?.updated || v.accessed,
        status: v.blocked
          ? "Revoked"
          : pct >= 90
            ? "Finished"
            : history.length
              ? "Reading"
              : "Verified",
      };
    });

    const activeReaders = readerRows.filter((r) => r.sessions > 0);
    const pageFunnel =
      sc.pages || maxSeenPage
        ? Array.from({ length: totalPages }, (_, idx) => {
            const p = idx + 1;
            const key = String(p);
            let reached = 0;
            let totalSec = 0;
            let stops = 0;
            for (const r of activeReaders) {
              if (r.pagesMap[key] !== undefined || r.furthest >= p) {
                reached++;
                totalSec += r.pagesMap[key] || 0;
              }
              if (r.last_page === p) stops++;
            }
            return {
              page: p,
              reached,
              pct: activeReaders.length
                ? Math.round((1000 * reached) / activeReaders.length) / 10
                : 0,
              avgSec: reached ? totalSec / reached : 0,
              stops,
            };
          })
        : [];

    const { password_hash: _ph, ...safeScript } = sc;
    return json({
      script: { ...safeScript, hasPassword: !!_ph },
      summary: {
        invites: invites.length,
        verified: readers.length,
        started,
        finished,
        rate: started ? (100 * finished) / started : 0,
        avgCoverage: started ? sumPct / started : 0,
        avgTime: started ? sumTime / started : 0,
        repeats,
      },
      pageFunnel,
      readers: readerRows,
      invites,
    });
  }

  if (action === "script-invite-create") {
    const group = b.type === "group";
    check(group || b.type === "individual");
    const email = group ? null : emailOf(b.email);
    const first = group ? null : str(b.first, 70);
    const last = group ? null : str(b.last, 70);
    check(cats.includes(b.category));
    check(
      Number.isSafeInteger(b.expires) &&
        b.expires > c.now &&
        b.expires < c.now + 3650 * day,
      400,
      "Choose a future expiration.",
    );
    const inv = { id: id(), script: slug };
    await run(
      c,
      "INSERT INTO script_invites VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
      inv.id,
      slug,
      email,
      first,
      last,
      group ? str(b.label) : first + " " + last,
      b.category,
      str(b.notes || "", 2000, false),
      c.now,
      b.expires,
      null,
      b.watermark === false ? 0 : 1,
    );
    if (group && sc.mode !== "link") {
      await run(c, "UPDATE scripts SET mode='link' WHERE slug=?", slug);
    }
    return json({ url: await scriptLink(c, inv) });
  }

  if (action === "script-invite-copy" || action === "script-invite-revoke") {
    const inv = await one(
      c,
      "SELECT * FROM script_invites WHERE id=? AND script=?",
      str(b.invite, 64),
      slug,
    );
    check(inv, 404);
    if (action === "script-invite-copy") return json({ url: await scriptLink(c, inv) });
    await run(c, "UPDATE script_invites SET revoked=? WHERE id=?", c.now, inv.id);
    return json({ ok: true });
  }

  if (["script-reader-block", "script-reader-unblock", "script-reader-delete"].includes(action)) {
    const r = await one(
      c,
      "SELECT * FROM script_readers WHERE id=? AND script=?",
      str(b.reader, 64),
      slug,
    );
    check(r, 404);
    if (action === "script-reader-block") {
      await run(c, "UPDATE script_readers SET blocked=? WHERE id=?", c.now, r.id);
    } else if (action === "script-reader-unblock") {
      await run(c, "UPDATE script_readers SET blocked=NULL WHERE id=?", r.id);
    } else {
      await c.env.DB.batch([
        stmt(c, "DELETE FROM script_readers WHERE id=?", r.id),
        stmt(c, "DELETE FROM script_invites WHERE email=? AND script=?", r.email, slug),
      ]);
    }
    return json({ ok: true });
  }

  check(false, 404);
}
