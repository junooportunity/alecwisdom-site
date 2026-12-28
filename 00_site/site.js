(() => {
  if (typeof window === "undefined" || !window.fetch) return;
  if (location.protocol !== "https:" && location.hostname !== "127.0.0.1") return;

  const ENDPOINT = "/api/t";

  function uid() {
    if (crypto && crypto.randomUUID) return crypto.randomUUID();
    return (
      Date.now().toString(36) +
      "-" +
      Math.random().toString(36).slice(2, 12) +
      Math.random().toString(36).slice(2, 10)
    );
  }

  function getVisitor() {
    try {
      let id = localStorage.getItem("aw_vid");
      if (!id || id.length < 8) {
        id = uid();
        localStorage.setItem("aw_vid", id);
      }
      return id;
    } catch {
      return uid();
    }
  }

  function getCampaign() {
    try {
      const params = new URLSearchParams(location.search);
      const raw =
        params.get("ref") ||
        params.get("src") ||
        params.get("c") ||
        params.get("utm_source") ||
        "";
      const clean = raw
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, "")
        .slice(0, 48);
      if (clean) {
        sessionStorage.setItem("aw_camp", clean);
        return clean;
      }
      return sessionStorage.getItem("aw_camp") || "";
    } catch {
      return "";
    }
  }

  function normPath() {
    let p = (location.pathname || "/")
      .replace(/\/index\.html$/i, "/")
      .replace(/\.html$/i, "");
    if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
    if (p === "/bio") return "/contact";
    if (p === "/narrative" || p === "/fiction" || p === "/non-fiction") return "/";
    if (p === "/on-monism") return "/henosis";
    if (p === "/an-unsaying-press") return "/an-unsaying/press";
    return p || "/";
  }

  const visit = uid();
  const visitor = getVisitor();
  const campaign = getCampaign();
  const path = normPath();
  const referrer = document.referrer || "";

  let activeMs = 0;
  let visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
  let lastScene = "";
  let maxDepth = 0;
  const seenScenes = new Set();

  function activeSeconds() {
    let total = activeMs;
    if (visibleSince && document.visibilityState === "visible") {
      total += Math.min(60000, Date.now() - visibleSince);
    }
    return Math.round(total / 100) / 10;
  }

  function send(payload, useBeacon = false) {
    try {
      const body = JSON.stringify({
        visit,
        visitor,
        campaign,
        path,
        referrer,
        active: activeSeconds(),
        depth: maxDepth,
        scene: lastScene,
        ...payload,
      });
      if (useBeacon && navigator.sendBeacon) {
        if (
          navigator.sendBeacon(
            ENDPOINT,
            new Blob([body], { type: "text/plain" }),
          )
        ) {
          return;
        }
      }
      fetch(ENDPOINT, {
        method: "POST",
        body,
        headers: { "Content-Type": "text/plain" },
        keepalive: true,
        credentials: "same-origin",
      }).catch(() => {});
    } catch {}
  }

  function sceneIdFor(node) {
    if (!node) return "";
    if (
      path === "/an-unsaying" &&
      node.classList?.contains("film-credit-card")
    ) {
      return "credits";
    }
    if (node.id) return node.id;
    return "";
  }

  function recordScene(id) {
    updateDepth();
    if (!id) return;
    const isNew = !seenScenes.has(id);
    if (!isNew && lastScene === id) return;
    seenScenes.add(id);
    lastScene = id;
    if (isNew) send({ kind: "scene", target: id });
  }

  function updateDepth() {
    try {
      if (path === "/henosis") {
        const pctEl = document.getElementById("reading-percent");
        const parsed = pctEl ? parseFloat(pctEl.textContent) : NaN;
        if (Number.isFinite(parsed)) {
          maxDepth = Math.max(maxDepth, Math.min(100, parsed));
          return;
        }
      }
      if (path === "/an-unsaying/press") {
        const all = [...document.querySelectorAll("main > section.epk-page:not(.epk-return-home)")];
        const activeIdx = all.findIndex((s) => s.classList.contains("scene-on"));
        if (all.length && activeIdx >= 0) {
          const pct = Math.min(100, Math.round(((activeIdx + 1) / all.length) * 100));
          if (pct > maxDepth) maxDepth = pct;
          return;
        }
      }
      if (["/jewel-of-the-silent-plain", "/knox-city", "/groundwater", "/whispers-of-heavenly-death", "/used-auto", "/ousia", "/golden-arrow", "/poimandres", "/long-dark-home"].includes(path)) {
        const all = [...document.querySelectorAll("main > section.feature-page:not(.epk-return-home)")];
        const activeIdx = all.findIndex((s) => s.classList.contains("scene-on"));
        if (all.length && activeIdx >= 0) {
          const pct = Math.min(100, Math.round(((activeIdx + 1) / all.length) * 100));
          if (pct > maxDepth) maxDepth = pct;
          return;
        }
      }
      const doc = document.documentElement;
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.round((window.scrollY / scrollable) * 100));
      if (pct > maxDepth) maxDepth = pct;
    } catch {}
  }

  function initialScene() {
    const active = document.querySelector("section.scene-on");
    if (active) return sceneIdFor(active);
    if (path === "/an-unsaying") return "unsaying";
    if (path === "/an-unsaying/press") return "press-hero";
    if (["/jewel-of-the-silent-plain", "/knox-city", "/groundwater", "/whispers-of-heavenly-death", "/used-auto", "/ousia", "/golden-arrow", "/poimandres", "/long-dark-home"].includes(path)) return "feature-hero";
    if (path === "/henosis") return "book-top";
    if (path === "/contact") return "contactScene";
    if (path === "/archive") return "archive";
    return "bio-section";
  }

  lastScene = initialScene();
  if (lastScene) seenScenes.add(lastScene);
  send({ kind: "view", target: lastScene });

  // Track scene-on transitions & chapter intersections
  const sections =
    path === "/an-unsaying"
      ? [
          ...document.querySelectorAll(
            "#unsaying, #film-story, #stills, #cast-gallery, #film-bts, #film-bts-photos, .film-credit-card",
          ),
        ]
      : path === "/an-unsaying/press"
        ? [
            ...document.querySelectorAll(
              "#press-hero, #overview, #statement, #interview, #cast, #stills, #credits",
            ),
          ]
      : ["/jewel-of-the-silent-plain", "/knox-city", "/groundwater", "/whispers-of-heavenly-death", "/used-auto", "/ousia", "/golden-arrow", "/poimandres", "/long-dark-home"].includes(path)
        ? [
            ...document.querySelectorAll(
              "main > section.feature-page:not(.epk-return-home)",
            ),
          ]
      : path === "/contact"
        ? [
            ...document.querySelectorAll(
              "#contactScene, #contactBioScene",
            ),
          ]
      : path === "/henosis"
        ? [
            ...document.querySelectorAll(
              "#book-top, #on-monism, #on-gnosis, #on-logos, #on-negation, #on-absence, #on-death, #on-form, #on-myth, #on-cinema, #closing-quotation",
            ),
          ]
        : [
            ...document.querySelectorAll(
              "#bio-section, #unsaying, #narrative, #corpus, #monos-logo-section, #archive",
            ),
          ];

  if (sections.length && typeof MutationObserver !== "undefined") {
    const mo = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === "attributes" && m.target.classList?.contains("scene-on")) {
          recordScene(sceneIdFor(m.target));
        }
      }
    });
    for (const s of sections) {
      mo.observe(s, { attributes: true, attributeFilter: ["class"] });
    }
    if (path === "/an-unsaying/press") {
      document.querySelectorAll("main > section.epk-page").forEach((s) => {
        if (!sections.includes(s)) mo.observe(s, { attributes: true, attributeFilter: ["class"] });
      });
    }
  }

  if (sections.length && typeof IntersectionObserver !== "undefined") {
    const rootEl = path === "/henosis" ? document.getElementById("reader") : null;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.15) {
            const style = getComputedStyle(entry.target);
            if (
              style.display !== "none" &&
              style.visibility !== "hidden" &&
              parseFloat(style.opacity) > 0.2
            ) {
              recordScene(sceneIdFor(entry.target));
            }
          }
        }
      },
      { root: rootEl, threshold: [0.15, 0.35] },
    );
    for (const s of sections) io.observe(s);
  }

  // High-intent clicks & actions
  document.addEventListener(
    "click",
    (e) => {
      const targetEl = e.target;
      if (!targetEl || !targetEl.closest) return;

      const screener = targetEl.closest(
        '#screenerRequestTrigger, a[href*="/screener"]',
      );
      if (screener) {
        send({ kind: "action", target: "screener", detail: "An Unsaying" }, true);
        return;
      }

      const scriptLink = targetEl.closest('a[href^="/scripts/"]');
      if (scriptLink) {
        const href = (scriptLink.getAttribute("href") || "").split("?")[0];
        const slug = href.replace(/^\/scripts\//, "").replace(/\/$/, "");
        const isDeck = /pitch-deck$/i.test(slug);
        const titles = {
          "jewel-pitch-deck": "Jewel of the Silent Plain",
          "jewel-of-the-silent-plain": "Jewel of the Silent Plain",
          "groundwater-pitch-deck": "Groundwater",
          groundwater: "Groundwater",
          "knox-city-pitch-deck": "Knox City",
          "knox-city": "Knox City",
          "used-auto-pitch-deck": "Used Auto",
          "used-auto": "Used Auto",
          "whispers-pitch-deck": "Whispers of Heavenly Death",
          "whispers-of-heavenly-death": "Whispers of Heavenly Death",
          "ousia-pitch-deck": "Ousia",
          ousia: "Ousia",
          "golden-arrow-pitch-deck": "Golden Arrow",
          "golden-arrow": "Golden Arrow",
          "poimandres-pitch-deck": "Poimandres",
          poimandres: "Poimandres",
          "long-dark-home-pitch-deck": "Long Dark Home",
          "long-dark-home": "Long Dark Home",
        };
        const detail = titles[slug] || document.title || slug;
        send(
          { kind: "action", target: isDeck ? "pitch_deck" : "screenplay", detail },
          true,
        );
        return;
      }

      const pdf = targetEl.closest('a[href*=".pdf"]');
      if (pdf) {
        const href = pdf.getAttribute("href") || "";
        const name = href.split("?")[0].split("/").pop() || "PDF";
        send({ kind: "action", target: "download", detail: name }, true);
        return;
      }

      const pressDl = targetEl.closest("a[data-press-download]");
      if (pressDl) {
        send(
          {
            kind: "action",
            target: "download",
            detail: pressDl.getAttribute("data-press-download") || "Press asset",
          },
          true,
        );
        return;
      }

      const copyBtn = targetEl.closest("button[data-copy-label]");
      if (copyBtn) {
        send({
          kind: "action",
          target: "press_copy",
          detail: copyBtn.getAttribute("data-copy-label") || "Copy",
        });
        return;
      }

      const scriptTrigger = targetEl.closest(".pitch-deck-trigger");
      if (scriptTrigger) {
        send({
          kind: "action",
          target: "script_modal",
          detail: scriptTrigger.getAttribute("data-project") || "Script",
        });
        return;
      }

      const modalCard = targetEl.closest(".poster-item[data-modal]");
      if (modalCard) {
        const img = modalCard.querySelector("img");
        const label =
          img?.getAttribute("alt") ||
          modalCard.getAttribute("data-modal") ||
          "Project";
        send({ kind: "action", target: "modal", detail: label });
        return;
      }

      const henosisBook = targetEl.closest(".henosis-book");
      if (henosisBook) {
        send({ kind: "action", target: "henosis_open", detail: "Henōsis" }, true);
        return;
      }

      const listenBtn = targetEl.closest(".listen-book, #menu-listen");
      if (listenBtn) {
        send({ kind: "action", target: "henosis_listen", detail: "Henōsis" });
        return;
      }

      const archiveItem = targetEl.closest("#archive .still-item[data-video-id]");
      if (archiveItem) {
        const src = archiveItem.getAttribute("data-video-id") || "";
        if (src) {
          const name = src.split("/").pop().replace(/\.mp4$/i, "");
          send({ kind: "action", target: "archive_video", detail: name });
        }
        return;
      }

      const link = targetEl.closest("a[href]");
      if (link) {
        const href = link.getAttribute("href") || "";
        if (href.startsWith("http://") || href.startsWith("https://")) {
          try {
            const host = new URL(href).hostname.replace(/^www\./, "");
            if (host && host !== location.hostname.replace(/^www\./, "")) {
              send({ kind: "action", target: "outbound", detail: host }, true);
            }
          } catch {}
        }
      }
    },
    true,
  );

  // Attach campaign to #pitchDeckForm & log submission
  document.addEventListener(
    "submit",
    (e) => {
      const form = e.target;
      if (form && form.id === "pitchDeckForm") {
        if (campaign && !form.querySelector('input[name="campaign"]')) {
          const inp = document.createElement("input");
          inp.type = "hidden";
          inp.name = "campaign";
          inp.value = campaign;
          form.appendChild(inp);
        }
        const proj = form.querySelector('[name="project"]')?.value || "Script";
        send({ kind: "action", target: "script_request", detail: proj }, true);
      }
    },
    true,
  );

  // Reusable media retention tracker (BTS video & Henōsis audio narration)
  function trackMedia(mediaEl, key) {
    if (!mediaEl) return;
    let playId = "";
    let lastPos = 0;
    let playing = false;
    let beatTimer = 0;

    function push(state, pos, from) {
      if (!playId) playId = uid();
      const dur = Number.isFinite(mediaEl.duration) ? mediaEl.duration : 0;
      const payload = {
        kind: "video",
        target: key,
        play: playId,
        state,
        duration: Math.round(dur * 10) / 10,
        position: Math.round(Math.max(0, pos || 0) * 10) / 10,
      };
      if (state === "seek" && Number.isFinite(from)) {
        payload.from = Math.round(Math.max(0, from) * 10) / 10;
      }
      send(payload, state === "close" || state === "ended");
    }

    mediaEl.addEventListener("playing", () => {
      if (!playId) playId = uid();
      if (playing) return;
      playing = true;
      lastPos = mediaEl.currentTime || 0;
      push("playing", lastPos);
      clearInterval(beatTimer);
      beatTimer = setInterval(() => {
        if (playing && !mediaEl.paused && !mediaEl.seeking) {
          lastPos = mediaEl.currentTime || 0;
          push("beat", lastPos);
        }
      }, 5000);
    });
    mediaEl.addEventListener("timeupdate", () => {
      if (!mediaEl.seeking) lastPos = mediaEl.currentTime || 0;
    });
    mediaEl.addEventListener("seeking", () => {
      if (!playId) return;
      playing = false;
      push("seek", mediaEl.currentTime || 0, lastPos);
    });
    mediaEl.addEventListener("seeked", () => {
      lastPos = mediaEl.currentTime || 0;
      if (!mediaEl.paused && mediaEl.readyState >= 3) {
        playing = true;
        push("playing", lastPos);
      }
    });
    mediaEl.addEventListener("pause", () => {
      if (!playId || mediaEl.ended) return;
      playing = false;
      clearInterval(beatTimer);
      push("pause", mediaEl.seeking ? lastPos : mediaEl.currentTime || 0);
    });
    mediaEl.addEventListener("ended", () => {
      if (!playId) return;
      playing = false;
      clearInterval(beatTimer);
      push("ended", mediaEl.duration || lastPos);
      playId = "";
    });
    window.addEventListener("pagehide", () => {
      if (playId && playing) {
        playing = false;
        clearInterval(beatTimer);
        push("close", mediaEl.currentTime || lastPos);
      }
    });
  }

  trackMedia(document.querySelector("#btsVideoModal video"), "an-unsaying-bts");
  trackMedia(document.querySelector("#narration-audio"), "henosis-audio");

  // Visibility-aware dwell heartbeat
  function flush(useBeacon) {
    if (visibleSince) {
      activeMs += Math.min(60000, Date.now() - visibleSince);
      visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
    }
    updateDepth();
    send({ kind: "ping" }, useBeacon);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flush(true);
      visibleSince = 0;
    } else {
      visibleSince = Date.now();
    }
  });
  window.addEventListener("pagehide", () => flush(true));
  setInterval(() => {
    if (document.visibilityState === "visible") flush(false);
  }, 15000);
})();
