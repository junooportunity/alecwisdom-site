import {
  check,
  day,
  device,
  equal,
  id,
  json,
  mac,
  one,
  rate,
  stmt,
  background,
  notify,
} from "./common.js";
export function merge(ranges) {
  const out = [];
  for (const [a, b] of ranges.slice().sort((a, b) => a[0] - b[0])) {
    if (b <= a) continue;
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(b, last[1]);
    else out.push([a, b]);
  }
  return out;
}
export const seconds = (ranges) =>
  ranges.reduce((sum, [a, b]) => sum + b - a, 0);
export function measure(p, b, now, duration) {
  const intervals = JSON.parse(p.intervals);
  const pos = b.position;
  const from = b.kind === "seek" ? b.from : pos;
  const elapsed = Math.max(0, (now - p.updated) / 1000);
  const delta = from - p.position;
  let active = p.active;
  // Never bridge a seek, a buffering gap, or a missing heartbeat.
  if (
    p.state === "playing" &&
    delta > 0 &&
    delta <= elapsed + 0.85 &&
    delta <= 15 &&
    elapsed < 20
  ) {
    intervals.push([p.position, from]);
    active += Math.min(elapsed, delta);
  }
  const merged = merge(intervals),
    covered = seconds(merged);
  check(merged.length <= 4096);
  return {
    intervals: JSON.stringify(merged),
    covered,
    active,
    furthest: Math.max(p.furthest, pos, from),
    completed: p.completed ?? (covered >= duration * 0.95 ? now : null),
  };
}
export function range(header, size) {
  if (!header) return { offset: 0, length: size };
  const m = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!m || (!m[1] && !m[2])) return null;
  const offset = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return offset > end ? null : { offset, length: end - offset + 1 };
}
async function ticket(c, key) {
  const until = c.now + 12 * 60000;
  const sig = await mac(c, "stream", c.session.id, key, until);
  return c.base + "/media/" + key + "/" + until + "/" + sig;
}
export async function begin(c) {
  const s = c.session,
    key = id();
  const [deviceName, browser] = device(c.req.headers.get("user-agent") || "");
  await rate(c, "begin", s.viewer, 24, 600000);
  // Reserve the last seat atomically while the media loads. A failed load releases it.
  const row = await one(
    c,
    `INSERT INTO plays(id,viewer,invite,session,device,browser,created,updated,position)
 SELECT ?,?,?,?,?,?,?,?,? FROM invites i WHERE i.id=? AND i.revoked IS NULL AND i.expires>? AND
 (i.max_views IS NULL OR i.max_views>(SELECT count(*) FROM plays WHERE viewer=? AND invite=i.id AND
 (started IS NOT NULL OR (created>? AND state='ready')))) RETURNING id`,
    key,
    s.viewer,
    s.invite,
    s.id,
    deviceName,
    browser,
    c.now,
    c.now,
    0,
    s.invite,
    c.now,
    s.viewer,
    c.now - 60000,
  );
  check(row, 403, "No screenings available. Please contact the host.");
  return json({ play: key, url: await ticket(c, key) });
}
async function owned(c, key) {
  const p = await one(
    c,
    "SELECT * FROM plays WHERE id=? AND session=? AND viewer=? AND invite=?",
    key,
    c.session.id,
    c.session.viewer,
    c.session.invite,
  );
  check(
    p &&
      p.state !== "closed" &&
      p.created > c.now - 6 * 3600000 &&
      (p.started || p.created > c.now - 60000),
    403,
    "Screening expired. Please reopen the film.",
  );
  return p;
}
export async function media(c, parts) {
  const [key, time, signature, file] = parts;
  check(
    parts.length === 4 &&
      ["film.mp4", "film-720p.mp4", "captions.vtt"].includes(file) &&
      Number(time) > c.now &&
      equal(signature, await mac(c, "stream", c.session.id, key, Number(time))),
    403,
  );
  await owned(c, key);
  const caption = file === "captions.vtt",
    store = c.env.MEDIA;
  let obj = caption
    ? c.film.captions
    : file === "film-720p.mp4" && c.film.media
      ? c.film.media.replace(/\.mp4$/, "-720p.mp4")
      : c.film.media;
  check(obj, 404);
  const requested = c.req.headers.get("Range");
  if (c.req.method === "HEAD") {
    let info = await store.head(obj);
    if (!info && file === "film-720p.mp4" && c.film.media) {
      obj = c.film.media;
      info = await store.head(obj);
    }
    check(info, 404);
    const h = {
      "Content-Type": caption ? "text/vtt; charset=utf-8" : "video/mp4",
      "Accept-Ranges": "bytes",
      ETag: info.httpEtag,
      "Content-Disposition": "inline",
    };
    const r = range(requested, info.size);
    if (!r)
      return new Response(null, {
        status: 416,
        headers: { ...h, "Content-Range": "bytes */" + info.size },
      });
    h["Content-Length"] = String(r.length);
    if (requested)
      h["Content-Range"] =
        "bytes " + r.offset + "-" + (r.offset + r.length - 1) + "/" + info.size;
    return new Response(null, { status: requested ? 206 : 200, headers: h });
  }

  // Single-RTT R2 GET: pass Range header directly so R2 returns size, etag, range, and body in one call.
  const getOpts = requested ? { range: c.req.headers } : undefined;
  let object = await store.get(obj, getOpts);
  if (!object && file === "film-720p.mp4" && c.film.media) {
    obj = c.film.media;
    object = await store.get(obj, getOpts);
  }
  check(object, 404);
  const h = {
    "Content-Type": caption ? "text/vtt; charset=utf-8" : "video/mp4",
    "Accept-Ranges": "bytes",
    ETag: object.httpEtag,
    "Content-Disposition": "inline",
  };
  if (requested) {
    const r = range(requested, object.size);
    if (!r || !object.body) {
      object.body?.cancel?.();
      return new Response(null, {
        status: 416,
        headers: { ...h, "Content-Range": "bytes */" + object.size },
      });
    }
    const rObj = object.range;
    const off = typeof rObj?.offset === "number" ? rObj.offset : r.offset;
    const len = typeof rObj?.length === "number" ? rObj.length : r.length;
    h["Content-Length"] = String(len);
    h["Content-Range"] =
      "bytes " + off + "-" + (off + len - 1) + "/" + object.size;
    return new Response(object.body, { status: 206, headers: h });
  }
  h["Content-Length"] = String(object.size);
  check(object.body, 404);
  return new Response(object.body, { status: 200, headers: h });
}
export async function event(c) {
  const b = c.body,
    s = c.session,
    d = c.film.seconds;
  const valid = (x) => Number.isFinite(x) && x >= 0 && x <= d + 0.25;
  check(
    [
      "playing",
      "beat",
      "pause",
      "stall",
      "seek",
      "ended",
      "error",
      "close",
    ].includes(b.kind) &&
      valid(b.position) &&
      Number.isSafeInteger(b.seq),
  );
  if (b.kind === "seek") {
    check(valid(b.from));
    b.from = Math.min(d, b.from);
  }
  b.position = Math.min(d, b.position);
  const p = await owned(c, b.play);
  if (b.seq <= p.seq) return json({ ok: true });
  check(b.seq <= p.seq + 25 && b.seq <= 5000);
  if (b.kind !== "beat" || c.now - p.updated < 3000)
    await rate(c, "events", s.viewer, 180, 60000);
  const first = !p.started && b.kind === "playing";
  const kind = b.kind === "playing" ? (first ? "start" : "resume") : b.kind;
  const next =
    {
      pause: "paused",
      stall: "paused",
      seek: "paused",
      playing: "playing",
      error: "closed",
      ended: "closed",
      close: "closed",
    }[b.kind] || p.state;
  check(b.kind !== "beat" || p.state === "playing", 409);
  const m = measure(p, b, c.now, d);
  const statements = [
    stmt(
      c,
      `UPDATE plays SET started=?,updated=?,position=?,furthest=?,active=?,intervals=?,covered=?,completed=?,seq=?,state=? WHERE id=? AND seq=? AND state!='closed'`,
      first ? c.now : p.started,
      c.now,
      b.position,
      m.furthest,
      m.active,
      m.intervals,
      m.covered,
      m.completed,
      b.seq,
      next,
      p.id,
      p.seq,
    ),
  ];
  // D1 executes a batch transactionally. Guard dependent writes with the accepted sequence.
  if (p.started || first)
    statements.push(
      stmt(
        c,
        `UPDATE viewers SET accessed=?,position=? WHERE id=? AND EXISTS(SELECT 1 FROM plays WHERE id=? AND seq=? AND updated=?)`,
        c.now,
        b.position,
        s.viewer,
        p.id,
        b.seq,
        c.now,
      ),
    );
  if (kind !== "beat")
    statements.push(
      stmt(
        c,
        `INSERT OR IGNORE INTO events SELECT id,?,?,?,?,?,? FROM plays WHERE id=? AND seq=? AND updated=?`,
        b.seq,
        kind,
        c.now,
        b.position,
        kind === "seek" ? b.from : null,
        kind === "error" ? String(Number(b.error) || 0).slice(0, 5) : null,
        p.id,
        b.seq,
        c.now,
      ),
    );
  const res = await c.env.DB.batch(statements);
  check(res[0].meta.changes, 409);
  if (first) {
    const prev = await one(
      c,
      "SELECT count(*) AS n, max(started) AS last FROM plays WHERE viewer=? AND id!=? AND started IS NOT NULL",
      s.viewer,
      p.id,
    );
    if (!prev.n) {
      background(c, notify(c, s.viewer, "start", p.id));
    } else if (!prev.last || c.now - prev.last >= 30 * 60000) {
      background(c, notify(c, s.viewer, "return", p.id));
    }
  }
  if (!p.completed && m.completed)
    background(c, notify(c, s.viewer, "complete", p.id));
  return json({ ok: true, closed: next === "closed" });
}
export async function renew(c) {
  const p = await owned(c, c.body.play);
  return json({ url: await ticket(c, p.id) });
}
