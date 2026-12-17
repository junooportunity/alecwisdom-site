import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { local, admin, email } from "../scripts/local.mjs";
import { measure, range } from "../src/play.js";
import {
  summarize,
  retention,
  fromChicago,
  csvCell,
} from "../public/metrics.js";

test("Gaps, repeats, inactive time, completion and retention", () => {
  const p = {
    intervals: "[]",
    state: "playing",
    position: 0,
    updated: 0,
    active: 0,
    furthest: 0,
  };
  const step = (kind, position, from) =>
    Object.assign(p, measure(p, { kind, position, from }, 10000, 100), {
      position,
    });
  step("beat", 10);
  step("seek", 80, 10);
  step("pause", 90);
  assert.equal(p.covered, 20);
  p.state = "paused";
  step("playing", 0);
  p.state = "playing";
  step("beat", 10);
  assert.equal(p.covered, 20);
  assert.equal(p.active, 30);
  step("beat", 80);
  assert.equal(p.covered, 20);
  p.intervals = "[[0,90]]";
  p.position = 90;
  step("beat", 94.99);
  assert.equal(p.completed, null);
  step("ended", 95);
  assert.ok(p.completed);
  const s = summarize(
    [{ id: "a" }, { id: "b" }],
    [
      {
        viewer: "a",
        created: 10,
        started: 11,
        position: 99,
        active: 50,
        intervals: "[[0,50]]",
      },
      {
        viewer: "a",
        created: 12,
        started: 13,
        position: 95,
        active: 55,
        intervals: "[[40,95]]",
      },
    ],
    [],
    100,
  );
  assert.deepEqual(
    [
      s.started,
      s.complete,
      s.completedSessions,
      s.repeats,
      s.average,
      s.time,
      s.rate,
    ],
    [1, 1, 0, 1, 95, 105, 100],
  );
  assert.equal(retention(s.rows, 100, 2)[1].pct, 90);
  assert.equal(range("bytes=12-", 10), null);
  assert.deepEqual(range("bytes=-2", 10), { offset: 8, length: 2 });
  assert.throws(() => fromChicago("2026-03-08T02:15"));
  assert.equal(csvCell("=2+3"), '"\'=2+3"');
});
test("Local D1, R2, verification and screening lifecycle", async (t) => {
  const { origin, url, mf, db, query, inbox } = await local(8795, {
    tiny: true,
  });
  t.after(() => mf.dispose());
  const film = "an-unsaying",
    base = "/" + film + "/screener",
    dash = "/admin/screeners";
  const identity = {
    first: "Sam",
    last: "Rivera",
    email,
    token: url.split("=")[1],
  };
  const post = async (
    action,
    data = {},
    cookie = "",
    path = base,
    status = 200,
    site = origin,
  ) => {
    const r = await fetch(origin + path + "/api/" + action, {
      method: "POST",
      body: JSON.stringify(data),
      headers: {
        Origin: site,
        Cookie: cookie,
        "X-Screening": "1",
        "Content-Type": "application/json",
      },
    });
    const j = await r.json();
    assert.equal(r.status, status, action + " " + JSON.stringify(j));
    assert.match(r.headers.get("cache-control"), /no-store/);
    return { ...j, cookie: r.headers.get("set-cookie")?.split(";")[0] };
  };
  const code = async (addr) => {
    for (let n = 0; n < 50; n++) {
      const msg = inbox.find(
        (m) => m.to === addr && m.subject.includes("Verification code"),
      );
      if (msg) return msg.text.match(/\d{6}/)[0];
      await wait(30);
    }
    throw Error("missing local email");
  };
  await post("films", {}, "", dash, 401);
  await post("begin", {}, "", base, 401);
  await post("request", identity, "", base, 403, "https://example.org");
  assert.equal((await post("state", identity)).prefill.email, email);
  assert.equal(
    (await post("state", { token: identity.token + "x" })).prefill,
    null,
  );
  const hidden = await post("request", {
    ...identity,
    email: "other@example.test",
  });
  assert.deepEqual(await post("request", identity), hidden);
  const otp = await code(email);
  await post("request", identity);
  assert.equal(inbox.length, 1);
  const answer = { ...identity, code: otp };
  const me = (await post("verify", answer)).cookie;
  await post("verify", answer, "", base, 401);
  assert.ok((await post("state", {}, me)).verified);
  await post("films", {}, me, dash, 401);
  await post("request", { email: admin }, "", dash);
  const owner = (
    await post("verify", { email: admin, code: await code(admin) }, "", dash)
  ).cookie;
  const manage = (a, d = {}) => post(a, { film, ...d }, owner, dash);
  assert.equal((await manage("list", { type: "plays" }))[0], undefined);
  await query("UPDATE invites SET max_views=1");
  const { play, url: path } = await post("begin", {}, me);
  await post("begin", {}, me, base, 403);
  const stream = origin + path + "/film.mp4";
  assert.equal((await fetch(stream)).status, 401);
  const read = () =>
    fetch(stream, { headers: { Cookie: me, Range: "bytes=2-4" } });
  const r = await read();
  assert.equal(r.status, 206);
  assert.equal(await r.text(), "234");
  assert.equal(
    (
      await fetch(stream.replace(/\/\d{13}\//, "/1/"), {
        headers: { Cookie: me },
      })
    ).status,
    403,
  );
  const event = async (seq, kind, position, from, status) =>
    post("event", { play, seq, kind, position, from }, me, base, status);
  await event(1, "playing", 0);
  await query("UPDATE plays SET updated=?", Date.now() - 10000);
  await event(2, "seek", 300, 10);
  await event(2, "seek", 300, 10);
  await event(3, "playing", 300);
  await query("UPDATE plays SET updated=?", Date.now() - 10000);
  await event(4, "pause", 310);
  await event(5, "beat", 511, null, 400);
  assert.equal((await post("state", {}, me)).position, 310);
  const rec = await manage("list", { type: "plays" });
  assert.equal(rec[0].covered, 20);
  assert.equal(rec[0].furthest, 310);
  await manage("revoke", { invite: "sample" });
  await post("renew", { play }, me, base, 401);
  assert.equal((await read()).status, 401);
  assert.equal((await post("state", identity, me)).prefill, null);
  await manage("settings", { mode: "link", alerts: 0 });
  const group = await manage("create", {
    type: "group",
    category: "Press",
    label: "Test",
    expires: Date.now() + 60000,
    max: null,
    alerts: null,
  });
  const guest = {
    ...identity,
    token: group.url.split("=")[1],
    email: "guest@example.test",
  };
  await post("request", guest);
  const guestCode = await code(guest.email);
  await query("UPDATE codes SET created=?", Date.now() - 601000);
  await post("verify", { ...guest, code: guestCode }, "", base, 401);
  inbox.length = 0;
  await post("request", guest);
  const gc = (await post("verify", { ...guest, code: await code(guest.email) }))
    .cookie;
  assert.ok((await post("state", {}, gc)).verified);
  await query("UPDATE invites SET expires=?", Date.now() - 1);
  await post("begin", {}, gc, base, 401);
  await manage("delete", { viewer: rec[0].viewer });
  assert.equal((await db.prepare("SELECT count(*) n FROM plays").first()).n, 0);
});

test("One code cannot exceed the retry budget and a new code replaces it", async (t) => {
  const { origin, url, mf, query, inbox } = await local(8796, { tiny: true });
  t.after(() => mf.dispose());
  const id = { first: "Sam", last: "Rivera", email, token: url.split("=")[1] };
  const send = async (action, b = {}, cookie = "") => {
    const r = await fetch(origin + "/an-unsaying/screener/api/" + action, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: cookie,
        "Content-Type": "application/json",
        "X-Screening": "1",
      },
      body: JSON.stringify({ ...id, ...b }),
    });
    return {
      status: r.status,
      data: await r.json(),
      cookie: r.headers.get("set-cookie")?.split(";")[0],
    };
  };
  async function latest() {
    for (let n = 0; n < 100; n++) {
      if (inbox[0]?.to === email) return inbox[0].text.match(/[0-9]{6}/)[0];
      await wait(20);
    }
    throw Error("missing code");
  }
  await query(
    "UPDATE invites SET alerts=15,expires=?",
    Date.now() + 40 * 86400000,
  );
  await send("request");
  const code = await latest();
  for (let i = 0; i < 5; i++)
    assert.equal(
      (await send("verify", { code: code === "000000" ? "111111" : "000000" }))
        .status,
      401,
    );
  assert.equal((await send("verify", { code })).status, 401);
  await query("UPDATE codes SET created=?", Date.now() - 61000);
  inbox.length = 0;
  await send("request");
  const { cookie } = await send("verify", { code: await latest() });
  const {
    data: { play },
  } = await send("begin", {}, cookie);
  for (let i = 0; i < 2; i++)
    assert.equal(
      (
        await send(
          "event",
          { kind: "playing", position: 0, seq: 1, play },
          cookie,
        )
      ).status,
      200,
    );
  await wait(200);
  assert.equal(inbox.filter((m) => m.to === admin).length, 2);
  await query("UPDATE sessions SET expires=?", Date.now() - 1);
  assert.equal((await send("state", {}, cookie)).data.verified, false);
});

test("First-party telemetry ingestion, admin exclusion, and unified /admin API", async (t) => {
  const { origin, mf, query, inbox } = await local(8797, { tiny: true });
  t.after(() => mf.dispose());

  const beacon = async (body, { cookie = "", site = origin, status = 200 } = {}) => {
    const r = await fetch(origin + "/api/t", {
      method: "POST",
      headers: {
        Origin: site,
        Cookie: cookie,
        "Content-Type": "text/plain",
        "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile Safari/604.1",
      },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    assert.equal(r.status, status, JSON.stringify(j));
    return j;
  };

  // Reject cross-origin beacon
  await beacon(
    { visit: "visit-cross-1", visitor: "visitor-1", kind: "view", path: "/" },
    { site: "https://evil.example", status: 403 },
  );

  // Record a full /an-unsaying visit with scenes, EPK download, screener click, and BTS playback
  const visit = "visit-au-1001";
  const visitor = "visitor-au-1001";
  await beacon({
    visit,
    visitor,
    kind: "view",
    path: "/an-unsaying",
    referrer: "https://l.instagram.com/",
    city: "Austin",
    region: "TX",
    country: "US",
    scene: "unsaying",
  });
  await beacon({ visit, visitor, kind: "scene", path: "/an-unsaying", target: "film-story", active: 12 });
  await beacon({ visit, visitor, kind: "scene", path: "/an-unsaying", target: "film-bts", active: 35 });
  await beacon({ visit, visitor, kind: "action", path: "/an-unsaying", target: "download", detail: "An-Unsaying-EPK.pdf", active: 40 });
  await beacon({ visit, visitor, kind: "action", path: "/an-unsaying", target: "screener", detail: "An Unsaying", active: 45 });
  await beacon({ visit, visitor, kind: "video", path: "/an-unsaying", target: "an-unsaying-bts", play: "bts-play-1001", state: "playing", duration: 120, position: 0 });
  await query("UPDATE site_video SET updated=? WHERE id=?", Date.now() - 10000, "bts-play-1001");
  await beacon({ visit, visitor, kind: "video", path: "/an-unsaying", target: "an-unsaying-bts", play: "bts-play-1001", state: "pause", duration: 120, position: 10 });

  // Sign into unified /admin
  const postAdmin = async (action, data = {}, cookie = "", basePath = "/admin") => {
    const r = await fetch(origin + basePath + "/api/" + action, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: cookie,
        "X-Screening": "1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    const j = await r.json();
    assert.equal(r.status, 200, action + " " + JSON.stringify(j));
    return { ...j, cookie: r.headers.get("set-cookie")?.split(";")[0] };
  };

  await postAdmin("request", { email: admin });
  let otp;
  for (let i = 0; i < 50; i++) {
    const msg = inbox.find((m) => m.to === admin && m.subject.includes("Verification code"));
    if (msg) {
      otp = msg.text.match(/\d{6}/)[0];
      break;
    }
    await wait(25);
  }
  const owner = (await postAdmin("verify", { email: admin, code: otp })).cookie;

  // Admin cookie works on BOTH /admin and /admin/screeners
  assert.ok((await postAdmin("state", {}, owner, "/admin")).verified);
  assert.ok((await postAdmin("state", {}, owner, "/admin/screeners")).verified);

  // Admin browsing is ignored by /api/t
  const ignored = await beacon(
    { visit: "visit-admin-self", visitor: "visitor-admin", kind: "view", path: "/" },
    { cookie: owner },
  );
  assert.equal(ignored.ignored, true);

  // Verify aggregated activity payload
  const act = await postAdmin("activity", { range: "30d" }, owner);
  assert.equal(act.summary.visits, 1);
  assert.equal(act.summary.visitors, 1);
  assert.equal(act.summary.anUnsayingViews, 1);
  assert.equal(act.summary.btsStarts, 1);
  assert.equal(act.summary.epkDownloads, 1);
  assert.equal(act.summary.screenerClicks, 1);
  assert.equal(act.topReferrers[0].source, "Instagram");
  assert.ok(act.topLocations[0].label && act.topLocations[0].count === 1);
  const auScenes = act.sceneAttention["/an-unsaying"].scenes;
  assert.equal(auScenes.find((s) => s.id === "film-story").pct, 100);
  assert.equal(auScenes.find((s) => s.id === "credits").pct, 0);
  assert.ok(act.btsRetention.bins[0].pct > 90);

  // Verify visit detail drill-down
  const detail = await postAdmin("visit", { visit }, owner);
  assert.equal(detail.visit.id, visit);
  assert.equal(detail.videos.length, 1);
  assert.ok(detail.videos[0].covered >= 9.5);
  assert.ok(detail.events.length >= 5);
});

test("First-party requests, campaign alerts, Henosis audio, and private script reader", async (t) => {
  const { origin, mf, inbox } = await local(8798, { tiny: true });
  t.after(() => mf.dispose());

  const postAdmin = async (action, data = {}, cookie = "") => {
    const r = await fetch(origin + "/admin/api/" + action, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: cookie,
        "X-Screening": "1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    const j = await r.json();
    assert.equal(r.status, 200, action + " " + JSON.stringify(j));
    return { ...j, cookie: r.headers.get("set-cookie")?.split(";")[0] };
  };

  // Sign into admin
  await postAdmin("request", { email: admin });
  let adminOtp;
  for (let i = 0; i < 50; i++) {
    const msg = inbox.find((m) => m.to === admin && m.subject.includes("Verification code"));
    if (msg) {
      adminOtp = msg.text.match(/\d{6}/)[0];
      break;
    }
    await wait(25);
  }
  const owner = (await postAdmin("verify", { email: admin, code: adminOtp })).cookie;
  inbox.length = 0;

  // 1. Campaign link + alert firing (throttled on second hit)
  const camp = await postAdmin(
    "campaign-save",
    { slug: "sxsw", label: "SXSW Jury", target_path: "/an-unsaying", notify: true },
    owner,
  );
  assert.ok(camp.url.endsWith("/an-unsaying?ref=sxsw"));

  for (const vid of ["camp-vis-1001", "camp-vis-1002"]) {
    const r = await fetch(origin + "/api/t", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "text/plain" },
      body: JSON.stringify({
        visit: vid,
        visitor: "v-" + vid,
        campaign: "sxsw",
        kind: "view",
        path: "/an-unsaying",
      }),
    });
    assert.equal(r.status, 200);
  }
  await wait(80);
  assert.equal(
    inbox.filter((m) => m.subject.includes("Campaign visit")).length,
    1,
  );

  // 2. First-party FormData request replacing formsubmit.co
  const fd = new FormData();
  fd.set("email", "exec@studio.test");
  fd.set("project", "Knox City");
  fd.set("_subject", "Script Request");
  fd.set("campaign", "sxsw");
  const reqRes = await fetch(origin + "/api/request", {
    method: "POST",
    headers: { Origin: origin },
    body: fd,
  });
  const reqJson = await reqRes.json();
  assert.equal(reqRes.status, 200);
  assert.equal(reqJson.success, true);

  const reqs = await postAdmin("requests", {}, owner);
  assert.equal(reqs.requests.length, 1);
  assert.equal(reqs.requests[0].email, "exec@studio.test");
  assert.equal(reqs.requests[0].campaign, "sxsw");

  // 3. One-click approve request -> creates private script invitation
  const approved = await postAdmin(
    "request-approve",
    {
      request: reqJson.id,
      first: "Claire",
      last: "Vance",
      category: "Producer",
    },
    owner,
  );
  assert.ok(approved.url.includes("/scripts/knox-city#invite="));

  // 4. Upload PDF to R2 via /admin/api/script-upload
  const fakePdf = "%PDF-1.4\n1 0 obj <<>> endobj\n" + "0".repeat(200) + "\n%%EOF";
  const up = await fetch(origin + "/admin/api/script-upload?slug=knox-city&pages=12", {
    method: "POST",
    headers: {
      Origin: origin,
      Cookie: owner,
      "X-Screening": "1",
      "Content-Type": "application/pdf",
    },
    body: fakePdf,
  });
  assert.equal(up.status, 200);

  // 5. Private script reader OTP verification + protected PDF + page attention
  const sToken = approved.url.split("#invite=")[1];
  assert.equal((await fetch(origin + "/scripts/knox-city/pdf")).status, 401);

  const postScript = async (action, data = {}, cookie = "") => {
    const r = await fetch(origin + "/scripts/knox-city/api/" + action, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: cookie,
        "X-Screening": "1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    const j = await r.json();
    assert.equal(r.status, 200, action + " " + JSON.stringify(j));
    return { ...j, cookie: r.headers.get("set-cookie")?.split(";")[0] };
  };

  const pre = await postScript("state", { token: sToken });
  assert.equal(pre.prefill.email, "exec@studio.test");
  inbox.length = 0;
  await postScript("request", {
    first: "Claire",
    last: "Vance",
    email: "exec@studio.test",
    token: sToken,
  });
  let sOtp;
  for (let i = 0; i < 50; i++) {
    const msg = inbox.find((m) => m.to === "exec@studio.test");
    if (msg) {
      sOtp = msg.text.match(/\d{6}/)[0];
      break;
    }
    await wait(25);
  }
  const readerCookie = (
    await postScript("verify", {
      first: "Claire",
      last: "Vance",
      email: "exec@studio.test",
      token: sToken,
      code: sOtp,
    })
  ).cookie;

  const pdfResp = await fetch(origin + "/scripts/knox-city/pdf", {
    headers: { Cookie: readerCookie },
  });
  assert.equal(pdfResp.status, 200);
  assert.ok((await pdfResp.text()).startsWith("%PDF-1.4"));

  await postScript(
    "read",
    { read: "read-sess-1001", page: 1, delta: 24, totalPages: 12 },
    readerCookie,
  );
  await postScript(
    "read",
    { read: "read-sess-1001", page: 2, delta: 31, totalPages: 12 },
    readerCookie,
  );

  const analytics = await postAdmin("script-analytics", { script: "knox-city" }, owner);
  assert.equal(analytics.summary.started, 1);
  assert.equal(analytics.pageFunnel.length, 12);
  assert.equal(analytics.pageFunnel[0].pct, 100);
  assert.equal(analytics.pageFunnel[1].pct, 100);
  assert.equal(analytics.pageFunnel[1].stops, 1);

  // Password-protected pitch deck flow
  const pwSet = await postAdmin(
    "script-password",
    { script: "jewel-pitch-deck", password: "panhandle-test-pass" },
    owner,
  );
  assert.equal(pwSet.hasPassword, true);

  const deckState = await (
    await fetch(origin + "/scripts/jewel-pitch-deck/api/state", {
      method: "POST",
      headers: { Origin: origin, "X-Screening": "1", "Content-Type": "application/json" },
      body: JSON.stringify({}),
    })
  ).json();
  assert.equal(deckState.hasPassword, true);
  assert.equal(deckState.returnHref, "/jewel-of-the-silent-plain");

  const badUnlock = await fetch(origin + "/scripts/jewel-pitch-deck/api/unlock", {
    method: "POST",
    headers: { Origin: origin, "X-Screening": "1", "Content-Type": "application/json" },
    body: JSON.stringify({
      first: "Sam",
      last: "Producer",
      email: "sam@prod.test",
      password: "wrong-password",
    }),
  });
  assert.equal(badUnlock.status, 401);

  const goodUnlock = await fetch(origin + "/scripts/jewel-pitch-deck/api/unlock", {
    method: "POST",
    headers: { Origin: origin, "X-Screening": "1", "Content-Type": "application/json" },
    body: JSON.stringify({
      first: "Sam",
      last: "Producer",
      email: "sam@prod.test",
      password: "panhandle-test-pass",
    }),
  });
  assert.equal(goodUnlock.status, 200);
  const deckCookie = goodUnlock.headers.get("set-cookie")?.split(";")[0];
  assert.ok(deckCookie);

  const authedDeckState = await (
    await fetch(origin + "/scripts/jewel-pitch-deck/api/state", {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: deckCookie,
        "X-Screening": "1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    })
  ).json();
  assert.equal(authedDeckState.verified, true);
  assert.equal(authedDeckState.watermark, "SAM PRODUCER");
});
