export function watchRanges(plays) {
  const out = [];
  for (const [a, b] of plays
    .flatMap((p) => JSON.parse(p.intervals))
    .sort((a, b) => a[0] - b[0])) {
    const end = out.at(-1);
    if (end && end[1] >= a) end[1] = Math.max(b, end[1]);
    else out.push([a, b]);
  }
  return out;
}
export function summarize(viewers, plays, invites, duration) {
  const byViewer = new Map(),
    byInvite = new Map(invites.map((i) => [i.id, i]));
  for (const p of plays) {
    if (!byViewer.has(p.viewer)) byViewer.set(p.viewer, []);
    byViewer.get(p.viewer).push(p);
  }
  let started = 0,
    repeats = 0,
    complete = 0,
    coverage = 0,
    total = 0;
  const rows = viewers.map((v) => {
    const history = (byViewer.get(v.id) || []).sort(
      (a, b) => b.created - a.created,
    );
    const real = history.filter((p) => p.started);
    const ranges = watchRanges(real),
      seconds = ranges.reduce((s, [a, b]) => s + b - a, 0);
    const active = real.reduce((s, p) => s + p.active, 0);
    const pct = Math.min(100, (100 * seconds) / duration);
    if (real.length) started++;
    if (real.length > 1) repeats++;
    if (pct >= 95) complete++;
    coverage += pct;
    total += active;
    const invite = byInvite.get(v.invite);
    return {
      ...v,
      history,
      inviteData: invite,
      category: invite?.category || "Other",
      name: v.first + " " + v.last,
      ranges,
      pct,
      active,
      sessions: real.length,
      firstView: real.at(-1)?.started || 0,
      lastView: Math.max(0, ...real.map((p) => p.updated)),
      furthest: Math.max(0, ...real.map((p) => p.furthest)),
      status:
        pct >= 95 ? "Completed" : real.length ? "Watching started" : "Opened",
    };
  });
  return {
    rows,
    started,
    repeats,
    complete,
    completedSessions: plays.filter((p) => p.completed).length,
    rate: started ? (100 * complete) / started : 0,
    average: coverage / (started || 1),
    time: total / (started || 1),
  };
}
export function retention(rows, duration, n = 60) {
  const viewers = rows.filter((v) => v.sessions);
  const width = duration / n;
  return Array.from({ length: n }, (_, i) => {
    const a = i * width,
      b = a + width;
    let seen = 0,
      stops = 0;
    for (const v of viewers) {
      for (const [l, r] of v.ranges)
        seen += Math.max(0, Math.min(b, r) - Math.max(l, a)) / width;
      const p = v.history.find((x) => x.started);
      const stopPos =
        v.pct >= 95 ? Math.max(v.furthest, duration - 0.01) : p.position;
      if (stopPos >= a && (stopPos < b || i === n - 1)) stops++;
    }
    return { a, b, pct: (100 * seen) / (viewers.length || 1), stops };
  });
}
export function chicagoInput(ms) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      hourCycle: "h23",
      month: "2-digit",
      day: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(ms)
      .map((x) => [x.type, x.value]),
  );
  return (
    parts.year +
    "-" +
    parts.month +
    "-" +
    parts.day +
    "T" +
    parts.hour +
    ":" +
    parts.minute
  );
}
export function fromChicago(input) {
  const ms = Date.parse(input + "Z");
  if (Number.isFinite(ms))
    for (const h of [5, 6]) {
      const at = ms + h * 3600000;
      if (chicagoInput(at) === input) return at;
    }
  throw new Error("Use a valid Chicago time.");
}
export function csvCell(value) {
  const s = String(value ?? "");
  return (
    '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"'
  );
}
