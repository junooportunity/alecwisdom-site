import {
  all,
  one,
  run,
  stmt,
  id,
  day,
  check,
  cats,
  emailOf,
  json,
  rate,
  str,
} from "./common.js";
import { link } from "./auth.js";
import { activity, visitDetail, saveCampaign, deleteCampaign, mpmTrials } from "./telemetry.js";
import { listRequests, updateRequest, deleteRequest, approveRequest } from "./requests.js";
import { listFestivals, saveFestival, deleteFestival } from "./festivals.js";
import { adminScripts } from "./scripts.js";
import { PACKET_FEATURES, getPacket } from "./packets.js";
import { personalAdmin } from "./personal.js";
function alerts(x) {
  check(x === null || (Number.isInteger(x) && x >= 0 && x <= 15));
  return x;
}
export async function manage(c, action) {
  const b = c.body;
  await rate(c, "manage", c.session.id, 180, 60000);
  if (action === "activity") return activity(c);
  if (action === "mpm-trials") return mpmTrials(c);
  if (action === "visit") return visitDetail(c);
  if (action === "campaign-save") return saveCampaign(c);
  if (action === "campaign-delete") return deleteCampaign(c);
  if (action === "requests") return listRequests(c);
  if (action === "request-update") return updateRequest(c);
  if (action === "request-delete") return deleteRequest(c);
  if (action === "request-approve") return approveRequest(c);
  if (action === "festivals") return listFestivals(c);
  if (action === "festival-save") return saveFestival(c);
  if (action === "festival-delete") return deleteFestival(c);
  if (action.startsWith("personal-")) return personalAdmin(c, action);
  if (action.startsWith("script-")) return adminScripts(c, action);
  if (action === "films")
    return json({
      films: await all(c, "SELECT slug,title,mode,seconds FROM films"),
      alerts: (await one(c, "SELECT alerts FROM settings")).alerts,
      packetFeatures: PACKET_FEATURES,
    });
  const film = await one(c, "SELECT * FROM films WHERE slug=?", str(b.film));
  check(film, 404);
  const key = film.slug;
  if (action === "list") {
    const query = {
      viewers:
        "SELECT * FROM viewers WHERE film=? AND id>? ORDER BY id LIMIT 250",
      invites:
        "SELECT * FROM invites WHERE film=? AND id>? ORDER BY id LIMIT 250",
      plays:
        "SELECT p.id,p.viewer,p.invite,p.device,p.browser,p.started,p.updated,p.created,p.position,p.furthest,p.active,p.intervals,p.covered,p.completed,p.state FROM plays p JOIN viewers v ON p.viewer=v.id WHERE v.film=? AND p.id>? ORDER BY p.id LIMIT 250",
    };
    check(Object.hasOwn(query, b.type));
    return json(
      await all(c, query[b.type], key, str(b.after || "", 64, false)),
    );
  }
  if (action === "history")
    return json(
      await all(
        c,
        `SELECT e.* FROM events e JOIN plays p ON p.id=e.play JOIN viewers v ON v.id=p.viewer WHERE v.id=? AND v.film=? ORDER BY e.at DESC LIMIT 1000`,
        str(b.viewer),
        key,
      ),
    );
  if (action === "settings") {
    check(["invite", "link"].includes(b.mode) && b.alerts !== null);
    const q = [
      stmt(c, "UPDATE films SET mode=? WHERE slug=?", b.mode, key),
      stmt(c, "UPDATE settings SET alerts=?", alerts(b.alerts)),
    ];
    if (b.mode === "invite")
      q.push(
        stmt(
          c,
          "DELETE FROM sessions WHERE invite IN (SELECT id FROM invites WHERE film=? AND email IS NULL)",
          key,
        ),
      );
    await c.env.DB.batch(q);
  } else if (action === "create") {
    const group = b.type === "group";
    check(group || b.type === "individual");
    check(!group || film.mode === "link", 400, "Enable verified links first.");
    const email = group ? null : emailOf(b.email);
    const first = group ? null : str(b.first, 70),
      last = group ? null : str(b.last, 70);
    check(cats.includes(b.category));
    check(
      Number.isSafeInteger(b.expires) &&
        b.expires > c.now &&
        b.expires < c.now + 3650 * day,
      400,
      "Choose a future expiration.",
    );
    check(
      b.max === null ||
        (Number.isInteger(b.max) && b.max > 0 && b.max <= 10000),
    );
    const packetFeature = str(b.packet_feature || "", 80, false);
    if (packetFeature) check(getPacket(packetFeature), 400, "Unknown feature packet.");
    const directorNote = str(b.director_note || "", 2000, false);
    const a = { id: id(), film: key };
    await run(
      c,
      "INSERT INTO invites (id,film,email,first,last,label,category,notes,created,expires,revoked,max_views,alerts,packet_feature,director_note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      a.id,
      key,
      email,
      first,
      last,
      group ? str(b.label) : first + " " + last,
      b.category,
      str(b.notes || "", 2000, false),
      c.now,
      b.expires,
      null,
      b.max,
      alerts(b.alerts),
      packetFeature,
      directorNote,
    );
    return json({ url: await link(c, a) });
  } else if (["revoke", "edit", "copy"].includes(action)) {
    const a = await one(
      c,
      "SELECT * FROM invites WHERE id=? AND film=?",
      str(b.invite),
      key,
    );
    check(a, 404);
    if (action === "copy") return json({ url: await link(c, a) });
    if (action === "edit") {
      const packetFeature =
        b.packet_feature !== undefined
          ? str(b.packet_feature || "", 80, false)
          : a.packet_feature || "";
      if (packetFeature) check(getPacket(packetFeature), 400, "Unknown feature packet.");
      const directorNote =
        b.director_note !== undefined
          ? str(b.director_note || "", 2000, false)
          : a.director_note || "";
      await run(
        c,
        "UPDATE invites SET alerts=?,notes=?,packet_feature=?,director_note=? WHERE id=?",
        alerts(b.alerts),
        str(b.notes, 2000, false),
        packetFeature,
        directorNote,
        a.id,
      );
    }
    if (action === "revoke")
      await c.env.DB.batch([
        stmt(c, "UPDATE invites SET revoked=? WHERE id=?", c.now, a.id),
        stmt(c, "DELETE FROM sessions WHERE invite=?", a.id),
      ]);
  } else if (["block", "delete", "notes", "unblock"].includes(action)) {
    const v = await one(
      c,
      "SELECT * FROM viewers WHERE id=? AND film=?",
      str(b.viewer),
      key,
    );
    check(v, 404);
    if (action === "notes")
      await run(
        c,
        "UPDATE viewers SET notes=? WHERE id=?",
        str(b.notes, 2000, false),
        v.id,
      );
    if (action === "unblock")
      await run(c, "UPDATE viewers SET blocked=NULL WHERE id=?", v.id);
    if (action === "block")
      await c.env.DB.batch([
        stmt(c, "UPDATE viewers SET blocked=? WHERE id=?", c.now, v.id),
        stmt(c, "DELETE FROM sessions WHERE viewer=?", v.id),
      ]);
    if (action === "delete")
      await c.env.DB.batch([
        stmt(c, "DELETE FROM viewers WHERE id=?", v.id),
        stmt(c, "DELETE FROM invites WHERE email=? AND film=?", v.email, key),
      ]);
  } else check(false, 404);
  return json({ ok: true });
}
export async function cleanup(env, now = Date.now()) {
  const days = Number(env.RETENTION_DAYS || 180);
  check(Number.isInteger(days) && days > 0);
  const cutoff = now - days * day;
  const statements = [
    ["DELETE FROM codes WHERE created<?", now - 600000],
    ["DELETE FROM limits WHERE expires<?", now],
    ["DELETE FROM sessions WHERE expires<=?", now],
    ["DELETE FROM plays WHERE updated<?", cutoff],
    ["DELETE FROM notices WHERE at<?", cutoff],
    ["DELETE FROM viewers WHERE accessed<?", cutoff],
    ["DELETE FROM site_visits WHERE updated<?", cutoff],
    ["DELETE FROM script_reads WHERE updated<?", cutoff],
    ["DELETE FROM lookbook_reads WHERE updated<?", cutoff],
    [
      "DELETE FROM invites WHERE coalesce(revoked,expires)<? AND NOT EXISTS(SELECT 1 FROM viewers WHERE invite=invites.id) AND NOT EXISTS(SELECT 1 FROM plays WHERE invite=invites.id)",
      cutoff,
    ],
  ];
  await env.DB.batch(statements.map(([sql, t]) => env.DB.prepare(sql).bind(t)));
}
