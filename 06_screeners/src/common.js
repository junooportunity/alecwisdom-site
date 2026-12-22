export const day = 86400000,
  cats = [
    "Producer",
    "Investor",
    "Distributor",
    "Programmer",
    "Cast",
    "Crew",
    "Press",
    "Other",
  ];
export const id = () => crypto.randomUUID();
export const stmt = (c, sql, ...args) => c.env.DB.prepare(sql).bind(...args);
export const one = (c, ...args) => stmt(c, ...args).first();
export const all = async (c, ...args) => (await stmt(c, ...args).all()).results;
export const run = (c, ...args) => stmt(c, ...args).run();
export const json = (x, headers) => Response.json(x, { headers });
export function check(ok, status = 400, message = "Invalid request.") {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export async function readBoundedJson(req, maxBytes = 16384) {
  const clHeader = req.headers.get("Content-Length");
  if (clHeader !== null && clHeader !== "") {
    const cl = Number(clHeader);
    check(Number.isFinite(cl) && cl >= 0, 400, "Invalid Content-Length.");
    check(cl <= maxBytes, 413, "Payload too large.");
  }
  let merged;
  if (req.body && typeof req.body.getReader === "function") {
    const reader = req.body.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
      total += chunk.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {}
        check(false, 413, "Payload too large.");
      }
      chunks.push(chunk);
    }
    merged = new Uint8Array(total);
    let offset = 0;
    for (const ch of chunks) {
      merged.set(ch, offset);
      offset += ch.byteLength;
    }
  } else {
    const buf = new Uint8Array(await req.arrayBuffer());
    check(buf.byteLength <= maxBytes, 413, "Payload too large.");
    merged = buf;
  }
  let parsed;
  try {
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(merged));
  } catch {
    check(false, 400, "Invalid JSON.");
  }
  check(parsed && typeof parsed === "object" && !Array.isArray(parsed), 400, "Invalid request.");
  return parsed;
}
export function str(v, len = 100, required = true) {
  check(
    typeof v === "string" &&
      v.trim().length <= len &&
      (!required || v.trim()) &&
      !/[\x00-\x08\x0b-\x1f\x7f]/.test(v),
  );
  return v.trim();
}
export function emailOf(v) {
  const e = str(v, 254).toLowerCase();
  check(/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(e));
  return e;
}
const enc = new TextEncoder();
const keyCache = new Map();
export async function mac(c, ...parts) {
  const secret = c.env.SECRET;
  let key = c.key || keyCache.get(secret);
  if (!key) {
    key = await crypto.subtle.importKey(
      "raw",
      enc.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    if (keyCache.size >= 4) keyCache.clear();
    keyCache.set(secret, key);
  }
  c.key = key;
  const bytes = await crypto.subtle.sign(
    "HMAC",
    key,
    enc.encode(JSON.stringify(parts)),
  );
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("/", "_")
    .replaceAll("+", "-")
    .replaceAll("=", "");
}
export function equal(a, b) {
  if (typeof a !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < b.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export async function rate(c, what, value, n, period) {
  const bucket = Math.floor(c.now / period);
  const k = await mac(c, "rate", what, value, bucket);
  const r = await one(
    c,
    "INSERT INTO limits VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET n=n+1 WHERE n<? RETURNING n",
    k,
    (bucket + 1) * period,
    n,
  );
  check(r, 429, "Please wait before trying again.");
}
export const active = (a, now) => a && !a.revoked && a.expires > now;
export const generic =
  "This code or invitation is unavailable. Request a new code or contact the host.";
export function device(ua) {
  return [
    /iPad|Tablet/i.test(ua)
      ? "Tablet"
      : /Mobile|Android/i.test(ua)
        ? "Phone"
        : "Desktop",
    /Edg/i.test(ua)
      ? "Edge"
      : /Firefox|FxiOS/i.test(ua)
        ? "Firefox"
        : /Chrome|CriOS/i.test(ua)
          ? "Chrome"
          : /Safari/i.test(ua)
            ? "Safari"
            : "Other",
  ];
}
export async function send(c, to, subject, text, nonce) {
  await rate(c, "outbox", "all", Number(c.env.DAILY_MAIL_LIMIT || 95), day);
  if (c.mail) return c.mail({ to, subject, text });
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + c.env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": nonce,
    },
    body: JSON.stringify({ from: c.env.FROM, to: [to], subject, text }),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Mail transport failed (${response.status}): ${body.slice(0, 200)}`);
  }
}
export function background(c, job) {
  c.ctx.waitUntil(
    job.catch((err) =>
      console.error("Screening mail unavailable:", err?.message || err),
    ),
  );
}
export async function notify(c, viewer, kind, occurrence) {
  const bits = { verify: 1, start: 2, complete: 4, return: 8 };
  const v = await one(
    c,
    "SELECT v.email,v.first,v.last,f.title,coalesce(i.alerts,s.alerts) mask FROM viewers v JOIN invites i ON i.id=v.invite JOIN films f ON f.slug=v.film JOIN settings s ON s.id=1 WHERE v.id=?",
    viewer,
  );
  if (!v || !(v.mask & bits[kind])) return;
  const inserted = await one(
    c,
    "INSERT OR IGNORE INTO notices VALUES(?,?,?,?) RETURNING kind",
    viewer,
    kind,
    occurrence,
    c.now,
  );
  if (!inserted) return;
  const verb = {
    verify: "verified their email",
    start: "started watching",
    return: "returned for another screening",
    complete: "reached 95% coverage",
  }[kind];
  await send(
    c,
    c.env.ADMIN_EMAIL,
    v.title + " · Screening update",
    v.first +
      " " +
      v.last +
      " (" +
      v.email +
      ") " +
      verb +
      ".\n\n" +
      c.env.ORIGIN +
      "/admin/screeners",
    await mac(c, "notice", viewer, kind, occurrence),
  );
}
