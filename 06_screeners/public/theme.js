(() => {
  if (typeof window === "undefined" || !document.documentElement) return;
  if (window.__awAdminThemeLoaded) return;
  window.__awAdminThemeLoaded = true;

  const KEY = "aw-theme-session";
  const SYS_KEY = "aw-theme-session-sys";
  const LIGHT_BG = "#f4f1ea";
  const DARK_BG = "#080808";
  const root = document.documentElement;
  const mqLight = window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: light)")
    : null;
  const mqDark = window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;

  try {
    localStorage.removeItem("aw-theme");
    localStorage.removeItem("aw-theme-override");
  } catch {}

  function systemTheme() {
    if (window.matchMedia) {
      if (window.matchMedia("(prefers-color-scheme: light)").matches) return "light";
      if (window.matchMedia("(prefers-color-scheme: dark)").matches) return "dark";
    }
    if (mqLight && mqLight.matches) return "light";
    if (mqDark && mqDark.matches) return "dark";
    return "dark";
  }

  let lastSystem = systemTheme();

  function clearOverride() {
    try {
      sessionStorage.removeItem(KEY);
      sessionStorage.removeItem(SYS_KEY);
    } catch {}
  }

  function readSaved() {
    try {
      const v = sessionStorage.getItem(KEY);
      if (v !== "light" && v !== "dark") return null;
      const savedSys = sessionStorage.getItem(SYS_KEY);
      const curSys = systemTheme();
      if (savedSys && savedSys !== curSys) {
        clearOverride();
        return null;
      }
      return v;
    } catch {
      return null;
    }
  }

  function resolveTheme() {
    const saved = readSaved();
    return saved || systemTheme();
  }

  let pocketRaf = 0;
  function refreshSafariPockets(bg, forceCycle) {
    if (!document.body) return;
    cancelAnimationFrame(pocketRaf);
    const oldTop = document.getElementById("awSafariTopPocket");
    const oldBot = document.getElementById("awSafariBotPocket");
    if (forceCycle) {
      if (oldTop) oldTop.remove();
      if (oldBot) oldBot.remove();
      pocketRaf = requestAnimationFrame(() => {
        if (!document.body) return;
        const t = document.createElement("div");
        t.id = "awSafariTopPocket";
        t.setAttribute("aria-hidden", "true");
        t.style.backgroundColor = bg;
        const b = document.createElement("div");
        b.id = "awSafariBotPocket";
        b.setAttribute("aria-hidden", "true");
        b.style.backgroundColor = bg;
        document.body.appendChild(t);
        document.body.appendChild(b);
      });
      return;
    }
    if (!oldTop) {
      const t = document.createElement("div");
      t.id = "awSafariTopPocket";
      t.setAttribute("aria-hidden", "true");
      t.style.backgroundColor = bg;
      document.body.appendChild(t);
    } else {
      oldTop.style.backgroundColor = bg;
    }
    if (!oldBot) {
      const b = document.createElement("div");
      b.id = "awSafariBotPocket";
      b.setAttribute("aria-hidden", "true");
      b.style.backgroundColor = bg;
      document.body.appendChild(b);
    } else {
      oldBot.style.backgroundColor = bg;
    }
  }

  let metaRaf = 0;
  function updateMeta(theme, isToggle) {
    const bg = theme === "light" ? LIGHT_BG : DARK_BG;
    if (document.head) {
      let cs = document.querySelector('meta[name="color-scheme"]');
      if (!cs) {
        cs = document.createElement("meta");
        cs.name = "color-scheme";
        document.head.insertBefore(cs, document.head.firstChild);
      }
      cs.setAttribute("content", theme);

      const sb = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (sb) sb.setAttribute("content", theme === "light" ? "default" : "black");

      cancelAnimationFrame(metaRaf);
      const setThemeMeta = () => {
        if (!document.head) return;
        document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
        const tc = document.createElement("meta");
        tc.name = "theme-color";
        tc.content = bg;
        document.head.insertBefore(tc, document.head.firstChild);
      };
      if (isToggle) {
        document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
        metaRaf = requestAnimationFrame(setThemeMeta);
      } else {
        setThemeMeta();
      }
    }
    root.style.setProperty("background-color", bg, "important");
    root.style.setProperty("color-scheme", theme, "important");
    if (document.body) document.body.style.setProperty("background-color", bg, "important");
    const bd = document.getElementById("awCanvasBackdrop");
    if (bd) bd.style.backgroundColor = bg;
    refreshSafariPockets(bg, !!isToggle);
  }

  function syncButton(theme) {
    const btn = document.getElementById("awThemeToggle");
    if (!btn) return;
    const isLight = theme === "light";
    btn.setAttribute("aria-pressed", isLight ? "true" : "false");
    btn.setAttribute(
      "aria-label",
      isLight ? "Switch to dark mode" : "Switch to light mode",
    );
    btn.setAttribute("title", isLight ? "Dark mode" : "Light mode");
  }

  function applyTheme(theme, persist, isToggle) {
    root.dataset.theme = theme;
    if (persist) {
      try {
        const curSys = systemTheme();
        if (theme === curSys) clearOverride();
        else {
          sessionStorage.setItem(KEY, theme);
          sessionStorage.setItem(SYS_KEY, curSys);
        }
      } catch {}
    }
    updateMeta(theme, isToggle);
    syncButton(theme);
  }

  applyTheme(resolveTheme(), false, false);

  function syncWithDevice() {
    const curSys = systemTheme();
    if (curSys !== lastSystem) {
      lastSystem = curSys;
      clearOverride();
      applyTheme(curSys, false, true);
      return;
    }
    const desired = resolveTheme();
    if (root.dataset.theme !== desired) {
      applyTheme(desired, false, true);
    }
  }

  const onSystemChange = () => {
    const curSys = systemTheme();
    if (curSys === lastSystem && root.dataset.theme === curSys && !readSaved()) return;
    lastSystem = curSys;
    clearOverride();
    applyTheme(curSys, false, true);
  };
  [mqLight, mqDark].forEach((m) => {
    if (!m) return;
    if (m.addEventListener) m.addEventListener("change", onSystemChange);
    else if (m.addListener) m.addListener(onSystemChange);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncWithDevice();
  });
  window.addEventListener("pageshow", syncWithDevice);
  window.addEventListener("focus", syncWithDevice);

  window.awToggleTheme = () => {
    const next = root.dataset.theme === "light" ? "dark" : "light";
    applyTheme(next, true, true);
  };

  function makeToggleBtn() {
    const btn = document.createElement("button");
    btn.id = "awThemeToggle";
    btn.className = "aw-theme-toggle";
    btn.type = "button";
    btn.innerHTML =
      '<svg viewBox="0 0 16 16" aria-hidden="true">' +
      '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.2"/>' +
      '<path d="M8 2 A6 6 0 0 1 8 14 Z" fill="currentColor"/>' +
      "</svg>";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      window.awToggleTheme();
    });
    return btn;
  }

  function placeToggle() {
    if (!document.body) return;
    let btn = document.getElementById("awThemeToggle");
    if (!btn) btn = makeToggleBtn();

    const topbar = document.querySelector(".dash-topbar");
    const gatePanel = document.querySelector("#entry:not([hidden]) .popup-panel");

    if (topbar) {
      if (btn.parentElement !== topbar) {
        btn.className = "aw-theme-toggle aw-theme-toggle--nav";
        topbar.appendChild(btn);
      }
    } else if (gatePanel) {
      if (btn.parentElement !== gatePanel) {
        btn.className = "aw-theme-toggle aw-theme-toggle--gate";
        gatePanel.appendChild(btn);
      }
    } else if (!btn.parentElement) {
      btn.className = "aw-theme-toggle aw-theme-toggle--corner";
      document.body.appendChild(btn);
    }
    syncButton(root.dataset.theme || "dark");
  }

  function init() {
    if (document.body && !document.getElementById("awCanvasBackdrop")) {
      const bd = document.createElement("div");
      bd.id = "awCanvasBackdrop";
      bd.setAttribute("aria-hidden", "true");
      document.body.insertBefore(bd, document.body.firstChild);
    }
    updateMeta(root.dataset.theme || "dark");
    try {
      const savedScroll = sessionStorage.getItem("aw_admin_scroll");
      if (savedScroll !== null) {
        sessionStorage.removeItem("aw_admin_scroll");
        const y = Number(savedScroll);
        if (Number.isFinite(y) && y > 0) requestAnimationFrame(() => window.scrollTo(0, y));
      }
    } catch {}
    placeToggle();
    const dash = document.getElementById("dash");
    const entry = document.getElementById("entry");
    const obs = new MutationObserver(placeToggle);
    if (dash) obs.observe(dash, { childList: true, attributes: true, attributeFilter: ["hidden"] });
    if (entry) obs.observe(entry, { attributes: true, attributeFilter: ["hidden"] });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
