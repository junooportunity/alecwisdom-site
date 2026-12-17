import {
  summarize,
  retention,
  chicagoInput,
  fromChicago,
  csvCell,
} from "./metrics.js";

const el = (s) => document.querySelector(s);
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const fmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});
const fmtShort = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const when = (x) => (x ? fmt.format(x) : "—");
const whenShort = (x) => (x ? fmtShort.format(x) : "—");
const pct = (n) => Math.floor((n || 0) * 10) / 10 + "%";
const time = (n) => {
  const s = Math.max(0, Math.floor(n || 0));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};

const FEATURE_PATHS = new Set([
  "/jewel-of-the-silent-plain",
  "/groundwater",
  "/knox-city",
  "/whispers-of-heavenly-death",
  "/used-auto",
]);

const PAGE_LABELS = {
  "/": "Home",
  "/an-unsaying": "An Unsaying",
  "/an-unsaying/press": "Press Kit",
  "/jewel-of-the-silent-plain": "Jewel of the Silent Plain",
  "/groundwater": "Groundwater",
  "/knox-city": "Knox City",
  "/whispers-of-heavenly-death": "Whispers of Heavenly Death",
  "/used-auto": "Used Auto",
  "/henosis": "Henōsis",
  "/archive": "Archive",
};
const pageLabel = (p) => PAGE_LABELS[p] || p || "Home";

const SCENE_LABELS = {
  unsaying: "Poster",
  "film-story": "Synopsis",
  stills: "Stills",
  "cast-gallery": "Cast",
  "film-bts": "BTS Video",
  "film-bts-photos": "BTS Photos",
  credits: "Credits",
  "bio-section": "Bio",
  narrative: "Features",
  corpus: "Henōsis",
  "monos-logo-section": "Monos",
  archive: "Archive",
  "book-top": "Cover",
  "book-contents": "Contents",
  "on-monism": "I · Monism",
  "on-gnosis": "II · Gnosis",
  "on-logos": "III · Logos",
  "on-negation": "IV · Negation",
  "on-absence": "V · Absence",
  "on-death": "VI · Death",
  "on-form": "VII · Form",
  "on-myth": "VIII · Myth",
  "on-cinema": "IX · Cinema",
  "part-1": "I · Kénōsis",
  "part-2": "II · Apophasis",
  "part-3": "III · Poiēsis",
  "closing-quotation": "Closing",
  "press-hero": "Header",
  overview: "Overview",
  statement: "Statement",
  interview: "Interview",
  cast: "Cast",
  "press-assets": "Assets",
  "feature-hero": "Poster",
  story: "Story",
  "feature-closing": "Closing",
};
const sceneLabel = (id, page) => {
  if (id === "unsaying" && page === "/") return "An Unsaying";
  return SCENE_LABELS[id] || (id ? id.replaceAll("-", " ") : "—");
};

const columns = {
  name: "Name",
  email: "Email",
  category: "Category",
  firstView: "First viewed",
  lastView: "Last viewed",
  sessions: "Sessions",
  active: "Watch time",
  pct: "Completion %",
  status: "Status",
};

const visitColumns = {
  started: "Time",
  path: "Page",
  source: "Source",
  location: "Location",
  device: "Device",
  active_sec: "Duration",
  last_scene: "Furthest scene",
  actions: "Actions",
};

const reqColumns = {
  created: "Time",
  project: "Project",
  email: "Email",
  location: "Location",
  campaign: "Source",
  status: "Status",
};

const scriptReaderCols = {
  name: "Name",
  email: "Email",
  category: "Category",
  lastRead: "Last read",
  sessions: "Sessions",
  furthest: "Furthest page",
  active: "Read time",
  pct: "Coverage %",
  status: "Status",
};

const renderValue = (r, k) =>
  ["firstView", "lastView"].includes(k)
    ? when(r[k])
    : k === "active"
      ? time(r[k])
      : k === "pct"
        ? pct(r[k])
        : r[k];

const opts = (xs) => xs.map((s) => "<option>" + esc(s) + "</option>").join("");
const flags = [
  "Email verified",
  "First play",
  "Completed screening",
  "Repeat screening",
];

function switches(mask, individual = true) {
  return (
    "<fieldset><legend>Notifications</legend>" +
    (individual
      ? '<label class="check-row"><input type="checkbox" name="inherit" ' +
        (mask === null ? "checked" : "") +
        ">Use global settings</label>"
      : "") +
    flags
      .map(
        (s, i) =>
          '<label class="check-row"><input type="checkbox" name="alerts" value="' +
          (1 << i) +
          '" ' +
          (mask & (1 << i) ? "checked" : "") +
          ">" +
          s +
          "</label>",
      )
      .join("") +
    "</fieldset>"
  );
}

function alerts(d) {
  return d.has("inherit")
    ? null
    : d.getAll("alerts").reduce((a, n) => a | Number(n), 0);
}

function intervalBar(ranges, d, far) {
  const safeD = Math.max(1, d || 1);
  const mark = (a, b, color) =>
    '<rect x="' +
    a +
    '" width="' +
    Math.max(0, b - a) +
    '" height="6" fill="' +
    color +
    '"/>';
  let x = 0;
  const spans = [];
  for (const [l, r] of ranges) {
    if (l - x > 0.1) spans.push("Skipped " + time(x) + "–" + time(l));
    spans.push("Watched " + time(l) + "–" + time(r));
    x = r;
  }
  if (far > x + 0.1) spans.push("Skipped " + time(x) + "–" + time(far));
  return (
    '<svg class="strip" role="img" aria-label="Playback coverage" viewBox="0 0 ' +
    safeD +
    ' 6" preserveAspectRatio="none">' +
    mark(0, safeD, "#1c1c1c") +
    mark(0, far, "#4a4a4a") +
    ranges.map(([a, b]) => mark(a, b, "#cccccc")).join("") +
    '</svg><p class="dim">' +
    (spans.join(" · ") || "No playback segments recorded") +
    "</p>"
  );
}

function retentionGraph(id, cursorId, data, duration, hasPlayback, emptyText) {
  if (!hasPlayback || !data.length) {
    return '<div class="chart-empty">' + esc(emptyText) + "</div>";
  }
  const bars = data
    .map(({ pct: p, stops }, i) => {
      const x = i * 10,
        h = Math.min(100, p);
      return (
        '<rect x="' +
        x +
        '" y="' +
        (100 - h) +
        '" width="8.5" height="' +
        h +
        '" fill="rgba(255,255,255,0.48)"/>' +
        (stops
          ? '<rect x="' +
            (x + 2.25) +
            '" y="107" width="4" height="3.5" rx="1.5" fill="rgba(255,255,255,0.85)"/>'
          : "")
      );
    })
    .join("");
  return (
    '<svg tabindex="0" id="' +
    id +
    '" class="retention-svg" role="img" aria-label="Watch coverage and last playback positions. Use arrow keys to inspect." viewBox="0 0 600 116" preserveAspectRatio="none"><path d="M0 1H600M0 50H600M0 100H600" stroke="rgba(255,255,255,0.07)" fill="none"/>' +
    bars +
    '<rect id="' +
    cursorId +
    '" class="chart-cursor" x="0" width="10" height="116" fill="rgba(255,255,255,0.14)"/></svg><div class="chart-axis">' +
    [0, 0.25, 0.5, 0.75, 1]
      .map((x) => "<span>" + time(x * duration) + "</span>")
      .join("") +
    "</div>"
  );
}

function bindRetentionChart(svgId, cursorId, readoutId, data) {
  const chart = el("#" + svgId);
  const readout = el("#" + readoutId);
  if (!chart || !data.length) {
    if (readout) readout.textContent = "";
    return;
  }
  let i = 0;
  function read(x) {
    i = Math.min(data.length - 1, Math.max(0, x));
    const bar = data[i];
    el("#" + cursorId)?.setAttribute("x", i * 10);
    readout.textContent =
      time(bar.a) +
      "–" +
      time(bar.b) +
      " · " +
      pct(bar.pct) +
      " watched · " +
      bar.stops +
      " stopped";
  }
  const inspect = (e) => {
    chart.classList.add("inspecting");
    read(
      Math.floor(
        ((e.clientX - chart.getBoundingClientRect().left) / chart.clientWidth) *
          data.length,
      ),
    );
  };
  chart.onpointerdown = inspect;
  chart.onpointermove = inspect;
  chart.onpointerleave = () => chart.classList.remove("inspecting");
  chart.onfocus = () => chart.classList.add("inspecting");
  chart.onblur = () => chart.classList.remove("inspecting");
  chart.onkeydown = (e) => {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      chart.classList.add("inspecting");
      read(i + (e.key === "ArrowLeft" ? -1 : 1));
    }
  };
  read(0);
}

function sceneGraph(bundle) {
  if (!bundle || !bundle.visits || !bundle.scenes.length) {
    return '<div class="chart-empty">No visits recorded for this page yet.</div>';
  }
  const scenes = bundle.scenes;
  const n = scenes.length;
  const colW = 600 / n;
  const barW = Math.min(54, colW * 0.56);
  const bars = scenes
    .map((s, i) => {
      const cx = i * colW + colW / 2;
      const x = cx - barW / 2;
      const h = Math.max(s.pct > 0 ? 2 : 0, Math.min(100, s.pct));
      return (
        '<rect x="' +
        x.toFixed(1) +
        '" y="' +
        (100 - h).toFixed(1) +
        '" width="' +
        barW.toFixed(1) +
        '" height="' +
        h.toFixed(1) +
        '" fill="rgba(255,255,255,0.48)"/>' +
        (s.stops
          ? '<rect x="' +
            (cx - 3.5).toFixed(1) +
            '" y="107" width="7" height="3.5" rx="1.5" fill="rgba(255,255,255,0.85)"/>'
          : "")
      );
    })
    .join("");

  return (
    '<div class="scene-chart-scroll"><div class="scene-chart-inner" style="--scene-count:' +
    n +
    '"><svg tabindex="0" id="sceneChart" class="retention-svg" role="img" aria-label="Scene reach across page sections. Use arrow keys to inspect." viewBox="0 0 600 116" preserveAspectRatio="none"><path d="M0 1H600M0 50H600M0 100H600" stroke="rgba(255,255,255,0.07)" fill="none"/>' +
    bars +
    '<rect id="sceneCursor" class="chart-cursor" x="0" width="' +
    colW.toFixed(1) +
    '" height="116" fill="rgba(255,255,255,0.12)"/></svg><div class="scene-axis' +
    (n > 8 ? " dense-axis" : "") +
    '">' +
    scenes
      .map(
        (s) =>
          '<div class="scene-tick"><span class="scene-name">' +
          esc(s.label) +
          '</span><span class="scene-pct">' +
          pct(s.pct) +
          "</span></div>",
      )
      .join("") +
    "</div></div></div>"
  );
}

function bindSceneChart(bundle) {
  const chart = el("#sceneChart");
  const readout = el("#sceneReadout");
  if (!chart || !bundle?.visits || !bundle.scenes.length) {
    if (readout) readout.textContent = "";
    return;
  }
  const scenes = bundle.scenes;
  const colW = 600 / scenes.length;
  let i = 0;
  function read(x) {
    i = Math.min(scenes.length - 1, Math.max(0, x));
    const s = scenes[i];
    el("#sceneCursor")?.setAttribute("x", (i * colW).toFixed(1));
    readout.textContent =
      s.label +
      " · " +
      pct(s.pct) +
      " reached (" +
      s.reached +
      "/" +
      bundle.visits +
      ") · " +
      s.stops +
      " left here";
  }
  const inspect = (e) => {
    chart.classList.add("inspecting");
    read(
      Math.floor(
        ((e.clientX - chart.getBoundingClientRect().left) / chart.clientWidth) *
          scenes.length,
      ),
    );
  };
  chart.onpointerdown = inspect;
  chart.onpointermove = inspect;
  chart.onpointerleave = () => chart.classList.remove("inspecting");
  chart.onfocus = () => chart.classList.add("inspecting");
  chart.onblur = () => chart.classList.remove("inspecting");
  chart.onkeydown = (e) => {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      chart.classList.add("inspecting");
      read(i + (e.key === "ArrowLeft" ? -1 : 1));
    }
  };
  read(0);
}

function pageFunnelGraph(funnel) {
  if (!funnel || !funnel.length) {
    return '<div class="chart-empty">No reading activity yet.</div>';
  }
  const n = funnel.length;
  const colW = 600 / n;
  const barW = Math.max(1.5, Math.min(28, colW * 0.75));
  const bars = funnel
    .map((p, i) => {
      const cx = i * colW + colW / 2;
      const x = cx - barW / 2;
      const h = Math.max(p.pct > 0 ? 2 : 0, Math.min(100, p.pct));
      return (
        '<rect x="' +
        x.toFixed(1) +
        '" y="' +
        (100 - h).toFixed(1) +
        '" width="' +
        barW.toFixed(1) +
        '" height="' +
        h.toFixed(1) +
        '" fill="rgba(255,255,255,0.48)"/>' +
        (p.stops
          ? '<rect x="' +
            (cx - 2).toFixed(1) +
            '" y="107" width="4" height="3.5" rx="1.5" fill="rgba(255,255,255,0.85)"/>'
          : "")
      );
    })
    .join("");
  const ticks = [1, Math.ceil(n * 0.25), Math.ceil(n * 0.5), Math.ceil(n * 0.75), n]
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .map((v) => "<span>p. " + v + "</span>")
    .join("");
  return (
    '<svg tabindex="0" id="scriptChart" class="retention-svg" role="img" aria-label="Page by page reading coverage. Use arrow keys to inspect." viewBox="0 0 600 116" preserveAspectRatio="none"><path d="M0 1H600M0 50H600M0 100H600" stroke="rgba(255,255,255,0.07)" fill="none"/>' +
    bars +
    '<rect id="scriptCursor" class="chart-cursor" x="0" width="' +
    Math.max(4, colW).toFixed(1) +
    '" height="116" fill="rgba(255,255,255,0.14)"/></svg><div class="chart-axis">' +
    ticks +
    "</div>"
  );
}

function bindPageFunnelChart(funnel) {
  const chart = el("#scriptChart");
  const readout = el("#scriptReadout");
  if (!chart || !funnel?.length) {
    if (readout) readout.textContent = "";
    return;
  }
  const colW = 600 / funnel.length;
  let i = 0;
  function read(x) {
    i = Math.min(funnel.length - 1, Math.max(0, x));
    const p = funnel[i];
    el("#scriptCursor")?.setAttribute("x", (i * colW).toFixed(1));
    readout.textContent =
      "Page " +
      p.page +
      " · " +
      pct(p.pct) +
      " reached · " +
      time(p.avgSec) +
      " avg · " +
      p.stops +
      " stopped";
  }
  const inspect = (e) => {
    chart.classList.add("inspecting");
    read(
      Math.floor(
        ((e.clientX - chart.getBoundingClientRect().left) / chart.clientWidth) *
          funnel.length,
      ),
    );
  };
  chart.onpointerdown = inspect;
  chart.onpointermove = inspect;
  chart.onpointerleave = () => chart.classList.remove("inspecting");
  chart.onfocus = () => chart.classList.add("inspecting");
  chart.onblur = () => chart.classList.remove("inspecting");
  chart.onkeydown = (e) => {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      chart.classList.add("inspecting");
      read(i + (e.key === "ArrowLeft" ? -1 : 1));
    }
  };
  read(0);
}

function breakdownList(items, labelKey, countKey, subFn, emptyText) {
  if (!items.length) {
    return '<p class="list-empty">' + esc(emptyText) + "</p>";
  }
  const max = Math.max(1, ...items.map((x) => x[countKey] || 0));
  return (
    '<ul class="breakdown-list">' +
    items
      .map((item) => {
        const w = Math.max(4, Math.round((100 * item[countKey]) / max));
        const sub = subFn ? subFn(item) : "";
        return (
          '<li class="breakdown-row"><div class="breakdown-head"><span class="breakdown-label">' +
          esc(item[labelKey]) +
          '</span><span class="breakdown-val">' +
          (sub ? '<span class="breakdown-sub">' + esc(sub) + " · </span>" : "") +
          esc(item[countKey]) +
          '</span></div><svg class="breakdown-bar" viewBox="0 0 100 2" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="2" fill="rgba(255,255,255,0.06)"/><rect width="' +
          w +
          '" height="2" fill="rgba(255,255,255,0.34)"/></svg></li>'
        );
      })
      .join("") +
    "</ul>"
  );
}

export async function dashboard(
  api,
  logout,
  local,
  initialView = "activity",
  base = "/admin",
) {
  const root = el("#dash");
  root.hidden = false;

  let activeView = ["activity", "screeners", "scripts", "requests"].includes(
    initialView,
  )
    ? initialView
    : "activity";

  // Screeners state
  let film,
    config,
    invites = [],
    stats,
    screenersLoaded = false,
    order = "lastView",
    direction = -1,
    query = "",
    tab = "viewers",
    rows = [];

  // Activity state
  let activityData = null,
    activityLoaded = false,
    range = "30d",
    scenePage = "/an-unsaying",
    mediaTab = "bts",
    visitPageFilter = "all",
    visitQuery = "",
    visitOrder = "started",
    visitDir = -1,
    visitRows = [];

  // Scripts state
  let scriptCatalog = [],
    activeScript = null,
    scriptData = null,
    scriptsLoaded = false,
    scriptTab = "readers",
    scriptQuery = "",
    scriptRows = [];

  // Requests state
  let requestsList = [],
    requestsLoaded = false,
    reqFilter = "all",
    reqQuery = "",
    reqRows = [];

  root.innerHTML = `<header class="dash-topbar"><nav class="nav dash-nav" aria-label="Admin navigation"><button id="navActivity">Activity</button><button id="navScreeners">Screeners</button><button id="navScripts">Scripts</button><button id="navRequests">Requests</button><button id="exit">Sign out</button></nav></header>
 <p id="problem" class="error" role="alert"></p>

 <div id="activityView" hidden>
  <div class="heading">
   <div class="heading-meta">
    <div class="eyebrow">${local ? "Sample data" : "Alec Wisdom"}</div>
    <h1>Site Activity</h1>
   </div>
   <div class="heading-controls">
    <div class="toolbar-tabs nav" role="group" aria-label="Time range">
     <button data-range="24h">24h</button>
     <button data-range="7d">7d</button>
     <button data-range="30d">30d</button>
     <button data-range="all">All</button>
    </div>
    <button class="glass-pill" id="newCampaign"><span>New link</span></button>
    <button class="glass-pill" id="refreshActivity"><span>Refresh</span></button>
   </div>
  </div>
  <section class="dash-panel metrics-grid" id="activitySummary"></section>
  <section class="dash-panel chart">
   <div class="chart-head">
    <div class="chart-head-left">
     <h2>Scene attention</h2>
     <div class="toolbar-tabs nav compact-tabs" role="group" aria-label="Page scene funnel">
      <button data-scene-page="/an-unsaying">An Unsaying</button>
      <button data-scene-page="/an-unsaying/press">Press Kit</button>
      <button data-scene-page="/features">Features</button>
      <button data-scene-page="/">Home</button>
      <button data-scene-page="/henosis">Henōsis</button>
     </div>
    </div>
    <output id="sceneReadout"></output>
   </div>
   <div id="sceneGraph"></div>
  </section>
  <section class="dash-panel chart">
   <div class="chart-head">
    <div class="chart-head-left">
     <h2>Media retention</h2>
     <div class="toolbar-tabs nav compact-tabs" role="group" aria-label="Media source">
      <button data-media-tab="bts">BTS Video</button>
      <button data-media-tab="henosis">Henōsis Audio</button>
     </div>
    </div>
    <output id="btsReadout"></output>
   </div>
   <div id="btsGraph"></div>
  </section>
  <div class="dash-grid-2">
   <section class="dash-panel breakdown-panel">
    <h2>Sources</h2>
    <div id="sourcesList"></div>
    <h2 class="sub-head">Locations</h2>
    <div id="locationsList"></div>
   </section>
   <section class="dash-panel breakdown-panel">
    <h2>Pages</h2>
    <div id="pagesList"></div>
    <h2 class="sub-head">Interactions</h2>
    <div id="actionsList"></div>
   </section>
  </div>
  <section class="dash-panel records-panel" id="campaignsPanel">
   <div class="chart-head"><h2>Campaign &amp; Festival Links</h2><output class="dim" id="campCount"></output></div>
   <div class="scroll"><table id="campaignsTable"></table></div>
  </section>
  <section class="dash-panel records-panel">
   <div class="toolbar">
    <div class="toolbar-tabs nav" role="group" aria-label="Page filter">
     <button data-visit-page="all">All</button>
     <button data-visit-page="/an-unsaying">An Unsaying</button>
     <button data-visit-page="/an-unsaying/press">Press Kit</button>
     <button data-visit-page="features">Features</button>
     <button data-visit-page="/">Home</button>
     <button data-visit-page="/henosis">Henōsis</button>
    </div>
    <div class="toolbar-actions">
     <input type="search" aria-label="Search visits" placeholder="Search visits" id="activitySearch">
    </div>
   </div>
   <div class="scroll"><table id="activityTable"></table></div>
   <p id="activityFoot" class="table-foot"></p>
  </section>
 </div>

 <div id="screenersView" hidden>
  <div class="heading">
   <div class="heading-meta">${local ? '<div class="eyebrow">Sample data</div>' : ""}<h1 id="filmName"></h1><select id="film" aria-label="Film" hidden></select></div>
   <div class="heading-controls">
    <select id="audienceFilter" aria-label="Audience filter">
     <option value="all">All viewers</option>
     <option value="no-admin">Excl. my views</option>
     <option value="no-cast-crew">Excl. Cast &amp; Crew</option>
     <option value="external">External only</option>
    </select>
    <button class="primary glass-pill" id="new"><span>New invitation</span></button>
    <button class="glass-pill" id="config"><span>Settings</span></button>
    <button class="glass-pill" id="refresh"><span>Refresh</span></button>
   </div>
  </div>
  <section class="dash-panel metrics-grid" id="summary"></section>
  <section class="dash-panel chart"><div class="chart-head"><h2>Audience retention</h2><output id="readout"></output></div><div id="graph"></div></section>
  <section class="dash-panel records-panel"><div class="toolbar"><div class="toolbar-tabs nav" role="group" aria-label="Records view"><button id="viewers">Viewers</button><button id="invites">Invitations</button></div>
  <div class="toolbar-actions"><input type="search" aria-label="Search" placeholder="Search" id="search"><button class="glass-pill" id="export"><span>Export CSV</span></button></div></div>
  <div class="scroll"><table id="records"></table></div><p id="foot" class="table-foot"></p></section>
 </div>

 <div id="scriptsView" hidden>
  <div class="heading">
   <div class="heading-meta">
    <div class="eyebrow">${local ? "Sample data" : "Private Scripts"}</div>
    <h1 id="scriptTitle">Scripts</h1>
    <select id="scriptSelect" aria-label="Script"></select>
   </div>
   <div class="heading-controls">
    <button class="primary glass-pill" id="newScriptInvite"><span>New invitation</span></button>
    <button class="glass-pill" id="scriptPasswordBtn"><span>Password</span></button>
    <button class="glass-pill" id="uploadScriptPdf"><span>Upload PDF</span></button>
    <button class="glass-pill" id="newScriptProject"><span>Add script</span></button>
    <button class="glass-pill" id="refreshScripts"><span>Refresh</span></button>
   </div>
   <p id="scriptFileMeta" class="dim"></p>
  </div>
  <section class="dash-panel metrics-grid" id="scriptSummary"></section>
  <section class="dash-panel chart"><div class="chart-head"><h2>Page attention</h2><output id="scriptReadout"></output></div><div id="scriptGraph"></div></section>
  <section class="dash-panel records-panel">
   <div class="toolbar">
    <div class="toolbar-tabs nav" role="group" aria-label="Script records view">
     <button id="scriptReadersTab">Readers</button>
     <button id="scriptInvitesTab">Invitations</button>
    </div>
    <div class="toolbar-actions">
     <input type="search" aria-label="Search readers" placeholder="Search" id="scriptSearch">
    </div>
   </div>
   <div class="scroll"><table id="scriptTable"></table></div>
   <p id="scriptFoot" class="table-foot"></p>
  </section>
 </div>

 <div id="requestsView" hidden>
  <div class="heading">
   <div class="heading-meta">
    <div class="eyebrow">${local ? "Sample data" : "First-Party Inbox"}</div>
    <h1>Requests</h1>
   </div>
   <div class="heading-controls">
    <button class="glass-pill" id="refreshRequests"><span>Refresh</span></button>
   </div>
  </div>
  <section class="dash-panel records-panel">
   <div class="toolbar">
    <div class="toolbar-tabs nav" role="group" aria-label="Request status filter">
     <button data-req-filter="all">All</button>
     <button data-req-filter="new">New</button>
     <button data-req-filter="invited">Invited</button>
     <button data-req-filter="archived">Archived</button>
    </div>
    <div class="toolbar-actions">
     <input type="search" aria-label="Search requests" placeholder="Search requests" id="reqSearch">
    </div>
   </div>
   <div class="scroll"><table id="requestsTable"></table></div>
   <p id="requestsFoot" class="table-foot"></p>
  </section>
 </div>

 <dialog tabindex="-1"><div class="dialog-head"><h2 id="modalTitle"></h2><button id="dismiss" aria-label="Close">×</button></div><div id="detail"></div><p role="alert" id="msg"></p></dialog>`;

  const dialog = el("dialog"),
    detail = el("#detail");
  const call = (action, args = {}) => api(action, { film: film.slug, ...args });

  function guarded(fn) {
    return async (e) => {
      e?.preventDefault();
      const trigger = e?.currentTarget;
      if (trigger?.tagName === "BUTTON") trigger.disabled = true;
      try {
        await fn(e);
      } catch (err) {
        if (err.status === 401) return location.reload();
        el(dialog.open ? "#msg" : "#problem").textContent = err.message;
      } finally {
        if (trigger?.tagName === "BUTTON") trigger.disabled = false;
      }
    };
  }

  function modal(title, html) {
    el("#modalTitle").textContent = title;
    detail.innerHTML = html;
    el("#msg").textContent = "";
    if (!dialog.open) dialog.showModal();
    dialog.focus({ preventScroll: true });
    dialog.scrollTop = 0;
    const inherit = detail.querySelector("[name=inherit]");
    if (inherit) {
      inherit.onchange = () =>
        detail
          .querySelectorAll("[name=alerts]")
          .forEach((b) => (b.disabled = inherit.checked));
      inherit.onchange();
    }
    const f = detail.querySelector("form");
    if (f) f.onsubmit = (e) => e.preventDefault();
  }

  function showURL(url, heading = "Private link") {
    modal(
      heading,
      '<p class="detail-sub">Share privately. No email was sent.</p><input readonly id="share" aria-label="Private link"><div class="modal-actions"><button class="primary glass-pill" id="copy"><span>Copy link</span></button></div>',
    );
    el("#share").value = url;
    el("#copy").onclick = guarded(async () => {
      el("#share").select();
      await navigator.clipboard.writeText(url);
      el("#copy").innerHTML = "<span>Copied</span>";
    });
  }

  function save(form, fn) {
    form.onsubmit = guarded(async () => {
      const btn = form.querySelector("button[type=submit],button.primary");
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        await fn(new FormData(form));
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ==================== ACTIVITY VIEW ==================== */

  function renderSceneAttention() {
    root.querySelectorAll("[data-scene-page]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.scenePage === scenePage));
    });
    const bundle = activityData?.sceneAttention?.[scenePage];
    el("#sceneGraph").innerHTML = sceneGraph(bundle);
    bindSceneChart(bundle);
  }

  function renderMediaRetention() {
    root.querySelectorAll("[data-media-tab]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.mediaTab === mediaTab));
    });
    const m =
      mediaTab === "henosis"
        ? activityData?.henosisRetention || { starts: 0, duration: 0, bins: [] }
        : activityData?.btsRetention || { starts: 0, duration: 0, bins: [] };
    el("#btsGraph").innerHTML = retentionGraph(
      "btsRetention",
      "btsCursor",
      m.bins,
      m.duration,
      m.starts > 0,
      mediaTab === "henosis"
        ? "No Henōsis narration listens yet."
        : "No behind the scenes playback yet.",
    );
    bindRetentionChart("btsRetention", "btsCursor", "btsReadout", m.bins);
  }

  function renderCampaigns() {
    const list = activityData?.campaigns || [];
    el("#campCount").textContent = list.length
      ? list.length + " tracked"
      : "Add ?ref=slug to any URL";
    el("#campaignsTable").innerHTML =
      "<thead><tr><th>Campaign</th><th>Target</th><th>Visits</th><th>Avg. time</th><th>EPK</th><th>Screener</th><th>Alerts</th></tr></thead><tbody>" +
      (list.length
        ? list
            .map(
              (c, i) =>
                '<tr tabindex="0" data-camp="' +
                i +
                '"><td data-label="Campaign">' +
                esc(c.label) +
                '</td><td data-label="Target">' +
                esc(pageLabel(c.target_path)) +
                '</td><td data-label="Visits">' +
                c.visits +
                '</td><td data-label="Avg. time">' +
                time(c.avgSec) +
                '</td><td data-label="EPK">' +
                c.epk +
                '</td><td data-label="Screener">' +
                c.screener +
                '</td><td data-label="Alerts" data-status="' +
                (c.notify ? "Active" : "Opened") +
                '">' +
                (c.notify ? "Alerts on" : "Silent") +
                "</td></tr>",
            )
            .join("")
        : '<tr class="empty-row"><td colspan="7">No campaign links yet. Click New link to create a tracked festival or outreach URL.</td></tr>') +
      "</tbody>";
  }

  function openCampaignModal(existing = null) {
    const slugVal = existing?.slug || "";
    const urlPreview = slugVal
      ? location.origin + (existing.target_path || "/an-unsaying") + "?ref=" + slugVal
      : "";
    modal(
      existing ? existing.label : "New campaign link",
      `${urlPreview ? '<input readonly id="campUrl" value="' + esc(urlPreview) + '" aria-label="Campaign URL"><div class="modal-actions"><button type="button" class="secondary-pill" id="copyCampUrl">Copy campaign URL</button></div>' : ""}
      <form id="campForm">
       <div class="pair">
        <label>Label<input name="label" required maxlength="80" placeholder="SXSW Programmers" value="${esc(existing?.label || "")}"></label>
        <label>Tag (?ref=)<input name="slug" required maxlength="48" placeholder="sxsw" value="${esc(slugVal)}" ${existing?.registered ? "readonly" : ""}></label>
       </div>
       <label>Destination<select name="target_path"><option value="/an-unsaying">An Unsaying (/an-unsaying)</option><option value="/an-unsaying/press">Press Kit (/an-unsaying/press)</option><option value="/jewel-of-the-silent-plain">Jewel of the Silent Plain (/jewel-of-the-silent-plain)</option><option value="/groundwater">Groundwater (/groundwater)</option><option value="/knox-city">Knox City (/knox-city)</option><option value="/whispers-of-heavenly-death">Whispers of Heavenly Death (/whispers-of-heavenly-death)</option><option value="/used-auto">Used Auto (/used-auto)</option><option value="/">Home (/)</option><option value="/henosis">Henōsis (/henosis)</option></select></label>
       <label class="check-row"><input type="checkbox" name="notify" ${!existing || existing.notify ? "checked" : ""}>Email alert when visited (max once per 30 min)</label>
       <label>Notes<textarea name="notes" placeholder="Optional context" maxlength="500">${esc(existing?.notes || "")}</textarea></label>
       <div class="${existing?.registered ? "modal-actions-spread" : "modal-actions"}">
        <button class="primary glass-pill"><span>Save link</span></button>
        ${existing?.registered ? '<button type="button" class="danger" id="delCamp">Delete</button>' : ""}
       </div>
      </form>`,
    );
    const f = el("#campForm");
    if (existing?.target_path) f.elements.target_path.value = existing.target_path;
    if (el("#copyCampUrl")) {
      el("#copyCampUrl").onclick = guarded(async () => {
        el("#campUrl").select();
        await navigator.clipboard.writeText(urlPreview);
        el("#copyCampUrl").textContent = "Copied";
      });
    }
    if (el("#delCamp")) {
      el("#delCamp").onclick = guarded(async () => {
        if (confirm("Remove this campaign link from tracking?")) {
          await api("campaign-delete", { slug: existing.slug });
          dialog.close();
          await refreshActivity();
        }
      });
    }
    save(f, async (d) => {
      const res = await api("campaign-save", {
        label: d.get("label"),
        slug: d.get("slug"),
        target_path: d.get("target_path"),
        notify: d.has("notify"),
        notes: d.get("notes"),
      });
      showURL(res.url, "Campaign link");
      await refreshActivity();
    });
  }

  function renderVisitTable() {
    root.querySelectorAll("[data-visit-page]").forEach((btn) => {
      btn.setAttribute(
        "aria-pressed",
        String(btn.dataset.visitPage === visitPageFilter),
      );
    });
    const sourceList = activityData?.recent || [];
    const filtered = sourceList.filter((r) => {
      if (visitPageFilter === "features") {
        if (!FEATURE_PATHS.has(r.path)) return false;
      } else if (visitPageFilter !== "all" && r.path !== visitPageFilter) {
        return false;
      }
      if (!visitQuery) return true;
      const hay = [
        pageLabel(r.path),
        r.source,
        r.location,
        r.device,
        r.browser,
        sceneLabel(r.last_scene, r.path),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(visitQuery);
    });
    visitRows = filtered.slice().sort((a, b) => {
      const av = a[visitOrder],
        bv = b[visitOrder];
      return (
        visitDir *
        (typeof av === "number"
          ? av - bv
          : String(av ?? "").localeCompare(String(bv ?? "")))
      );
    });
    const keys = Object.keys(visitColumns);
    el("#activityTable").innerHTML =
      "<thead><tr>" +
      keys
        .map(
          (k) =>
            '<th><button' +
            (visitOrder === k ? ' class="sort-active"' : "") +
            ' data-vsort="' +
            k +
            '">' +
            visitColumns[k] +
            (visitOrder === k ? (visitDir === 1 ? " ↑" : " ↓") : "") +
            "</button></th>",
        )
        .join("") +
      "</tr></thead><tbody>" +
      (visitRows.length
        ? visitRows
            .map((r, i) => {
              const cells = {
                started: whenShort(r.started),
                path: pageLabel(r.path),
                source: r.source,
                location: r.location,
                device: r.device + " · " + r.browser,
                active_sec: time(r.active_sec),
                last_scene: sceneLabel(r.last_scene, r.path),
                actions: r.actions ? String(r.actions) : "—",
              };
              return (
                '<tr tabindex="0" data-vrow="' +
                i +
                '">' +
                keys
                  .map(
                    (k) =>
                      '<td data-label="' +
                      visitColumns[k] +
                      '">' +
                      esc(cells[k]) +
                      "</td>",
                  )
                  .join("") +
                "</tr>"
              );
            })
            .join("")
        : '<tr class="empty-row"><td colspan="' +
          keys.length +
          '">' +
          (visitQuery || visitPageFilter !== "all"
            ? "No matching visits."
            : "No site visits recorded yet.") +
          "</td></tr>") +
      "</tbody>";
    el("#activityFoot").textContent =
      visitRows.length +
      " visits · Chicago time · First-party telemetry · Admin visits excluded";
  }

  async function openVisit(v) {
    const res = await api("visit", { visit: v.id });
    const info = res.visit;
    const eventsHtml = (res.events || [])
      .map((e) => {
        let desc = e.kind;
        if (e.kind === "view") desc = "Landed on " + pageLabel(e.path);
        else if (e.kind === "scene")
          desc = "Reached " + sceneLabel(e.target, e.path);
        else if (e.kind === "action") {
          const map = {
            download: "Downloaded " + (e.detail || "asset"),
            press_copy: "Copied " + (e.detail || "press text"),
            screener: "Clicked Private Screener" + (e.detail ? " · " + e.detail : ""),
            pitch_deck: "Opened Pitch Deck" + (e.detail ? " · " + e.detail : ""),
            screenplay: "Opened Screenplay" + (e.detail ? " · " + e.detail : ""),
            script_modal: "Opened Read Script" + (e.detail ? " · " + e.detail : ""),
            script_request: "Requested Script" + (e.detail ? " · " + e.detail : ""),
            modal: "Opened Project" + (e.detail ? " · " + e.detail : ""),
            henosis_listen: "Started Henōsis Audio",
            henosis_open: "Opened Henōsis",
            archive_video: "Played Archive Reel" + (e.detail ? " · " + e.detail : ""),
            outbound: "Visited " + (e.detail || "external link"),
          };
          desc =
            map[e.target] ||
            (e.target || "Action").replaceAll("_", " ") +
              (e.detail ? " · " + e.detail : "");
        } else if (e.kind === "video")
          desc =
            (e.target === "henosis-audio"
              ? "Henōsis Audio"
              : e.target === "an-unsaying-bts"
                ? "Behind the Scenes"
                : e.target) +
            " · " +
            e.detail +
            (Number.isFinite(e.value) ? " at " + time(e.value) : "");
        return (
          '<p class="timeline-row"><span class="dim">' +
          esc(whenShort(e.at)) +
          "</span> · " +
          esc(desc) +
          "</p>"
        );
      })
      .join("");
    const videoHtml = (res.videos || [])
      .map((p) => {
        let ranges = [];
        try {
          ranges = JSON.parse(p.intervals || "[]");
        } catch {}
        const d = p.duration || Math.max(1, p.furthest);
        const title =
          p.video_key === "an-unsaying-bts"
            ? "Behind the Scenes"
            : p.video_key === "henosis-audio"
              ? "Henōsis Audio"
              : p.video_key;
        return `<article><strong>${esc(title)}</strong><p class="dim">${time(
          p.active,
        )} active · ${pct((p.covered / d) * 100)} covered</p>${intervalBar(
          ranges,
          d,
          p.furthest,
        )}</article>`;
      })
      .join("");

    modal(
      pageLabel(info.path),
      `<p class="detail-sub">${esc(info.campaign || info.source)} &middot; ${esc(info.location)}</p>
 <div class="meta-grid">
  <div class="meta-cell"><span>Started</span><strong>${when(info.started)}</strong></div>
  <div class="meta-cell"><span>Duration</span><strong>${time(info.active_sec)}</strong></div>
  <div class="meta-cell"><span>Device</span><strong>${esc(info.device)} · ${esc(info.browser)}</strong></div>
  <div class="meta-cell"><span>Furthest scene</span><strong>${esc(sceneLabel(info.last_scene, info.path))}</strong></div>
 </div>
 ${videoHtml ? "<h3>Media playback</h3>" + videoHtml : ""}
 <h3>Session timeline</h3>
 <div class="timeline-list">${eventsHtml || '<p class="dim">No events recorded.</p>'}</div>`,
    );
  }

  function updateRequestBadge(n) {
    el("#navRequests").innerHTML =
      n > 0 ? 'Requests <span class="nav-badge">' + n + "</span>" : "Requests";
  }

  async function refreshActivity() {
    el("#problem").textContent = "";
    root.querySelectorAll("[data-range]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.range === range));
    });
    activityData = await api("activity", { range });
    activityLoaded = true;
    const s = activityData.summary;
    updateRequestBadge(s.pendingRequests || 0);
    const metrics = [
      ["Visits", s.visits],
      ["Visitors", s.visitors],
      ["Avg. time", time(s.avgSec)],
      ["An Unsaying", s.anUnsayingViews],
      ["BTS plays", s.btsStarts],
      ["EPK downloads", s.epkDownloads],
      ["Screener clicks", s.screenerClicks],
      ["Henōsis", s.henosisOpens],
    ];
    el("#activitySummary").innerHTML = metrics
      .map(
        ([k, n]) =>
          "<div><span>" + k + "</span><strong>" + n + "</strong></div>",
      )
      .join("");

    renderSceneAttention();
    renderMediaRetention();
    renderCampaigns();

    el("#sourcesList").innerHTML = breakdownList(
      activityData.topReferrers || [],
      "source",
      "count",
      null,
      "No sources recorded yet.",
    );
    el("#locationsList").innerHTML = breakdownList(
      activityData.topLocations || [],
      "label",
      "count",
      null,
      "No locations recorded yet.",
    );
    el("#pagesList").innerHTML = breakdownList(
      (activityData.topPages || []).map((p) => ({
        ...p,
        label: pageLabel(p.path),
      })),
      "label",
      "visits",
      (p) => time(p.avgSec) + " avg",
      "No page views yet.",
    );
    el("#actionsList").innerHTML = breakdownList(
      activityData.topActions || [],
      "label",
      "count",
      null,
      "No interactions recorded yet.",
    );

    renderVisitTable();
  }

  /* ==================== SCREENERS VIEW ==================== */

  async function pages(type) {
    let list = [],
      part;
    do {
      part = await call("list", { type, after: list.at(-1)?.id });
      list.push(...part);
    } while (part.length === 250);
    return list;
  }

  async function refreshScreeners() {
    el("#problem").textContent = "";
    config = await api("films");
    film = config.films.find((f) => f.slug === film?.slug) || config.films[0];
    const select = el("#film");
    select.hidden = config.films.length === 1;
    select.innerHTML = config.films
      .map(
        (x) =>
          '<option value="' + esc(x.slug) + '">' + esc(x.title) + "</option>",
      )
      .join("");
    select.value = film.slug;
    select.onchange = guarded(async () => {
      film = config.films.find((f) => f.slug === select.value);
      await refreshScreeners();
    });
    const filmHeading = el("#filmName");
    if (film.slug === "an-unsaying") {
      filmHeading.innerHTML =
        '<img class="dash-film-logo" src="' +
        esc(base) +
        '/title.png" alt="' +
        esc(film.title) +
        '">';
    } else {
      filmHeading.textContent = film.title;
    }
    const [a, v, p] = await Promise.all(
      ["invites", "viewers", "plays"].map(pages),
    );
    screenersLoaded = true;
    invites = a.sort((a, b) => b.created - a.created);
    rawViewers = v;
    rawPlays = p;
    renderScreenerStats();
  }

  let rawViewers = [],
    rawPlays = [];

  function renderScreenerStats() {
    const mode = el("#audienceFilter")?.value || "all";
    const byInvite = new Map(invites.map((i) => [i.id, i]));
    const keepInvite = (inv) => {
      if (mode === "all") return true;
      const email = (inv?.email || "").toLowerCase();
      const cat = inv?.category || "Other";
      if (email === "alecwisdom@gmail.com") return false;
      if (mode === "no-admin") return true;
      if (mode === "no-cast-crew") return cat !== "Cast" && cat !== "Crew";
      if (mode === "external")
        return cat !== "Cast" && cat !== "Crew" && cat !== "Producer";
      return true;
    };
    const filteredInvites = invites.filter(keepInvite);
    const filteredViewers = rawViewers.filter((vw) => {
      const inv = byInvite.get(vw.invite);
      if (mode !== "all" && (vw.email || "").toLowerCase() === "alecwisdom@gmail.com")
        return false;
      return keepInvite(inv || { email: vw.email, category: "Other" });
    });
    const allowedViewerIds = new Set(filteredViewers.map((vw) => vw.id));
    const filteredPlays = rawPlays.filter((pl) => allowedViewerIds.has(pl.viewer));
    stats = summarize(filteredViewers, filteredPlays, filteredInvites, film.seconds);
    const metrics = [
      ["Invitations", filteredInvites.length],
      ["Verified", filteredViewers.length],
      ["Started", stats.started],
      ["Completed", stats.complete],
      ["Completion", pct(stats.rate)],
      ["Avg. coverage", pct(stats.average)],
      ["Avg. time", time(stats.time)],
      ["Repeats", stats.repeats],
    ];
    el("#summary").innerHTML = metrics
      .map(
        ([k, n]) =>
          "<div><span>" + k + "</span><strong>" + n + "</strong></div>",
      )
      .join("");
    const data = retention(stats.rows, film.seconds);
    el("#graph").innerHTML = retentionGraph(
      "retention",
      "cursor",
      data,
      film.seconds,
      stats.started > 0,
      "No playback activity yet.",
    );
    bindRetentionChart("retention", "cursor", "readout", data);
    table();
  }

  function table() {
    const viewing = tab === "viewers";
    for (const t of ["invites", "viewers"])
      el("#" + t).setAttribute("aria-pressed", String(t === tab));
    el("#export").hidden = !viewing;
    const cols = viewing
      ? columns
      : {
          label: "Recipient",
          email: "Email",
          category: "Category",
          created: "Issued",
          expires: "Expires",
          max_views: "View limit",
          status: "Access",
        };
    const list = viewing
      ? stats.rows
      : invites.map((a) => ({
          ...a,
          email: a.email || "Group link",
          status: a.revoked
            ? "Revoked"
            : a.expires <= Date.now()
              ? "Expired"
              : !a.email && film.mode !== "link"
                ? "Disabled"
                : "Active",
        }));
    rows = list.filter((r) =>
      Object.keys(cols).some((k) => String(r[k]).toLowerCase().includes(query)),
    );
    rows.sort(
      (a, b) =>
        direction *
        (typeof a[order] === "number"
          ? a[order] - b[order]
          : String(a[order]).localeCompare(String(b[order]))),
    );
    const keys = Object.keys(cols);
    el("#records").innerHTML =
      "<thead><tr>" +
      keys
        .map(
          (k) =>
            '<th><button' +
            (order === k ? ' class="sort-active"' : "") +
            ' data-sort="' +
            k +
            '">' +
            cols[k] +
            (order === k ? (direction === 1 ? " ↑" : " ↓") : "") +
            "</button></th>",
        )
        .join("") +
      "</tr></thead><tbody>" +
      (rows.length
        ? rows
            .map(
              (r, i) =>
                '<tr tabindex="0" data-row="' +
                i +
                '">' +
                keys
                  .map((k) => {
                    const val = viewing
                      ? renderValue(r, k)
                      : ["created", "expires"].includes(k)
                        ? when(r[k])
                        : (r[k] ?? "Unlimited");
                    return (
                      '<td data-label="' +
                      cols[k] +
                      '"' +
                      (k === "status"
                        ? ' data-status="' + esc(val) + '"'
                        : "") +
                      ">" +
                      esc(val) +
                      "</td>"
                    );
                  })
                  .join("") +
                "</tr>",
            )
            .join("")
        : '<tr class="empty-row"><td colspan="' +
          keys.length +
          '">' +
          (query
            ? "No matching records."
            : viewing
              ? "No viewers yet."
              : "No invitations yet.") +
          "</td></tr>") +
      "</tbody>";
    el("#foot").textContent =
      rows.length +
      " " +
      (viewing ? "viewers" : "invitations") +
      " · Chicago time · " +
      (film.mode === "invite" ? "Invitation only" : "Verified link access");
  }

  function invite() {
    modal(
      "New invitation",
      `<form id="create">
 <label>Access<select name="type"><option value="individual">Individual</option><option value="group" ${film.mode === "invite" ? "disabled" : ""}>Group link</option></select></label>
 ${film.mode === "invite" ? '<p class="dim">Enable group links in Settings.</p>' : ""}
 <div id="person"><div class="pair"><label>First name<input name="first" placeholder="First name" required maxlength="70"></label><label>Last name<input name="last" placeholder="Last name" required maxlength="70"></label></div>
 <label>Email<input name="email" placeholder="name@email.com" required type="email"></label></div>
 <label id="group" hidden>Group name<input name="label" placeholder="Festival or agency" disabled required></label>
 <div class="pair"><label>Category<select name="category">${opts(["Producer", "Investor", "Distributor", "Programmer", "Cast", "Crew", "Press", "Other"])}</select></label>
 <label>Plays per viewer<input name="max" type="number" min="1" max="10000" placeholder="Unlimited"></label></div>
 <label>Expires · Chicago time<input name="expires" type="datetime-local" required value="${chicagoInput(Date.now() + 14 * 86400000)}"></label>
 <label>Private notes<textarea name="notes" placeholder="Optional context" maxlength="2000"></textarea></label>${switches(null)}<div class="modal-actions"><button class="primary glass-pill"><span>Create link</span></button></div></form>`,
    );
    const form = el("#create");
    form.elements.type.onchange = () => {
      const group = form.elements.type.value === "group";
      el("#person").hidden = group;
      el("#group").hidden = !group;
      el("#group input").disabled = !group;
      el("#person")
        .querySelectorAll("input")
        .forEach((i) => (i.disabled = group));
    };
    save(form, async (d) => {
      const b = Object.fromEntries(d);
      const { url } = await call("create", {
        ...b,
        expires: fromChicago(b.expires),
        max: b.max ? Number(b.max) : null,
        alerts: alerts(d),
      });
      showURL(url, "Screening link");
      await refreshScreeners();
    });
  }

  async function done(action, data) {
    await call(action, data);
    dialog.close();
    await refreshScreeners();
  }

  function invitation(a) {
    modal(
      a.label,
      `<p class="detail-sub">${esc(a.email || "Group link")} &middot; ${esc(a.category)}</p>
 <div class="meta-grid"><div class="meta-cell"><span>Issued</span><strong>${when(a.created)}</strong></div><div class="meta-cell"><span>Expires</span><strong>${when(a.expires)}</strong></div><div class="meta-cell"><span>Plays per viewer</span><strong>${a.max_views ?? "Unlimited"}</strong></div><div class="meta-cell"><span>Status</span><strong>${a.revoked ? "Revoked" : a.expires <= Date.now() ? "Expired" : "Active"}</strong></div></div>
 <form><label>Private notes<textarea name="notes" placeholder="Optional context" maxlength="2000">${esc(a.notes)}</textarea></label>${switches(a.alerts)}
 <div class="modal-actions-spread"><button class="primary glass-pill"><span>Save</span></button><button type="button" class="secondary-pill" id="link">Get link</button><button type="button" class="danger" id="revoke">${a.revoked ? "Revoked" : "Revoke link"}</button></div></form>`,
    );
    save(el("#detail form"), (d) =>
      done("edit", { invite: a.id, notes: d.get("notes"), alerts: alerts(d) }),
    );
    el("#link").onclick = guarded(async () =>
      showURL((await call("copy", { invite: a.id })).url, "Screening link"),
    );
    el("#revoke").disabled = !!a.revoked;
    el("#revoke").onclick = guarded(async () => {
      if (confirm("Revoke access for everyone using this invitation?"))
        await done("revoke", { invite: a.id });
    });
  }

  async function viewer(v) {
    const events = await call("history", { viewer: v.id });
    const a = v.inviteData;
    const history = v.history
      .map((p) => {
        const inv = invites.find((x) => x.id === p.invite);
        return `<article><strong>${when(p.started || p.created)}</strong><p class="dim">${esc(inv?.label)} · ${esc(p.device)} · ${esc(p.browser)}</p>
 <p>${p.started ? time((p.updated - p.started) / 1000) + " elapsed · " + time(p.active) + " active" : "No playback"} · ${pct((p.covered / film.seconds) * 100)} covered</p>
 ${intervalBar(JSON.parse(p.intervals), film.seconds, p.furthest)}
 <details><summary>Playback events</summary>${events
   .filter((e) => e.play === p.id)
   .map(
     (e) =>
       "<p>" +
       when(e.at) +
       " · " +
       esc(e.kind) +
       " " +
       (e.kind === "seek" ? time(e.from_pos) + " → " : "") +
       time(e.position) +
       (e.detail ? " · Media error " + esc(e.detail) : "") +
       "</p>",
   )
   .join("")}</details></article>`;
      })
      .join("");
    modal(
      v.name,
      `<p class="detail-sub">${esc(v.email)} &middot; ${esc(v.category)}</p>
 <div class="meta-grid"><div class="meta-cell"><span>First access</span><strong>${when(v.verified)}</strong></div><div class="meta-cell"><span>Last access</span><strong>${when(v.accessed)}</strong></div><div class="meta-cell"><span>Furthest position</span><strong>${time(v.furthest)}</strong></div><div class="meta-cell"><span>Expires</span><strong>${when(a.expires)}</strong></div></div>
 <p><button class="text-action" id="inv">Invitation · ${esc(a.label)}</button></p>${a.notes ? '<p class="dim">' + esc(a.notes) + "</p>" : ""}
 <form><label>Private viewer notes<textarea name="notes" placeholder="Optional notes" maxlength="2000">${esc(v.notes)}</textarea></label><div class="modal-actions-spread"><button class="primary glass-pill"><span>Save notes</span></button><button type="button" class="danger" id="block">${v.blocked ? "Restore access" : "Revoke access"}</button></div></form>
 <h3>Screening history</h3>${history || '<p class="dim">No playback yet.</p>'}
 <div class="danger-zone"><button class="danger" id="remove">Delete viewer and history</button></div>`,
    );
    el("#inv").onclick = () => invitation(a);
    save(el("#detail form"), (d) =>
      done("notes", { viewer: v.id, notes: d.get("notes") }),
    );
    el("#block").onclick = guarded(async () => {
      if (
        confirm(
          v.blocked
            ? "Allow verification again?"
            : "Revoke this viewer across all invitations for this film?",
        )
      )
        await done(v.blocked ? "unblock" : "block", { viewer: v.id });
    });
    el("#remove").onclick = guarded(async () => {
      if (
        confirm(
          "Permanently remove this viewer, history and individual invitations for this film? Group links will still work.",
        )
      )
        await done("delete", { viewer: v.id });
    });
  }

  /* ==================== SCRIPTS VIEW ==================== */

  function renderScriptTable() {
    const viewing = scriptTab === "readers";
    el("#scriptReadersTab").setAttribute("aria-pressed", String(viewing));
    el("#scriptInvitesTab").setAttribute("aria-pressed", String(!viewing));

    const cols = viewing
      ? scriptReaderCols
      : {
          label: "Recipient",
          email: "Email",
          category: "Category",
          created: "Issued",
          expires: "Expires",
          watermark: "Watermark",
          status: "Access",
        };
    const rawList = viewing
      ? scriptData?.readers || []
      : (scriptData?.invites || []).map((a) => ({
          ...a,
          email: a.email || "Group link",
          watermark: a.watermark ? "Enabled" : "Off",
          status: a.revoked
            ? "Revoked"
            : a.expires <= Date.now()
              ? "Expired"
              : "Active",
        }));
    scriptRows = rawList.filter((r) =>
      Object.keys(cols).some((k) =>
        String(r[k] ?? "")
          .toLowerCase()
          .includes(scriptQuery),
      ),
    );
    const keys = Object.keys(cols);
    el("#scriptTable").innerHTML =
      "<thead><tr>" +
      keys.map((k) => "<th>" + cols[k] + "</th>").join("") +
      "</tr></thead><tbody>" +
      (scriptRows.length
        ? scriptRows
            .map(
              (r, i) =>
                '<tr tabindex="0" data-srow="' +
                i +
                '">' +
                keys
                  .map((k) => {
                    const val = viewing
                      ? k === "lastRead"
                        ? whenShort(r[k])
                        : k === "active"
                          ? time(r[k])
                          : k === "pct"
                            ? pct(r[k])
                            : k === "furthest"
                              ? r.sessions
                                ? "p. " + r.furthest
                                : "—"
                              : r[k]
                      : ["created", "expires"].includes(k)
                        ? when(r[k])
                        : r[k];
                    return (
                      '<td data-label="' +
                      cols[k] +
                      '"' +
                      (k === "status"
                        ? ' data-status="' + esc(val) + '"'
                        : "") +
                      ">" +
                      esc(val) +
                      "</td>"
                    );
                  })
                  .join("") +
                "</tr>",
            )
            .join("")
        : '<tr class="empty-row"><td colspan="' +
          keys.length +
          '">' +
          (scriptQuery
            ? "No matching records."
            : viewing
              ? "No readers yet."
              : "No script invitations yet.") +
          "</td></tr>") +
      "</tbody>";
    el("#scriptFoot").textContent =
      scriptRows.length +
      " " +
      (viewing ? "readers" : "invitations") +
      " · Watermarked canvas reader · /scripts/" +
      (activeScript?.slug || "");
  }

  async function refreshScripts() {
    el("#problem").textContent = "";
    const cat = await api("script-list");
    scriptCatalog = cat.scripts || [];
    activeScript =
      scriptCatalog.find((x) => x.slug === activeScript?.slug) ||
      scriptCatalog[0];
    const sel = el("#scriptSelect");
    sel.innerHTML = scriptCatalog
      .map(
        (x) =>
          '<option value="' +
          esc(x.slug) +
          '">' +
          esc(x.title) +
          "</option>",
      )
      .join("");
    if (activeScript) sel.value = activeScript.slug;
    sel.onchange = guarded(async () => {
      activeScript = scriptCatalog.find((x) => x.slug === sel.value);
      await refreshScripts();
    });
    if (!activeScript) return;
    el("#scriptTitle").textContent = activeScript.title;
    scriptData = await api("script-analytics", { script: activeScript.slug });
    scriptsLoaded = true;
    const sc = scriptData.script;
    const pwStatus = sc.hasPassword ? "Password protected" : "Invite only";
    el("#scriptFileMeta").textContent = sc.r2_key
      ? `${sc.subtitle} · ${pwStatus} · ${sc.pages || "—"} pages · ${(sc.size / 1048576).toFixed(2)} MB · Uploaded ${whenShort(sc.uploaded)}`
      : `${sc.subtitle} · ${pwStatus} · No PDF uploaded yet`;
    const s = scriptData.summary;
    const metrics = [
      ["Invitations", s.invites],
      ["Verified", s.verified],
      ["Started", s.started],
      ["Finished", s.finished],
      ["Completion", pct(s.rate)],
      ["Avg. coverage", pct(s.avgCoverage)],
      ["Avg. time", time(s.avgTime)],
      ["Repeats", s.repeats],
    ];
    el("#scriptSummary").innerHTML = metrics
      .map(
        ([k, n]) =>
          "<div><span>" + k + "</span><strong>" + n + "</strong></div>",
      )
      .join("");
    el("#scriptGraph").innerHTML = pageFunnelGraph(scriptData.pageFunnel);
    bindPageFunnelChart(scriptData.pageFunnel);
    renderScriptTable();
  }

  function openScriptPasswordModal() {
    if (!activeScript || !scriptData?.script) return;
    const sc = scriptData.script;
    modal(
      "Password · " + sc.title,
      `<p class="detail-sub">${esc(sc.subtitle)} · ${sc.hasPassword ? "Currently password protected" : "No password set"}</p>
      <form id="scriptPwForm">
       <label>Access password (4–128 characters)<input name="password" type="password" minlength="4" maxlength="128" placeholder="${sc.hasPassword ? "Enter new password" : "Set password"}" autocomplete="new-password" required></label>
       <p class="dim">Readers enter their name, email, and this password to view the watermarked PDF at /scripts/${esc(sc.slug)}.</p>
       <div class="modal-actions">
        <button class="primary glass-pill"><span>Save password</span></button>
        ${sc.hasPassword ? '<button type="button" class="danger glass-pill" id="clearScriptPw"><span>Remove password</span></button>' : ""}
       </div>
      </form>`,
    );
    save(el("#scriptPwForm"), async (d) => {
      await api("script-password", {
        script: sc.slug,
        password: d.get("password"),
      });
      dialog.close();
      await refreshScripts();
    });
    const clearBtn = el("#clearScriptPw");
    if (clearBtn) {
      clearBtn.onclick = guarded(async () => {
        await api("script-password", { script: sc.slug, password: "" });
        dialog.close();
        await refreshScripts();
      });
    }
  }

  function openScriptUploadModal() {
    if (!activeScript) return;
    modal(
      "Upload PDF · " + activeScript.title,
      `<p class="detail-sub">Stored privately in R2 and served with dynamic recipient watermarks.</p>
      <form id="pdfUploadForm">
       <label>Script PDF (max 25 MB)<input type="file" name="file" accept="application/pdf" required></label>
       <p id="uploadState" class="dim"></p>
       <div class="modal-actions"><button class="primary glass-pill"><span>Upload script</span></button></div>
      </form>`,
    );
    const f = el("#pdfUploadForm");
    save(f, async () => {
      const file = f.elements.file.files?.[0];
      if (!file) throw new Error("Choose a PDF file.");
      el("#uploadState").textContent = "Inspecting pages…";
      let numPages = 0;
      try {
        const pdfjs = await import(base + "/vendor/pdf.min.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = base + "/vendor/pdf.worker.min.mjs";
        const buf = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
        numPages = doc.numPages;
      } catch {}
      el("#uploadState").textContent =
        "Uploading" + (numPages ? " (" + numPages + " pages)" : "") + "…";
      const resp = await fetch(
        base +
          "/api/script-upload?slug=" +
          encodeURIComponent(activeScript.slug) +
          "&pages=" +
          numPages,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/pdf",
            "X-Screening": "1",
          },
          body: file,
        },
      );
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Upload failed.");
      dialog.close();
      await refreshScripts();
    });
  }

  function openNewScriptModal() {
    modal(
      "Add script or deck",
      `<form id="newScriptForm">
       <label>Title<input name="title" required maxlength="100" placeholder="Title"></label>
       <label>Subtitle<input name="subtitle" maxlength="80" placeholder="Feature Screenplay" value="Feature Screenplay"></label>
       <div class="modal-actions"><button class="primary glass-pill"><span>Add script</span></button></div>
      </form>`,
    );
    save(el("#newScriptForm"), async (d) => {
      const res = await api("script-create", {
        title: d.get("title"),
        subtitle: d.get("subtitle"),
      });
      dialog.close();
      activeScript = { slug: res.slug };
      await refreshScripts();
    });
  }

  function openScriptInviteModal() {
    if (!activeScript) return;
    modal(
      "New script invitation",
      `<p class="detail-sub">${esc(activeScript.title)}</p>
      <form id="createScriptInv">
       <label>Access<select name="type"><option value="individual">Individual</option><option value="group">Group link</option></select></label>
       <div id="sPerson"><div class="pair"><label>First name<input name="first" placeholder="First name" required maxlength="70"></label><label>Last name<input name="last" placeholder="Last name" required maxlength="70"></label></div>
       <label>Email<input name="email" placeholder="name@email.com" required type="email"></label></div>
       <label id="sGroup" hidden>Group name<input name="label" placeholder="Agency or financier" disabled required></label>
       <label>Category<select name="category">${opts(["Producer", "Investor", "Distributor", "Programmer", "Cast", "Crew", "Press", "Other"])}</select></label>
       <label>Expires · Chicago time<input name="expires" type="datetime-local" required value="${chicagoInput(Date.now() + 14 * 86400000)}"></label>
       <label class="check-row"><input type="checkbox" name="watermark" checked>Dynamic recipient watermark on every page</label>
       <label>Private notes<textarea name="notes" placeholder="Optional context" maxlength="2000"></textarea></label>
       <div class="modal-actions"><button class="primary glass-pill"><span>Create link</span></button></div>
      </form>`,
    );
    const f = el("#createScriptInv");
    f.elements.type.onchange = () => {
      const group = f.elements.type.value === "group";
      el("#sPerson").hidden = group;
      el("#sGroup").hidden = !group;
      el("#sGroup input").disabled = !group;
      el("#sPerson")
        .querySelectorAll("input")
        .forEach((i) => (i.disabled = group));
    };
    save(f, async (d) => {
      const b = Object.fromEntries(d);
      const { url } = await api("script-invite-create", {
        ...b,
        script: activeScript.slug,
        expires: fromChicago(b.expires),
        watermark: d.has("watermark"),
      });
      showURL(url, "Script link");
      await refreshScripts();
    });
  }

  function openScriptRow(r) {
    if (scriptTab === "invites") {
      modal(
        r.label,
        `<p class="detail-sub">${esc(r.email)} &middot; ${esc(r.category)}</p>
        <div class="meta-grid"><div class="meta-cell"><span>Issued</span><strong>${when(r.created)}</strong></div><div class="meta-cell"><span>Expires</span><strong>${when(r.expires)}</strong></div><div class="meta-cell"><span>Watermark</span><strong>${esc(r.watermark)}</strong></div><div class="meta-cell"><span>Status</span><strong>${esc(r.status)}</strong></div></div>
        <div class="modal-actions-spread"><button type="button" class="primary glass-pill" id="copySLink"><span>Copy link</span></button><button type="button" class="danger" id="revokeSLink">${r.revoked ? "Revoked" : "Revoke link"}</button></div>`,
      );
      el("#copySLink").onclick = guarded(async () => {
        const { url } = await api("script-invite-copy", {
          script: activeScript.slug,
          invite: r.id,
        });
        showURL(url, "Script link");
      });
      el("#revokeSLink").disabled = !!r.revoked;
      el("#revokeSLink").onclick = guarded(async () => {
        if (confirm("Revoke this script invitation?")) {
          await api("script-invite-revoke", {
            script: activeScript.slug,
            invite: r.id,
          });
          dialog.close();
          await refreshScripts();
        }
      });
      return;
    }

    const pagesHtml = Object.entries(r.pagesMap || {})
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(
        ([pg, sec]) =>
          '<p class="timeline-row">Page ' + esc(pg) + " · " + time(sec) + "</p>",
      )
      .join("");
    modal(
      r.name,
      `<p class="detail-sub">${esc(r.email)} &middot; ${esc(r.category)}</p>
      <div class="meta-grid"><div class="meta-cell"><span>Verified</span><strong>${whenShort(r.verified)}</strong></div><div class="meta-cell"><span>Last read</span><strong>${whenShort(r.lastRead)}</strong></div><div class="meta-cell"><span>Furthest page</span><strong>${r.sessions ? "p. " + r.furthest : "—"}</strong></div><div class="meta-cell"><span>Read time</span><strong>${time(r.active)}</strong></div></div>
      <h3>Page time breakdown</h3>
      <div class="timeline-list">${pagesHtml || '<p class="dim">No pages read yet.</p>'}</div>
      <div class="modal-actions-spread"><button type="button" class="danger" id="blockSReader">${r.blocked ? "Restore access" : "Revoke access"}</button><button type="button" class="danger" id="delSReader">Delete reader</button></div>`,
    );
    el("#blockSReader").onclick = guarded(async () => {
      await api(r.blocked ? "script-reader-unblock" : "script-reader-block", {
        script: activeScript.slug,
        reader: r.id,
      });
      dialog.close();
      await refreshScripts();
    });
    el("#delSReader").onclick = guarded(async () => {
      if (confirm("Remove this reader and reading history?")) {
        await api("script-reader-delete", {
          script: activeScript.slug,
          reader: r.id,
        });
        dialog.close();
        await refreshScripts();
      }
    });
  }

  /* ==================== REQUESTS VIEW ==================== */

  function renderRequestsTable() {
    root.querySelectorAll("[data-req-filter]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.reqFilter === reqFilter));
    });
    reqRows = requestsList.filter((r) => {
      if (reqFilter !== "all" && r.status !== reqFilter) return false;
      if (!reqQuery) return true;
      return [r.project, r.email, r.name, r.city, r.campaign, r.status]
        .join(" ")
        .toLowerCase()
        .includes(reqQuery);
    });
    const keys = Object.keys(reqColumns);
    el("#requestsTable").innerHTML =
      "<thead><tr>" +
      keys.map((k) => "<th>" + reqColumns[k] + "</th>").join("") +
      "</tr></thead><tbody>" +
      (reqRows.length
        ? reqRows
            .map((r, i) => {
              const loc =
                r.city && r.region
                  ? `${r.city}, ${r.region}`
                  : r.city || r.country || "—";
              const statusCap =
                r.status.charAt(0).toUpperCase() + r.status.slice(1);
              const cells = {
                created: whenShort(r.created),
                project: r.project,
                email: r.email,
                location: loc,
                campaign: r.campaign || "Direct",
                status: statusCap,
              };
              return (
                '<tr tabindex="0" data-rrow="' +
                i +
                '">' +
                keys
                  .map(
                    (k) =>
                      '<td data-label="' +
                      reqColumns[k] +
                      '"' +
                      (k === "status"
                        ? ' data-status="' +
                          (r.status === "new"
                            ? "Active"
                            : r.status === "invited"
                              ? "Completed"
                              : "Opened") +
                          '"'
                        : "") +
                      ">" +
                      esc(cells[k]) +
                      "</td>",
                  )
                  .join("") +
                "</tr>"
              );
            })
            .join("")
        : '<tr class="empty-row"><td colspan="' +
          keys.length +
          '">No requests yet.</td></tr>') +
      "</tbody>";
    el("#requestsFoot").textContent =
      reqRows.length + " requests · First-party Resend inbox · Zero FormSubmit dependency";
  }

  function openRequestModal(r) {
    const loc =
      [r.city, r.region, r.country].filter(Boolean).join(", ") || "Unknown";
    const isFilm = r.project.toLowerCase().includes("unsaying");
    modal(
      r.project,
      `<p class="detail-sub">${esc(r.email)} &middot; ${esc(loc)}</p>
      <div class="meta-grid"><div class="meta-cell"><span>Received</span><strong>${when(r.created)}</strong></div><div class="meta-cell"><span>Campaign</span><strong>${esc(r.campaign || "Direct")}</strong></div><div class="meta-cell"><span>Subject</span><strong>${esc(r.subject || "Request")}</strong></div><div class="meta-cell"><span>Status</span><strong>${esc(r.status)}</strong></div></div>
      ${r.invite_url ? '<label>Generated invite link<input readonly id="reqInvUrl" value="' + esc(r.invite_url) + '"></label>' : ""}
      <form id="reqApproveForm">
       <h3>Approve &amp; generate private link</h3>
       <div class="pair">
        <label>First name<input name="first" required placeholder="First name" value="${esc(r.name.split(" ")[0] || "")}"></label>
        <label>Last name<input name="last" required placeholder="Last name" value="${esc(r.name.split(" ").slice(1).join(" ") || "")}"></label>
       </div>
       <label>Category<select name="category">${opts(["Producer", "Investor", "Distributor", "Programmer", "Cast", "Crew", "Press", "Other"])}</select></label>
       <div class="modal-actions"><button class="primary glass-pill"><span>${isFilm ? "Create screener invite" : "Create script invite"}</span></button></div>
      </form>
      <form id="reqStatusForm">
       <h3>Update status &amp; notes</h3>
       <label>Status<select name="status"><option value="new">New</option><option value="invited">Invited</option><option value="replied">Replied</option><option value="archived">Archived</option></select></label>
       <label>Notes<textarea name="notes" maxlength="2000">${esc(r.notes || "")}</textarea></label>
       <div class="modal-actions-spread"><button class="secondary-pill">Save status</button><button type="button" class="danger" id="delReq">Delete request</button></div>
      </form>`,
    );
    const sf = el("#reqStatusForm");
    sf.elements.status.value = r.status;
    save(el("#reqApproveForm"), async (d) => {
      const { url } = await api("request-approve", {
        request: r.id,
        first: d.get("first"),
        last: d.get("last"),
        category: d.get("category"),
        kind: isFilm ? "film" : "script",
      });
      showURL(url, isFilm ? "Screening link" : "Script link");
      await refreshRequests();
    });
    save(sf, async (d) => {
      await api("request-update", {
        request: r.id,
        status: d.get("status"),
        notes: d.get("notes"),
      });
      dialog.close();
      await refreshRequests();
    });
    el("#delReq").onclick = guarded(async () => {
      if (confirm("Delete this request?")) {
        await api("request-delete", { request: r.id });
        dialog.close();
        await refreshRequests();
      }
    });
  }

  async function refreshRequests() {
    el("#problem").textContent = "";
    const res = await api("requests");
    requestsList = res.requests || [];
    requestsLoaded = true;
    updateRequestBadge(requestsList.filter((r) => r.status === "new").length);
    renderRequestsTable();
  }

  /* ==================== NAVIGATION & EVENTS ==================== */

  async function switchView(next, pushUrl = true) {
    activeView = ["activity", "screeners", "scripts", "requests"].includes(next)
      ? next
      : "activity";
    el("#activityView").hidden = activeView !== "activity";
    el("#screenersView").hidden = activeView !== "screeners";
    el("#scriptsView").hidden = activeView !== "scripts";
    el("#requestsView").hidden = activeView !== "requests";

    el("#navActivity").setAttribute("aria-current", activeView === "activity" ? "page" : "false");
    el("#navScreeners").setAttribute("aria-current", activeView === "screeners" ? "page" : "false");
    el("#navScripts").setAttribute("aria-current", activeView === "scripts" ? "page" : "false");
    el("#navRequests").setAttribute("aria-current", activeView === "requests" ? "page" : "false");

    const titleMap = {
      activity: "Site Activity",
      screeners: "Screenings",
      scripts: "Scripts",
      requests: "Requests",
    };
    document.title = titleMap[activeView];
    if (pushUrl) {
      const targetUrl =
        activeView === "activity" ? "/admin" : "/admin/" + activeView;
      if (location.pathname !== targetUrl) {
        history.replaceState(null, "", targetUrl);
      }
    }
    if (activeView === "activity" && !activityLoaded) await refreshActivity();
    if (activeView === "screeners" && !screenersLoaded) await refreshScreeners();
    if (activeView === "scripts" && !scriptsLoaded) await refreshScripts();
    if (activeView === "requests" && !requestsLoaded) await refreshRequests();
  }

  el("#navActivity").onclick = guarded(() => switchView("activity"));
  el("#navScreeners").onclick = guarded(() => switchView("screeners"));
  el("#navScripts").onclick = guarded(() => switchView("scripts"));
  el("#navRequests").onclick = guarded(() => switchView("requests"));

  root.querySelectorAll("[data-range]").forEach((btn) => {
    btn.onclick = guarded(async () => {
      range = btn.dataset.range;
      await refreshActivity();
    });
  });

  root.querySelectorAll("[data-scene-page]").forEach((btn) => {
    btn.onclick = () => {
      scenePage = btn.dataset.scenePage;
      renderSceneAttention();
    };
  });

  root.querySelectorAll("[data-media-tab]").forEach((btn) => {
    btn.onclick = () => {
      mediaTab = btn.dataset.mediaTab;
      renderMediaRetention();
    };
  });

  root.querySelectorAll("[data-visit-page]").forEach((btn) => {
    btn.onclick = () => {
      visitPageFilter = btn.dataset.visitPage;
      renderVisitTable();
    };
  });

  el("#newCampaign").onclick = () => openCampaignModal(null);
  el("#campaignsTable").onclick = (e) => {
    const row = e.target.closest("[data-camp]");
    if (row) openCampaignModal(activityData.campaigns[row.dataset.camp]);
  };

  el("#activitySearch").oninput = (e) => {
    visitQuery = e.target.value.trim().toLowerCase();
    renderVisitTable();
  };

  el("#activityTable").onclick = guarded(async (e) => {
    const key = e.target.closest("[data-vsort]")?.dataset.vsort;
    if (key) {
      visitDir = visitOrder === key ? -visitDir : 1;
      visitOrder = key;
      renderVisitTable();
      return;
    }
    const row = e.target.closest("[data-vrow]");
    if (row) await openVisit(visitRows[row.dataset.vrow]);
  });

  el("#activityTable").onkeydown = (e) => {
    if (e.key === "Enter" && e.target.tagName === "TR") e.target.click();
  };

  el("#records").onclick = guarded(async (e) => {
    const key = e.target.closest("[data-sort]")?.dataset.sort;
    if (key) {
      direction = order === key ? -direction : 1;
      order = key;
      table();
      return;
    }
    const row = e.target.closest("[data-row]");
    if (row)
      await (tab === "viewers" ? viewer : invitation)(rows[row.dataset.row]);
  });
  el("#records").onkeydown = (e) => {
    if (e.key === "Enter" && e.target.tagName === "TR") e.target.click();
  };

  el("#export").onclick = () => {
    const lines = [
      Object.values(columns),
      ...rows.map((r) => Object.keys(columns).map((k) => renderValue(r, k))),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([lines.map((row) => row.map(csvCell).join(",")).join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
    );
    a.download = film.slug + "-viewers.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  el("#config").onclick = guarded(async () => {
    if (!config || !film) {
      config = await api("films");
      film = config.films[0];
    }
    modal(
      "Screening settings",
      `<form><label>Film access<select name="mode"><option value="invite">Invitation only</option><option value="link">Verified link access</option></select></label><p class="dim">Individual invitations always require the named email. Invitation only disables group links.</p><h3>All films</h3>${switches(config.alerts, false)}<div class="modal-actions"><button class="primary glass-pill"><span>Save settings</span></button></div></form>`,
    );
    const f = el("#detail form");
    f.elements.mode.value = film.mode;
    save(f, (d) =>
      done("settings", { mode: d.get("mode"), alerts: alerts(d) }),
    );
  });

  el("#search").oninput = (e) => {
    query = e.target.value.trim().toLowerCase();
    table();
  };
  for (const t of ["viewers", "invites"])
    el("#" + t).onclick = () => {
      tab = t;
      order = t === "viewers" ? "lastView" : "created";
      direction = -1;
      query = el("#search").value = "";
      table();
    };

  // Scripts events
  el("#newScriptInvite").onclick = openScriptInviteModal;
  el("#scriptPasswordBtn").onclick = openScriptPasswordModal;
  el("#uploadScriptPdf").onclick = openScriptUploadModal;
  el("#newScriptProject").onclick = openNewScriptModal;
  el("#refreshScripts").onclick = guarded(refreshScripts);
  el("#scriptReadersTab").onclick = () => {
    scriptTab = "readers";
    scriptQuery = el("#scriptSearch").value = "";
    renderScriptTable();
  };
  el("#scriptInvitesTab").onclick = () => {
    scriptTab = "invites";
    scriptQuery = el("#scriptSearch").value = "";
    renderScriptTable();
  };
  el("#scriptSearch").oninput = (e) => {
    scriptQuery = e.target.value.trim().toLowerCase();
    renderScriptTable();
  };
  el("#scriptTable").onclick = (e) => {
    const row = e.target.closest("[data-srow]");
    if (row) openScriptRow(scriptRows[row.dataset.srow]);
  };

  // Requests events
  root.querySelectorAll("[data-req-filter]").forEach((btn) => {
    btn.onclick = () => {
      reqFilter = btn.dataset.reqFilter;
      renderRequestsTable();
    };
  });
  el("#reqSearch").oninput = (e) => {
    reqQuery = e.target.value.trim().toLowerCase();
    renderRequestsTable();
  };
  el("#requestsTable").onclick = (e) => {
    const row = e.target.closest("[data-rrow]");
    if (row) openRequestModal(reqRows[row.dataset.rrow]);
  };
  el("#refreshRequests").onclick = guarded(refreshRequests);

  el("#dismiss").onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  el("#new").onclick = invite;
  el("#exit").onclick = guarded(logout);
  el("#refresh").onclick = guarded(refreshScreeners);
  el("#audienceFilter").onchange = () => {
    if (screenersLoaded) renderScreenerStats();
  };
  el("#refreshActivity").onclick = guarded(refreshActivity);

  await guarded(() => switchView(activeView, false))();
}
