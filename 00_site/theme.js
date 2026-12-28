(() => {
  if (typeof window === 'undefined' || !document.documentElement) return;
  if (window.__awThemeLoaded) return;
  window.__awThemeLoaded = true;

  const KEY = 'aw-theme-session';
  const SYS_KEY = 'aw-theme-session-sys';
  const LIGHT_BG = '#f4f1ea';
  const DARK_BG = '#080808';
  const root = document.documentElement;
  const mqLight = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  const mqDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  try {
    localStorage.removeItem('aw-theme');
    localStorage.removeItem('aw-theme-override');
  } catch {}

  function systemTheme() {
    if (window.matchMedia) {
      if (window.matchMedia('(prefers-color-scheme: light)').matches) return 'light';
      if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    }
    if (mqLight && mqLight.matches) return 'light';
    if (mqDark && mqDark.matches) return 'dark';
    return 'dark';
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
      if (v !== 'light' && v !== 'dark') return null;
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
  let pocketClearTimer = 0;
  function refreshSafariPockets(bg, forceCycle) {
    if (!document.body) return;
    cancelAnimationFrame(pocketRaf);
    clearTimeout(pocketClearTimer);
    const oldTop = document.getElementById('awSafariTopPocket');
    const oldBot = document.getElementById('awSafariBotPocket');
    if (oldTop) oldTop.remove();
    if (oldBot) oldBot.remove();
    if (!forceCycle) return;
    pocketRaf = requestAnimationFrame(() => {
      if (!document.body) return;
      const t = document.createElement('div');
      t.id = 'awSafariTopPocket';
      t.setAttribute('aria-hidden', 'true');
      t.style.backgroundColor = bg;
      const b = document.createElement('div');
      b.id = 'awSafariBotPocket';
      b.setAttribute('aria-hidden', 'true');
      b.style.backgroundColor = bg;
      document.body.appendChild(t);
      document.body.appendChild(b);
      pocketClearTimer = setTimeout(() => {
        t.remove();
        b.remove();
      }, 120);
    });
  }

  let metaRaf = 0;
  function updateMeta(theme, isToggle) {
    const bg = theme === 'light' ? LIGHT_BG : DARK_BG;
    if (document.head) {
      let cs = document.querySelector('meta[name="color-scheme"]');
      if (!cs) {
        cs = document.createElement('meta');
        cs.name = 'color-scheme';
        document.head.insertBefore(cs, document.head.firstChild);
      }
      cs.setAttribute('content', theme);

      cancelAnimationFrame(metaRaf);
      const setThemeMeta = () => {
        if (!document.head) return;
        document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
        const tc = document.createElement('meta');
        tc.name = 'theme-color';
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
    root.style.setProperty('background-color', bg, 'important');
    root.style.setProperty('color-scheme', theme, 'important');
    if (document.body) {
      if (root.classList.contains('aw-grain-root')) {
        document.body.style.setProperty('background-color', 'transparent', 'important');
      } else {
        document.body.style.setProperty('background-color', bg, 'important');
      }
    }
    const backdrop = document.getElementById('awCanvasBackdrop');
    if (backdrop) backdrop.style.backgroundColor = root.classList.contains('aw-grain-root') ? 'transparent' : bg;
    const canvasStyle = document.getElementById('site-canvas');
    if (canvasStyle) canvasStyle.disabled = theme === 'light';
    refreshSafariPockets(bg, !!isToggle);
  }

  function syncButton(theme) {
    const btn = document.getElementById('awThemeToggle');
    if (!btn) return;
    const isLight = theme === 'light';
    btn.setAttribute('aria-pressed', isLight ? 'true' : 'false');
    btn.setAttribute('aria-label', isLight ? 'Switch to dark mode' : 'Switch to light mode');
    btn.setAttribute('title', isLight ? 'Dark mode' : 'Light mode');
  }

  function applyTheme(theme, persist, isToggle) {
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    if (persist) {
      try {
        const curSys = systemTheme();
        if (theme === curSys) {
          clearOverride();
        } else {
          sessionStorage.setItem(KEY, theme);
          sessionStorage.setItem(SYS_KEY, curSys);
        }
      } catch {}
    }
    updateMeta(theme, isToggle);
    syncButton(theme);
    try {
      window.dispatchEvent(new CustomEvent('aw-theme-change', { detail: { theme } }));
    } catch {}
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
    if (m.addEventListener) m.addEventListener('change', onSystemChange);
    else if (m.addListener) m.addListener(onSystemChange);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncWithDevice();
  });
  window.addEventListener('pageshow', syncWithDevice);
  window.addEventListener('focus', syncWithDevice);

  window.awToggleTheme = () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(next, true, true);
  };

  /* ==================== APPLE LIQUID GLASS CREAM THEME (#F4F1EA) ==================== */
  const style = document.createElement('style');
  style.id = 'aw-theme-style';
  style.textContent = `
/* ---------- Centered Monochrome Half-Circle Toggle (Between Coordinates & Timecode) ---------- */
#awThemeToggle {
  position: fixed;
  top: 36px;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 10004;
  width: 26px;
  height: 26px;
  padding: 0;
  margin: 0;
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.36);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  pointer-events: auto;
  opacity: 0;
  transition: opacity 0.65s ease, color 0.22s ease;
  -webkit-tap-highlight-color: transparent;
  outline: none;
  line-height: 0;
}
#awThemeToggle.ready { opacity: 1; }
#awThemeToggle.muted { opacity: 0 !important; pointer-events: none !important; }
#awThemeToggle:hover,
#awThemeToggle:focus-visible {
  color: rgba(255, 255, 255, 0.88);
}
#awThemeToggle:focus-visible {
  outline: 1px solid rgba(255, 255, 255, 0.45);
  outline-offset: 2px;
  border-radius: 50%;
}
#awThemeToggle svg {
  width: 11px;
  height: 11px;
  display: block;
  transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}
html[data-theme="light"] #awThemeToggle {
  color: rgba(16, 15, 13, 0.46);
}
html[data-theme="light"] #awThemeToggle:hover,
html[data-theme="light"] #awThemeToggle:focus-visible {
  color: #000000;
}
html[data-theme="light"] #awThemeToggle:focus-visible {
  outline-color: rgba(16, 15, 13, 0.45);
}
html[data-theme="light"] #awThemeToggle svg {
  transform: rotate(180deg);
}
@media (max-width: 820px) {
  #awThemeToggle { width: 28px; height: 28px; }
  #awThemeToggle svg { width: 10.5px; height: 10.5px; }
}
@media print {
  #awThemeToggle { display: none !important; }
}

/* Remove hidden fixed overlays from layout tree so iOS 26 Safari never caches their tint on the status bar */
#opening-study.cleared:not(.closing-settled):not(.ms-fading),
#swipe-study:not(.active) {
  display: none !important;
}

/* Full-bleed edge-to-edge backdrop behind iOS Safari / IG safe areas */
#awCanvasBackdrop {
  position: fixed;
  top: -200px;
  right: -60px;
  bottom: -200px;
  left: -60px;
  z-index: -1;
  pointer-events: none;
  background-color: #080808;
}
html[data-theme="light"] #awCanvasBackdrop {
  background-color: #f4f1ea !important;
}

/* Solid 6px top/bottom edge samplers for iOS 26 Safari Liquid Glass chrome (removed/re-inserted on toggle, zero reload) */
#awSafariTopPocket,
#awSafariBotPocket {
  display: none;
}
@media (pointer: coarse) {
  #awSafariTopPocket {
    display: block;
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    width: 100%;
    height: 6px;
    z-index: 9990;
    pointer-events: none;
    background-color: #080808;
  }
  #awSafariBotPocket {
    display: block;
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    width: 100%;
    height: 6px;
    z-index: 9990;
    pointer-events: none;
    background-color: #080808;
  }
  html[data-theme="light"] #awSafariTopPocket,
  html[data-theme="light"] #awSafariBotPocket {
    background-color: #f4f1ea !important;
  }
}

/* Guarantee full-bleed dark canvas edge-to-edge (100lvh) on mobile Safari & IG viewer */
html[data-theme="dark"] {
  background-color: #080808 !important;
  color-scheme: dark !important;
  min-height: 100lvh !important;
}
html[data-theme="dark"] body {
  background-color: #080808 !important;
  min-height: 100lvh !important;
}
/* Dark mode: keep grain strictly in negative space (opaque backing behind every glass frame, pill, arrow & icon) */
html[data-theme="dark"] body .glass-frame:not(.epk-link):not(.hero-screener),
html[data-theme="dark"] body.is-mobile-webkit .glass-frame:not(.epk-link):not(.hero-screener),
html[data-theme="dark"] body .poster-frame,
html[data-theme="dark"] body .poster-glass-frame,
html[data-theme="dark"] body .mscene .poster-glass-frame,
html[data-theme="dark"] body #unsaying .poster-glass-frame,
html[data-theme="dark"] body .stills-frame,
html[data-theme="dark"] body .single-still-frame,
html[data-theme="dark"] body .bts-video-frame,
html[data-theme="dark"] body .bts-photo-frame,
html[data-theme="dark"] body .cast-photo,
html[data-theme="dark"] body #monos-logo-section .footer-icon,
html[data-theme="dark"] body .contact-footer .footer-icon,
html[data-theme="dark"] body .footer-icon,
html[data-theme="dark"] body #viewerNav,
html[data-theme="dark"] body #viewerScenePill,
html[data-theme="dark"] body .project-modal-close,
html[data-theme="dark"] body .nav,
html[data-theme="dark"] body .section-label,
html[data-theme="dark"] body .hero-contact-pill,
html[data-theme="dark"] body #screenerRequestTrigger,
html[data-theme="dark"] body .epk-link,
html[data-theme="dark"] body .action-pill,
html[data-theme="dark"] body .screener-pill,
html[data-theme="dark"] body .home-pill,
html[data-theme="dark"] body .pill,
html[data-theme="dark"] body #contents-button,
html[data-theme="dark"] body #close-contents,
html[data-theme="dark"] body .narration-player,
html[data-theme="dark"] body .deck-arrow,
html[data-theme="dark"] body .feature-nav-btn,
html[data-theme="dark"] body .gallery-nav-btn,
html[data-theme="dark"] body .cast-nav-btn,
html[data-theme="dark"] body .stills-arrow,
html[data-theme="dark"] body .bts-arrow,
html[data-theme="dark"] body #credits .credits-ctrl-btn,
html[data-theme="dark"] body #credits .credits-toggle-btn,
html[data-theme="dark"] body .film-modal-cta,
html[data-theme="dark"] body .pitch-deck-popup-submit,
html[data-theme="dark"] body .assets-panel {
  background-color: #080808 !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
html[data-theme="dark"] body #viewerNav::after,
html[data-theme="dark"] body #viewerScenePill::after,
html[data-theme="dark"] body .project-modal-close::after,
html[data-theme="dark"] body .nav::after,
html[data-theme="dark"] body .section-label::after,
html[data-theme="dark"] body .hero-contact-pill::after,
html[data-theme="dark"] body #screenerRequestTrigger::after,
html[data-theme="dark"] body .epk-link::after,
html[data-theme="dark"] body #contents-button::after,
html[data-theme="dark"] body #close-contents::after,
html[data-theme="dark"] body .narration-player::after,
html[data-theme="dark"] body .film-modal-cta::after,
html[data-theme="dark"] body .pitch-deck-popup-submit::after,
html[data-theme="dark"] body #monos-logo-section .footer-icon::after,
html[data-theme="dark"] body .contact-footer .footer-icon::after,
html[data-theme="dark"] body .footer-icon::after {
  display: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  filter: none !important;
  -webkit-filter: none !important;
}
html.aw-grain-root body,
html.aw-grain-root #awCanvasBackdrop {
  background: transparent !important;
  background-color: transparent !important;
}
@media (pointer: coarse) {
  html.aw-grain-root {
    min-height: 100lvh !important;
    height: 100lvh !important;
    overflow: visible !important;
  }
}
html.aw-grain-root #opGrainLayer {
  display: none !important;
}

/* ==================== FULL-SCREEN CREAM LIGHT MODE (#F4F1EA) · ZERO DROP SHADOWS ==================== */
html[data-theme="light"] {
  background-color: #f4f1ea !important;
  color-scheme: light !important;
  min-height: 100lvh !important;
  --bg: #f4f1ea;
  --bg-dark: #f4f1ea;
  --paper: #f4f1ea;
  --ink: #141311;
  --body: #181715;
  --muted: #5c5952;
  --subtle: #6a665e;
  --line: #d7d2c6;
  --display: #2e2c27;
  --display-line: rgba(20, 18, 14, 0.22);
  --panel-bg: #f7f4ee;
  --panel-outer: rgba(20, 18, 14, 0.16);
  --panel-inner: rgba(20, 18, 14, 0.09);
  --frame-outer: rgba(20, 18, 14, 0.16);
  --frame-inner: rgba(20, 18, 14, 0.10);
  --text-bright: #000000;
  --text-high: rgba(16, 15, 13, 0.90);
  --text-mid: rgba(16, 15, 13, 0.58);
  --text-dim: rgba(16, 15, 13, 0.34);
  --text-ghost: rgba(16, 15, 13, 0.08);
  --border: rgba(20, 18, 14, 0.14);
  --lg-shadow-color: rgba(255, 255, 255, 0.96);
  --lg-tint-color: 255, 255, 255;
  --lg-tint-opacity: 0.56;
  --lg-border-color: rgba(255, 255, 255, 0.90);
  --lg-border-width: 1px;
  --lg-outer-shadow-blur: 0px;
}

/* Guarantee 100% full-viewport cream canvas on html/body while keeping scenes transparent so #optical-plate (z:6) stays visible */
html[data-theme="light"],
html[data-theme="light"] body,
html[data-theme="light"] #archive,
html[data-theme="light"] #rotate-overlay,
html[data-theme="light"]:has(.film-modal.active),
html[data-theme="light"] body:has(.film-modal.active) {
  background-color: #f4f1ea !important;
}
html[data-theme="light"].aw-grain-root body {
  background-color: transparent !important;
}
html[data-theme="light"] main,
html[data-theme="light"] .content,
html[data-theme="light"] section,
html[data-theme="light"] .work-section,
html[data-theme="light"] .mscene,
html[data-theme="light"] .film-scene,
html[data-theme="light"] .feature-page,
html[data-theme="light"] .contact-scene,
html[data-theme="light"] #bio-section,
html[data-theme="light"] .bio-content,
html[data-theme="light"] #unsaying,
html[data-theme="light"] #narrative,
html[data-theme="light"] #corpus,
html[data-theme="light"] #monos-logo-section {
  background: transparent !important;
  background-color: transparent !important;
}

html[data-theme="light"] body {
  color: #181715 !important;
  min-height: 100lvh !important;
}

html[data-theme="light"] ::selection {
  background: #141311;
  color: #f4f1ea;
}

/* ---------- Opening & Closing Monos Pros Monon Animation on Cream Paper ---------- */
html[data-theme="light"] #opening-study:not(.closing-settled) {
  background: #f4f1ea !important;
  color: #141311 !important;
  --intro-line: rgba(14, 13, 11, 0.84) !important;
}
/* CRITICAL: When closing animation settles on #monos-logo-section, stay transparent so footer shows through! */
html[data-theme="light"] #opening-study.closing-settled {
  background: transparent !important;
  color: #141311 !important;
  --intro-line: rgba(14, 13, 11, 0.84) !important;
}
html[data-theme="light"] #opening-study .full-brand {
  filter: invert(1) !important;
}
html[data-theme="light"] #opening-study .field {
  background: repeating-linear-gradient(0deg, transparent 0 5px, rgba(16, 15, 13, 0.045) 6px) !important;
}
/* Mobile portrait light mode runs pure crisp vector SVG (.mobile-plate) matching desktop web */
html[data-theme="light"] #opening-study .mobile-plate {
  stroke: rgba(14, 13, 11, 0.86);
}
html[data-theme="light"] #opening-study .mobile-plate text {
  fill: rgba(14, 13, 11, 0.82) !important;
}
html[data-theme="light"] #opening-study button {
  color: #5c5952 !important;
}

/* ---------- Monos End Section & Footer (Transparent Social Icons with Crisp Hairline Border) ---------- */
html[data-theme="light"] #monos-logo-section .footer {
  border-top: 1px solid rgba(20, 18, 14, 0.14) !important;
  background: transparent !important;
}
html[data-theme="light"] #monos-logo-section .footer-icon,
html[data-theme="light"] .contact-footer .footer-icon {
  background: #f4f1ea !important;
  background-color: #f4f1ea !important;
  border: 0.65px solid rgba(20, 18, 14, 0.26) !important;
  border-radius: 12px !important;
  box-shadow: none !important;
}
html[data-theme="light"] #monos-logo-section .footer-icon:hover,
html[data-theme="light"] .contact-footer .footer-icon:hover {
  background: #ece8de !important;
  border-color: rgba(20, 18, 14, 0.48) !important;
  box-shadow: none !important;
}
html[data-theme="light"] #monos-logo-section .footer-icon::before,
html[data-theme="light"] #monos-logo-section .footer-icon::after {
  display: none !important;
}
html[data-theme="light"] #monos-logo-section .footer-icon svg {
  fill: #141311 !important;
  opacity: 0.86;
}
html[data-theme="light"] #monos-logo-section .footer-icon:hover svg {
  fill: #000000 !important;
  opacity: 1;
}
html[data-theme="light"] #monos-logo-section .footer-copyright {
  color: #5c5952 !important;
}
html[data-theme="light"] #monos-logo-section .footer-brand,
html[data-theme="light"] #monos-logo-section img,
html[data-theme="light"] .monos-logo,
html[data-theme="light"] .emblem,
html[data-theme="light"] .publisher-mark,
html[data-theme="light"] .epk-return-home img,
html[data-theme="light"] .film-return-home .film-home-logo img,
html[data-theme="light"] img[src*="monos-logo-transparent.png"] {
  filter: invert(1) !important;
}

/* ---------- Optical Plate, Perimeter, Coordinates, Timecode, Flanks & Swipe Study ---------- */
html[data-theme="light"] #optical-plate { color: #141311 !important; }
html[data-theme="light"] #optical-plate .perim-rule { opacity: 0.14 !important; }
html[data-theme="light"]:not(.op-has-vernier) #optical-plate .perim-tick { opacity: 0.25 !important; }
html[data-theme="light"] #optical-plate .perim-cross { opacity: 0.34 !important; }
html[data-theme="light"] #plateTopCoords { color: rgba(16, 15, 13, 0.48) !important; }
html[data-theme="light"] #plateTimecodeBar .tc-tick { background: rgba(16, 15, 13, 0.28) !important; }
html[data-theme="light"] #plateTimecodeBar .tc-digits { color: rgba(16, 15, 13, 0.62) !important; }
html[data-theme="light"] #optical-plate .flank svg { stroke: rgba(16, 15, 13, 0.88) !important; }
html[data-theme="light"] #optical-plate .flank svg text { fill: rgba(16, 15, 13, 0.46) !important; }
html[data-theme="light"] #optical-plate .flank svg .g-proj { opacity: 0.38 !important; }
html[data-theme="light"] #optical-plate .flank svg .g-guide { opacity: 0.18 !important; }
html[data-theme="light"] #optical-plate .flank svg .g-meas { opacity: 0.28 !important; }
html[data-theme="light"] #optical-plate .flank-caption { color: rgba(16, 15, 13, 0.44) !important; }
html[data-theme="light"] #swipe-study { --swipe-line: rgba(16, 15, 13, 0.34) !important; color: #141311 !important; }
html[data-theme="light"] #swipe-study svg { stroke: rgba(16, 15, 13, 0.38) !important; }

/* ---------- Authentic Apple Liquid Glass Pills & Arrows (ZERO Drop Shadows, Opaque Backing, Pure Black Text) ---------- */
html[data-theme="light"] body #viewerNav,
html[data-theme="light"] body #viewerScenePill,
html[data-theme="light"] body .project-modal-close,
html[data-theme="light"] body .nav,
html[data-theme="light"] body .hero-contact-pill,
html[data-theme="light"] body .section-label,
html[data-theme="light"] body #contents-button,
html[data-theme="light"] body .narration-player,
html[data-theme="light"] body #close-contents,
html[data-theme="light"] body .film-modal-cta,
html[data-theme="light"] body .pitch-deck-popup-submit,
html[data-theme="light"] body #unsaying #screenerRequestTrigger,
html[data-theme="light"] body.is-mobile-webkit #screenerRequestTrigger.glass-frame,
html[data-theme="light"] body #screenerRequestTrigger,
html[data-theme="light"] body #film-story .epk-link,
html[data-theme="light"] body .epk-link.glass-frame,
html[data-theme="light"] body.is-mobile-webkit .epk-link.glass-frame,
html[data-theme="light"] body .epk-link {
  background: #f6f3ec !important;
  background-color: #f6f3ec !important;
  border: none !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  color: #000000 !important;
}
html[data-theme="light"] body #viewerScenePill,
html[data-theme="light"] body .project-modal-close,
html[data-theme="light"] body .section-label,
html[data-theme="light"] body .hero-contact-pill,
html[data-theme="light"] body #unsaying #screenerRequestTrigger,
html[data-theme="light"] body #screenerRequestTrigger,
html[data-theme="light"] body #film-story .epk-link,
html[data-theme="light"] body .epk-link {
  border-radius: 50px !important;
}
html[data-theme="light"] body #film-story .epk-link,
html[data-theme="light"] body .epk-link.glass-frame,
html[data-theme="light"] .epk-link,
html[data-theme="light"] body #unsaying #screenerRequestTrigger,
html[data-theme="light"] #screenerRequestTrigger {
  position: relative !important;
  isolation: isolate !important;
}
html[data-theme="light"] .hero-contact-pill,
html[data-theme="light"] .section-label,
html[data-theme="light"] #viewerScenePill,
html[data-theme="light"] #contents-button,
html[data-theme="light"] .narration-player,
html[data-theme="light"] #close-contents,
html[data-theme="light"] .film-modal-cta,
html[data-theme="light"] .pitch-deck-popup-submit,
html[data-theme="light"] body #unsaying #screenerRequestTrigger,
html[data-theme="light"] body #unsaying #screenerRequestTrigger span,
html[data-theme="light"] #screenerRequestTrigger,
html[data-theme="light"] #screenerRequestTrigger span,
html[data-theme="light"] body #film-story .epk-link,
html[data-theme="light"] body #film-story .epk-link span,
html[data-theme="light"] .epk-link,
html[data-theme="light"] .epk-link span {
  color: #000000 !important;
}

html[data-theme="light"] body #viewerNav::before,
html[data-theme="light"] body #viewerScenePill::before,
html[data-theme="light"] body .project-modal-close::before,
html[data-theme="light"] body .nav::before,
html[data-theme="light"] body .hero-contact-pill::before,
html[data-theme="light"] body .section-label::before,
html[data-theme="light"] body #contents-button::before,
html[data-theme="light"] body .narration-player::before,
html[data-theme="light"] body #close-contents::before,
html[data-theme="light"] body .film-modal-cta::before,
html[data-theme="light"] body .pitch-deck-popup-submit::before,
html[data-theme="light"] body #unsaying #screenerRequestTrigger::before,
html[data-theme="light"] body.is-mobile-webkit #screenerRequestTrigger.glass-frame::before,
html[data-theme="light"] body #screenerRequestTrigger::before,
html[data-theme="light"] body #film-story .epk-link::before,
html[data-theme="light"] body .epk-link.glass-frame::before,
html[data-theme="light"] body.is-mobile-webkit .epk-link.glass-frame::before,
html[data-theme="light"] body .epk-link::before {
  display: block !important;
  z-index: -1 !important;
  background: linear-gradient(
    180deg,
    #fdfcf9 0%,
    #f6f3ec 48%,
    #faf8f3 100%
  ) !important;
  border: 1px solid rgba(255, 255, 255, 0.94) !important;
  box-shadow:
    inset 0 1.5px 1px rgba(255, 255, 255, 0.99),
    inset 0 -1px 1.5px rgba(20, 18, 14, 0.08),
    inset 0 0 8px rgba(255, 255, 255, 0.44),
    0 0 0 0.65px rgba(20, 18, 14, 0.16) !important;
}

html[data-theme="light"] body #unsaying #screenerRequestTrigger::before,
html[data-theme="light"] body #unsaying #screenerRequestTrigger::after,
html[data-theme="light"] body #film-story .epk-link::before,
html[data-theme="light"] body #film-story .epk-link::after {
  border-radius: 50px !important;
}

html[data-theme="light"] body #viewerNav::after,
html[data-theme="light"] body #viewerScenePill::after,
html[data-theme="light"] body .project-modal-close::after,
html[data-theme="light"] body .nav::after,
html[data-theme="light"] body .hero-contact-pill::after,
html[data-theme="light"] body .section-label::after,
html[data-theme="light"] body #contents-button::after,
html[data-theme="light"] body .narration-player::after,
html[data-theme="light"] body #close-contents::after,
html[data-theme="light"] body .film-modal-cta::after,
html[data-theme="light"] body .pitch-deck-popup-submit::after,
html[data-theme="light"] body #unsaying #screenerRequestTrigger::after,
html[data-theme="light"] body.is-mobile-webkit #screenerRequestTrigger.glass-frame::after,
html[data-theme="light"] body #screenerRequestTrigger::after,
html[data-theme="light"] body #film-story .epk-link::after,
html[data-theme="light"] body .epk-link.glass-frame::after,
html[data-theme="light"] body.is-mobile-webkit .epk-link.glass-frame::after,
html[data-theme="light"] body .epk-link::after {
  display: none !important;
  filter: none !important;
  -webkit-filter: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

html[data-theme="light"] body .hero-contact-pill:hover::before,
html[data-theme="light"] body #contents-button:hover::before,
html[data-theme="light"] body .narration-player:hover::before,
html[data-theme="light"] body #close-contents:hover::before,
html[data-theme="light"] body .film-modal-cta:hover::before,
html[data-theme="light"] body .pitch-deck-popup-submit:hover::before,
html[data-theme="light"] body #unsaying #screenerRequestTrigger:hover::before,
html[data-theme="light"] body #screenerRequestTrigger:hover::before,
html[data-theme="light"] body #film-story .epk-link:hover::before,
html[data-theme="light"] body .epk-link.glass-frame:hover::before,
html[data-theme="light"] body .epk-link:hover::before {
  background: linear-gradient(
    180deg,
    #ffffff 0%,
    #f9f7f2 50%,
    #fcfbf8 100%
  ) !important;
  box-shadow:
    inset 0 1.5px 1px rgba(255, 255, 255, 1),
    inset 0 -1px 1.5px rgba(20, 18, 14, 0.10),
    0 0 0 0.75px rgba(20, 18, 14, 0.25) !important;
}

/* Direct-styled small pills & circular arrow buttons (ZERO drop shadows, pure black text) */
html[data-theme="light"] .action-pill,
html[data-theme="light"] .screener-pill,
html[data-theme="light"] .home-pill,
html[data-theme="light"] .pill:not(#contents-button):not(#close-contents),
html[data-theme="light"] .deck-arrow,
html[data-theme="light"] .feature-nav-btn,
html[data-theme="light"] .gallery-nav-btn,
html[data-theme="light"] .cast-nav-btn,
html[data-theme="light"].film-fixed body main #stills .stills-arrow,
html[data-theme="light"].film-fixed body main #cast-gallery .cast-gallery-shell > .bts-arrow,
html[data-theme="light"].film-fixed body main #film-bts-photos .bts-arrow,
html[data-theme="light"] #credits .credits-ctrl-btn,
html[data-theme="light"] #credits .credits-toggle-btn {
  background-color: #f6f3ec !important;
  background-image: linear-gradient(
    180deg,
    #fdfcf9 0%,
    #f6f3ec 48%,
    #faf8f3 100%
  ) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border: 1px solid rgba(255, 255, 255, 0.94) !important;
  box-shadow:
    inset 0 1.5px 1px rgba(255, 255, 255, 0.99),
    inset 0 -1px 1.5px rgba(20, 18, 14, 0.08),
    inset 0 0 8px rgba(255, 255, 255, 0.44),
    0 0 0 0.65px rgba(20, 18, 14, 0.16) !important;
  color: #000000 !important;
}

html[data-theme="light"] .action-pill,
html[data-theme="light"] .screener-pill,
html[data-theme="light"] .home-pill,
html[data-theme="light"] .pill:not(#contents-button):not(#close-contents),
html[data-theme="light"] #credits .credits-toggle-btn {
  border-radius: 50px !important;
}

html[data-theme="light"] .action-pill:hover,
html[data-theme="light"] .screener-pill:hover,
html[data-theme="light"] .home-pill:hover,
html[data-theme="light"] .pill:not(#contents-button):not(#close-contents):hover,
html[data-theme="light"] .deck-arrow:hover,
html[data-theme="light"] .feature-nav-btn:hover,
html[data-theme="light"] .gallery-nav-btn:hover,
html[data-theme="light"].film-fixed body main #stills .stills-arrow:hover,
html[data-theme="light"].film-fixed body main #cast-gallery .cast-gallery-shell > .bts-arrow:hover,
html[data-theme="light"].film-fixed body main #film-bts-photos .bts-arrow:hover,
html[data-theme="light"] #credits .credits-ctrl-btn:hover,
html[data-theme="light"] #credits .credits-toggle-btn:hover {
  background-color: #f9f7f2 !important;
  background-image: linear-gradient(
    180deg,
    #ffffff 0%,
    #f9f7f2 50%,
    #fcfbf8 100%
  ) !important;
  box-shadow:
    inset 0 1.5px 1px rgba(255, 255, 255, 1),
    inset 0 -1px 1.5px rgba(20, 18, 14, 0.10),
    0 0 0 0.75px rgba(20, 18, 14, 0.25) !important;
  color: #000000 !important;
}
html[data-theme="light"] .action-pill::after,
html[data-theme="light"] .screener-pill::after,
html[data-theme="light"] .home-pill::after,
html[data-theme="light"] .feature-nav-btn::after,
html[data-theme="light"] .deck-arrow::after,
html[data-theme="light"] .gallery-nav-btn::after,
html[data-theme="light"] .cast-nav-btn::after {
  display: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

/* Stills inline rail ticks: pure minimal dashes (NEVER bubbles/pills!) */
html[data-theme="light"].film-fixed body main #stills .stills-tick {
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
html[data-theme="light"].film-fixed body main #stills .stills-tick::before {
  background: rgba(20, 18, 14, 0.24) !important;
}
html[data-theme="light"].film-fixed body main #stills .stills-tick:hover::before {
  background: rgba(20, 18, 14, 0.52) !important;
}
html[data-theme="light"].film-fixed body main #stills .stills-tick[aria-current="true"]::before {
  background: #141311 !important;
}

html[data-theme="light"] .nav a { color: #141311 !important; }
html[data-theme="light"] .nav a:hover { color: #000000 !important; }
html[data-theme="light"] .deck-arrow svg,
html[data-theme="light"] .feature-nav-btn svg,
html[data-theme="light"] .gallery-nav-btn svg,
html[data-theme="light"].film-fixed body main #stills .stills-arrow svg,
html[data-theme="light"].film-fixed body main #cast-gallery .bts-arrow svg,
html[data-theme="light"].film-fixed body main #film-bts-photos .bts-arrow svg,
html[data-theme="light"] #credits .credits-ctrl-btn svg {
  stroke: #000000 !important;
  color: #000000 !important;
}

/* ---------- Solid Archival Glass Containers (Single Crisp 0.75px Border, Zero Grain Inside Any Glass Element) ---------- */
html[data-theme="light"] .glass-frame:not(.epk-link):not(.hero-screener),
html[data-theme="light"] .poster-frame,
html[data-theme="light"] .poster-glass-frame,
html[data-theme="light"] body.is-mobile-webkit .glass-frame:not(.epk-link):not(.hero-screener),
html[data-theme="light"] .mscene .poster-glass-frame,
html[data-theme="light"] #unsaying .poster-glass-frame,
html[data-theme="light"].film-fixed body main #stills .stills-frame,
html[data-theme="light"].film-fixed #stills .single-still-frame,
html[data-theme="light"].film-fixed #stills figure.glass-frame,
html[data-theme="light"].film-fixed #film-bts .bts-video-frame,
html[data-theme="light"].film-fixed #film-bts-photos .bts-photo-frame,
html[data-theme="light"].film-fixed body main #cast-gallery .cast-photo {
  background: #f4f1ea !important;
  background-color: #f4f1ea !important;
  border: 0.75px solid rgba(20, 18, 14, 0.28) !important;
  box-shadow: none !important;
}
html[data-theme="light"] .glass-frame:not(.epk-link):not(.hero-screener)::before,
html[data-theme="light"] .poster-frame::before,
html[data-theme="light"] .poster-glass-frame::before,
html[data-theme="light"] #unsaying .poster-glass-frame::before {
  display: none !important;
}
html[data-theme="light"].film-fixed body main #stills .stills-viewport {
  background: transparent !important;
}
html[data-theme="light"].film-fixed body main .gallery-count,
html[data-theme="light"].film-fixed body main .cast-count,
html[data-theme="light"].film-fixed body main #film-bts-photos .bts-count,
html[data-theme="light"].film-fixed #cast-gallery .cast-slide h2,
html[data-theme="light"].film-fixed #cast-gallery .cast-biography {
  color: #141311 !important;
}
html[data-theme="light"].film-fixed #cast-gallery .cast-label,
html[data-theme="light"].film-fixed #cast-gallery .cast-role,
html[data-theme="light"].film-fixed #stills #stills-heading,
html[data-theme="light"].film-fixed #stills .film-stills-label,
html[data-theme="light"].film-fixed #credits > h2,
html[data-theme="light"].film-fixed .bts-heading,
html[data-theme="light"].film-fixed .film-facts {
  color: #5c5952 !important;
}
html[data-theme="light"] .film-return-home .film-home-logo img {
  filter: invert(1) !important;
}
html[data-theme="light"] .glass-reflection { opacity: 0 !important; }

/* Remove hardcoded #080808 background behind poster images on mobile & desktop */
html[data-theme="light"] .mscene .poster-image,
html[data-theme="light"] #unsaying .poster-image,
html[data-theme="light"] .poster-deck .deck-card .poster-image {
  background: transparent !important;
}

/* Long Form Stacked Feature Poster Deck -> Solid opaque cream mats (#f4f1ea) with crisp borders matching mobile */
html[data-theme="light"] #narrative .poster-deck .deck-card {
  background: transparent !important;
  box-shadow: none !important;
}
html[data-theme="light"] #narrative .poster-deck .deck-card .poster-glass-frame,
html[data-theme="light"] body.is-mobile-webkit #narrative .poster-deck .deck-card .poster-glass-frame {
  background: #f4f1ea !important;
  background-color: #f4f1ea !important;
  border: 0.75px solid rgba(20, 18, 14, 0.28) !important;
  box-shadow: none !important;
}
html[data-theme="light"] #narrative .poster-deck .deck-card .glass-inner {
  background: #f4f1ea !important;
  background-color: #f4f1ea !important;
}
html[data-theme="light"] #narrative .poster-deck .deck-card .poster-glass-frame::before {
  display: none !important;
}
/* Keep EVERY stacked card's cream mat 100% opaque (zero bleed-through); only dim side-card artwork & border */
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="0"] {
  filter: none !important;
  opacity: 1 !important;
}
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="1"],
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="-1"] {
  filter: none !important;
  opacity: 1 !important;
}
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="1"] .poster-glass-frame,
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="-1"] .poster-glass-frame {
  border-color: rgba(20, 18, 14, 0.22) !important;
}
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="1"] .poster-image,
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="-1"] .poster-image {
  opacity: 0.72 !important;
}
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="2"],
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="-2"] {
  filter: none !important;
  opacity: 1 !important;
}
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="2"] .poster-glass-frame,
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="-2"] .poster-glass-frame {
  border-color: rgba(20, 18, 14, 0.16) !important;
}
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="2"] .poster-image,
html[data-theme="light"] #narrative .poster-deck .deck-card[data-pos="-2"] .poster-image {
  opacity: 0.46 !important;
}

/* ---------- Pure Black Script Titles, Credit Cards (Text + Logos) & Ink Wordmarks ---------- */
html[data-theme="light"] .title-wordmark,
html[data-theme="light"] .film-story-title,
html[data-theme="light"] .actual-credit-art,
html[data-theme="light"] .press-wordmark,
html[data-theme="light"] .film-modal-logo {
  filter: brightness(0) !important;
}
html[data-theme="light"] .credit-card-img,
html[data-theme="light"] .credit-card-art {
  filter: invert(1) contrast(1.25) !important;
}

/* ---------- Typography across Home, Contact, Film, Feature, Press & 404 ---------- */
html[data-theme="light"] .hero-name,
html[data-theme="light"] .hero-title,
html[data-theme="light"] .bio-text,
html[data-theme="light"] .bio-extended,
html[data-theme="light"] .contact-email,
html[data-theme="light"] .contact-lead,
html[data-theme="light"] .contact-location,
html[data-theme="light"] .deck-count,
html[data-theme="light"] .deck-counter,
html[data-theme="light"] .deck-title,
html[data-theme="light"] .deck-meta,
html[data-theme="light"] .film-imdb,
html[data-theme="light"] .film-story-logline,
html[data-theme="light"] .film-story-synopsis,
html[data-theme="light"] .film-credits dt,
html[data-theme="light"] .film-credits dd,
html[data-theme="light"] .cast-name,
html[data-theme="light"] .cast-biography,
html[data-theme="light"] .asset-name,
html[data-theme="light"] .feature-page h1,
html[data-theme="light"] .feature-page h2,
html[data-theme="light"] .feature-page p,
html[data-theme="light"] .feature-page li,
html[data-theme="light"] main h1 {
  color: #141311 !important;
}

html[data-theme="light"] .contact-note,
html[data-theme="light"] .contact-sub,
html[data-theme="light"] .film-production-status,
html[data-theme="light"] .film-information .credit-heading,
html[data-theme="light"] .cast-role,
html[data-theme="light"] .asset-meta,
html[data-theme="light"] .press-contact,
html[data-theme="light"] .press-copyright,
html[data-theme="light"] .feature-folio,
html[data-theme="light"] .feature-heading,
html[data-theme="light"] .cover-meta,
html[data-theme="light"] .press-heading,
html[data-theme="light"] .code,
html[data-theme="light"] .note {
  color: #5c5952 !important;
}

html[data-theme="light"] .cast-label,
html[data-theme="light"] #bts-heading,
html[data-theme="light"] #bts-photos-heading,
html[data-theme="light"] .film-credits-heading,
html[data-theme="light"] #film-story h2 {
  color: #2e2c27 !important;
}

/* ---------- Scroll Cue (Zero Drop Shadows) ---------- */
html[data-theme="light"] #scrollCue,
html[data-theme="light"] .scroll-cue,
html[data-theme="light"] #scrollCue svg,
html[data-theme="light"] .scroll-cue svg {
  color: rgba(16, 15, 13, 0.56) !important;
  stroke: rgba(16, 15, 13, 0.56) !important;
  filter: none !important;
  box-shadow: none !important;
}

/* ---------- Press Kit & Modals (Crystal Glass, Zero Drop Shadows) ---------- */
html[data-theme="light"] .assets-panel {
  background: linear-gradient(
    155deg,
    #fdfcf9 0%,
    #f6f3ec 50%,
    #faf8f3 100%
  ) !important;
  border: 1px solid rgba(255, 255, 255, 0.92) !important;
  box-shadow:
    inset 0 1.5px 1px rgba(255, 255, 255, 0.98),
    inset 0 -1px 1.5px rgba(20, 18, 14, 0.06),
    0 0 0 0.65px rgba(20, 18, 14, 0.16) !important;
}
html[data-theme="light"] .assets-panel-inner { border-color: rgba(20, 18, 14, 0.09) !important; }
html[data-theme="light"] .asset-link { border-bottom-color: rgba(20, 18, 14, 0.09) !important; }
html[data-theme="light"] .asset-link:hover { background: rgba(20, 18, 14, 0.035) !important; }
html[data-theme="light"] .film-modal,
html[data-theme="light"] .request-modal,
html[data-theme="light"] .modal-backdrop { background: rgba(244, 241, 234, 0.90) !important; }
html[data-theme="light"] .film-modal-card,
html[data-theme="light"] .request-modal-card,
html[data-theme="light"] .modal-panel,
html[data-theme="light"] .popup-panel {
  background: #f6f3ec !important;
  color: #141311 !important;
  border: 1px solid rgba(255, 255, 255, 0.92) !important;
  box-shadow: 0 0 0 0.65px rgba(20, 18, 14, 0.18) !important;
}
html[data-theme="light"] input,
html[data-theme="light"] textarea,
html[data-theme="light"] select {
  background: #ece8de !important;
  color: #141311 !important;
  border-color: rgba(20, 18, 14, 0.20) !important;
  box-shadow: none !important;
}

/* ---------- Henosis Archival Book Reader ---------- */
html[data-theme="light"] .book-front .author,
html[data-theme="light"] .front-quote,
html[data-theme="light"] .chapter-head blockquote,
html[data-theme="light"] .chapter-head cite,
html[data-theme="light"] .front-quote cite,
html[data-theme="light"] .toc-part .eyebrow,
html[data-theme="light"] .printed-part h3,
html[data-theme="light"] .printed-part a span:last-child,
html[data-theme="light"] .notes,
html[data-theme="light"] .passage sup a,
html[data-theme="light"] .endmatter .copyright { color: #5c5952 !important; }
html[data-theme="light"] .book-front h1,
html[data-theme="light"] .chapter-head h2,
html[data-theme="light"] .passage,
html[data-theme="light"] .contents > h2,
html[data-theme="light"] .printed-contents h2,
html[data-theme="light"] .toc-part li a,
html[data-theme="light"] .printed-part a,
html[data-theme="light"] .part-divider p,
html[data-theme="light"] .part-divider h2,
html[data-theme="light"] .copyright-copy,
html[data-theme="light"] .author-page p,
html[data-theme="light"] .endmatter blockquote,
html[data-theme="light"] .endmatter .byline,
html[data-theme="light"] .endmatter .footer-links a { color: #141311 !important; }
html[data-theme="light"] .printed-part a:hover,
html[data-theme="light"] .copyright-copy a:hover,
html[data-theme="light"] .passage sup a:hover,
html[data-theme="light"] .endmatter .footer-links a:hover,
html[data-theme="light"] .status-jump:hover { color: #000000 !important; }
html[data-theme="light"] .contents,
html[data-theme="light"] .chapter-head,
html[data-theme="light"] .notes,
html[data-theme="light"] .endmatter { border-color: #d7d2c6 !important; }
html[data-theme="light"] .chapter-rail::before { background: rgba(20, 18, 14, 0.14) !important; }
html[data-theme="light"] .chapter-rail .rail-fill { background: #141311 !important; }
html[data-theme="light"] .chapter-rail a { background: #f4f1ea !important; color: #7c786e !important; }
html[data-theme="light"] .chapter-rail a::before { background: #f4f1ea !important; color: #141311 !important; }
html[data-theme="light"] .chapter-rail a:hover,
html[data-theme="light"] .chapter-rail a[aria-current="true"] { color: #000000 !important; }
html[data-theme="light"] .chapter-rail a[aria-current="true"]::after { border-color: rgba(20, 18, 14, 0.36) !important; }
html[data-theme="light"] #reading-location,
html[data-theme="light"] #reading-percent { color: #5c5952 !important; }
html[data-theme="light"] dialog {
  background: #f6f3ec !important;
  color: #141311 !important;
  border: 1px solid rgba(255, 255, 255, 0.92) !important;
  box-shadow: 0 0 0 0.65px rgba(20, 18, 14, 0.18) !important;
}
html[data-theme="light"] dialog::backdrop { background: rgba(20, 18, 14, 0.30) !important; }

/* Henosis Full-Screen Chapter Modal (#contents-dialog) & Footnote Modal (#note-dialog) */
html[data-theme="light"] #contents-dialog {
  background: #f4f1ea !important;
  color: #141311 !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
}
html[data-theme="light"] #contents-dialog::backdrop {
  background: #f4f1ea !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
html[data-theme="light"] #contents-dialog .reader-menu-card {
  background: #f4f1ea !important;
  color: #141311 !important;
  border: 1px solid rgba(20, 18, 14, 0.18) !important;
  box-shadow: none !important;
}
html[data-theme="light"] #contents-dialog #dialog-title {
  color: #141311 !important;
}
html[data-theme="light"] #contents-dialog .reader-menu-divider {
  background: rgba(20, 18, 14, 0.20) !important;
}
html[data-theme="light"] #contents-dialog .printed-part h3,
html[data-theme="light"] #contents-dialog .printed-part a span:last-child {
  color: #6a665e !important;
}
html[data-theme="light"] #contents-dialog .printed-part a,
html[data-theme="light"] #contents-dialog .menu-bottom a,
html[data-theme="light"] #contents-dialog .menu-bottom button {
  color: #141311 !important;
}
html[data-theme="light"] #contents-dialog .printed-part a:hover,
html[data-theme="light"] #contents-dialog .printed-part a[aria-current="true"],
html[data-theme="light"] #contents-dialog .menu-bottom a:hover,
html[data-theme="light"] #contents-dialog .menu-bottom button:hover {
  color: #000000 !important;
}
html[data-theme="light"] #note-dialog {
  background: #f6f3ec !important;
  color: #141311 !important;
  border: 1px solid rgba(20, 18, 14, 0.18) !important;
  box-shadow: none !important;
}
html[data-theme="light"] #note-dialog::backdrop {
  background: rgba(244, 241, 234, 0.78) !important;
  backdrop-filter: blur(12px) !important;
  -webkit-backdrop-filter: blur(12px) !important;
}
html[data-theme="light"] #note-dialog #note-title,
html[data-theme="light"] #note-content,
html[data-theme="light"] #note-content p {
  color: #141311 !important;
}
html[data-theme="light"] #note-content a {
  color: #5c5952 !important;
}
html[data-theme="light"] #note-content a:hover {
  color: #000000 !important;
}

/* Henosis Narration Audio Player & Spoken Word Highlight */
html[data-theme="light"] .narration-player button {
  color: #141311 !important;
}
html[data-theme="light"] .narration-player button:hover:not(:disabled) {
  color: #000000 !important;
}
html[data-theme="light"] #narration-chapter {
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
  color: #000000 !important;
  color-scheme: light !important;
}
html[data-theme="light"] #narration-chapter option,
html[data-theme="light"] #narration-chapter optgroup {
  background: #f4f1ea !important;
  color: #141311 !important;
}
html[data-theme="light"] .narration-navigation,
html[data-theme="light"] .narration-timeline,
html[data-theme="light"] .narration-navigation button,
html[data-theme="light"] .narration-player .narration-status {
  color: #5c5952 !important;
}
html[data-theme="light"] .narration-navigation button:hover:not(:disabled) {
  color: #000000 !important;
}
html[data-theme="light"] #narration-seek {
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
  accent-color: #141311 !important;
}
html[data-theme="light"] #narration-seek::-webkit-slider-runnable-track {
  background: rgba(20, 18, 14, 0.24) !important;
}
html[data-theme="light"] #narration-seek::-webkit-slider-thumb {
  background: #141311 !important;
}
html[data-theme="light"] #narration-seek::-moz-range-track {
  background: rgba(20, 18, 14, 0.24) !important;
}
html[data-theme="light"] #narration-seek::-moz-range-thumb {
  background: #141311 !important;
}
html[data-theme="light"] .spoken-current {
  background: rgba(20, 18, 14, 0.09) !important;
  color: #000000 !important;
  box-shadow: 0 0 0 2px rgba(20, 18, 14, 0.09) !important;
}
html[data-theme="light"] .narration-player select:focus-visible,
html[data-theme="light"] .narration-player input:focus-visible,
html[data-theme="light"] #contents-dialog a:focus-visible,
html[data-theme="light"] #contents-dialog button:focus-visible {
  outline-color: rgba(20, 18, 14, 0.45) !important;
}

html[data-theme="light"] .transition { background: #f4f1ea !important; }
html[data-theme="light"] .transition .construction { stroke: #141311 !important; }
html[data-theme="light"] .transition .seed { fill: #141311 !important; }
  `;
  document.head.appendChild(style);

  /* ==================== MOUNT CENTERED HALF-CIRCLE BETWEEN COORDINATES & TIMECODE ==================== */
  function mountToggle() {
    // Re-append #aw-theme-style to END of <head> so it ALWAYS beats late inline <style id="site-canvas">!
    if (document.head && style.parentNode === document.head) {
      document.head.appendChild(style);
    }

    // Mount full-bleed edge-to-edge backdrop behind iOS Safari / IG safe areas
    if (document.body && !document.getElementById('awCanvasBackdrop')) {
      const bg = document.createElement('div');
      bg.id = 'awCanvasBackdrop';
      bg.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(bg, document.body.firstChild);
    }
    updateMeta(root.dataset.theme || 'dark');

    // Restore scroll position after seamless iOS Safari theme reload on subpages
    try {
      const savedScroll = sessionStorage.getItem('aw_theme_scroll');
      if (savedScroll !== null) {
        sessionStorage.removeItem('aw_theme_scroll');
        const y = Number(savedScroll);
        if (Number.isFinite(y) && y > 0) {
          requestAnimationFrame(() => window.scrollTo(0, y));
        }
      }
    } catch {}

    if (!document.body || document.getElementById('awThemeToggle')) return;
    const btn = document.createElement('button');
    btn.id = 'awThemeToggle';
    btn.type = 'button';
    btn.innerHTML =
      '<svg viewBox="0 0 16 16" aria-hidden="true">' +
      '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.2"/>' +
      '<path d="M8 2 A6 6 0 0 1 8 14 Z" fill="currentColor"/>' +
      '</svg>';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      window.awToggleTheme();
    });
    document.body.appendChild(btn);
    syncButton(root.dataset.theme || 'dark');
    try { window.dispatchEvent(new Event('aw-toggle-mounted')); } catch {}

    function syncVisibility() {
      const plate = document.getElementById('optical-plate');
      if (!plate) {
        btn.classList.add('ready');
        return;
      }
      btn.classList.toggle('ready', plate.classList.contains('plate-ready'));
      btn.classList.toggle('muted', plate.classList.contains('plate-muted'));
    }

    const obs = new MutationObserver(syncVisibility);
    function attachPlateObs() {
      const plate = document.getElementById('optical-plate');
      if (plate) {
        obs.observe(plate, { attributes: true, attributeFilter: ['class'] });
        syncVisibility();
      } else {
        setTimeout(() => {
          const p2 = document.getElementById('optical-plate');
          if (p2) {
            obs.observe(p2, { attributes: true, attributeFilter: ['class'] });
            syncVisibility();
          } else {
            btn.classList.add('ready');
          }
        }, 300);
      }
    }
    attachPlateObs();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountToggle);
  } else {
    mountToggle();
  }
})();
