function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function money(n, compact = false) {
  const v = Number(n) || 0;
  const sign = v < 0 ? "-" : "";
  const abs = Math.abs(v);
  if (compact && abs >= 1000) {
    return (
      sign +
      "$" +
      (abs >= 100000 ? (abs / 1000).toFixed(0) : (abs / 1000).toFixed(1)) +
      "k"
    );
  }
  return (
    sign +
    "$" +
    abs.toLocaleString("en-US", {
      minimumFractionDigits: abs % 1 === 0 && abs >= 1000 ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}

function parseTimeMinutes(t) {
  const m = String(t || "").trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
  if (!m) return -1;
  let h = Number(m[1]) % 12;
  if (m[3].toLowerCase() === "pm") h += 12;
  return h * 60 + Number(m[2]);
}

function fmtDay(dayStr) {
  if (!dayStr || !/^\d{4}-\d{2}-\d{2}$/.test(dayStr)) return dayStr || "";
  const [y, m, d] = dayStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function fmtShortDay(dayStr) {
  if (!dayStr || !/^\d{4}-\d{2}-\d{2}$/.test(dayStr)) return dayStr || "";
  const [y, m, d] = dayStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
}

function randomToken(bytes = 18) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

function buildAppsScriptSnippet(secret) {
  return `const SECRET = "${secret}";

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents || "{}");
    if (req.secret !== SECRET) return out({ error: "Unauthorized" });
    const doc = DocumentApp.getActiveDocument();
    const body = doc.getBody();
    if (req.action === "read") {
      return out({ ok: true, text: body.getText() });
    }
    if (req.action === "append") {
      insertEntry(body, req.day, req.entry_time, req.body);
      doc.saveAndClose();
      return out({ ok: true });
    }
    return out({ error: "Unknown action" });
  } catch (err) {
    return out({ error: String(err) });
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function fmtHeading(dayStr) {
  const p = String(dayStr || "").split("-").map(Number);
  const dt = new Date(Date.UTC(p[0], p[1] - 1, p[2], 12));
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const d = p[2];
  const suf = (d % 10 === 1 && d !== 11) ? "st" : (d % 10 === 2 && d !== 12) ? "nd" : (d % 10 === 3 && d !== 13) ? "rd" : "th";
  return { dateLine: months[p[1] - 1] + " " + d + suf + ", " + p[0], weekday: days[dt.getUTCDay()] };
}

function addStyledPara(body, idx, text) {
  const p = body.insertParagraph(idx, text);
  p.setLineSpacing(2.0);
  p.setSpacingBefore(0);
  p.setSpacingAfter(0);
  const attrs = {};
  attrs[DocumentApp.Attribute.FONT_FAMILY] = "Times New Roman";
  attrs[DocumentApp.Attribute.ITALIC] = true;
  p.setAttributes(attrs);
  if (text && text.length > 0) {
    const t = p.editAsText();
    t.setFontFamily("Times New Roman");
    t.setItalic(true);
  }
  return p;
}

function childText(el) {
  try {
    return el.asText().getText().trim();
  } catch (e) {
    return "";
  }
}

function insertEntry(body, dayStr, timeStr, text) {
  const h = fmtHeading(dayStr);
  const dateRe = /^(January|February|March|April|May|June|July|August|September|October|November|December)\\s+\\d{1,2}(st|nd|rd|th)?,?\\s+\\d{4}$/;
  const n = body.getNumChildren();
  let matchIdx = -1;
  for (let i = 0; i < n; i++) {
    if (childText(body.getChild(i)) === h.dateLine) { matchIdx = i; break; }
  }
  const paras = String(text || "").split(/\\n+/).map((s) => s.trim()).filter(Boolean);
  if (matchIdx === -1) {
    let pos = 0;
    addStyledPara(body, pos++, h.dateLine);
    addStyledPara(body, pos++, h.weekday);
    addStyledPara(body, pos++, "");
    if (timeStr) { addStyledPara(body, pos++, timeStr); addStyledPara(body, pos++, ""); }
    for (const line of paras) { addStyledPara(body, pos++, "\\t" + line); addStyledPara(body, pos++, ""); }
    addStyledPara(body, pos++, "");
    return;
  }
  let insertAt = n;
  for (let i = matchIdx + 1; i < n; i++) {
    if (dateRe.test(childText(body.getChild(i)))) { insertAt = i; break; }
  }
  while (insertAt > matchIdx + 1 && childText(body.getChild(insertAt - 1)) === "") {
    insertAt--;
  }
  addStyledPara(body, insertAt++, "");
  if (timeStr) { addStyledPara(body, insertAt++, timeStr); addStyledPara(body, insertAt++, ""); }
  for (const line of paras) { addStyledPara(body, insertAt++, "\\t" + line); addStyledPara(body, insertAt++, ""); }
}`;
}

function roadmapChartSvg(series) {
  if (!series || series.length < 2)
    return '<p class="dim">No projection data.</p>';
  const W = 520,
    H = 260,
    padL = 62,
    padR = 24,
    padT = 24,
    padB = 34;
  const maxVal = Math.max(
    50000,
    ...series.map((s) => Math.max(s.highCoreNw || 0, s.coreNw || 0)),
  );
  const minVal = Math.min(0, ...series.map((s) => s.lowCoreNw || 0));
  const span = Math.max(1, maxVal - minVal);
  const xFor = (i) => padL + (i / (series.length - 1)) * (W - padL - padR);
  const yFor = (v) => padT + (1 - (v - minVal) / span) * (H - padT - padB);

  const pathOf = (key) =>
    series
      .map(
        (s, i) =>
          `${i === 0 ? "M" : "L"}${xFor(i).toFixed(1)},${yFor(s[key]).toFixed(1)}`,
      )
      .join(" ");

  const zeroY = yFor(0);
  const areaBase =
    pathOf("coreNw") +
    ` L${xFor(series.length - 1).toFixed(1)},${yFor(minVal).toFixed(1)} L${xFor(0).toFixed(1)},${yFor(minVal).toFixed(1)} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const v = minVal + span * t;
    const y = yFor(v);
    return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="rgba(var(--ink-rgb), 0.09)" />
      <text x="${padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--chart-muted)" font-size="13">${esc(money(v, true))}</text>`;
  });

  const zeroLine =
    minVal < 0
      ? `<line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="rgba(var(--ink-rgb), 0.24)" stroke-dasharray="3 3" />`
      : "";

  const xTicks = series
    .filter((_, i) => i === 0 || i === series.length - 1 || i % 2 === 0)
    .map((s) => {
      const idx = series.indexOf(s);
      const x = xFor(idx);
      return `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="var(--chart-muted)" font-size="13">Age ${s.age}</text>`;
    });

  const dots = series
    .map((s, i) => {
      const x = xFor(i).toFixed(1);
      const y = yFor(s.coreNw).toFixed(1);
      return `<circle cx="${x}" cy="${y}" r="3.8" fill="var(--chart-line)"><title>Age ${s.age} (${s.year}) · ${s.phase} · Base ${money(s.coreNw)} · Low ${money(s.lowCoreNw)} · High ${money(s.highCoreNw)}</title></circle>`;
    })
    .join("");

  const last = series[series.length - 1];
  const endLabel = last
    ? `<text x="${(xFor(series.length - 1) - 4).toFixed(1)}" y="${Math.max(16, yFor(last.coreNw) - 12).toFixed(1)}" text-anchor="end" fill="var(--chart-line)" font-size="13.5">${esc(money(last.coreNw, true))}</text>`
    : "";

  return `<svg class="pers-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="10-year financial roadmap projection">
    ${yTicks.join("")}
    ${zeroLine}
    ${xTicks.join("")}
    <path d="${areaBase}" fill="rgba(var(--ink-rgb), 0.05)" />
    <path d="${pathOf("lowCoreNw")}" fill="none" stroke="rgba(var(--ink-rgb), 0.28)" stroke-width="1.2" stroke-dasharray="3 4" />
    <path d="${pathOf("highCoreNw")}" fill="none" stroke="rgba(var(--ink-rgb), 0.46)" stroke-width="1.2" stroke-dasharray="3 4" />
    <path d="${pathOf("coreNw")}" fill="none" stroke="var(--chart-line)" stroke-width="2.2" />
    ${dots}
    ${endLabel}
  </svg>`;
}

function barsView(items, total, emptyMsg, isDebt = false) {
  if (!items.length) return `<p class="dim pers-empty-note">${esc(emptyMsg)}</p>`;
  const max = Math.max(1, ...items.map((x) => x.value));
  return `<div class="pers-bars">${items
    .map((it) => {
      const w = Math.max(3, Math.round((it.value / max) * 100));
      const share = total > 0 ? Math.round((it.value / total) * 100) : 0;
      return `<div class="pers-bar-row${it.id ? " is-clickable" : ""}" ${it.id ? `data-bar-acc="${esc(it.id)}"` : ""}>
        <div class="pers-bar-meta">
          <span class="pers-bar-label">${esc(it.label)}${it.sub ? ` <small class="dim">${esc(it.sub)}</small>` : ""}</span>
          <span class="pers-bar-val${isDebt ? " pers-neg" : ""}">${esc(money(it.value))} <small class="dim">${share}%</small></span>
        </div>
        <div class="pers-bar-track"><svg viewBox="0 0 100 3" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width="${w}" height="3" rx="1.5" fill="${isDebt ? "var(--badge-neg)" : "rgba(var(--ink-rgb), 0.72)"}"/></svg></div>
      </div>`;
    })
    .join("")}</div>`;
}

export function mountPersonalOS(
  container,
  { api, modal, dialog, save, guarded, onSubChange },
) {
  let activeSub = "finance";
  let finSection = "debt"; // debt | income | spend | accounts | cashflow | roadmap
  let accFilter = "all"; // all | assets | debt
  let debtFocusIdx = 0;
  let finData = null;
  let habData = null;
  let jrnData = null;
  let txFilter = "all";
  let jrnQuery = "";
  let jrnFilter = "entries"; // entries | harness
  let jrnComposeOpen = false;
  let jrnComposeMode = "entry"; // entry | prompt
  let jrnStatusMsg = "";
  let pendingBridgeSecret = ""; // transient in-memory only (never persisted in localStorage)

  // Live private NetBird Mac Harness connection (same-site alecwisdom.com, zero public exposure)
  const HARNESS_BASE = "https://phone.nb.alecwisdom.com:8443";
  const harnessState = {
    status: "idle", // idle | checking | offline | locked | connected
    actorId: "",
    csrfToken: "",
    codingEnabled: false,
    busy: false,
    error: "",
    actionMode: "coding", // coding | pilot
    items: [], // session-local prompt & coding results (never synced to Google Doc)
  };

  // Local educational retirement calculator state (derived from real roadmapSettings on load)
  const eduRetire = {
    withdrawalRate: 4.0,
    recurringMonthly: 100,
  };

  const FIN_SECTIONS = [
    { id: "debt", title: "Debt Stack" },
    { id: "income", title: "Income" },
    { id: "spend", title: "30d Spend" },
    { id: "accounts", title: "Accounts" },
    { id: "cashflow", title: "Cashflow" },
    { id: "roadmap", title: "10-Yr Roadmap" },
  ];

  container.innerHTML = `
  <!-- FINANCE SUB-VIEW (3-zone workspace inside shared bounds) -->
  <div id="persFinanceView" class="view-frame dash-view">
   <div class="pers-fin-workspace">
    <aside class="dash-panel pers-fin-rail" aria-label="Finance sections">
     <div class="pers-fin-rail-head">
      <span class="pers-fin-eyebrow">Sections</span>
      <button id="persSyncAll" type="button" class="text-action">Sync</button>
     </div>
     <nav class="pers-fin-nav" role="tablist" aria-orientation="vertical">
      <button type="button" class="pers-fin-nav-item" data-fin-sec="debt" aria-selected="true"><span>Debt Stack</span><small id="persNavDebt"></small></button>
      <button type="button" class="pers-fin-nav-item" data-fin-sec="income" aria-selected="false"><span>Income</span><small id="persNavIncome"></small></button>
      <button type="button" class="pers-fin-nav-item" data-fin-sec="spend" aria-selected="false"><span>30d Spend</span><small id="persNavSpend"></small></button>
      <button type="button" class="pers-fin-nav-item" data-fin-sec="accounts" aria-selected="false"><span>Accounts</span><small id="persNavAccounts"></small></button>
      <button type="button" class="pers-fin-nav-item" data-fin-sec="cashflow" aria-selected="false"><span>Cashflow</span><small id="persNavCashflow"></small></button>
      <button type="button" class="pers-fin-nav-item" data-fin-sec="roadmap" aria-selected="false"><span>Roadmap</span><small id="persNavRoadmap"></small></button>
     </nav>
     <div class="pers-fin-rail-foot">
      <div class="pers-step-controls">
       <button type="button" id="persFinPrev" class="pers-step-btn" aria-label="Previous section">&uarr;</button>
       <span id="persFinCounter" class="pers-step-counter">1 / 6</span>
       <button type="button" id="persFinNext" class="pers-step-btn" aria-label="Next section">&darr;</button>
      </div>
     </div>
    </aside>

    <section class="dash-panel pers-fin-stage" aria-live="polite">
     <div class="pers-fin-stage-head">
      <div class="pers-fin-title-group">
       <h2 id="persFinTitle">Debt Stack</h2>
       <div id="persPeerNav" class="pers-peer-nav" hidden></div>
      </div>
      <output id="persStageReadout"></output>
     </div>
     <div id="persStageBody" class="pers-fin-stage-body"></div>
    </section>

    <aside class="dash-panel pers-fin-aside" aria-label="Financial snapshot and context">
     <div class="pers-aside-sec">
      <div class="pers-aside-head"><h3>Snapshot</h3><button type="button" id="persOpenConnSide" class="text-action">Sources</button></div>
      <div id="persFinSummary" class="pers-snap-list"></div>
     </div>
     <div class="pers-aside-sec" id="persFinPriority"></div>
     <div class="pers-aside-sec" id="persFinContext"></div>
    </aside>
   </div>
  </div>

  <!-- JOURNAL SUB-VIEW (Clean stream + Journal Entry / Harness Prompt boundary + Habits modal) -->
  <div id="persJournalView" class="view-frame dash-view" hidden>
   <div class="quiet-bar">
    <div class="quiet-group" role="group" aria-label="Journal stream filter">
     <button type="button" data-jrn-filter="entries" aria-pressed="true">Entries</button>
     <button type="button" data-jrn-filter="harness" aria-pressed="false">Harness</button>
    </div>
    <div class="quiet-group">
     <button id="persToggleCompose" type="button">+ New</button>
     <button id="persSyncDoc" type="button">Sync Doc</button>
    </div>
   </div>

   <section id="persJrnComposer" class="dash-panel pers-panel" hidden>
    <div class="pers-jrn-compose-top">
     <div class="pers-jrn-mode-switch" role="group" aria-label="Compose mode">
      <button type="button" data-jrn-mode="entry" aria-pressed="true">Journal Entry</button>
      <button type="button" data-jrn-mode="prompt" aria-pressed="false">Harness Prompt</button>
     </div>
     <span id="persJrnSyncNote" class="dim"></span>
    </div>
    <form id="persJrnForm" class="pers-note-form">
     <textarea id="persJrnBody" rows="3" maxlength="8000" required placeholder="Write..."></textarea>
     <div class="pers-note-actions">
      <button type="submit" class="primary glass-pill"><span>Log entry</span></button>
      <button type="button" id="persCancelCompose" class="secondary-pill">Cancel</button>
     </div>
    </form>
    <div id="persHarnessNotice" class="pers-harness-panel" hidden>
     <div class="pers-harness-bar">
      <span id="persHarnessBadge" class="pers-harness-badge">Checking Mac Harness...</span>
      <div class="pers-harness-bar-actions">
       <div class="pers-jrn-mode-switch" role="group" aria-label="Harness action type">
        <button type="button" data-hrn-action="coding" aria-pressed="true">Coding</button>
        <button type="button" data-hrn-action="pilot" aria-pressed="false">Pilot Run</button>
       </div>
       <button type="button" id="persHarnessRefresh" class="text-action">Reconnect</button>
      </div>
     </div>
     <form id="persHarnessForm" class="pers-note-form" hidden>
      <textarea id="persHarnessPrompt" rows="3" maxlength="2000" required placeholder="Describe the coding change or harness task..."></textarea>
      <div class="pers-note-actions">
       <button type="submit" id="persHarnessSend" class="primary glass-pill"><span>Run on Mac</span></button>
       <button type="button" id="persHarnessKill" class="secondary-pill">Kill Switch</button>
      </div>
     </form>
     <div id="persHarnessLocked" class="pers-harness-offline-box" hidden>
      <p><strong>Mac Harness Reachable · Passkey Required</strong></p>
      <p>Unlock once on <code>phone.nb.alecwisdom.com:8443</code> with Face ID / Passkey, then tap <strong>Reconnect</strong>.</p>
      <div class="pers-note-actions">
       <a href="https://phone.nb.alecwisdom.com:8443" target="_blank" rel="noopener" class="primary glass-pill"><span>Unlock with Passkey</span></a>
       <button type="button" id="persHarnessRecheckLocked" class="secondary-pill">Reconnect</button>
      </div>
     </div>
     <div id="persHarnessOffline" class="pers-harness-offline-box" hidden>
      <p><strong>Mac Harness Offline</strong></p>
      <p>Connect NetBird on this device and ensure the Mac service is running on <code>phone.nb.alecwisdom.com:8443</code>. Harness prompts never sync to your Google Doc.</p>
     </div>
    </div>
   </section>

   <section class="dash-panel records-panel pers-jrn-panel">
    <div class="scroll pers-jrn-scroll">
     <div id="persJrnFeed" class="pers-jrn-stream"></div>
    </div>
   </section>

   <div class="sheet-row pers-sheet-row-1">
    <button class="sheet-btn" type="button" id="persOpenHabits">
     <span>Habits</span><span id="persHabitsMeta">Journal mentions</span>
    </button>
   </div>
  </div>
  `;

  const q = (sel) => container.querySelector(sel);

  function goFinanceSection(target, animateDir = 0) {
    const idx =
      typeof target === "number"
        ? Math.max(0, Math.min(FIN_SECTIONS.length - 1, target))
        : Math.max(0, FIN_SECTIONS.findIndex((s) => s.id === target));
    const prevIdx = FIN_SECTIONS.findIndex((s) => s.id === finSection);
    const dir = animateDir || (idx > prevIdx ? 1 : idx < prevIdx ? -1 : 0);
    finSection = FIN_SECTIONS[idx].id;
    renderFinance();
    const body = q("#persStageBody");
    if (
      body &&
      dir !== 0 &&
      typeof body.animate === "function" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      body.animate(
        [
          { transform: `translateY(${dir * 8}px)`, opacity: 0.72 },
          { transform: "translateY(0)", opacity: 1 },
        ],
        { duration: 420, easing: "cubic-bezier(.2,.7,.2,1)" },
      );
    }
  }

  function stepFinPeer(delta) {
    if (!finData) return false;
    if (finSection === "accounts") {
      const opts = ["all", "assets", "debt"];
      accFilter = opts[(opts.indexOf(accFilter) + delta + opts.length) % opts.length];
      renderStage();
      return true;
    }
    if (finSection === "cashflow") {
      const opts = ["all", "personal", "llc"];
      txFilter = opts[(opts.indexOf(txFilter) + delta + opts.length) % opts.length];
      renderStage();
      return true;
    }
    if (finSection === "roadmap") {
      const opts = [4.0, 3.5, 3.25];
      const i = Math.max(0, opts.findIndex((x) => Math.abs(x - eduRetire.withdrawalRate) < 0.05));
      eduRetire.withdrawalRate = opts[(i + delta + opts.length) % opts.length];
      renderFinance();
      return true;
    }
    if (finSection === "debt") {
      const debts = finData.accounts.filter((a) => a.kind === "debt" && Number(a.balance) > 0);
      if (!debts.length) return false;
      debtFocusIdx = (debtFocusIdx + delta + debts.length) % debts.length;
      renderStage();
      return true;
    }
    return false;
  }

  function renderPeerNav(items, activeVal, onSelect) {
    const nav = q("#persPeerNav");
    if (!items || !items.length) {
      nav.hidden = true;
      nav.innerHTML = "";
      return;
    }
    nav.hidden = false;
    nav.innerHTML = `<button type="button" class="pers-peer-arrow" id="persPeerPrev" aria-label="Previous option">&lsaquo;</button>${items
      .map(
        (it) =>
          `<button type="button" class="pers-mini-pill" data-peer-val="${esc(it.val)}" aria-pressed="${String(it.val === activeVal)}">${esc(it.label)}</button>`,
      )
      .join("")}<button type="button" class="pers-peer-arrow" id="persPeerNext" aria-label="Next option">&rsaquo;</button>`;
    nav.querySelectorAll("[data-peer-val]").forEach((b) => {
      b.onclick = () => onSelect(b.dataset.peerVal);
    });
    nav.querySelector("#persPeerPrev").onclick = () => stepFinPeer(-1);
    nav.querySelector("#persPeerNext").onclick = () => stepFinPeer(1);
  }

  function calcEduRetirement(rm, totals) {
    const wrPct = Math.min(6.0, Math.max(2.0, Number(eduRetire.withdrawalRate) || 4.0));
    const wr = wrPct / 100;
    const annualSpend = Math.max(0, (Number(rm.monthly_burn) || 2500) * 12);
    const multiple = 1 / wr;
    const targetNumber = annualSpend / wr;
    const recMo = Math.max(0, Number(eduRetire.recurringMonthly) || 100);
    const recImpact = (recMo * 12) / wr;
    const r = Math.max(0, Number(rm.return_base) || 0.05);
    const yrs = Math.max(0, (Number(rm.target_age) || 60) - (Number(rm.current_age) || 30));
    const coastFi = yrs > 0 && r > 0 ? targetNumber / Math.pow(1 + r, yrs) : targetNumber;
    const invested = (totals.investment || 0) + (totals.retirement || 0);
    return { wrPct, multiple, annualSpend, targetNumber, recMo, recImpact, r, yrs, coastFi, invested };
  }

  async function refreshFinance(syncAlpaca = true) {
    finData = await api("personal-overview", { syncAlpaca });
    renderFinance();
  }

  function renderStage() {
    if (!finData) return;
    const { totals, accounts, roadmapSettings: rm, roadmap, cashflow } = finData;
    const sec = FIN_SECTIONS.find((s) => s.id === finSection) || FIN_SECTIONS[0];
    q("#persFinTitle").textContent = sec.title;
    const body = q("#persStageBody");

    if (finSection === "debt") {
      renderPeerNav(null);
      const debts = accounts
        .filter((a) => a.kind === "debt" && Number(a.balance) > 0)
        .sort((a, b) => (Number(b.apr) || 0) - (Number(a.apr) || 0) || Number(b.balance) - Number(a.balance));
      const moIntTotal = debts.reduce((s, d) => s + (Number(d.balance) * ((Number(d.apr) || 0) / 100)) / 12, 0);
      q("#persStageReadout").textContent = debts.length ? `${debts.length} cards · APR order` : "Debt free";

      const fIdx = debts.length ? debtFocusIdx % debts.length : 0;
      const focused = debts[fIdx] || null;
      const focusedInt = focused ? (Number(focused.balance) * ((Number(focused.apr) || 0) / 100)) / 12 : 0;

      body.innerHTML =
        `<div class="pers-mini-strip">
          <div><span>Total Debt</span><strong class="pers-neg">${esc(money(totals.debt))}</strong></div>
          <div><span>Est. Interest / Mo</span><strong class="pers-neg">~${esc(money(moIntTotal))}</strong></div>
          <div><span>Target Debt-Free</span><strong>${esc(rm.debt_free_date || "-")}</strong></div>
        </div>` +
        barsView(
          debts.map((d, idx) => ({
            id: d.id,
            label: `#${idx + 1} ${d.name}`,
            sub: d.institution && !d.name.toLowerCase().includes(d.institution.toLowerCase()) ? d.institution : "",
            value: Number(d.balance),
          })),
          totals.debt,
          "No debt balances.",
          true,
        ) +
        (focused
          ? `<div class="pers-inline-inspector">
              <div class="pers-inspector-top">
                <span class="pers-inspector-title">#${fIdx + 1} ${esc(focused.name)}</span>
                <span class="pers-inspector-meta">${esc(money(focused.balance))}${focused.apr ? ` · ${focused.apr}% APR · ~${money(focusedInt)}/mo` : ""}</span>
              </div>
              <div class="pers-inline-actions">
                <button type="button" class="pers-mini-pill" id="persEditFocusedDebt">Update balance / APR</button>
                <button type="button" class="pers-mini-pill" id="persLogDebtPay">+ Log debt payment</button>
              </div>
            </div>`
          : "");

      const editBtn = body.querySelector("#persEditFocusedDebt");
      if (editBtn && focused) editBtn.onclick = () => openAccountModal(focused);
      const logPayBtn = body.querySelector("#persLogDebtPay");
      if (logPayBtn) logPayBtn.onclick = () => openTxModal({ kind: "debt_payment", entity: "personal", category: "Debt Payoff" });
      return;
    }

    if (finSection === "income") {
      renderPeerNav(null);
      const incTxs = (finData.transactions || []).filter((t) => t.kind === "income");
      q("#persStageReadout").textContent = `30d income ${money(cashflow.m30Income)}`;
      body.innerHTML = `<div class="pers-mini-strip">
          <div><span>30d Income</span><strong class="pers-pos">${esc(money(cashflow.m30Income))}</strong></div>
          <div><span>Debt Alloc / Check</span><strong>${esc(money(rm.debt_check_alloc || 0))}</strong></div>
          <div><span>403(b)+Match / Check</span><strong>${esc(money(rm.retirement_per_check || 0))}</strong></div>
        </div>
        <div class="pers-sheet-group">
          <div class="pers-sheet-group-head">
            <h3>Recent Income Entries</h3>
            <button type="button" class="text-action" id="persAddIncTx">+ Log income</button>
          </div>
          <div class="scroll"><table class="pers-compact-table">
            <thead><tr><th>Date</th><th>Source</th><th>Entity</th><th>Amount</th></tr></thead>
            <tbody>${
              incTxs.length
                ? incTxs
                    .map(
                      (t) => `<tr data-inline-tx="${esc(t.id)}">
                        <td>${esc(fmtShortDay(t.day))}</td>
                        <td>${esc(t.merchant || t.category || "Income")}</td>
                        <td class="dim">${t.entity === "llc" ? "LLC" : "Personal"}</td>
                        <td class="pers-pos">+${esc(money(t.amount))}</td>
                      </tr>`,
                    )
                    .join("")
                : '<tr><td colspan="4" class="dim">No income entries logged yet. Click + Log income to add one.</td></tr>'
            }</tbody>
          </table></div>
        </div>`;
      body.querySelector("#persAddIncTx").onclick = () => openTxModal({ kind: "income", entity: "personal", category: "Paycheck" });
      body.querySelectorAll("[data-inline-tx]").forEach((tr) => {
        tr.onclick = () => {
          const tx = (finData.transactions || []).find((x) => x.id === tr.dataset.inlineTx);
          if (tx) openTxModal(tx);
        };
      });
      return;
    }

    if (finSection === "spend") {
      renderPeerNav(null);
      const cats = (cashflow.categorySpend || []).slice(0, 6);
      const total30 = cashflow.m30PersonalSpend + cashflow.m30LlcSpend;
      const recentExp = (finData.transactions || []).filter((t) => t.kind === "expense").slice(0, 4);
      q("#persStageReadout").textContent = `Personal ${money(cashflow.m30PersonalSpend)} · LLC ${money(cashflow.m30LlcSpend)}`;
      body.innerHTML =
        `<div class="pers-mini-strip">
          <div><span>30d Outflow</span><strong>${esc(money(total30))}</strong></div>
          <div><span>Personal</span><strong>${esc(money(cashflow.m30PersonalSpend))}</strong></div>
          <div><span>LLC</span><strong>${esc(money(cashflow.m30LlcSpend))}</strong></div>
        </div>` +
        barsView(
          cats.map((c) => ({ label: c.category, value: Number(c.amount) })),
          total30,
          "No spending transactions in the last 30 days.",
          false,
        ) +
        (recentExp.length
          ? `<div class="pers-sheet-group">
              <div class="pers-sheet-group-head"><h3>Recent Expenses</h3><button type="button" class="text-action" id="persAddExpTx">+ Log</button></div>
              <table class="pers-compact-table"><tbody>${recentExp
                .map(
                  (t) => `<tr data-inline-tx="${esc(t.id)}">
                    <td class="dim">${esc(fmtShortDay(t.day))}</td>
                    <td>${esc(t.merchant || t.category)}</td>
                    <td class="dim">${esc(t.category)}</td>
                    <td>-${esc(money(t.amount))}</td>
                  </tr>`,
                )
                .join("")}</tbody></table>
            </div>`
          : "");
      const addExp = body.querySelector("#persAddExpTx");
      if (addExp) addExp.onclick = () => openTxModal(null);
      body.querySelectorAll("[data-inline-tx]").forEach((tr) => {
        tr.onclick = () => {
          const tx = (finData.transactions || []).find((x) => x.id === tr.dataset.inlineTx);
          if (tx) openTxModal(tx);
        };
      });
      return;
    }

    if (finSection === "accounts") {
      renderPeerNav(
        [
          { val: "all", label: "All" },
          { val: "assets", label: "Assets" },
          { val: "debt", label: "Debt" },
        ],
        accFilter,
        (v) => {
          accFilter = v;
          renderStage();
        },
      );
      q("#persStageReadout").textContent = `${accounts.length} accounts`;

      const renderGroup = (label, filterFn, isDebt = false) => {
        const list = accounts.filter(filterFn).sort((a, b) => Number(b.balance) - Number(a.balance));
        if (!list.length) return "";
        const sum = list.reduce((s, a) => s + Number(a.balance || 0), 0);
        return `<div class="pers-sheet-group">
          <div class="pers-sheet-group-head"><h3>${esc(label)}</h3><span class="${isDebt ? "pers-neg" : ""}">${esc(money(sum))}</span></div>
          ${list
            .map(
              (a) => `<button type="button" class="pers-acc-row" data-inline-acc="${esc(a.id)}">
                <div class="pers-acc-left">
                  <span class="pers-acc-name">${esc(a.name)}</span>
                  <span class="pers-acc-sub">${esc([a.institution, a.apr ? a.apr + "% APR" : ""].filter(Boolean).join(" · "))}</span>
                </div>
                <span class="pers-acc-bal${a.kind === "debt" ? " pers-neg" : ""}">${a.kind === "debt" ? "-" : ""}${esc(money(a.balance))}</span>
              </button>`,
            )
            .join("")}
        </div>`;
      };

      const assetsHtml =
        renderGroup("Liquid Cash", (a) => a.kind === "cash") +
        renderGroup("Investments & Retirement", (a) => a.kind === "investment" || a.kind === "retirement") +
        renderGroup("Property", (a) => a.kind === "property");
      const debtHtml = renderGroup("Credit Cards & Debt", (a) => a.kind === "debt", true);

      body.innerHTML =
        `<div class="pers-inline-actions">
          <button type="button" class="pers-mini-pill" id="persInlineAddAcc">+ Manual account</button>
          <button type="button" class="pers-mini-pill" id="persInlineConn">Connections</button>
        </div>` +
        (accFilter === "all"
          ? `<div class="pers-grid-2"><div>${assetsHtml || '<p class="dim">No assets.</p>'}</div><div>${debtHtml || '<p class="dim">No debt.</p>'}</div></div>`
          : accFilter === "assets"
            ? assetsHtml || '<p class="dim">No assets.</p>'
            : debtHtml || '<p class="dim">No debt.</p>');

      body.querySelector("#persInlineAddAcc").onclick = () => openAccountModal(null, false);
      body.querySelector("#persInlineConn").onclick = () => openConnectionsModal();
      body.querySelectorAll("[data-inline-acc]").forEach((btn) => {
        btn.onclick = () => {
          const acc = accounts.find((x) => x.id === btn.dataset.inlineAcc);
          if (acc) openAccountModal(acc, false);
        };
      });
      return;
    }

    if (finSection === "cashflow") {
      renderPeerNav(
        [
          { val: "all", label: "All" },
          { val: "personal", label: "Personal" },
          { val: "llc", label: "LLC" },
        ],
        txFilter,
        (v) => {
          txFilter = v;
          renderStage();
        },
      );
      const txs = (finData.transactions || []).filter((t) => txFilter === "all" || t.entity === txFilter);
      q("#persStageReadout").textContent = `${txs.length} transactions`;
      body.innerHTML = `<div class="pers-inline-actions">
          <button type="button" class="pers-mini-pill" id="persInlineAddTx">+ Log transaction</button>
        </div>
        <div class="scroll"><table class="pers-compact-table">
          <thead><tr><th>Date</th><th>Merchant</th><th>Category</th><th>Entity</th><th>Amount</th></tr></thead>
          <tbody>${
            txs.length
              ? txs
                  .map(
                    (t) => `<tr data-inline-tx="${esc(t.id)}">
                      <td class="dim">${esc(fmtShortDay(t.day))}</td>
                      <td>${esc(t.merchant || t.notes || "-")}</td>
                      <td class="dim">${esc(t.category)}</td>
                      <td class="dim">${t.entity === "llc" ? "LLC" : "Personal"}</td>
                      <td class="${t.kind === "income" ? "pers-pos" : ""}">${t.kind === "income" ? "+" : "-"}${esc(money(t.amount))}</td>
                    </tr>`,
                  )
                  .join("")
              : '<tr><td colspan="5" class="dim">No transactions match this filter.</td></tr>'
          }</tbody>
        </table></div>`;
      body.querySelector("#persInlineAddTx").onclick = () => openTxModal(null);
      body.querySelectorAll("[data-inline-tx]").forEach((tr) => {
        tr.onclick = () => {
          const tx = (finData.transactions || []).find((x) => x.id === tr.dataset.inlineTx);
          if (tx) openTxModal(tx);
        };
      });
      return;
    }

    // 10-Yr Roadmap: real roadmap.series chart + withdrawal presets + inline editable retirement/roadmap inputs
    const edu = calcEduRetirement(rm, totals);
    const activeWr =
      Math.abs(edu.wrPct - 4.0) < 0.01 ? "4.0" : Math.abs(edu.wrPct - 3.5) < 0.01 ? "3.5" : Math.abs(edu.wrPct - 3.25) < 0.01 ? "3.25" : "";
    renderPeerNav(
      [
        { val: "4.0", label: "4.0% (25.0x)" },
        { val: "3.5", label: "3.5% (~28.6x)" },
        { val: "3.25", label: "3.25% (~30.8x)" },
      ],
      activeWr,
      (v) => {
        eduRetire.withdrawalRate = Number(v);
        renderFinance();
      },
    );
    const targetCp = roadmap.checkpoints.target;
    q("#persStageReadout").textContent = `Age ${targetCp.age} ${money(targetCp.base, true)} · ${(edu.r * 100).toFixed(1)}% hyp. return`;
    body.innerHTML = `<div class="pers-mini-strip pers-mini-strip-4">
        <div><span>FI Target (${edu.multiple.toFixed(1)}x)</span><strong>${esc(money(edu.targetNumber, true))}</strong><small>${esc(money(edu.annualSpend, true))}/yr ÷ ${edu.wrPct}%</small></div>
        <div><span>Coast FI (Age ${esc(rm.target_age)})</span><strong>${esc(money(edu.coastFi, true))}</strong><small>${edu.yrs > 0 && edu.r > 0 ? `At ${(edu.r * 100).toFixed(1)}% return` : "No discount"}</small></div>
        <div><span>Age 35 Base</span><strong class="pers-pos">${esc(money(roadmap.checkpoints.age35.base, true))}</strong><small>Debt-free ${esc(rm.debt_free_date)}</small></div>
        <div><span>Age ${esc(targetCp.age)} Base</span><strong class="pers-pos">${esc(money(targetCp.base, true))}</strong><small>Low ${esc(money(targetCp.low, true))} · High ${esc(money(targetCp.high, true))}</small></div>
      </div>
      ${roadmapChartSvg(roadmap.series)}
      <div class="pers-inline-actions">
        <button type="button" class="pers-mini-pill" id="persMoreRmAssump">Edit assumptions</button>
      </div>`;

    body.querySelector("#persMoreRmAssump").onclick = () => openRoadmapModal(rm);
  }

  function renderFinance() {
    if (!finData) return;
    const { totals, accounts, roadmapSettings: rm, alpaca, cashflow, simplefin, stripe } = finData;
    const secIdx = Math.max(0, FIN_SECTIONS.findIndex((s) => s.id === finSection));
    const debts = accounts
      .filter((a) => a.kind === "debt" && Number(a.balance) > 0)
      .sort((a, b) => (Number(b.apr) || 0) - (Number(a.apr) || 0) || Number(b.balance) - Number(a.balance));
    const total30Spend = cashflow.m30PersonalSpend + cashflow.m30LlcSpend;
    const totalAssets = totals.cash + totals.investment + totals.retirement;
    const edu = calcEduRetirement(rm, totals);

    container.querySelectorAll("[data-fin-sec]").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.dataset.finSec === finSection));
    });
    const net30 = cashflow.m30Income - total30Spend;
    q("#persNavDebt").textContent = `${debts.length} cards`;
    q("#persNavIncome").textContent = money(cashflow.m30Income, true);
    q("#persNavSpend").textContent = money(total30Spend, true);
    q("#persNavAccounts").textContent = `${accounts.length}`;
    q("#persNavCashflow").textContent = `${net30 >= 0 ? "+" : "-"}${money(Math.abs(net30), true)}`;
    q("#persNavRoadmap").textContent = money(edu.targetNumber, true);
    q("#persFinCounter").textContent = `${secIdx + 1} / ${FIN_SECTIONS.length}`;
    q("#persFinPrev").disabled = secIdx === 0;
    q("#persFinNext").disabled = secIdx === FIN_SECTIONS.length - 1;

    q("#persFinSummary").innerHTML = [
      ["Core Net Worth", money(totals.coreNw), totals.coreNw < 0 ? "pers-neg" : "pers-pos"],
      ["Liquid Cash", money(totals.cash), ""],
      ["Total Debt", money(totals.debt), totals.debt > 0 ? "pers-neg" : "pers-pos"],
      ["30d Spend", money(total30Spend), ""],
    ]
      .map(
        ([k, v, cls]) => `<div class="pers-snap-row">
          <span class="pers-snap-k">${esc(k)}</span>
          <strong class="pers-snap-v ${cls}">${esc(v)}</strong>
        </div>`,
      )
      .join("");

    const topDebt = debts[0];
    const prioEl = q("#persFinPriority");
    if (topDebt) {
      const moInt = (Number(topDebt.balance) * ((Number(topDebt.apr) || 0) / 100)) / 12;
      prioEl.innerHTML = `<div class="pers-aside-head"><h3 class="pers-neg">Payoff Priority #1</h3><span class="dim">${topDebt.apr ? topDebt.apr + "% APR" : ""}</span></div>
        <p class="pers-context-copy"><strong>${esc(topDebt.name)}</strong></p>
        <p class="pers-context-copy">${esc(money(topDebt.balance))}${moInt >= 1 ? ` · ~${esc(money(moInt))}/mo` : ""}</p>`;
    } else {
      prioEl.innerHTML = `<div class="pers-aside-head"><h3 class="pers-pos">Debt Status</h3></div><p class="pers-context-copy">No active card debt balances.</p>`;
    }

    const ctxEl = q("#persFinContext");
    if (finSection === "roadmap") {
      ctxEl.hidden = false;
      ctxEl.innerHTML = `<div class="pers-aside-head"><h3>Not Modeled</h3></div>
        <div class="pers-caveat-tags"><span>Taxes</span><span>Healthcare</span><span>Fees</span><span>Inflation</span><span>Sequence Risk</span></div>`;
    } else {
      ctxEl.hidden = true;
      ctxEl.innerHTML = "";
    }

    renderStage();
  }

  function openAccountsSheet() {
    if (!finData) return;
    const { accounts, simplefin, stripe } = finData;
    const renderGroup = (label, filterFn, isDebt = false) => {
      const list = accounts
        .filter(filterFn)
        .sort((a, b) => Number(b.balance) - Number(a.balance));
      if (!list.length) return "";
      const sum = list.reduce((s, a) => s + Number(a.balance || 0), 0);
      return `<div class="pers-sheet-group">
        <div class="pers-sheet-group-head">
          <h3>${esc(label)}</h3>
          <span class="${isDebt ? "pers-neg" : ""}">${esc(money(sum))}</span>
        </div>
        ${list
          .map(
            (a) => `<button type="button" class="pers-acc-row" data-sheet-acc="${esc(a.id)}">
              <div class="pers-acc-left">
                <span class="pers-acc-name">${esc(a.name)}</span>
                <span class="pers-acc-sub">${esc(
                  [
                    a.institution,
                    a.sync_source === "simplefin"
                      ? "SimpleFIN"
                      : a.sync_source === "alpaca"
                        ? "Alpaca"
                        : a.sync_source === "stripe"
                          ? "Stripe"
                          : "Manual",
                    a.apr ? a.apr + "% APR" : "",
                  ]
                    .filter(Boolean)
                    .join(" · "),
                )}</span>
              </div>
              <span class="pers-acc-bal${a.kind === "debt" ? " pers-neg" : ""}">${a.kind === "debt" ? "-" : ""}${esc(money(a.balance))}</span>
            </button>`,
          )
          .join("")}
      </div>`;
    };

    const leftCol =
      renderGroup("Liquid Cash", (a) => a.kind === "cash") +
      renderGroup(
        "Investments & Retirement",
        (a) => a.kind === "investment" || a.kind === "retirement",
      );
    const rightCol =
      renderGroup("Credit Cards & Debt", (a) => a.kind === "debt", true) +
      renderGroup("Property", (a) => a.kind === "property");

    const connSummary = [
      `SimpleFIN: ${simplefin?.connected ? "Connected" : "Off"}`,
      `Stripe: ${stripe?.connected ? "Connected" : "Off"}`,
    ].join(" · ");

    modal(
      "Accounts",
      `<div class="pers-grid-2">
        <div>${leftCol || '<p class="dim">No cash or investment accounts.</p>'}</div>
        <div>${rightCol || '<p class="dim">No debt balances.</p>'}</div>
       </div>
       <div class="pers-sheet-foot">
        <span class="dim">${esc(connSummary)}</span>
        <div class="pers-sheet-foot-actions">
         <button type="button" class="text-action" id="sheetOpenConnections">Connections</button>
         <button type="button" class="text-action" id="sheetAddAccount">+ Manual</button>
        </div>
       </div>`,
      true,
    );

    const detail = document.querySelector("#detail");
    detail.querySelectorAll("[data-sheet-acc]").forEach((btn) => {
      btn.onclick = () => {
        const acc = finData.accounts.find((x) => x.id === btn.dataset.sheetAcc);
        if (acc) openAccountModal(acc, true);
      };
    });
    detail.querySelector("#sheetOpenConnections").onclick = () => openConnectionsModal();
    detail.querySelector("#sheetAddAccount").onclick = () => openAccountModal(null, true);
  }

  function openConnectionsModal() {
    const sfConnected = !!finData?.simplefin?.connected;
    const stripeConnected = !!finData?.stripe?.connected;
    modal(
      "Bank & Revenue Connections",
      `<div class="pers-sheet-group">
        <div class="pers-sheet-group-head">
         <h3>SimpleFIN Bridge (Banks &amp; Cards)</h3>
         <span class="${sfConnected ? "pers-pos" : "dim"}">${sfConnected ? "Connected" : "Not connected"}</span>
        </div>
        <p class="dim">Syncs Chase, Citi, U.S. Bank, and savings accounts. Fidelity blocks MX/SimpleFIN (tap Fidelity 403(b) in Accounts for 1-tap manual updates).</p>
        <form id="connSfForm">
         <label>SimpleFIN Setup Token
          <input name="setupToken" placeholder="Paste Base64 setup token to connect or reconnect..." />
         </label>
         <div class="modal-actions">
          <button type="submit" class="primary glass-pill"><span>${sfConnected ? "Reconnect SimpleFIN" : "Connect SimpleFIN"}</span></button>
          ${sfConnected ? '<button type="button" class="text-action" id="connSfDisconnect">Disconnect</button>' : ""}
         </div>
        </form>
       </div>

       <div class="pers-sheet-group">
        <div class="pers-sheet-group-head">
         <h3>Stripe (Monos Pros Monon)</h3>
         <span class="${stripeConnected ? "pers-pos" : "dim"}">${stripeConnected ? "Connected" : "Not connected"}</span>
        </div>
        <p class="dim">SimpleFIN doesn&rsquo;t support Stripe directly. Connect Stripe natively with a read-only Restricted Key (Balance + Balance Transactions read access) from Stripe Dashboard &rarr; Developers &rarr; API keys.</p>
        <form id="connStripeForm">
         <label>Stripe Restricted Key
          <input name="apiKey" type="password" placeholder="rk_live_..." autocomplete="off" />
         </label>
         <div class="modal-actions">
          <button type="submit" class="primary glass-pill"><span>${stripeConnected ? "Update Stripe Key" : "Connect Stripe"}</span></button>
          ${stripeConnected ? '<button type="button" class="text-action" id="connStripeDisconnect">Disconnect</button>' : ""}
         </div>
        </form>
       </div>`,
    );

    const detail = document.querySelector("#detail");
    const sfForm = detail.querySelector("#connSfForm");
    save(sfForm, async (d) => {
      const setupToken = String(d.get("setupToken") || "").trim();
      if (!setupToken) throw new Error("Paste a SimpleFIN setup token.");
      await api("personal-simplefin-claim", { setupToken });
      dialog.close();
      await refreshFinance(false);
    });
    const sfDisc = detail.querySelector("#connSfDisconnect");
    if (sfDisc) {
      sfDisc.onclick = guarded(async () => {
        await api("personal-simplefin-disconnect");
        dialog.close();
        await refreshFinance(false);
      });
    }

    const stForm = detail.querySelector("#connStripeForm");
    save(stForm, async (d) => {
      const apiKey = String(d.get("apiKey") || "").trim();
      if (!apiKey) throw new Error("Paste your Stripe Restricted Key.");
      await api("personal-stripe-connect", { apiKey });
      dialog.close();
      await refreshFinance(false);
    });
    const stDisc = detail.querySelector("#connStripeDisconnect");
    if (stDisc) {
      stDisc.onclick = guarded(async () => {
        await api("personal-stripe-disconnect");
        dialog.close();
        await refreshFinance(false);
      });
    }
  }

  function openCashflowSheet() {
    if (!finData) return;
    function buildTable(filter) {
      const txs = (finData.transactions || []).filter((t) => {
        if (filter === "all") return true;
        if (filter === "llc") return t.entity === "llc";
        if (filter === "personal") return t.entity === "personal";
        return t.kind === filter;
      });
      return `<thead><tr><th>Date</th><th>Merchant</th><th>Category</th><th>Entity</th><th>Amount</th></tr></thead><tbody>${
        txs.length
          ? txs
              .map(
                (t) => `<tr data-tx="${esc(t.id)}">
                  <td data-label="Date">${esc(t.day)}</td>
                  <td data-label="Merchant">${esc(t.merchant || t.notes || "-")}</td>
                  <td data-label="Category">${esc(t.category)}</td>
                  <td data-label="Entity">${t.entity === "llc" ? "LLC" : "Personal"}</td>
                  <td data-label="Amount" class="${t.kind === "income" ? "pers-pos" : ""}">${t.kind === "income" ? "+" : "-"}${esc(money(t.amount))}</td>
                </tr>`,
              )
              .join("")
          : '<tr class="empty-row"><td colspan="5">No transactions match this filter.</td></tr>'
      }</tbody>`;
    }

    const { cashflow } = finData;
    modal(
      "Cashflow",
      `<div class="pers-mini-kpis">
        <div><span>30d Income</span><strong class="pers-pos">${esc(money(cashflow.m30Income))}</strong></div>
        <div><span>30d Personal</span><strong>${esc(money(cashflow.m30PersonalSpend))}</strong></div>
        <div><span>30d LLC</span><strong>${esc(money(cashflow.m30LlcSpend))}</strong></div>
        <div><span>YTD Deductible</span><strong>${esc(money(cashflow.ytdLlcDeductible))}</strong></div>
       </div>
       <div class="toolbar">
        <div class="quiet-group" role="group" aria-label="Cashflow filter">
         <button type="button" data-sheet-txf="all" aria-pressed="${txFilter === "all"}">All</button>
         <button type="button" data-sheet-txf="llc" aria-pressed="${txFilter === "llc"}">LLC</button>
         <button type="button" data-sheet-txf="personal" aria-pressed="${txFilter === "personal"}">Personal</button>
         <button type="button" data-sheet-txf="income" aria-pressed="${txFilter === "income"}">Income</button>
         <button type="button" data-sheet-txf="expense" aria-pressed="${txFilter === "expense"}">Expenses</button>
        </div>
        <div class="toolbar-actions">
         <button type="button" class="text-action" id="sheetAddTx">+ Log</button>
        </div>
       </div>
       <div class="scroll"><table id="persSheetTxTable">${buildTable(txFilter)}</table></div>`,
      true,
    );

    const detail = document.querySelector("#detail");
    const wireRows = () => {
      detail.querySelectorAll("[data-tx]").forEach((tr) => {
        tr.onclick = () => {
          const tx = (finData.transactions || []).find((x) => x.id === tr.dataset.tx);
          if (tx) openTxModal(tx);
        };
      });
    };
    wireRows();
    detail.querySelectorAll("[data-sheet-txf]").forEach((btn) => {
      btn.onclick = () => {
        txFilter = btn.dataset.sheetTxf;
        detail.querySelectorAll("[data-sheet-txf]").forEach((b) =>
          b.setAttribute("aria-pressed", String(b.dataset.sheetTxf === txFilter)),
        );
        detail.querySelector("#persSheetTxTable").innerHTML = buildTable(txFilter);
        wireRows();
      };
    });
    detail.querySelector("#sheetAddTx").onclick = () => openTxModal(null);
  }

  function openRoadmapSheet() {
    if (!finData) return;
    const { roadmap, roadmapSettings: rm } = finData;
    const rows = roadmap.series
      .map(
        (s) => `<tr>
          <td>Age ${s.age} (${s.year})</td>
          <td>${esc(s.phase)}</td>
          <td>${esc(money(s.debt, true))}</td>
          <td>${esc(money(s.coreNw, true))}</td>
          <td class="dim">${esc(money(s.lowCoreNw, true))} &ndash; ${esc(money(s.highCoreNw, true))}</td>
        </tr>`,
      )
      .join("");

    modal(
      "10-Year Financial Roadmap",
      `<div class="pers-sheet-group">
        ${roadmapChartSvg(roadmap.series)}
       </div>
       <div class="pers-sheet-group">
        <div class="pers-sheet-group-head"><h3>Operating Rules</h3><button type="button" class="text-action" id="persEditRoadmapInSheet">Edit assumptions</button></div>
        <ul class="pers-rules-list">${roadmap.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
       </div>
       <div class="scroll"><table class="pers-compact-table">
        <thead><tr><th>Milestone</th><th>Phase</th><th>Debt</th><th>Base Core NW</th><th>Low &ndash; High</th></tr></thead>
        <tbody>${rows}</tbody>
       </table></div>`,
      true,
    );
    const editBtn = document.querySelector("#persEditRoadmapInSheet");
    if (editBtn) editBtn.onclick = () => openRoadmapModal(rm);
  }

  function openAccountModal(acc, fromAccountsSheet = false) {
    const isNew = !acc;
    modal(
      isNew ? "Add account" : acc.name,
      `${fromAccountsSheet ? '<button type="button" class="modal-back" id="backToAccounts">&larr; Accounts</button>' : ""}
      <form>
        <label>Name<input name="name" required maxlength="80" value="${esc(acc?.name || "")}"></label>
        <div class="pair">
          <label>Kind<select name="kind">
            <option value="cash">Cash</option>
            <option value="investment">Investment</option>
            <option value="retirement">Retirement</option>
            <option value="debt">Debt / Card</option>
            <option value="property">Property / Gear</option>
          </select></label>
          <label>Balance ($)<input name="balance" type="number" step="0.01" required value="${esc(acc?.balance ?? 0)}"></label>
        </div>
        <div class="pair">
          <label>Institution<input name="institution" maxlength="80" value="${esc(acc?.institution || "")}"></label>
          <label>APR (%)<input name="apr" type="number" step="0.01" value="${esc(acc?.apr ?? 0)}"></label>
        </div>
        <label>Notes<input name="notes" maxlength="300" value="${esc(acc?.notes || "")}"></label>
        <div class="modal-actions">
          <button class="primary glass-pill"><span>Save account</span></button>
          ${!isNew ? '<button type="button" class="text-action" id="delAccBtn">Delete</button>' : ""}
        </div>
      </form>`,
    );
    const backBtn = document.querySelector("#backToAccounts");
    if (backBtn) backBtn.onclick = () => openAccountsSheet();
    const f = document.querySelector("#detail form");
    f.elements.kind.value = acc?.kind || "cash";
    save(f, async (d) => {
      await api("personal-account-save", {
        id: acc?.id || "",
        name: d.get("name"),
        kind: d.get("kind"),
        balance: Number(d.get("balance")),
        institution: d.get("institution"),
        apr: Number(d.get("apr") || 0),
        notes: d.get("notes"),
      });
      dialog.close();
      await refreshFinance(false);
    });
    const delBtn = document.querySelector("#delAccBtn");
    if (delBtn) {
      delBtn.onclick = guarded(async () => {
        await api("personal-account-delete", { id: acc.id });
        dialog.close();
        await refreshFinance(false);
      });
    }
  }

  function openTxModal(tx) {
    const isNew = !tx;
    const today = finData?.today || new Date().toISOString().slice(0, 10);
    modal(
      isNew ? "Log transaction" : "Edit transaction",
      `<form>
        <div class="pair">
          <label>Date<input name="day" type="date" required value="${esc(tx?.day || today)}"></label>
          <label>Amount ($)<input name="amount" type="number" step="0.01" min="0.01" required value="${esc(tx?.amount ?? "")}"></label>
        </div>
        <div class="pair">
          <label>Type<select name="kind">
            <option value="expense">Expense</option>
            <option value="income">Income</option>
            <option value="debt_payment">Debt payment</option>
            <option value="investment">Investment</option>
            <option value="transfer">Transfer</option>
          </select></label>
          <label>Entity<select name="entity">
            <option value="personal">Personal</option>
            <option value="llc">Monos Pros Monon LLC</option>
          </select></label>
        </div>
        <div class="pair">
          <label>Category<input name="category" maxlength="60" value="${esc(tx?.category || "General")}" placeholder="Groceries, Festivals, Software..."></label>
          <label>Merchant<input name="merchant" maxlength="120" value="${esc(tx?.merchant || "")}"></label>
        </div>
        <label>Notes<input name="notes" maxlength="300" value="${esc(tx?.notes || "")}"></label>
        <div class="modal-actions">
          <button class="primary glass-pill"><span>Save</span></button>
          ${!isNew ? '<button type="button" class="text-action" id="delTxBtn">Delete</button>' : ""}
        </div>
      </form>`,
    );
    const f = document.querySelector("#detail form");
    f.elements.kind.value = tx?.kind || "expense";
    f.elements.entity.value = tx?.entity || "personal";
    save(f, async (d) => {
      await api("personal-tx-save", {
        id: tx?.id || "",
        day: d.get("day"),
        amount: Number(d.get("amount")),
        kind: d.get("kind"),
        entity: d.get("entity"),
        category: d.get("category"),
        merchant: d.get("merchant"),
        notes: d.get("notes"),
      });
      dialog.close();
      await refreshFinance(false);
    });
    const delBtn = document.querySelector("#delTxBtn");
    if (delBtn) {
      delBtn.onclick = guarded(async () => {
        await api("personal-tx-delete", { id: tx.id });
        dialog.close();
        await refreshFinance(false);
      });
    }
  }

  function openRoadmapModal(rm) {
    modal(
      "Roadmap Assumptions",
      `<form>
        <div class="pair">
          <label>Current age<input name="current_age" type="number" value="${esc(rm.current_age)}"></label>
          <label>Target age<input name="target_age" type="number" value="${esc(rm.target_age)}"></label>
        </div>
        <div class="pair">
          <label>Debt-free target<input name="debt_free_date" type="date" value="${esc(rm.debt_free_date)}"></label>
          <label>Cash floor ($)<input name="cash_floor" type="number" step="1" value="${esc(rm.cash_floor)}"></label>
        </div>
        <div class="pair">
          <label>Emergency reserve ($)<input name="emergency_target" type="number" step="100" value="${esc(rm.emergency_target)}"></label>
          <label>Monthly burn ($)<input name="monthly_burn" type="number" step="50" value="${esc(rm.monthly_burn)}"></label>
        </div>
        <div class="pair">
          <label>Debt-payoff alloc/check ($)<input name="debt_check_alloc" type="number" step="50" value="${esc(rm.debt_check_alloc)}"></label>
          <label>Post-debt invest/check ($)<input name="post_debt_alloc" type="number" step="50" value="${esc(rm.post_debt_alloc)}"></label>
        </div>
        <div class="pair">
          <label>Off-check VOO ($)<input name="off_check_voo" type="number" step="25" value="${esc(rm.off_check_voo)}"></label>
          <label>403(b)+match/check ($)<input name="retirement_per_check" type="number" step="1" value="${esc(rm.retirement_per_check)}"></label>
        </div>
        <div class="pair">
          <label>Base return (e.g. 0.07)<input name="return_base" type="number" step="0.005" value="${esc(rm.return_base)}"></label>
          <label>LLC tax rate (e.g. 0.28)<input name="tax_rate" type="number" step="0.01" value="${esc(rm.tax_rate)}"></label>
        </div>
        <div class="modal-actions"><button class="primary glass-pill"><span>Save roadmap</span></button></div>
      </form>`,
    );
    const f = document.querySelector("#detail form");
    save(f, async (d) => {
      await api("personal-roadmap-save", {
        current_age: Number(d.get("current_age")),
        target_age: Number(d.get("target_age")),
        debt_free_date: d.get("debt_free_date"),
        cash_floor: Number(d.get("cash_floor")),
        emergency_target: Number(d.get("emergency_target")),
        monthly_burn: Number(d.get("monthly_burn")),
        debt_check_alloc: Number(d.get("debt_check_alloc")),
        post_debt_alloc: Number(d.get("post_debt_alloc")),
        off_check_voo: Number(d.get("off_check_voo")),
        retirement_per_check: Number(d.get("retirement_per_check")),
        return_base: Number(d.get("return_base")),
        tax_rate: Number(d.get("tax_rate")),
      });
      dialog.close();
      await refreshFinance(false);
    });
  }

  /* ==================== HABITS (AUTO-FED BY JOURNAL -> WIDE CENTER MODALS) ==================== */

  async function ensureHabitsData(force = false) {
    if (!habData || force) {
      habData = await api("personal-habits", {});
    }
    updateJournalHabitPills();
    return habData;
  }

  function updateJournalHabitPills() {
    if (!habData) return;
    const { habits, journalStreak } = habData;
    const meta = q("#persHabitsMeta");
    if (meta) meta.textContent = `${habits.length} tracked · ${journalStreak}d streak · journal mentions`;
  }

  async function openHabitsSheet() {
    await ensureHabitsData();
    const {
      habits,
      journalStreak,
      journalDays30,
      totalJournalDays,
      weeklyScore,
    } = habData;

    const topLift = habits.reduce(
      (best, h) => ((h.baseline?.clarityLift || -99) > (best?.baseline?.clarityLift || -99) ? h : best),
      null,
    );

    const kpisHtml = `<div class="pers-mini-kpis">
      <div><span>Journaled (30d)</span><strong>${journalDays30}/30</strong></div>
      <div><span>Journal Streak</span><strong>${journalStreak}d</strong></div>
      <div><span>7-Day Activity</span><strong>${weeklyScore}%</strong></div>
      <div><span>Top Clarity Lift</span><strong>${topLift?.baseline ? `+${Math.round(topLift.baseline.clarityLift)}%` : `${habits.length}`}</strong></div>
    </div>`;

    const cardsHtml = `<div class="pers-habit-grid pers-habit-grid-modal">${habits
      .map((h) => {
        const dots = (h.last14 || [])
          .map(
            (d) =>
              `<span class="pers-hab-dot${d.done ? " is-on" : ""}" title="${esc(fmtShortDay(d.day))}${d.done ? " · detected" : ""}"></span>`,
          )
          .join("");
        const liftTxt = h.baseline?.clarityLift > 0 ? ` · +${Math.round(h.baseline.clarityLift)}%` : "";
        const quote = h.latestMatch
          ? `<p class="pers-hab-quote"><span>${esc(fmtShortDay(h.latestMatch.day))}</span> &ldquo;${esc(h.latestMatch.snippet)}&rdquo;</p>`
          : `<p class="pers-hab-quote dim">No 90d hits${h.baseline ? ` · ${h.baseline.allTimeDays}d total` : ""}</p>`;
        return `<button type="button" class="pers-habit-card pers-hab-auto${h.doneToday ? " is-done" : ""}" data-inspect-hab="${esc(h.id)}">
          <div class="pers-hab-top">
            <div class="pers-hab-head-text">
              <div class="pers-hab-name">${esc(h.name)}</div>
              <div class="pers-hab-meta">${h.days90}/90d${liftTxt}</div>
            </div>
            <div class="pers-hab-dots" aria-hidden="true">${dots}</div>
          </div>
          ${quote}
        </button>`;
      })
      .join("")}</div>`;

    modal(
      "Journal-Tracked Habits",
      `${kpisHtml}
       ${cardsHtml}`,
      true,
    );

    const detail = document.querySelector("#detail");
    detail.querySelectorAll("[data-inspect-hab]").forEach((btn) => {
      btn.onclick = () => {
        const h = habData.habits.find((x) => x.id === btn.dataset.inspectHab);
        if (h) openHabitDetailModal(h);
      };
    });
  }

  async function openHeatmapSheet() {
    await ensureHabitsData();
    const { heatmap, correlation } = habData;
    const cellsHtml = heatmap
      .map((cell) => {
        const lvl =
          cell.done >= 4
            ? 4
            : cell.done === 3
              ? 3
              : cell.done === 2
                ? 2
                : cell.done >= 1 || cell.entryCount > 0
                  ? 1
                  : 0;
        return `<button type="button" class="pers-hm-cell lvl-${lvl}" data-modal-hm-day="${esc(cell.day)}" title="${esc(cell.day)} · ${cell.matched.length ? cell.matched.join(", ") : cell.entryCount ? "Journaled" : "No entry"}"></button>`;
      })
      .join("");

    const corrHtml =
      correlation.highHabitDays >= 3 && correlation.lowHabitDays >= 3
        ? `<div class="pers-corr-box"><span><strong>2+ habits (${correlation.highHabitDays}d):</strong> ${esc(money(correlation.highAvgSpend))}/day avg spend</span><span><strong>0&ndash;1 habits (${correlation.lowHabitDays}d):</strong> ${esc(money(correlation.lowAvgSpend))}/day avg spend</span></div>`
        : '<div class="pers-corr-box"><span class="dim">Click any square to inspect detected habits for that day.</span></div>';

    modal(
      "90-Day Consistency",
      `<div class="pers-heatmap">${cellsHtml}</div>
       <div id="persHmDayDetail" class="pers-sheet-group"></div>
       ${corrHtml}`,
      true,
    );

    const detail = document.querySelector("#detail");
    detail.querySelectorAll("[data-modal-hm-day]").forEach((btn) => {
      btn.onclick = () => {
        const cell = heatmap.find((x) => x.day === btn.dataset.modalHmDay);
        if (!cell) return;
        detail.querySelector("#persHmDayDetail").innerHTML = `
          <div class="pers-sheet-group-head">
            <h3>${esc(fmtDay(cell.day))}</h3>
            <span class="dim">${cell.entryCount} ${cell.entryCount === 1 ? "entry" : "entries"}${cell.spend ? " · " + esc(money(cell.spend)) + " spend" : ""}</span>
          </div>
          ${
            cell.matched.length
              ? `<div class="pers-day-tags">${cell.matched.map((n) => `<span class="pers-day-tag">${esc(n)}</span>`).join("")}</div>`
              : '<p class="dim">No habit triggers detected on this day.</p>'
          }`;
      };
    });
  }

  async function openProfile5yrSheet() {
    await ensureHabitsData();
    const p = habData.profile5yr;
    if (!p) {
      modal("5-Year Journal Profile", '<p class="dim">No multi-year profile computed yet.</p>', true);
      return;
    }
    const rows = (habData.habits || [])
      .map((h) => {
        const b = h.baseline;
        if (!b) return "";
        const r90 = Math.round((h.days90 / 90) * 100);
        const delta = Math.round(r90 - b.allTimeRate);
        const deltaStr = delta >= 0 ? `+${delta}%` : `${delta}%`;
        const cls = delta < -8 ? "pers-neg" : delta > 5 ? "pers-pos" : "dim";
        return `<tr>
          <td><strong>${esc(h.name)}</strong></td>
          <td>${h.days90}d (${r90}%)</td>
          <td>${b.days12m}d (${b.rate12m}%)</td>
          <td>${b.allTimeDays}d (${b.allTimeRate}%)</td>
          <td class="${cls}">${deltaStr}</td>
          <td class="pers-pos">+${b.clarityLift}%</td>
        </tr>`;
      })
      .join("");

    const w = p.watch;
    const watchHtml = w
      ? `<div class="pers-sheet-group">
          <div class="pers-sheet-group-head"><h3>Watch Signals</h3><span class="dim">90d · 12m · 5-Yr All-Time</span></div>
          <div class="pers-mini-kpis">
           <div><span>Caffeine / Coffee</span><strong>${w.caffeine.days90}d</strong><small class="dim">${w.caffeine.days12m}d (12m) · ${w.caffeine.allTime}d total</small></div>
           <div><span>Alcohol</span><strong>${w.alcohol.days90}d</strong><small class="dim">${w.alcohol.days12m}d (12m) · ${w.alcohol.allTime}d total</small></div>
           <div><span>Fatigue / Racing Mind</span><strong>${w.fatigue.days90}d</strong><small class="dim">${w.fatigue.days12m}d (12m) · ${w.fatigue.allTime}d total</small></div>
          </div>
         </div>`
      : "";

    modal(
      "5-Year Behavioral Profile (Journals #1 - #6)",
      `<p class="dim">${esc(p.spanStart)} to ${esc(p.spanEnd)} · ${p.totalEntries.toLocaleString("en-US")} entries · ${p.totalDays.toLocaleString("en-US")} days · ${p.totalWords.toLocaleString("en-US")} words.</p>
       <div class="scroll"><table class="pers-compact-table">
        <thead><tr><th>Habit</th><th>Last 90d</th><th>Last 12m</th><th>5-Yr All-Time</th><th>90d Drift</th><th>Clarity Lift</th></tr></thead>
        <tbody>${rows}</tbody>
       </table></div>
       ${watchHtml}`,
      true,
    );
  }

  function openHabitDetailModal(h) {
    const matchesHtml = (h.matches || []).length
      ? `<div class="pers-hab-matches">${h.matches
          .map(
            (m) => `<div class="pers-hab-match-row">
              <span class="dim">${esc(fmtShortDay(m.day))}${m.entry_time ? " · " + esc(m.entry_time) : ""}</span>
              <p>${esc(m.snippet)}</p>
            </div>`,
          )
          .join("")}</div>`
      : '<p class="dim">No journal mentions matched in the last 90 days yet.</p>';

    const baselineMeta = h.baseline
      ? `${h.days90}d (90d) · ${h.baseline.days12m}d (12m) · ${h.baseline.allTimeDays}d all-time · +${h.baseline.clarityLift}% clarity lift`
      : `${h.days30}/30d · ${h.streak}d streak`;

    modal(
      h.name,
      `<button type="button" class="modal-back" id="backToHabits">&larr; Habits</button>
       <div class="pers-sheet-group">
        <div class="pers-sheet-group-head">
         <h3>Matched Journal Moments (90d)</h3>
         <span class="dim">${esc(baselineMeta)}</span>
        </div>
        ${matchesHtml}
       </div>
       <form id="editHabForm">
        <label>Habit name<input name="name" required maxlength="60" value="${esc(h.name)}"></label>
        <label>Journal trigger keywords (comma-separated)
         <textarea name="keywords" rows="3" maxlength="500">${esc(h.hint || h.unit || "")}</textarea>
        </label>
        <div class="modal-actions">
         <button class="primary glass-pill"><span>Save triggers</span></button>
         <button type="button" class="text-action" id="delHabBtn">Remove</button>
        </div>
       </form>`,
    );
    document.querySelector("#backToHabits").onclick = () => openHabitsSheet();
    const f = document.querySelector("#editHabForm");
    save(f, async (d) => {
      await api("personal-habit-save", {
        id: h.id,
        name: d.get("name"),
        kind: "binary",
        unit: d.get("keywords"),
        target: 1,
        direction: "at_least",
        step: 1,
        sort_order: h.sort_order || 10,
      });
      await ensureHabitsData(true);
      await openHabitsSheet();
    });
    document.querySelector("#delHabBtn").onclick = guarded(async () => {
      await api("personal-habit-delete", { id: h.id });
      await ensureHabitsData(true);
      await openHabitsSheet();
    });
  }

  function openHabitModal() {
    modal(
      "Track Habit from Journal",
      `<button type="button" class="modal-back" id="backToHabitsNew">&larr; Habits</button>
       <form>
        <p class="dim">Just mention these words naturally in your Journal or Google Doc. It will backfill across your past 90 days immediately.</p>
        <label>Habit name<input name="name" required maxlength="60" placeholder="e.g. Meditation, Cold Plunge, Outreach"></label>
        <label>Journal keywords (comma-separated)<input name="keywords" required maxlength="120" placeholder="e.g. meditated, prayed, silence"></label>
        <div class="modal-actions"><button class="primary glass-pill"><span>Add &amp; scan journal</span></button></div>
      </form>`,
    );
    document.querySelector("#backToHabitsNew").onclick = () => openHabitsSheet();
    const f = document.querySelector("#detail form");
    save(f, async (d) => {
      await api("personal-habit-save", {
        name: d.get("name"),
        kind: "binary",
        unit: d.get("keywords"),
        target: 1,
        direction: "at_least",
        step: 1,
        sort_order: 20,
      });
      await ensureHabitsData(true);
      await openHabitsSheet();
    });
  }

  /* ==================== JOURNAL (TWO-WAY GOOGLE DOC SYNC) ==================== */

  async function harnessFetch(path, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (opts.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
    if (harnessState.csrfToken && opts.method && opts.method !== "GET") {
      headers["X-Phone-CSRF"] = harnessState.csrfToken;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 65000);
    try {
      const res = await fetch(`${HARNESS_BASE}${path}`, {
        method: opts.method || "GET",
        credentials: "include",
        headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, data };
    } finally {
      clearTimeout(timer);
    }
  }

  async function checkHarnessConnection() {
    harnessState.status = "checking";
    harnessState.error = "";
    renderHarnessControls();
    if (jrnFilter === "harness") renderJournal();
    try {
      const sess = await harnessFetch("/api/v1/session", { timeoutMs: 4500 });
      if (sess.ok && sess.data?.csrf_token) {
        harnessState.csrfToken = sess.data.csrf_token;
        harnessState.actorId = sess.data.actor_id || "mpm-owner";
        const health = await harnessFetch("/api/v1/health", { timeoutMs: 4500 });
        harnessState.codingEnabled = !!health.data?.agentic_coding_enabled;
        harnessState.status = "connected";
      } else if (sess.status === 401 || sess.status === 403) {
        harnessState.csrfToken = "";
        harnessState.status = "locked";
      } else {
        harnessState.status = "offline";
        harnessState.error = sess.data?.error?.message || `HTTP ${sess.status}`;
      }
    } catch {
      harnessState.csrfToken = "";
      harnessState.status = "offline";
    }
    renderHarnessControls();
    if (jrnFilter === "harness") renderJournal();
  }

  function renderHarnessControls() {
    const badge = q("#persHarnessBadge");
    const form = q("#persHarnessForm");
    const locked = q("#persHarnessLocked");
    const offline = q("#persHarnessOffline");
    if (!badge) return;

    container.querySelectorAll("[data-hrn-action]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.hrnAction === harnessState.actionMode)),
    );

    if (harnessState.status === "connected") {
      badge.textContent = harnessState.codingEnabled
        ? "Connected · Live AI Coding"
        : "Connected · Pilot Only";
      badge.dataset.state = "connected";
      form.hidden = false;
      locked.hidden = true;
      offline.hidden = true;
      const sendBtn = q("#persHarnessSend");
      sendBtn.disabled = harnessState.busy;
      sendBtn.querySelector("span").textContent = harnessState.busy
        ? "Running..."
        : harnessState.actionMode === "coding"
          ? "Run Coding Prompt"
          : "Run Harness Pilot";
    } else if (harnessState.status === "locked") {
      badge.textContent = "Passkey Locked";
      badge.dataset.state = "locked";
      form.hidden = true;
      locked.hidden = false;
      offline.hidden = true;
    } else if (harnessState.status === "checking") {
      badge.textContent = "Connecting to Mac...";
      badge.dataset.state = "checking";
      form.hidden = true;
      locked.hidden = true;
      offline.hidden = true;
    } else {
      badge.textContent = "Offline · NetBird Required";
      badge.dataset.state = "offline";
      form.hidden = true;
      locked.hidden = true;
      offline.hidden = false;
    }
  }

  function renderHarnessFeed() {
    const feed = q("#persJrnFeed");
    const statusBar = `<div class="pers-harness-feed-head">
      <span class="pers-harness-badge" data-state="${esc(harnessState.status)}">${
        harnessState.status === "connected"
          ? harnessState.codingEnabled
            ? "Connected · Live AI Coding"
            : "Connected · Pilot Only"
          : harnessState.status === "locked"
            ? "Passkey Locked · Tap Unlock"
            : harnessState.status === "checking"
              ? "Connecting to Mac..."
              : "Offline · Connect NetBird"
      }</span>
      <span class="pers-jrn-actions">
        ${
          harnessState.status === "locked"
            ? '<a href="https://phone.nb.alecwisdom.com:8443" target="_blank" rel="noopener" class="text-action">Unlock with Passkey</a>'
            : ""
        }
        <button type="button" class="text-action" id="persFeedReconnect">Reconnect</button>
        <button type="button" class="text-action" id="persFeedNewPrompt">+ Prompt</button>
      </span>
    </div>`;

    if (!harnessState.items.length) {
      feed.innerHTML = `${statusBar}<div class="pers-harness-offline-box">
        <p><strong>${
          harnessState.status === "connected"
            ? "Ready for Harness &amp; Coding Prompts"
            : harnessState.status === "locked"
              ? "Unlock Mac Harness with Passkey"
              : "Mac Harness Offline"
        }</strong></p>
        <p>${
          harnessState.status === "connected"
            ? "Tap <strong>+ Prompt</strong> above to run a live isolated coding prompt on your Mac VM or trigger a harness run. Results stay separate from your Google Doc."
            : harnessState.status === "locked"
              ? "Tap <strong>Unlock with Passkey</strong> above, complete Face ID on <code>phone.nb.alecwisdom.com:8443</code>, then tap <strong>Reconnect</strong>."
              : "Connect NetBird on this device and start the Mac service on <code>phone.nb.alecwisdom.com:8443</code>."
        }</p>
      </div>`;
    } else {
      feed.innerHTML =
        statusBar +
        harnessState.items
          .map((it) => {
            const files = (it.files || []).map((f) => `<code>${esc(f)}</code>`).join(", ");
            return `<article class="pers-jrn-day">
              <header class="pers-jrn-day-head">
                <h3>${esc(it.title)}</h3>
                <span>${esc(it.ts)} · ${esc(it.status)}</span>
              </header>
              <div class="pers-jrn-entry">
                <div class="pers-jrn-body">${esc(it.summary)}</div>
                ${files ? `<div class="pers-harness-meta">Files: ${files}</div>` : ""}
                ${it.branch ? `<div class="pers-harness-meta">Branch: <code>${esc(it.branch)}</code> · Diff: <code>${esc((it.diffHash || "").slice(0, 12))}</code></div>` : ""}
                ${it.error ? `<div class="pers-harness-meta pers-harness-err">${esc(it.error)}</div>` : ""}
              </div>
            </article>`;
          })
          .join("");
    }

    const recBtn = q("#persFeedReconnect");
    if (recBtn) recBtn.onclick = () => checkHarnessConnection();
    const newBtn = q("#persFeedNewPrompt");
    if (newBtn) {
      newBtn.onclick = () => {
        jrnComposeOpen = true;
        jrnComposeMode = "prompt";
        q("#persJrnComposer").hidden = false;
        container.querySelectorAll("[data-jrn-mode]").forEach((b) =>
          b.setAttribute("aria-pressed", String(b.dataset.jrnMode === "prompt")),
        );
        q("#persJrnForm").hidden = true;
        q("#persHarnessNotice").hidden = false;
        if (harnessState.status === "idle" || harnessState.status === "offline") {
          checkHarnessConnection();
        } else {
          renderHarnessControls();
        }
      };
    }
  }

  async function refreshJournal() {
    jrnData = await api("personal-journal-list", { q: jrnQuery, limit: 80 });
    renderJournal();
  }

  function renderJournal() {
    if (!jrnData) return;
    q("#persSyncDoc").textContent = jrnData.docConnected ? "Sync Doc" : "Link Doc";
    q("#persJrnSyncNote").textContent = jrnStatusMsg;
    container.querySelectorAll("[data-jrn-filter]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.jrnFilter === jrnFilter)),
    );

    if (jrnFilter === "harness") {
      renderHarnessFeed();
      return;
    }

    const entries = jrnData.entries || [];
    if (!entries.length) {
      q("#persJrnFeed").innerHTML = '<p class="dim pers-empty-note">No matching entries.</p>';
      return;
    }

    const byDay = new Map();
    for (const e of entries) {
      if (!byDay.has(e.day)) byDay.set(e.day, []);
      byDay.get(e.day).push(e);
    }
    for (const items of byDay.values()) {
      items.sort((a, b) => {
        const ta = parseTimeMinutes(a.entry_time);
        const tb = parseTimeMinutes(b.entry_time);
        if (ta >= 0 && tb >= 0 && ta !== tb) return ta - tb;
        return (Number(a.created) || 0) - (Number(b.created) || 0);
      });
    }

    q("#persJrnFeed").innerHTML = Array.from(byDay.entries())
      .map(
        ([day, items]) => `<article class="pers-jrn-day">
          <header class="pers-jrn-day-head">
            <h3>${esc(fmtDay(day))}</h3>
            <span>${items.length} ${items.length === 1 ? "entry" : "entries"}</span>
          </header>
          ${items
            .map(
              (e) => `<div class="pers-jrn-entry">
                <div class="pers-jrn-entry-meta">
                  <span>${esc(e.entry_time || "")}</span>
                  <span class="pers-jrn-actions">
                    <button type="button" class="text-action" data-edit-jrn="${esc(e.id)}">Edit</button>
                    <button type="button" class="text-action" data-del-jrn="${esc(e.id)}">Delete</button>
                  </span>
                </div>
                <div class="pers-jrn-body">${esc(e.body).replaceAll("\n", "<br>")}</div>
              </div>`,
            )
            .join("")}
        </article>`,
      )
      .join("");
  }

  function openJournalBridgeModal() {
    const connected = !!jrnData?.docConnected;
    // Transient in-memory setup secret only (never persisted to localStorage)
    if (!pendingBridgeSecret) pendingBridgeSecret = randomToken(18);
    const secret = pendingBridgeSecret;
    const scriptCode = buildAppsScriptSnippet(secret);

    modal(
      "Two-Way Google Doc Sync",
      `<div class="pers-sheet-group">
        <p class="dim">Connects <strong>Journal #6</strong> bidirectionally: entries written here push to your Google Doc, and entries written in Google Docs sync back here &amp; update Habits. Harness prompts are always excluded.</p>
        <ol class="pers-rules-list">
         <li>Open your Google Doc &rarr; <strong>Extensions &rarr; Apps Script</strong>.</li>
         <li>Paste the script below and save.</li>
         <li>Click <strong>Deploy &rarr; Manage deployments &rarr; Edit</strong> (or New deployment &rarr; Web app): set Execute as <em>Me</em> and Who has access: <strong>Anyone</strong>.</li>
         <li>Paste the Web App URL below.</li>
        </ol>
        <div class="pers-code-head">
         <span class="dim">Apps Script (bound to Journal)</span>
         <button type="button" class="text-action" id="copyAppsScriptBtn">Copy script</button>
        </div>
        <pre class="pers-code-box" id="appsScriptPre">${esc(scriptCode)}</pre>
       </div>
       <form id="jrnBridgeForm">
        <label>Apps Script Web App URL
         <input name="webhookUrl" required placeholder="https://script.google.com/macros/s/.../exec" />
        </label>
        <label>Shared Secret (in-memory setup only; stored encrypted on Worker)
         <input name="secret" required value="${esc(secret)}" autocomplete="off" />
        </label>
        <div class="modal-actions">
         <button type="submit" class="primary glass-pill"><span>Connect &amp; Sync Two-Way</span></button>
         ${connected ? '<button type="button" class="text-action" id="jrnBridgeDisc">Disconnect</button>' : ""}
        </div>
       </form>`,
    );

    const copyBtn = document.querySelector("#copyAppsScriptBtn");
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(scriptCode);
        copyBtn.textContent = "Copied";
        setTimeout(() => (copyBtn.textContent = "Copy script"), 1600);
      } catch {}
    };

    const form = document.querySelector("#jrnBridgeForm");
    save(form, async (d) => {
      const sec = String(d.get("secret") || "").trim();
      const res = await api("personal-journal-bridge-save", {
        webhookUrl: String(d.get("webhookUrl") || "").trim(),
        secret: sec,
      });
      pendingBridgeSecret = "";
      dialog.close();
      jrnStatusMsg = `Synced · ${res.sync?.imported || 0} pulled, ${res.sync?.pushed || 0} pushed`;
      await refreshJournal();
      habData = null;
    });

    const disc = document.querySelector("#jrnBridgeDisc");
    if (disc) {
      disc.onclick = guarded(async () => {
        await api("personal-journal-bridge-disconnect");
        pendingBridgeSecret = "";
        dialog.close();
        jrnStatusMsg = "";
        await refreshJournal();
      });
    }
  }

  /* ==================== EVENTS ==================== */

  container.querySelectorAll("[data-fin-sec]").forEach((btn) => {
    btn.onclick = () => goFinanceSection(btn.dataset.finSec);
  });

  q("#persFinPrev").onclick = () => {
    const idx = FIN_SECTIONS.findIndex((s) => s.id === finSection);
    if (idx > 0) goFinanceSection(idx - 1, -1);
  };
  q("#persFinNext").onclick = () => {
    const idx = FIN_SECTIONS.findIndex((s) => s.id === finSection);
    if (idx < FIN_SECTIONS.length - 1) goFinanceSection(idx + 1, 1);
  };
  q("#persOpenConnSide").onclick = () => openConnectionsModal();

  let lastFinWheel = 0;
  let lastFinHoriz = 0;
  q("#persFinanceView").addEventListener(
    "wheel",
    (e) => {
      if (activeSub !== "finance" || dialog.open || window.innerWidth < 900) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.25 && Math.abs(e.deltaX) >= 18) {
        const nowX = Date.now();
        if (nowX - lastFinHoriz > 360 && stepFinPeer(e.deltaX > 0 ? 1 : -1)) {
          e.preventDefault();
          lastFinHoriz = nowX;
        }
        return;
      }
      if (Math.abs(e.deltaY) < 20) return;
      const scroller = e.target.closest(".scroll, .pers-fin-stage-body, .pers-fin-aside");
      if (scroller && scroller.scrollHeight > scroller.clientHeight + 2) {
        const atTop = scroller.scrollTop <= 1;
        const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
        if ((e.deltaY < 0 && !atTop) || (e.deltaY > 0 && !atBottom)) return;
      }
      e.preventDefault();
      const now = Date.now();
      if (now - lastFinWheel < 420) return;
      const idx = FIN_SECTIONS.findIndex((s) => s.id === finSection);
      const dir = e.deltaY > 0 ? 1 : -1;
      if (idx + dir >= 0 && idx + dir < FIN_SECTIONS.length) {
        lastFinWheel = now;
        goFinanceSection(idx + dir, dir);
      }
    },
    { passive: false },
  );

  document.addEventListener("keydown", (e) => {
    if (activeSub !== "finance" || q("#persFinanceView").hidden || dialog.open) return;
    const tag = (e.target && e.target.tagName) || "";
    if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;
    const idx = FIN_SECTIONS.findIndex((s) => s.id === finSection);
    if (e.key === "ArrowDown" || e.key === "PageDown") {
      if (idx < FIN_SECTIONS.length - 1) {
        e.preventDefault();
        goFinanceSection(idx + 1, 1);
      }
    } else if (e.key === "ArrowUp" || e.key === "PageUp") {
      if (idx > 0) {
        e.preventDefault();
        goFinanceSection(idx - 1, -1);
      }
    } else if (e.key === "ArrowRight") {
      if (stepFinPeer(1)) e.preventDefault();
    } else if (e.key === "ArrowLeft") {
      if (stepFinPeer(-1)) e.preventDefault();
    }
  });

  q("#persStageBody").onclick = (e) => {
    const row = e.target.closest("[data-bar-acc]");
    if (!row || !finData) return;
    if (finSection === "debt") {
      const debts = finData.accounts
        .filter((a) => a.kind === "debt" && Number(a.balance) > 0)
        .sort((a, b) => (Number(b.apr) || 0) - (Number(a.apr) || 0) || Number(b.balance) - Number(a.balance));
      const idx = debts.findIndex((d) => d.id === row.dataset.barAcc);
      if (idx >= 0) {
        debtFocusIdx = idx;
        renderStage();
      }
      return;
    }
    const acc = finData.accounts.find((a) => a.id === row.dataset.barAcc);
    if (acc) openAccountModal(acc);
  };

  q("#persSyncAll").onclick = guarded(async () => {
    const btn = q("#persSyncAll");
    btn.disabled = true;
    btn.textContent = "Syncing...";
    try {
      await api("personal-sync-all", {});
      await refreshFinance(false);
    } finally {
      btn.disabled = false;
      btn.textContent = "Sync";
    }
  });

  // Journal bottom Habits modal + stream filters + compose mode switch
  q("#persOpenHabits").onclick = guarded(() => openHabitsSheet());

  container.querySelectorAll("[data-jrn-filter]").forEach((btn) => {
    btn.onclick = () => {
      jrnFilter = btn.dataset.jrnFilter;
      renderJournal();
      if (jrnFilter === "harness" && (harnessState.status === "idle" || harnessState.status === "offline")) {
        checkHarnessConnection();
      }
    };
  });

  container.querySelectorAll("[data-jrn-mode]").forEach((btn) => {
    btn.onclick = () => {
      jrnComposeMode = btn.dataset.jrnMode;
      const isPrompt = jrnComposeMode === "prompt";
      container.querySelectorAll("[data-jrn-mode]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.jrnMode === jrnComposeMode)),
      );
      q("#persJrnForm").hidden = isPrompt;
      q("#persHarnessNotice").hidden = !isPrompt;
      if (isPrompt) {
        if (harnessState.status === "idle" || harnessState.status === "offline") {
          checkHarnessConnection();
        } else {
          renderHarnessControls();
        }
      } else {
        q("#persJrnBody").focus();
      }
    };
  });

  container.querySelectorAll("[data-hrn-action]").forEach((btn) => {
    btn.onclick = () => {
      harnessState.actionMode = btn.dataset.hrnAction;
      renderHarnessControls();
    };
  });

  q("#persHarnessRefresh").onclick = () => checkHarnessConnection();
  q("#persHarnessRecheckLocked").onclick = () => checkHarnessConnection();

  q("#persHarnessKill").onclick = async () => {
    if (!harnessState.csrfToken) return;
    await harnessFetch("/api/v1/kill-switch", { method: "POST", body: {} });
    harnessState.status = "locked";
    harnessState.csrfToken = "";
    renderHarnessControls();
    if (jrnFilter === "harness") renderJournal();
  };

  q("#persHarnessForm").onsubmit = async (e) => {
    e.preventDefault();
    const promptEl = q("#persHarnessPrompt");
    const promptText = promptEl.value.trim();
    if (!promptText || harnessState.busy) return;
    harnessState.busy = true;
    renderHarnessControls();
    const ts = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    try {
      let res;
      if (harnessState.actionMode === "coding") {
        const sessionId = `phone-${Date.now().toString(36)}`;
        res = await harnessFetch("/api/v1/coding/prompt", {
          method: "POST",
          body: { session_id: sessionId, prompt: promptText },
        });
      } else {
        res = await harnessFetch("/api/v1/harness/run", {
          method: "POST",
          body: { focus: promptText, max_leads: 5 },
        });
      }
      if (res.status === 401 || res.status === 403) {
        harnessState.status = "locked";
        harnessState.csrfToken = "";
      }
      const d = res.data || {};
      harnessState.items.unshift({
        title: harnessState.actionMode === "coding" ? "Coding Prompt" : "Harness Pilot",
        ts,
        status: res.ok ? (d.status || "ok") : (d.error?.code || `HTTP ${res.status}`),
        summary: res.ok
          ? d.intent_summary || d.summary || `Completed (${d.provider_mode || d.run_id || "ok"})`
          : promptText.slice(0, 120),
        files: (d.applied_files || []).map((f) => f.rel_path || f),
        branch: d.branch || "",
        diffHash: d.diff_hash || "",
        error: res.ok ? "" : d.error?.message || "Request failed",
      });
      if (res.ok) promptEl.value = "";
      jrnFilter = "harness";
      renderJournal();
    } catch {
      harnessState.status = "offline";
    } finally {
      harnessState.busy = false;
      renderHarnessControls();
      if (jrnFilter === "harness") renderJournal();
    }
  };

  // Journal events
  q("#persToggleCompose").onclick = () => {
    jrnComposeOpen = !jrnComposeOpen;
    q("#persJrnComposer").hidden = !jrnComposeOpen;
    if (jrnComposeOpen) q("#persJrnBody").focus();
  };
  q("#persCancelCompose").onclick = () => {
    jrnComposeOpen = false;
    q("#persJrnComposer").hidden = true;
  };
  q("#persSyncDoc").onclick = guarded(async () => {
    if (!jrnData?.docConnected) {
      openJournalBridgeModal();
      return;
    }
    const btn = q("#persSyncDoc");
    btn.disabled = true;
    btn.textContent = "Syncing...";
    try {
      const res = await api("personal-journal-sync", {});
      jrnStatusMsg = res.ok
        ? `Synced · ${res.sync?.imported || 0} pulled, ${res.sync?.pushed || 0} pushed`
        : res.sync?.reason || "Sync failed";
      await refreshJournal();
      habData = null;
    } finally {
      btn.disabled = false;
      btn.textContent = "Sync Doc";
    }
  });

  q("#persJrnForm").onsubmit = guarded(async (e) => {
    e.preventDefault();
    const input = q("#persJrnBody");
    const body = input.value.trim();
    if (!body) return;
    const submitBtn = q('#persJrnForm button[type="submit"]');
    const submitSpan = submitBtn?.querySelector("span") || submitBtn;
    const prevLabel = submitSpan?.textContent || "Log entry";
    if (submitBtn) submitBtn.disabled = true;
    if (submitSpan) submitSpan.textContent = "Saving...";
    try {
      const res = await api("personal-journal-add", { body });
      input.value = "";
      if (!window.matchMedia("(max-width: 820px)").matches) {
        jrnComposeOpen = false;
        q("#persJrnComposer").hidden = true;
      }
      jrnStatusMsg = res.docSynced
        ? "Saved · syncing to Google Doc"
        : res.docError || "Saved";
      habData = null;
      if (jrnData && res.entry) {
        jrnData.entries = [res.entry, ...(jrnData.entries || [])];
        renderJournal();
      } else {
        await refreshJournal();
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
      if (submitSpan) submitSpan.textContent = prevLabel;
    }
  });
  function openJournalEditModal(entry) {
    modal(
      "Edit Journal Entry",
      `<form id="editJrnForm">
        <div class="pair">
          <label>Date<input name="day" type="date" required value="${esc(entry.day)}"></label>
          <label>Time<input name="entry_time" maxlength="20" value="${esc(entry.entry_time || "")}" placeholder="e.g. 8:06 pm"></label>
        </div>
        <label>Entry
          <textarea name="body" rows="7" maxlength="8000" required>${esc(entry.body)}</textarea>
        </label>
        <div class="modal-actions">
          <button type="submit" class="primary glass-pill"><span>Save changes</span></button>
          <button type="button" class="text-action" id="delJrnInModal">Delete</button>
        </div>
      </form>`,
    );
    const f = document.querySelector("#editJrnForm");
    save(f, async (d) => {
      const res = await api("personal-journal-update", {
        id: entry.id,
        day: d.get("day"),
        entry_time: d.get("entry_time"),
        body: d.get("body"),
      });
      dialog.close();
      jrnStatusMsg = res.docSynced ? "Updated · syncing to Google Doc" : "Entry updated";
      habData = null;
      if (jrnData?.entries) {
        jrnData.entries = jrnData.entries.map((x) =>
          x.id === entry.id ? { ...x, day: res.day, entry_time: res.entry_time, body: res.body } : x,
        );
        renderJournal();
      } else {
        await refreshJournal();
      }
    });
    document.querySelector("#delJrnInModal").onclick = guarded(async () => {
      await api("personal-journal-delete", { id: entry.id });
      dialog.close();
      jrnStatusMsg = "Entry deleted";
      habData = null;
      if (jrnData?.entries) {
        jrnData.entries = jrnData.entries.filter((x) => x.id !== entry.id);
        renderJournal();
      } else {
        await refreshJournal();
      }
    });
  }

  q("#persJrnFeed").onclick = guarded(async (e) => {
    const edit = e.target.closest("[data-edit-jrn]");
    if (edit) {
      const entry = (jrnData?.entries || []).find((x) => x.id === edit.dataset.editJrn);
      if (entry) openJournalEditModal(entry);
      return;
    }
    const del = e.target.closest("[data-del-jrn]");
    if (!del) return;
    const delId = del.dataset.delJrn;
    const res = await api("personal-journal-delete", { id: delId });
    jrnStatusMsg = res.docSynced ? "Deleted · syncing to Google Doc" : "Entry deleted";
    habData = null;
    if (jrnData?.entries) {
      jrnData.entries = jrnData.entries.filter((x) => x.id !== delId);
      renderJournal();
    } else {
      await refreshJournal();
    }
  });

  async function setSub(sub, notify = true) {
    const openHabitsAfter = sub === "habits";
    activeSub = sub === "journal" || sub === "habits" ? "journal" : "finance";
    q("#persFinanceView").hidden = activeSub !== "finance";
    q("#persJournalView").hidden = activeSub !== "journal";
    if (notify && onSubChange) onSubChange(openHabitsAfter ? "habits" : activeSub);
    if (activeSub === "finance" && !finData) await refreshFinance(true);
    if (activeSub === "journal") {
      if (!jrnData) await refreshJournal();
      ensureHabitsData().catch(() => {});
      if (openHabitsAfter) await openHabitsSheet();
    }
  }

  return { setSub, refreshFinance, refreshJournal };
}
