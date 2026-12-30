import { check, day, id, mac, one, run } from "./common.js";

export const PACKETS = {
  "jewel-of-the-silent-plain": {
    slug: "jewel-of-the-silent-plain",
    title: "Jewel of the Silent Plain",
    facts: "NEO-WESTERN CRIME THRILLER · FEATURE · 117 PAGES",
    status: "In Development",
    pages: 118,
    scriptSlug: "jewel-of-the-silent-plain",
    deckSlug: "jewel-pitch-deck",
    poster: "/01_images/Posters/Jewel%20of%20the%20Silent%20Plain.webp?v=8",
    logline:
      "A bipolar sex worker steals $500,000 worth of fentanyl from the depths of the Texas Panhandle.",
    defaultDirectorNote:
      "An Unsaying is a standalone short drawn directly from the world of Jewel of the Silent Plain, my 117-page neo-western crime thriller set across the Texas Panhandle. Below is unlocked access to the full watermarked screenplay and pitch deck.",
  },
  "knox-city": {
    slug: "knox-city",
    title: "Knox City",
    facts: "ROAD THRILLER · FEATURE · 84 PAGES",
    status: "In Development",
    pages: 85,
    scriptSlug: "knox-city",
    deckSlug: "knox-city-pitch-deck",
    poster: "/01_images/Posters/Knox%20City.webp?v=4",
    logline:
      "An Odessa sex worker steals $38,000 from a dead man's motel room and drags her dying neighbor across West Texas to Knox City.",
    defaultDirectorNote:
      "Knox City is an intimate, darkly tender character study set on the empty plains of West Texas. Below is unlocked access to the watermarked screenplay and pitch deck.",
  },
  groundwater: {
    slug: "groundwater",
    title: "Groundwater",
    facts: "HORROR THRILLER · FEATURE · 117 PAGES",
    status: "In Development",
    pages: 117,
    scriptSlug: "groundwater",
    deckSlug: "groundwater-pitch-deck",
    poster: "/01_images/Posters/Groundwater.webp?v=5",
    logline:
      "In pursuit of a trafficking ring, an HSI agent unearths a morgue technician's demonic rite.",
    defaultDirectorNote:
      "Groundwater is a 117-page procedural horror thriller that descends from grounded federal investigation into occult dread. Below is unlocked access to the watermarked screenplay and pitch deck.",
  },
};

export const PACKET_FEATURES = Object.values(PACKETS).map((p) => ({
  slug: p.slug,
  title: p.title,
  facts: p.facts,
  scriptSlug: p.scriptSlug,
  defaultDirectorNote: p.defaultDirectorNote,
}));

export function getPacket(slug) {
  return Object.hasOwn(PACKETS, slug) ? PACKETS[slug] : null;
}

export async function mintScriptAccess(c, scriptSlug, viewer) {
  const script = await one(c, "SELECT * FROM scripts WHERE slug=?", scriptSlug);
  check(script, 404, "Material is unavailable.");
  const invId = "pkt_" + (viewer.invite || "direct") + "_" + scriptSlug;
  const expires = Math.min(c.now + 30 * day, viewer.expires || c.now + 30 * day);
  await run(
    c,
    `INSERT INTO script_invites (id,script,email,first,last,label,category,notes,created,expires,revoked,watermark)
     VALUES (?,?,?,?,?,?,?,?,?,?,NULL,1)
     ON CONFLICT(id) DO UPDATE SET email=excluded.email,first=excluded.first,last=excluded.last,expires=excluded.expires,revoked=NULL`,
    invId,
    scriptSlug,
    viewer.email,
    viewer.first || "Guest",
    viewer.last || "",
    (viewer.first + " " + viewer.last).trim() || viewer.email,
    "Producer",
    "Auto-unlocked via pitch packet",
    c.now,
    expires,
  );
  const reader = await one(
    c,
    `INSERT INTO script_readers(id,script,email,first,last,invite,verified,accessed,last_page)
     VALUES (?,?,?,?,?,?,?,?,1)
     ON CONFLICT(script,email) DO UPDATE SET first=excluded.first,last=excluded.last,invite=excluded.invite,accessed=excluded.accessed
     WHERE script_readers.blocked IS NULL RETURNING id`,
    id(),
    scriptSlug,
    viewer.email,
    viewer.first || "Guest",
    viewer.last || "",
    invId,
    c.now,
    c.now,
  );
  check(reader, 403, "Access to this material has been restricted.");
  const raw = id() + id();
  const scope = "script:" + scriptSlug;
  await run(
    c,
    "INSERT INTO sessions VALUES (?,?,?,?,?,?)",
    await mac(c, "session", raw),
    scope,
    viewer.email,
    null,
    null,
    expires,
  );
  const name =
    (c.mail && c.env.ORIGIN.startsWith("http:") ? "local_" : "__Host-") +
    "script_" +
    scriptSlug;
  const maxAge = Math.max(60, Math.floor((expires - c.now) / 1000));
  return {
    url: "/scripts/" + scriptSlug + "?from=screening",
    cookieHeader: {
      "Set-Cookie":
        name +
        "=" +
        raw +
        "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
        maxAge +
        (c.mail && c.env.ORIGIN.startsWith("http:") ? "" : "; Secure"),
    },
  };
}
