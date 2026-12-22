import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { build } from "esbuild";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { link } from "../src/auth.js";
export const admin = "director@example.test",
  email = "sam@example.test";
export async function local(port, { seed = false, tiny = false } = {}) {
  const origin = "http://127.0.0.1:" + port,
    inbox = [];
  const bindings = {
    ORIGIN: origin,
    SECRET: crypto.randomUUID() + crypto.randomUUID(),
    ADMIN_EMAIL: admin,
    RETENTION_DAYS: "180",
  };
  const url = await link(
    { env: bindings },
    { id: "sample", film: "an-unsaying" },
  );
  const js = await build({
    stdin: {
      contents: `
 import {serve} from './src/worker.js'
 export default {fetch:(req,env,ctx)=>{
  if(req.url===env.ORIGIN+'/demo')return Response.redirect(${JSON.stringify(url)},302)
  if(new URL(req.url).pathname==='/__mail'&&new URL(req.url).origin===env.ORIGIN&&req.headers.get('X-Screening')==='1') return env.INBOX.fetch(req)
  const p = new URL(req.url).pathname;
  if (p.startsWith('/01_images/') || p.startsWith('/02_images/')) return env.SITE_ASSETS.fetch(req);
  return serve(req,env,ctx,msg=>env.INBOX.fetch('http://mail/',{method:'POST',body:JSON.stringify(msg)}))
 }}
 `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: "esm",
  });
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      host: "127.0.0.1",
      port,
      workers: [
        {
          name: "portal",
          modules: true,
          script: js.outputFiles[0].text,
          compatibilityDate: "2026-10-01",
          bindings,
          d1Databases: ["DB"],
          kvNamespaces: ["TRIAL_EMAILS"],
          r2Buckets: ["MEDIA"],
          serviceBindings: {
            INBOX: async (req) => {
              if (
                req.method === "POST" &&
                new URL(req.url).hostname === "mail"
              ) {
                inbox.unshift(await req.json());
                return new Response("ok");
              }
              return Response.json(inbox, {
                headers: { "Cache-Control": "no-store" },
              });
            },
            SITE_ASSETS: (req) => {
              const path = decodeURIComponent(new URL(req.url).pathname);
              const full = "../00_site" + path;
              if (!existsSync(full)) return new Response("Not found", { status: 404 });
              const ext = path.split(".").pop().toLowerCase();
              const type = {
                webp: "image/webp",
                png: "image/png",
                jpg: "image/jpeg",
                jpeg: "image/jpeg",
                svg: "image/svg+xml",
                ico: "image/x-icon",
              }[ext] || "application/octet-stream";
              return new Response(readFileSync(full), {
                headers: { "Content-Type": type },
              });
            },
            ASSETS: (req) => {
              const path = new URL(req.url).pathname;
              const type = {
                html: "text/html",
                js: "text/javascript",
                mjs: "text/javascript",
                css: "text/css",
                woff2: "font/woff2",
                webp: "image/webp",
                png: "image/png",
                jpg: "image/jpeg",
              }[path.split(".").pop()];
              return new Response(readFileSync("public" + path), {
                headers: { "Content-Type": type },
              });
            },
          },
        },
      ],
    }),
  );
  await mf.ready;
  const db = await mf.getD1Database("DB"),
    store = await mf.getR2Bucket("MEDIA");
  for (const file of [
    "migrations/0001.sql",
    "migrations/0002_site_activity.sql",
    "migrations/0003_platform.sql",
    "migrations/0004_script_passwords.sql",
    "migrations/0005_additional_features.sql",
    "migrations/0006_feature_pitch_decks.sql",
    "migrations/0007_ousia.sql",
    "migrations/0008_golden_arrow.sql",
    "migrations/0009_poimandres.sql",
    "migrations/0010_long_dark_home.sql",
    "migrations/0011_multisite_telemetry.sql",
    "migrations/0012_festivals.sql",
    "migrations/0013_indexes.sql",
    "migrations/0014_feature_packets.sql",
    "migrations/0015_personal_os.sql",
    "migrations/0016_simplefin.sql",
  ]) {
    await db.exec(
      readFileSync(file, "utf8")
        .replaceAll("\n", " ")
        .replaceAll(";", ";\n")
        .trim(),
    );
  }
  if (!tiny && !existsSync(".local/sample.mp4"))
    execFileSync("sh", ["scripts/sample.sh"]);
  await store.put(
    "an-unsaying/screener.mp4",
    tiny ? "0123456789" : readFileSync(".local/sample.mp4"),
  );
  await store.put(
    "sample.vtt",
    "WEBVTT\n\n00:00:00.000 --> 00:00:09.000\nPrivate screening · Sample reel\n\n00:00:10.000 --> 00:00:15.000\n[Alignment tone]\n",
  );
  await db.prepare("UPDATE films SET captions='sample.vtt'").run();
  const now = Date.now(),
    day = 86400000;
  const query = (sql, ...args) =>
    db
      .prepare(sql)
      .bind(...args)
      .run();
  const invite = async (
    key,
    address,
    first,
    last,
    category,
    age,
    packetFeature = "",
    directorNote = "",
  ) =>
    query(
      "INSERT INTO invites (id,film,email,first,last,label,category,notes,created,expires,revoked,max_views,alerts,packet_feature,director_note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      key,
      "an-unsaying",
      address,
      first,
      last,
      first + " " + last,
      category,
      "",
      now - age * day,
      now + 21 * day,
      null,
      null,
      null,
      packetFeature,
      directorNote,
    );
  await invite(
    "sample",
    email,
    "Sam",
    "Rivera",
    "Producer",
    1,
    "jewel-of-the-silent-plain",
    "",
  );

  if (seed) {
    const people = [
      ["Maya", "Linwood", "Producer", [[[0, 510]], [[11, 108]]]],
      [
        "Eli",
        "Brooks",
        "Programmer",
        [
          [
            [0, 202],
            [290, 453],
          ],
        ],
      ],
      ["Cora", "Davis", "Press", []],
      ["James", "Avery", "Distributor", [[[0, 492]]]],
      [
        "June",
        "Lee",
        "Cast",
        [
          [
            [0, 84],
            [134, 161],
          ],
        ],
      ],
      ["Ari", "Beck", "Investor", [[[0, 510]]]],
      ["Taylor", "Reed", "Crew", [[[0, 276]]]],
    ];
    for (const [i, [first, last, category, shows]] of people.entries()) {
      const key = "seed" + i,
        address = first.toLowerCase() + "@example.test",
        at = now - (i + 1) * day;
      await invite(key, address, first, last, category, i + 4);
      await query(
        "INSERT INTO viewers(id,film,email,first,last,invite,verified,accessed,position) VALUES (?,?,?,?,?,?,?,?,?)",
        key,
        "an-unsaying",
        address,
        first,
        last,
        key,
        at,
        at + 3600000,
        shows.at(-1)?.at(-1)[1] || 0,
      );
      for (const [j, ranges] of shows.entries()) {
        const start = at + j * 1800000,
          seconds = ranges.reduce((sum, [a, b]) => sum + b - a, 0),
          end = ranges.at(-1)[1];
        await query(
          "INSERT INTO plays VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          key + j,
          key,
          key,
          "sample",
          i % 2 ? "Phone" : "Desktop",
          i % 2 ? "Safari" : "Chrome",
          start,
          start,
          start + seconds * 1000,
          end,
          end,
          seconds,
          JSON.stringify(ranges),
          seconds,
          3,
          "closed",
          seconds >= 484.5 ? start + 485000 : null,
        );
        await query(
          "INSERT INTO events VALUES(?,?,?,?,?,?,?)",
          key + j,
          1,
          "start",
          start,
          ranges[0][0],
          null,
          null,
        );
        if (ranges.length > 1)
          await query(
            "INSERT INTO events VALUES(?,?,?,?,?,?,?)",
            key + j,
            2,
            "seek",
            start + ranges[0][1] * 1000,
            ranges[1][0],
            ranges[0][1],
            null,
          );
        await query(
          "INSERT INTO events VALUES(?,?,?,?,?,?,?)",
          key + j,
          3,
          end === 510 ? "ended" : "pause",
          start + seconds * 1000,
          end,
          null,
          null,
        );
      }
    }

    const siteSamples = [
      {
        id: "sv-au-1001",
        visitor: "vis-1001",
        ageHours: 2,
        path: "/an-unsaying",
        ref: "l.instagram.com",
        city: "Austin",
        region: "TX",
        country: "US",
        device: "Phone",
        browser: "Safari",
        active: 142,
        scenes: [
          "unsaying",
          "film-story",
          "stills",
          "cast-gallery",
          "film-bts",
          "film-bts-photos",
          "credits",
        ],
        depth: 100,
        actions: [
          ["download", "An-Unsaying-EPK.pdf"],
          ["screener", "An Unsaying"],
        ],
        bts: { duration: 158, intervals: [[0, 146]], position: 146, active: 146 },
      },
      {
        id: "sv-au-1002",
        visitor: "vis-1002",
        ageHours: 6,
        path: "/an-unsaying",
        ref: "imdb.com",
        city: "Los Angeles",
        region: "CA",
        country: "US",
        device: "Desktop",
        browser: "Chrome",
        active: 98,
        scenes: ["unsaying", "film-story", "stills", "cast-gallery", "film-bts"],
        depth: 74,
        actions: [["download", "An-Unsaying-EPK.pdf"]],
        bts: { duration: 158, intervals: [[0, 92]], position: 92, active: 92 },
      },
      {
        id: "sv-au-1003",
        visitor: "vis-1003",
        ageHours: 14,
        path: "/an-unsaying",
        ref: "",
        city: "New York",
        region: "NY",
        country: "US",
        device: "Desktop",
        browser: "Safari",
        active: 64,
        scenes: ["unsaying", "film-story", "stills"],
        depth: 48,
        actions: [["screener", "An Unsaying"]],
        bts: null,
      },
      {
        id: "sv-au-1004",
        visitor: "vis-1001",
        ageHours: 29,
        path: "/an-unsaying",
        ref: "l.instagram.com",
        city: "Austin",
        region: "TX",
        country: "US",
        device: "Phone",
        browser: "Safari",
        active: 112,
        scenes: [
          "unsaying",
          "film-story",
          "stills",
          "cast-gallery",
          "film-bts",
          "film-bts-photos",
        ],
        depth: 86,
        actions: [],
        bts: { duration: 158, intervals: [[0, 48], [72, 118]], position: 118, active: 94 },
      },
      {
        id: "sv-home-1001",
        visitor: "vis-1004",
        ageHours: 5,
        path: "/",
        ref: "l.instagram.com",
        city: "Dallas",
        region: "TX",
        country: "US",
        device: "Phone",
        browser: "Safari",
        active: 78,
        scenes: ["bio-section", "unsaying", "narrative", "corpus"],
        depth: 80,
        actions: [
          ["modal", "Knox City"],
          ["script_modal", "Knox City"],
        ],
        bts: null,
      },
      {
        id: "sv-home-1002",
        visitor: "vis-1005",
        ageHours: 19,
        path: "/",
        ref: "google.com",
        city: "London",
        region: "",
        country: "GB",
        device: "Desktop",
        browser: "Firefox",
        active: 121,
        scenes: [
          "bio-section",
          "unsaying",
          "narrative",
          "corpus",
          "monos-logo-section",
        ],
        depth: 94,
        actions: [
          ["modal", "Jewel of the Silent Plain"],
          ["outbound", "imdb.com"],
        ],
        bts: null,
      },
      {
        id: "sv-hen-1001",
        visitor: "vis-1006",
        ageHours: 11,
        path: "/henosis",
        ref: "",
        city: "Chicago",
        region: "IL",
        country: "US",
        device: "Desktop",
        browser: "Chrome",
        active: 215,
        scenes: [
          "book-top",
          "on-monism",
          "on-gnosis",
          "on-logos",
          "on-negation",
          "on-absence",
        ],
        depth: 62,
        actions: [["henosis_listen", "Henōsis"]],
        bts: null,
        audio: {
          duration: 420,
          intervals: [[0, 260]],
          position: 260,
          active: 260,
        },
      },
    ];
    for (const s of siteSamples) {
      const started = now - s.ageHours * 3600000;
      const updated = started + s.active * 1000;
      await query(
        `INSERT INTO site_visits
         (id,visitor,started,updated,path,referrer_host,referrer_path,city,region,country,device,browser,active_sec,scenes,last_scene,max_depth,actions,campaign)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        s.id,
        s.visitor,
        started,
        updated,
        s.path,
        s.ref,
        "/",
        s.city,
        s.region,
        s.country,
        s.device,
        s.browser,
        s.active,
        JSON.stringify(s.scenes),
        s.scenes.at(-1) || "",
        s.depth,
        s.actions.length,
        s.id === "sv-au-1001" ? "sxsw" : s.id === "sv-au-1002" ? "a24" : "",
      );
      await query(
        "INSERT INTO site_events (visit,at,path,kind,target,detail,value) VALUES (?,?,?,?,?,?,?)",
        s.id,
        started,
        s.path,
        "view",
        s.scenes[0] || "",
        "",
        null,
      );
      for (const [idx, sc] of s.scenes.entries()) {
        await query(
          "INSERT INTO site_events (visit,at,path,kind,target,detail,value) VALUES (?,?,?,?,?,?,?)",
          s.id,
          started + (idx + 1) * 8000,
          s.path,
          "scene",
          sc,
          "",
          null,
        );
      }
      for (const [idx, [target, detail]] of s.actions.entries()) {
        await query(
          "INSERT INTO site_events (visit,at,path,kind,target,detail,value) VALUES (?,?,?,?,?,?,?)",
          s.id,
          started + (idx + 2) * 14000,
          s.path,
          "action",
          target,
          detail,
          null,
        );
      }
      if (s.bts) {
        const covered = s.bts.intervals.reduce((acc, [a, b]) => acc + (b - a), 0);
        await query(
          `INSERT INTO site_video (id,visit,video_key,duration,created,updated,position,furthest,active,intervals,covered,state)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          s.id + "-bts",
          s.id,
          "an-unsaying-bts",
          s.bts.duration,
          started + 30000,
          started + 30000 + s.bts.active * 1000,
          s.bts.position,
          s.bts.position,
          s.bts.active,
          JSON.stringify(s.bts.intervals),
          covered,
          "closed",
        );
      }
      if (s.audio) {
        const covered = s.audio.intervals.reduce((acc, [a, b]) => acc + (b - a), 0);
        await query(
          `INSERT INTO site_video (id,visit,video_key,duration,created,updated,position,furthest,active,intervals,covered,state)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          s.id + "-audio",
          s.id,
          "henosis-audio",
          s.audio.duration,
          started + 10000,
          started + 10000 + s.audio.active * 1000,
          s.audio.position,
          s.audio.position,
          s.audio.active,
          JSON.stringify(s.audio.intervals),
          covered,
          "closed",
        );
      }
    }

    await query(
      "INSERT INTO site_campaigns (slug,label,target_path,notify,created,last_notified,notes,site) VALUES (?,?,?,?,?,?,?,?)",
      "sxsw",
      "SXSW Programmers",
      "/an-unsaying",
      1,
      now - 5 * day,
      0,
      "Short film submission outreach",
      "alecwisdom.com",
    );
    await query(
      "INSERT INTO site_campaigns (slug,label,target_path,notify,created,last_notified,notes,site) VALUES (?,?,?,?,?,?,?,?)",
      "a24",
      "A24 Acquisitions",
      "/an-unsaying",
      1,
      now - 3 * day,
      0,
      "",
      "alecwisdom.com",
    );
    await query(
      `INSERT INTO site_requests VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      "req-1001",
      now - 4 * 3600000,
      now - 4 * 3600000,
      "Knox City",
      "Script Request",
      "producer@studio.test",
      "Elena Vance",
      "Loved An Unsaying stills — would love to read Knox City.",
      "/",
      "Los Angeles",
      "CA",
      "US",
      "a24",
      "new",
      "",
    );
    await query(
      "UPDATE scripts SET pages=10,size=124000,uploaded=?,r2_key='scripts/knox-city.pdf' WHERE slug='knox-city'",
      now - 2 * day,
    );
    await query(
      "INSERT INTO script_invites VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
      "sinv-1001",
      "knox-city",
      "reader@studio.test",
      "Marcus",
      "Hale",
      "Marcus Hale",
      "Producer",
      "",
      now - 2 * day,
      now + 14 * day,
      null,
      1,
    );
    await query(
      "INSERT INTO script_readers VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      "sread-1001",
      "knox-city",
      "reader@studio.test",
      "Marcus",
      "Hale",
      "sinv-1001",
      now - day,
      now - 2 * 3600000,
      8,
      "",
      null,
    );
    await query(
      "INSERT INTO script_reads VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
      "sr-1001",
      "sread-1001",
      "knox-city",
      "sinv-1001",
      "Desktop",
      "Safari",
      now - day,
      now - 2 * 3600000,
      8,
      8,
      642,
      JSON.stringify({ 1: 42, 2: 68, 3: 75, 4: 81, 5: 90, 6: 88, 7: 112, 8: 86 }),
    );
  }
  return { origin, mf, db, store, inbox, url, query, bindings };
}
