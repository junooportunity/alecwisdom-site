import { all, check, id, json, one, run, str } from "./common.js";

const STATUSES = ["target", "submitted", "selected", "passed", "skip"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanUrl(v) {
  const s = str(v || "", 300, false).trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
  } catch {}
  check(false, 400, "Enter a valid http(s) URL.");
}

export async function listFestivals(c) {
  const film = str(c.body?.film || "an-unsaying", 64);
  const rows = await all(
    c,
    "SELECT * FROM festivals WHERE film=? ORDER BY deadline ASC, name ASC",
    film,
  );
  let submitted = 0,
    selected = 0,
    spent = 0,
    estTotal = 0;
  for (const r of rows) {
    if (r.status === "submitted" || r.status === "selected" || r.status === "passed") {
      submitted++;
      spent += Number(r.fee) || 0;
    }
    if (r.status === "selected") selected++;
    if (r.status !== "skip") estTotal += Number(r.fee) || 0;
  }
  return json({
    film,
    summary: {
      total: rows.filter((r) => r.status !== "skip").length,
      submitted,
      selected,
      spent,
      estTotal,
    },
    rows,
  });
}

export async function saveFestival(c) {
  const b = c.body || {};
  const film = str(b.film || "an-unsaying", 64);
  const existing = b.id
    ? await one(c, "SELECT * FROM festivals WHERE id=?", str(b.id, 64))
    : null;

  const name = str(b.name ?? existing?.name, 120);
  const location = str(b.location ?? existing?.location ?? "", 100, false);
  const deadline = str(b.deadline ?? existing?.deadline, 16);
  check(DATE_RE.test(deadline), 400, "Deadline must be YYYY-MM-DD.");
  const deadlineTier = str(b.deadline_tier ?? existing?.deadline_tier ?? "Regular", 40, false);
  const eventDates = str(b.event_dates ?? existing?.event_dates ?? "", 60, false);
  const feeNum = Number(b.fee ?? existing?.fee ?? 0);
  check(Number.isFinite(feeNum) && feeNum >= 0 && feeNum <= 5000, 400, "Invalid fee.");
  const fee = Math.round(feeNum);
  const oscar = b.oscar !== undefined ? (b.oscar ? 1 : 0) : (existing?.oscar ? 1 : 0);
  const premiere = str(b.premiere ?? existing?.premiere ?? "None", 40, false);
  const status = str(b.status ?? existing?.status ?? "target", 20);
  check(STATUSES.includes(status), 400, "Invalid status.");
  const url = b.url !== undefined ? cleanUrl(b.url) : (existing?.url || "");
  const notes = str(b.notes ?? existing?.notes ?? "", 1000, false);

  if (existing) {
    await run(
      c,
      `UPDATE festivals
       SET name=?, location=?, deadline=?, deadline_tier=?, event_dates=?, fee=?, oscar=?, premiere=?, status=?, url=?, notes=?, updated=?
       WHERE id=?`,
      name,
      location,
      deadline,
      deadlineTier,
      eventDates,
      fee,
      oscar,
      premiere,
      status,
      url,
      notes,
      c.now,
      existing.id,
    );
    return json({ ok: true, id: existing.id });
  }

  const newId = "fest-" + id().slice(0, 12);
  await run(
    c,
    `INSERT INTO festivals (id, film, name, location, deadline, deadline_tier, event_dates, fee, oscar, premiere, status, url, notes, updated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    newId,
    film,
    name,
    location,
    deadline,
    deadlineTier,
    eventDates,
    fee,
    oscar,
    premiere,
    status,
    url,
    notes,
    c.now,
  );
  return json({ ok: true, id: newId });
}

export async function deleteFestival(c) {
  const fid = str(c.body?.id, 64);
  const existing = await one(c, "SELECT id FROM festivals WHERE id=?", fid);
  check(existing, 404);
  await run(c, "DELETE FROM festivals WHERE id=?", fid);
  return json({ ok: true });
}
