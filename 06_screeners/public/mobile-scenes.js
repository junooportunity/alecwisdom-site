// Mobile-only (<= 820px) ghost-scroll scene controller for /admin.
// Strictly inactive on desktop (> 820px). Zero inline style attributes (CSP-safe).

export function initMobileScenes() {
  if (typeof window === "undefined" || window.__awMobileScenesInit) return;
  window.__awMobileScenesInit = true;

  const mq = window.matchMedia("(max-width: 820px)");
  const el = (s, r = document) => r.querySelector(s);

  // 1. Mount mobile-only 38px main-site-matched nav pill + Scene 1+ top pill
  const mNav = document.createElement("nav");
  mNav.id = "mNavPill";
  mNav.className = "m-nav";
  mNav.setAttribute("aria-label", "Mobile admin navigation");
  mNav.innerHTML =
    '<button type="button" data-mtab="website" aria-current="page">Website</button>' +
    '<button type="button" data-mtab="finance">Finance</button>' +
    '<button type="button" data-mtab="journal">Journal</button>';

  const mPill = document.createElement("button");
  mPill.type = "button";
  mPill.id = "mScenePill";
  mPill.className = "m-scene-pill";
  mPill.setAttribute("aria-label", "Return to top scene");

  const dash = el("#dash");
  if (!dash) return;
  dash.prepend(mPill);
  dash.prepend(mNav);

  // 2. Direct one-tap Website heading toggle: Alec Wisdom <-> Monos Pros Monon with main-site ghostly transition
  const awH1 = el("#awHeading");
  const mpmH1 = el("#mpmHeading");

  function ghostSwitchDomain(triggerSelector, dir) {
    if (ghostTimer) {
      clearTimeout(ghostTimer);
      ghostTimer = null;
    }
    const activeDomain = getActiveTab() === "mpm" ? el("#domainMpm") : el("#domainAw");
    if (reducedMotion() || !activeDomain) {
      el(triggerSelector)?.click();
      setTimeout(() => {
        sceneIdx = 0;
        syncNavState();
      }, 40);
      return;
    }

    document.body.classList.add("m-ghost-out");
    activeDomain.animate(
      [{ translate: "0 0" }, { translate: `0 ${-dir * 8}px` }],
      { duration: 300, easing: "ease-in" },
    );

    ghostTimer = setTimeout(() => {
      ghostTimer = null;
      el(triggerSelector)?.click();
      sceneIdx = 0;
      syncNavState();
      const nextDomain = getActiveTab() === "mpm" ? el("#domainMpm") : el("#domainAw");
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.body.classList.remove("m-ghost-out");
          nextDomain?.animate(
            [{ translate: `0 ${dir * 8}px` }, { translate: "0 0" }],
            { duration: 460, easing: "cubic-bezier(.2,.7,.2,1)" },
          );
        });
      });
    }, OUT_MS);
  }

  if (awH1) {
    awH1.classList.add("m-title-trigger");
    awH1.addEventListener("click", () => {
      if (!mq.matches || getActiveTab() !== "website") return;
      ghostSwitchDomain("#navDomainMpm", 1);
    });
  }

  if (mpmH1) {
    mpmH1.classList.add("m-title-trigger");
    mpmH1.addEventListener("click", () => {
      if (!mq.matches) return;
      ghostSwitchDomain("#navAwWebsite", -1);
    });
  }

  // 3. Mount mobile-only Recent Visits ghost-scroll scene inside #activityView
  const actView = el("#activityView");
  let mVisitsScene = null;
  let mVisitsList = null;
  let mVisitsCount = null;
  if (actView) {
    // Add Scene Attention jump button inside .sheet-row (mobile-only via CSS)
    const sheetRow = el(".sheet-row", actView);
    if (sheetRow && !el("#mJumpSceneAttn", sheetRow)) {
      const attnBtn = document.createElement("button");
      attnBtn.type = "button";
      attnBtn.id = "mJumpSceneAttn";
      attnBtn.className = "sheet-btn m-only-sheet-btn";
      attnBtn.innerHTML = "<span>Scene Attention</span>";
      attnBtn.addEventListener("click", () => setScene(1));
      sheetRow.prepend(attnBtn);
    }

    // Intercept Recent Visits button on mobile to ghost-scroll to Scene 2 instead of modal
    const visitsBtn = el('[data-sheet="awVisitsSheet"]', actView);
    if (visitsBtn) {
      visitsBtn.addEventListener(
        "click",
        (e) => {
          if (!mq.matches || !isGhostMode()) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          setScene(2);
        },
        true,
      );
    }

    mVisitsScene = document.createElement("section");
    mVisitsScene.id = "mRecentVisitsScene";
    mVisitsScene.className = "dash-panel m-visits-scene";
    mVisitsScene.innerHTML =
      '<div class="m-visits-head"><h2>Recent Visits</h2><span id="mVisitsCount"></span></div>' +
      '<div class="m-visits-scroll" data-m-nested="true" id="mRecentVisitsList"></div>';
    actView.appendChild(mVisitsScene);
    mVisitsList = el("#mRecentVisitsList", mVisitsScene);
    mVisitsCount = el("#mVisitsCount", mVisitsScene);
  }

  function mirrorRecentVisits() {
    if (!mVisitsList) return;
    const rows = [...document.querySelectorAll("#activityTable tbody tr")];
    const meta = el("#awVisitMeta")?.textContent?.trim() || "";
    if (mVisitsCount) mVisitsCount.textContent = meta;

    if (!rows.length || rows[0].classList.contains("empty-row")) {
      mVisitsList.innerHTML = '<p class="m-visits-empty">No site visits recorded yet.</p>';
      return;
    }

    const html = rows
      .slice(0, 40)
      .map((tr) => {
        const idx = tr.dataset.vrow ?? "";
        const getCell = (label) =>
          tr.querySelector(`td[data-label="${label}"]`)?.textContent?.trim() || "";
        const page = getCell("Page") || "/";
        const when = getCell("When");
        const source = getCell("Source");
        const loc = getCell("Location");
        const dur = getCell("Time");
        const scene = getCell("Last Scene");
        const sub = [source, loc, scene].filter((x) => x && x !== "-").join(" · ");
        return (
          `<button type="button" class="m-visit-row" data-mvrow="${idx}">` +
          `<span class="m-visit-main"><span class="m-visit-path">${esc(page)}</span>` +
          `<span class="m-visit-sub">${esc(sub || "Direct")}</span></span>` +
          `<span class="m-visit-meta"><span class="m-visit-dur">${esc(dur)}</span>` +
          `<span class="m-visit-when">${esc(when)}</span></span>` +
          `</button>`
        );
      })
      .join("");
    mVisitsList.innerHTML = html;
  }

  mVisitsList?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-mvrow]");
    if (!btn) return;
    const orig = document.querySelector(`#activityTable tbody tr[data-vrow="${btn.dataset.mvrow}"]`);
    if (orig) orig.click();
  });

  function esc(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Observe live #activityTable updates so mobile Recent Visits stays live
  const actTable = el("#activityTable");
  if (actTable) {
    new MutationObserver(mirrorRecentVisits).observe(actTable, {
      childList: true,
      subtree: true,
    });
    mirrorRecentVisits();
  }

  // Scene state management (1-to-1 timing with 00_site/index.html: OUT=380ms, REFRACTORY=680ms)
  const OUT_MS = 380;
  const REFRACTORY_MS = 680;
  let sceneIdx = 0;
  let lockUntil = 0;
  let ghostTimer = null;
  const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function getActiveTab() {
    const domainMpm = el("#domainMpm");
    if (domainMpm && !domainMpm.hidden) return "mpm";
    const domainAw = el("#domainAw");
    const v = domainAw?.dataset?.view || "activity";
    if (v === "finance") return "finance";
    if (v === "journal" || v === "habits") return "journal";
    return "website";
  }

  function isGhostMode() {
    if (!mq.matches) return false;
    const domainMpm = el("#domainMpm");
    if (domainMpm && !domainMpm.hidden) {
      return !el("#mpmActivityView")?.hidden;
    }
    const v = el("#domainAw")?.dataset?.view || "activity";
    return v === "activity" || v === "finance" || v === "journal" || v === "habits";
  }

  function sceneDefsFor(tab) {
    if (tab === "mpm") {
      return [
        { pill: "Monos Pros Monon" },
        { pill: "Page Attention" },
      ];
    }
    if (tab === "website") {
      return [
        { pill: "Site Activity" },
        { pill: "Scene Attention" },
        { pill: "Recent Visits" },
      ];
    }
    if (tab === "finance") {
      return [
        { pill: "Finance", finSec: null },
        { pill: "Debt Stack", finSec: "debt" },
        { pill: "30d Spend", finSec: "spend" },
        { pill: "Roadmap", finSec: "roadmap" },
        { pill: "Accounts", finSec: "accounts" },
      ];
    }
    return [
      { pill: "Journal" },
      { pill: "Entries" },
      { pill: "Habits" },
    ];
  }

  function syncNavState() {
    const tab = getActiveTab();
    const isMpm = tab === "mpm";
    const navTab = isMpm ? "website" : tab;
    mNav.querySelectorAll("[data-mtab]").forEach((b) =>
      b.setAttribute("aria-current", b.dataset.mtab === navTab ? "page" : "false"),
    );
    const ghost = isGhostMode();
    document.documentElement.classList.toggle("m-ghost-lock", ghost);
    document.body.classList.toggle("m-ghost-on", ghost);
    if (ghost) window.scrollTo(0, 0);
    if (!ghost) {
      sceneIdx = 0;
      mNav.classList.remove("m-hidden");
      mPill.classList.remove("m-show");
      document.body.removeAttribute("data-m-scene");
      return;
    }
    applyScene();
  }

  function applyScene() {
    if (!isGhostMode()) return;
    const tab = getActiveTab();
    const defs = sceneDefsFor(tab);
    sceneIdx = Math.max(0, Math.min(defs.length - 1, sceneIdx));
    const cur = defs[sceneIdx];

    document.body.setAttribute("data-m-scene", String(sceneIdx));
    document.body.setAttribute("data-m-tab", tab);
    document.body.setAttribute("data-m-fin-sec", cur.finSec || "snapshot");

    mNav.classList.toggle("m-hidden", sceneIdx > 0);
    mPill.textContent = cur.pill;
    mPill.classList.toggle("m-show", sceneIdx > 0);

    // On mobile Journal, make entering a new entry the #1 primary action immediately
    if (tab === "journal" && sceneIdx === 0) {
      const comp = el("#persJrnComposer");
      if (comp && comp.hidden) comp.hidden = false;
    }

    if (tab === "finance" && cur.finSec) {
      const finBtn = el(`#persFinanceView [data-fin-sec="${cur.finSec}"]`);
      if (finBtn && finBtn.getAttribute("aria-selected") !== "true") {
        finBtn.click();
      }
    }
    if (tab === "journal" && sceneIdx === 2) {
      // Open real live Habits modal cleanly, return to scene 0 when closed
      const habBtn = el("#persOpenHabits");
      const openDlg = el("dialog[open]");
      if (habBtn && !openDlg) {
        habBtn.click();
        setTimeout(() => {
          const dlg = el("dialog[open]") || el("#detail")?.closest("dialog");
          dlg?.addEventListener(
            "close",
            () => {
              if (sceneIdx === 2 && getActiveTab() === "journal") {
                sceneIdx = 0;
                applyScene();
              }
            },
            { once: true },
          );
        }, 60);
      }
    }
  }

  function transitionScene(nextIdx, dir) {
    if (!isGhostMode()) return;
    if (ghostTimer) {
      clearTimeout(ghostTimer);
      ghostTimer = null;
    }
    const defs = sceneDefsFor(getActiveTab());
    const clamped = Math.max(0, Math.min(defs.length - 1, nextIdx));
    if (clamped === sceneIdx) return;

    const activeDomain = getActiveTab() === "mpm" ? el("#domainMpm") : el("#domainAw");
    if (reducedMotion() || !activeDomain) {
      sceneIdx = clamped;
      applyScene();
      return;
    }

    // Phase 1: exact 00_site/index.html ghost-out (320ms blur + 300ms 8px drift)
    document.body.classList.add("m-ghost-out");
    activeDomain.animate(
      [{ translate: "0 0" }, { translate: `0 ${-dir * 8}px` }],
      { duration: 300, easing: "ease-in" },
    );
    // Phase 2: after 380ms, swap scene & ghost-in (420ms blur + 460ms 8px settle)
    ghostTimer = setTimeout(() => {
      ghostTimer = null;
      sceneIdx = clamped;
      applyScene();
      document.body.classList.remove("m-ghost-out");
      activeDomain.animate(
        [{ translate: `0 ${dir * 8}px` }, { translate: "0 0" }],
        { duration: 460, easing: "cubic-bezier(.2,.7,.2,1)" },
      );
    }, OUT_MS);
  }

  function setScene(idx) {
    const dir = idx >= sceneIdx ? 1 : -1;
    transitionScene(idx, dir);
  }

  function step(dir) {
    if (!isGhostMode()) return;
    if (el("dialog[open]")) return;
    const now = Date.now();
    if (now < lockUntil) return;
    const defs = sceneDefsFor(getActiveTab());
    const next = sceneIdx + dir;
    if (next < 0 || next >= defs.length) return;
    lockUntil = now + REFRACTORY_MS;
    transitionScene(next, dir);
  }

  mNav.querySelectorAll("[data-mtab]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const t = btn.dataset.mtab;
      sceneIdx = 0;
      if (t === "website") {
        el("#navAwWebsite")?.click();
      } else if (t === "finance") {
        el("#navAwFinance")?.click();
      } else if (t === "journal") {
        el("#navAwJournal")?.click();
      }
      setTimeout(syncNavState, 40);
    }),
  );

  mPill.addEventListener("click", () => {
    sceneIdx = 0;
    applyScene();
  });

  // On mobile Journal Scene 0, tapping Entries/Harness or searching jumps cleanly to Scene 1 (Entries)
  document.addEventListener("click", (e) => {
    if (!mq.matches || !isGhostMode() || getActiveTab() !== "journal") return;
    if (e.target?.closest?.('#persJournalView [data-jrn-filter="entries"], #persJournalView [data-jrn-filter="harness"]')) {
      if (sceneIdx === 0) setScene(1);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !mq.matches || !isGhostMode() || getActiveTab() !== "journal") return;
    if (e.target?.id === "persJrnSearch" && sceneIdx === 0) {
      setScene(1);
    }
  });

  function canNestedScroll(target, dy) {
    const box = target?.closest?.(
      "[data-m-nested='true'], #persJrnFeed, #persJrnBody, .pers-fin-stage-body, .pers-jrn-scroll, .scroll",
    );
    if (!box || box.scrollHeight <= box.clientHeight + 2) return false;
    if (dy > 0 && box.scrollTop + box.clientHeight < box.scrollHeight - 2) return true;
    if (dy < 0 && box.scrollTop > 2) return true;
    return false;
  }

  window.addEventListener(
    "wheel",
    (e) => {
      if (!isGhostMode() || el("dialog[open]") || Math.abs(e.deltaY) < 20) return;
      if (canNestedScroll(e.target, e.deltaY)) return;
      e.preventDefault();
      step(e.deltaY > 0 ? 1 : -1);
    },
    { passive: false },
  );

  let touchY = 0;
  let touchConsumed = false;
  window.addEventListener(
    "touchstart",
    (e) => {
      touchY = e.touches[0]?.clientY || 0;
      touchConsumed = false;
    },
    { passive: true },
  );
  // Block iOS Safari pinch-zoom gestures on mobile admin
  for (const evt of ["gesturestart", "gesturechange", "gestureend"]) {
    window.addEventListener(
      evt,
      (e) => {
        if (isGhostMode()) e.preventDefault();
      },
      { passive: false },
    );
  }

  window.addEventListener(
    "touchmove",
    (e) => {
      if (!isGhostMode()) return;
      if (e.touches.length > 1) {
        e.preventDefault();
        return;
      }
      if (el("dialog[open]")) return;
      const curY = e.touches[0]?.clientY ?? touchY;
      const dy = touchY - curY;
      if (canNestedScroll(e.target, dy)) return;
      // Prevent iOS Safari main-page rubber-band / Twitter-style scrolling completely
      e.preventDefault();
      if (!touchConsumed && Math.abs(dy) >= 42) {
        touchConsumed = true;
        step(dy > 0 ? 1 : -1);
      }
    },
    { passive: false },
  );
  window.addEventListener(
    "touchend",
    (e) => {
      if (!isGhostMode() || el("dialog[open]") || touchConsumed) return;
      const dy = touchY - (e.changedTouches[0]?.clientY || touchY);
      if (Math.abs(dy) < 42) return;
      if (canNestedScroll(e.target, dy)) return;
      step(dy > 0 ? 1 : -1);
    },
    { passive: true },
  );

  // Sync whenever #domainAw, #domainMpm, or #domainPersonal DOM updates
  const domainAw = el("#domainAw");
  if (domainAw) {
    new MutationObserver(() => {
      sceneIdx = 0;
      syncNavState();
    }).observe(domainAw, { attributes: true, attributeFilter: ["data-view", "hidden"] });
  }
  const domainMpm = el("#domainMpm");
  if (domainMpm) {
    new MutationObserver(() => {
      sceneIdx = 0;
      syncNavState();
    }).observe(domainMpm, { attributes: true, attributeFilter: ["hidden"] });
  }
  const mpmAct = el("#mpmActivityView");
  if (mpmAct) {
    new MutationObserver(() => {
      sceneIdx = 0;
      syncNavState();
    }).observe(mpmAct, { attributes: true, attributeFilter: ["hidden"] });
  }
  mq.addEventListener("change", syncNavState);
  syncNavState();
}
