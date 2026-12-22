import {
  all,
  background,
  cats,
  check,
  day,
  emailOf,
  id,
  json,
  mac,
  one,
  rate,
  run,
  send,
  str,
} from "./common.js";
import { link as filmLink } from "./auth.js";

function clean(v, max = 160) {
  if (typeof v !== "string") return "";
  return v
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "")
    .trim()
    .slice(0, max);
}

const PROJECT_TO_SCRIPT = {
  "knox city": "knox-city",
  "jewel of the silent plain": "jewel-of-the-silent-plain",
  groundwater: "groundwater",
  "whispers of heavenly death": "whispers-of-heavenly-death",
  "used auto": "used-auto",
  ousia: "ousia",
  "golden arrow": "golden-arrow",
  poimandres: "poimandres",
  "long dark home": "long-dark-home",
};

export async function submitRequest(c) {
  const { req, env } = c;
  check(req.method === "POST", 405);
  const origin = req.headers.get("Origin");
  const referer = req.headers.get("Referer");
  const sameOrigin =
    origin === env.ORIGIN ||
    (!origin && referer && referer.startsWith(env.ORIGIN + "/"));
  check(sameOrigin, 403);

  const ct = (req.headers.get("Content-Type") || "").toLowerCase();
  let data = {};
  if (ct.includes("application/json")) {
    check(Number(req.headers.get("Content-Length") ?? 0) <= 16384, 413);
    try {
      data = await req.json();
    } catch {
      check(false);
    }
  } else if (
    ct.includes("multipart/form-data") ||
    ct.includes("application/x-www-form-urlencoded")
  ) {
    const fd = await req.formData();
    for (const [k, v] of fd.entries()) {
      if (typeof v === "string") data[k] = v;
    }
  } else {
    check(false, 400);
  }

  // Honeypot field if bots fill hidden _gotcha
  if (clean(data._gotcha, 40)) return json({ success: true });

  const email = emailOf(data.email);
  const project = clean(data.project || "General", 100) || "General";
  const subject = clean(data._subject || data.subject || "Script Request", 140);
  const name = clean(data.name || "", 120);
  const notes = clean(data.notes || data.message || "", 2000);
  const campaign = clean(data.campaign || "", 48)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  let path = "/";
  try {
    if (referer) path = new URL(referer).pathname || "/";
  } catch {}

  c.ip = req.headers.get("CF-Connecting-IP") || "local";
  await rate(c, "reqIP", c.ip, 10, 600000);
  await rate(c, "reqEmail", email, 5, 600000);

  const cf = req.cf || {};
  const city = clean(cf.city || (c.mail ? data.city : "") || "", 80);
  const region = clean(
    cf.regionCode || cf.region || (c.mail ? data.region : "") || "",
    40,
  );
  const country = clean(cf.country || (c.mail ? data.country : "") || "", 16);

  const key = id();
  await run(
    c,
    `INSERT INTO site_requests
     (id,created,updated,project,subject,email,name,notes,path,city,region,country,campaign,status,invite_url)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    key,
    c.now,
    c.now,
    project,
    subject,
    email,
    name,
    notes,
    path.slice(0, 120),
    city,
    region,
    country,
    campaign,
    "new",
    "",
  );

  const loc = [city, region, country].filter(Boolean).join(", ");
  const lines = [
    `${subject} · ${project}`,
    "",
    `Email: ${email}`,
    name ? `Name: ${name}` : null,
    loc ? `Location: ${loc}` : null,
    campaign ? `Campaign: ${campaign}` : null,
    notes ? `Notes: ${notes}` : null,
    "",
    `Review & approve in Admin:`,
    `${env.ORIGIN}/admin/requests`,
  ].filter((x) => x !== null);

  background(
    c,
    send(
      c,
      env.ADMIN_EMAIL,
      `${project} · ${subject}`,
      lines.join("\n"),
      key,
    ),
  );

  return json({ success: true, id: key });
}

export async function listRequests(c) {
  const rows = await all(
    c,
    "SELECT * FROM site_requests ORDER BY created DESC LIMIT 250",
  );
  return json({ requests: rows });
}

export async function updateRequest(c) {
  const b = c.body || {};
  const key = str(b.request, 64);
  const existing = await one(c, "SELECT * FROM site_requests WHERE id=?", key);
  check(existing, 404);
  const status = b.status
    ? str(b.status, 24)
    : existing.status;
  check(["new", "invited", "replied", "archived"].includes(status), 400);
  const notes =
    typeof b.notes === "string" ? clean(b.notes, 2000) : existing.notes;
  await run(
    c,
    "UPDATE site_requests SET status=?,notes=?,updated=? WHERE id=?",
    status,
    notes,
    c.now,
    key,
  );
  return json({ ok: true });
}

export async function deleteRequest(c) {
  const key = str(c.body?.request, 64);
  await run(c, "DELETE FROM site_requests WHERE id=?", key);
  return json({ ok: true });
}

export async function approveRequest(c) {
  const b = c.body || {};
  const key = str(b.request, 64);
  const reqRow = await one(c, "SELECT * FROM site_requests WHERE id=?", key);
  check(reqRow, 404);

  const first = str(b.first || reqRow.name.split(" ")[0] || "Guest", 70);
  const last = str(b.last || reqRow.name.split(" ").slice(1).join(" ") || "Reader", 70);
  const category = cats.includes(b.category) ? b.category : "Producer";
  const expires =
    Number.isSafeInteger(b.expires) && b.expires > c.now
      ? b.expires
      : c.now + 14 * day;

  const normalizedProj = reqRow.project.toLowerCase().trim();
  const baseScriptSlug = b.script || PROJECT_TO_SCRIPT[normalizedProj] || "";
  const wantsDeck =
    !b.script &&
    /deck/i.test((reqRow.subject || "") + " " + (reqRow.notes || ""));
  const deckMap = {
    "jewel-of-the-silent-plain": "jewel-pitch-deck",
    "whispers-of-heavenly-death": "whispers-pitch-deck",
  };
  const scriptSlug = wantsDeck
    ? deckMap[baseScriptSlug] || (baseScriptSlug ? baseScriptSlug + "-pitch-deck" : "")
    : baseScriptSlug;
  let url = "";

  if (b.kind === "film" || (!scriptSlug && normalizedProj.includes("unsaying"))) {
    const inv = { id: id(), film: "an-unsaying" };
    await run(
      c,
      "INSERT INTO invites (id,film,email,first,last,label,category,notes,created,expires,revoked,max_views,alerts) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
      inv.id,
      "an-unsaying",
      reqRow.email,
      first,
      last,
      first + " " + last,
      category,
      clean(b.notes || reqRow.notes || "From site request", 2000),
      c.now,
      expires,
      null,
      null,
      null,
    );
    url = await filmLink(c, inv);
  } else {
    const slug = scriptSlug || "knox-city";
    const sc = await one(c, "SELECT slug FROM scripts WHERE slug=?", slug);
    check(sc, 404, "Script not found.");
    const invId = id();
    await run(
      c,
      "INSERT INTO script_invites VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
      invId,
      sc.slug,
      reqRow.email,
      first,
      last,
      first + " " + last,
      category,
      clean(b.notes || reqRow.notes || "From site request", 2000),
      c.now,
      expires,
      null,
      1,
    );
    url =
      c.env.ORIGIN +
      "/scripts/" +
      sc.slug +
      "#invite=" +
      invId +
      "." +
      (await mac(c, "script_invite", sc.slug, invId));
  }

  await run(
    c,
    "UPDATE site_requests SET status='invited',invite_url=?,updated=? WHERE id=?",
    url,
    c.now,
    key,
  );
  return json({ url });
}
