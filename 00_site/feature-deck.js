(() => {
  if (typeof window === "undefined" || !document.body) return;
  const hero = document.getElementById("feature-hero");
  const stage = hero && hero.querySelector(".poster-stage");
  if (!hero || !stage) return;

  const SLATE = [
    {
      slug: "knox-city",
      title: "Knox City",
      posterSrc: "/01_images/Posters/Knox City.webp?v=5",
      posterSrcset: "/01_images/Posters/Knox%20City-1000.webp?v=5 1000w, /01_images/Posters/Knox%20City.webp?v=5 1792w",
      facts: "ROAD THRILLER · FEATURE · 84 PAGES",
      wordmark: "/01_images/Logos/knox-city-title-cropped.png",
      storyHtml: "<p>An Odessa sex worker steals $38,000 from a dead man\u2019s motel room and drags her dying neighbor across West Texas to Knox City.</p>",
      devStatus: "IN DEVELOPMENT",
      pills: [
        { href: "/scripts/knox-city-pitch-deck", label: "Pitch Deck" },
        { href: "/scripts/knox-city", label: "Screenplay" }
      ]
    },
    {
      slug: "jewel-of-the-silent-plain",
      title: "Jewel of the Silent Plain",
      posterSrc: "/01_images/Posters/Jewel of the Silent Plain.webp?v=8",
      posterSrcset: "/01_images/Posters/Jewel%20of%20the%20Silent%20Plain-1000.webp?v=8 1000w, /01_images/Posters/Jewel%20of%20the%20Silent%20Plain.webp?v=8 1920w",
      facts: "NEO-WESTERN THRILLER · FEATURE · 117 PAGES",
      wordmark: "/01_images/Logos/jewel-title-cropped.png",
      storyHtml: "<p>A bipolar sex worker steals $500,000 worth of fentanyl from the depths of the Texas Panhandle.</p>",
      devStatus: "IN DEVELOPMENT",
      pills: [
        { href: "/scripts/jewel-pitch-deck", label: "Pitch Deck" },
        { href: "/scripts/jewel-of-the-silent-plain", label: "Screenplay" }
      ]
    },
    {
      slug: "groundwater",
      title: "Groundwater",
      posterSrc: "/01_images/Posters/Groundwater.webp?v=5",
      posterSrcset: "/01_images/Posters/Groundwater-1000.webp?v=5 1000w, /01_images/Posters/Groundwater.webp?v=5 1920w",
      facts: "HORROR THRILLER · FEATURE · 117 PAGES",
      wordmark: "/01_images/Logos/groundwater-title-cropped.png",
      storyHtml: "<p>In pursuit of a trafficking ring, an HSI agent unearths a morgue technician\u2019s demonic rite.</p>",
      devStatus: "IN DEVELOPMENT",
      pills: [
        { href: "/scripts/groundwater-pitch-deck", label: "Pitch Deck" },
        { href: "/scripts/groundwater", label: "Screenplay" }
      ]
    },
    {
      slug: "long-dark-home",
      title: "Long Dark Home",
      posterSrc: "/01_images/Posters/Long Dark Home.webp?v=2",
      posterSrcset: "/01_images/Posters/Long%20Dark%20Home-1000.webp?v=2 1000w, /01_images/Posters/Long%20Dark%20Home.webp?v=2 1920w",
      facts: "HISTORICAL DRAMA · FEATURE",
      wordmark: "/01_images/Logos/long-dark-home-title-cropped.png?v=1",
      storyHtml: "<p>After traveling to Virginia to search for his wounded brother at Fredericksburg, a broke Walt Whitman stays three years inside the brutal Civil War hospitals of Washington, D.C., tending thousands of dying teenage soldiers until a quiet, fierce bond with a haunted young ex-Confederate streetcar conductor pulls him back from the brink.</p>",
      devStatus: "EARLY DEVELOPMENT",
      pills: [
        { href: "/scripts/long-dark-home-pitch-deck", label: "Pitch Deck" },
        { href: "/scripts/long-dark-home", label: "Screenplay" }
      ]
    },
    {
      slug: "poimandres",
      title: "Poimandres",
      posterSrc: "/01_images/Posters/Poimandres.webp?v=4",
      posterSrcset: "/01_images/Posters/Poimandres-1000.webp?v=4 1000w, /01_images/Posters/Poimandres.webp?v=4 1920w",
      facts: "HISTORICAL DRAMA · FEATURE",
      wordmark: "/01_images/Logos/poimandres-title-cropped.png?v=1",
      storyHtml: "<p>As mobs tear down the last great sanctuary of Alexandria in 391 AD, an aging Hermetic priest seals his impatient young initiate underground for seven days of fasting, silence, and altered-state ritual, fighting to pass on the terrifying vision of Poimandres before the doors give way and the texts must be buried in the desert.</p>",
      devStatus: "EARLY DEVELOPMENT",
      pills: [
        { href: "/scripts/poimandres-pitch-deck", label: "Pitch Deck" },
        { href: "/scripts/poimandres", label: "Screenplay" }
      ]
    },
    {
      slug: "golden-arrow",
      title: "Golden Arrow",
      posterSrc: "/01_images/Posters/Golden Arrow.webp?v=4",
      posterSrcset: "/01_images/Posters/Golden%20Arrow-1000.webp?v=4 1000w, /01_images/Posters/Golden%20Arrow.webp?v=4 1920w",
      facts: "HISTORICAL DRAMA · FEATURE",
      wordmark: "/01_images/Logos/golden-arrow-title-cropped.png?v=1",
      storyHtml: "<p>Marched in chains from conquered Egypt to Babylon while a fasting shaman carries a sacred golden arrow across the Asian steppes, Pythagoras and Abaris traverse an empire toward a wordless reckoning at the edge of the sea.</p>",
      devStatus: "EARLY DEVELOPMENT",
      pills: [
        { href: "/scripts/golden-arrow-pitch-deck", label: "Pitch Deck" },
        { href: "/scripts/golden-arrow", label: "Screenplay" }
      ]
    },
    {
      slug: "ousia",
      title: "Ousia",
      posterSrc: "/01_images/Posters/Ousia.webp?v=5",
      posterSrcset: "",
      facts: "HISTORICAL DRAMA · FEATURE",
      wordmark: "/01_images/Logos/ousia-title-cropped.png?v=2",
      storyHtml: "<p>Exiled from his Sicilian city, a mystic healer claiming immortality leads his young disciple through the subterranean caves of Velia and up the volcanic slopes of Mount Etna, promising to teach him how to call the dead back from Hades.</p>",
      devStatus: "EARLY DEVELOPMENT",
      pills: [
        { href: "/scripts/ousia-pitch-deck", label: "Pitch Deck" },
        { href: "/scripts/ousia", label: "Screenplay" }
      ]
    }
  ];

  // Inject deck styles matching #narrative .poster-deck in both dark and cream light modes
  if (!document.getElementById("feature-deck-style")) {
    const style = document.createElement("style");
    style.id = "feature-deck-style";
    style.textContent = `
      .feature-page--cover .feature-nav-btn { display: none !important; }
      .feature-page--cover .poster-stage {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        user-select: none;
        -webkit-user-select: none;
      }
      .feature-page--cover .feature-deck {
        position: relative;
        width: min(74vw, 456px);
        max-width: calc((var(--viewer-height, 100dvh) - 180px) * 0.7067);
        aspect-ratio: 1400 / 1981;
        touch-action: pan-y;
      }
      @media (min-width: 821px) and (max-height: 940px) {
        .feature-page--cover .feature-deck {
          max-width: calc((var(--viewer-height, 100dvh) - 296px) * 0.7067) !important;
        }
      }
      @media (max-width: 820px), ((pointer: coarse) and (max-height: 500px)) {
        .feature-page--cover .feature-deck {
          width: min(286px, 72vw, calc((var(--viewer-height, 100dvh) - var(--content-top, 140px) - 104px) * 0.7067));
          max-width: none;
        }
      }
      .feature-page--cover .feature-deck .fdeck-card {
        position: absolute;
        inset: 0;
        display: block;
        width: 100% !important;
        height: 100% !important;
        max-width: none !important;
        margin: 0 !important;
        transform-origin: 50% 82%;
        transition: transform 0.52s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.45s cubic-bezier(0.22, 1, 0.36, 1), filter 0.45s cubic-bezier(0.22, 1, 0.36, 1);
        will-change: transform, opacity;
        cursor: pointer;
        -webkit-user-drag: none;
      }
      .feature-page--cover .feature-deck .fdeck-card .poster-frame {
        width: 100% !important;
        height: 100% !important;
        max-width: none !important;
        background: #080808 !important;
        box-shadow: none !important;
      }
      .feature-page--cover .feature-deck .fdeck-card .poster-frame img {
        pointer-events: none;
        -webkit-user-drag: none;
      }
      .feature-page--cover .feature-deck .fdeck-card[data-pos="0"] {
        z-index: 5; opacity: 1; filter: none;
        transform: translate3d(0, 0, 0) scale(1) rotate(0deg);
      }
      .feature-page--cover .feature-deck .fdeck-card[data-pos="1"] {
        z-index: 4; opacity: 1; filter: brightness(0.56);
        transform: translate3d(18%, 8px, 0) scale(0.92) rotate(3.2deg);
      }
      .feature-page--cover .feature-deck .fdeck-card[data-pos="-1"] {
        z-index: 4; opacity: 1; filter: brightness(0.56);
        transform: translate3d(-18%, 8px, 0) scale(0.92) rotate(-3.2deg);
      }
      .feature-page--cover .feature-deck .fdeck-card[data-pos="2"] {
        z-index: 3; opacity: 1; filter: brightness(0.30);
        transform: translate3d(32%, 16px, 0) scale(0.84) rotate(6deg);
      }
      .feature-page--cover .feature-deck .fdeck-card[data-pos="-2"] {
        z-index: 3; opacity: 1; filter: brightness(0.30);
        transform: translate3d(-32%, 16px, 0) scale(0.84) rotate(-6deg);
      }
      .feature-page--cover .feature-deck .fdeck-card:not([data-pos="0"]):not([data-pos="1"]):not([data-pos="-1"]):not([data-pos="2"]):not([data-pos="-2"]) {
        z-index: 1; opacity: 0; pointer-events: none; filter: brightness(0.2);
        transform: translate3d(0, 22px, 0) scale(0.76) rotate(0deg);
      }
      .feature-page--cover .feature-deck .fdeck-card[data-pos="1"]:hover,
      .feature-page--cover .feature-deck .fdeck-card[data-pos="-1"]:hover {
        opacity: 1; filter: brightness(0.76);
      }
      @media (max-width: 820px), ((pointer: coarse) and (max-height: 500px)) {
        .feature-page--cover .feature-deck .fdeck-card[data-pos="1"] {
          transform: translate3d(11%, 7px, 0) scale(0.92) rotate(2.6deg);
        }
        .feature-page--cover .feature-deck .fdeck-card[data-pos="-1"] {
          transform: translate3d(-11%, 7px, 0) scale(0.92) rotate(-2.6deg);
        }
        .feature-page--cover .feature-deck .fdeck-card[data-pos="2"] {
          transform: translate3d(19%, 14px, 0) scale(0.84) rotate(5deg);
        }
        .feature-page--cover .feature-deck .fdeck-card[data-pos="-2"] {
          transform: translate3d(-19%, 14px, 0) scale(0.84) rotate(-5deg);
        }
      }

      /* Cream light mode: opaque #f4f1ea mats matching #narrative .poster-deck */
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card {
        background: transparent !important;
        box-shadow: none !important;
        filter: none !important;
      }
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card .poster-frame {
        background: #f4f1ea !important;
        background-color: #f4f1ea !important;
        border: 0.75px solid rgba(20, 18, 14, 0.28) !important;
        box-shadow: none !important;
      }
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card .poster-frame::before {
        display: none !important;
      }
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card .poster-frame-inner {
        background: #f4f1ea !important;
      }
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card[data-pos="0"] img {
        opacity: 1 !important;
      }
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card[data-pos="1"] .poster-frame,
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card[data-pos="-1"] .poster-frame {
        border-color: rgba(20, 18, 14, 0.22) !important;
      }
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card[data-pos="1"] img,
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card[data-pos="-1"] img {
        opacity: 0.72 !important;
      }
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card[data-pos="1"]:hover img,
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card[data-pos="-1"]:hover img {
        opacity: 0.88 !important;
      }
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card[data-pos="2"] .poster-frame,
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card[data-pos="-2"] .poster-frame {
        border-color: rgba(20, 18, 14, 0.16) !important;
      }
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card[data-pos="2"] img,
      html[data-theme="light"] .feature-page--cover .feature-deck .fdeck-card[data-pos="-2"] img {
        opacity: 0.46 !important;
      }

      .feature-page--cover .cover-below {
        transition: opacity 0.22s ease;
      }
      .feature-page--cover .cover-below.is-swapping {
        opacity: 0;
      }
      #story .feature-inner {
        transition: opacity 0.22s ease;
      }
      #story .feature-inner.is-swapping {
        opacity: 0;
      }

      @media (prefers-reduced-motion: reduce) {
        .feature-page--cover .feature-deck .fdeck-card,
        .feature-page--cover .cover-below,
        #story .feature-inner { transition: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // Detect active feature index from current URL path
  function idxFromPath(pathname) {
    const clean = (pathname || location.pathname).replace(/\.html$/i, "").replace(/^\/+|\/+$/g, "");
    const found = SLATE.findIndex((s) => s.slug === clean);
    return found >= 0 ? found : 0;
  }

  let active = idxFromPath(location.pathname);
  const total = SLATE.length;

  // Build fanned deck preserving the existing SSR .poster-frame for instant LCP
  const existingFrame = stage.querySelector(".poster-frame");
  stage.querySelectorAll(".feature-nav-btn").forEach((b) => b.remove());

  const deck = document.createElement("div");
  deck.className = "feature-deck";
  deck.id = "featureDeck";
  deck.setAttribute("role", "region");
  deck.setAttribute("aria-roledescription", "carousel");
  deck.setAttribute("aria-label", "Feature screenplays");

  const cards = SLATE.map((item, i) => {
    const card = document.createElement("a");
    card.className = "fdeck-card";
    card.href = "/" + item.slug;
    card.dataset.index = String(i);
    card.setAttribute("aria-label", item.title);
    card.draggable = false;

    if (i === active && existingFrame) {
      card.appendChild(existingFrame);
    } else {
      const frame = document.createElement("div");
      frame.className = "poster-frame";
      const inner = document.createElement("div");
      inner.className = "poster-frame-inner";
      const img = document.createElement("img");
      img.src = item.posterSrc;
      if (item.posterSrcset) {
        img.srcset = item.posterSrcset;
        img.sizes = "(max-width: 820px) 74vw, 456px";
      }
      img.alt = item.title + " poster";
      img.loading = "eager";
      img.decoding = "async";
      img.draggable = false;
      inner.appendChild(img);
      frame.appendChild(inner);
      card.appendChild(frame);
    }

    deck.appendChild(card);
    return card;
  });

  stage.innerHTML = "";
  stage.appendChild(deck);

  const coverBelow = hero.querySelector(".cover-below");
  const coverFacts = hero.querySelector(".cover-facts");
  const coverActionRow = hero.querySelector(".cover-below .action-row");
  const heroH1 = hero.querySelector("h1");
  const storySection = document.getElementById("story");
  const storyInner = storySection && storySection.querySelector(".feature-inner");
  const storyWordmark = storySection && storySection.querySelector(".title-wordmark");
  const storyCopy = storySection && storySection.querySelector(".story-copy");
  const storyActionRow = storySection && storySection.querySelector(".action-row");
  const storyDevStatus = storySection && storySection.querySelector(".dev-status");

  function relPos(i) {
    let diff = (i - active + total) % total;
    if (diff > total / 2) diff -= total;
    return diff;
  }

  function renderPills(row, pills) {
    if (!row) return;
    row.innerHTML = pills
      .map((p) => `<a class="action-pill" href="${p.href}"><span>${p.label}</span></a>`)
      .join("");
  }

  function applyContent(item, animate) {
    const swap = () => {
      document.title = item.title;
      const canon = document.querySelector('link[rel="canonical"]');
      if (canon) canon.setAttribute("href", "https://alecwisdom.com/" + item.slug);
      hero.setAttribute("aria-label", item.title);
      if (heroH1) heroH1.textContent = item.title;
      if (coverFacts) coverFacts.textContent = item.facts;
      renderPills(coverActionRow, item.pills);

      if (storySection) storySection.setAttribute("aria-label", item.title + " story");
      if (storyWordmark) {
        storyWordmark.src = item.wordmark;
        storyWordmark.alt = item.title;
      }
      if (storyCopy) storyCopy.innerHTML = item.storyHtml;
      renderPills(storyActionRow, item.pills);
      if (storyDevStatus) storyDevStatus.textContent = item.devStatus;
    };

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate || reduced) {
      swap();
      return;
    }
    if (coverBelow) coverBelow.classList.add("is-swapping");
    if (storyInner) storyInner.classList.add("is-swapping");
    setTimeout(() => {
      swap();
      if (coverBelow) coverBelow.classList.remove("is-swapping");
      if (storyInner) storyInner.classList.remove("is-swapping");
    }, 150);
  }

  function renderDeck(pushUrl, animateContent) {
    cards.forEach((card, i) => {
      const pos = relPos(i);
      card.setAttribute("data-pos", String(pos));
      card.setAttribute("aria-hidden", pos === 0 ? "false" : "true");
      card.tabIndex = pos === 0 ? 0 : -1;
    });

    const item = SLATE[active];
    try { sessionStorage.setItem("aw_deck_idx", String(active)); } catch {}
    applyContent(item, animateContent);

    if (pushUrl) {
      const targetUrl = "/" + item.slug;
      if (location.pathname !== targetUrl) {
        try { history.pushState({ deckIdx: active, slug: item.slug }, item.title, targetUrl); } catch {}
      }
    }
  }

  function step(dir) {
    active = (active + dir + total) % total;
    renderDeck(true, true);
  }

  function goToIndex(nextIdx) {
    if (nextIdx === active) {
      window.featureGo?.(1);
      return;
    }
    active = ((nextIdx % total) + total) % total;
    renderDeck(true, true);
  }

  window.__featureDeckStep = step;
  renderDeck(false, false);

  // Trigger header layout once deck is mounted
  window.dispatchEvent(new Event("resize"));

  // Click side card -> flip to it; click center card -> go down to logline
  let suppressClickUntil = 0;
  deck.addEventListener("dragstart", (e) => e.preventDefault());
  cards.forEach((card, i) => {
    card.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (Date.now() < suppressClickUntil) return;
      goToIndex(i);
    });
  });

  // Keyboard: Left/Right change movie; Down/Up stay strictly Poster <-> Logline
  addEventListener("keydown", (e) => {
    if (document.documentElement.classList.contains("closing-pending")) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      step(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      step(-1);
    }
  });

  // Horizontal trackpad wheel flips the deck on the cover
  let wheelAcc = 0, wheelLocked = false, wheelDir = 0, wheelLast = 0, wheelMinTail = Infinity, wheelEndTimer = 0, wheelIdleTimer = 0;
  addEventListener("wheel", (e) => {
    if (!hero.classList.contains("scene-on")) return;
    if (document.documentElement.classList.contains("closing-pending")) return;
    const rawX = e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX;
    const rawY = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    const absX = Math.abs(rawX), absY = Math.abs(rawY);
    if (absX <= absY || absX < 0.5) return;
    e.preventDefault();
    const now = Date.now();
    const dir = rawX > 0 ? 1 : -1;
    clearTimeout(wheelIdleTimer);
    wheelIdleTimer = setTimeout(() => { wheelAcc = 0; }, 160);
    if (wheelLocked) {
      const unlockDelay = Math.max(180, 340 - (now - wheelLast));
      clearTimeout(wheelEndTimer);
      wheelEndTimer = setTimeout(() => { wheelLocked = false; wheelAcc = 0; wheelMinTail = Infinity; }, unlockDelay);
      if (dir !== wheelDir && now - wheelLast > 180) {
        wheelLocked = false; wheelAcc = 0; wheelMinTail = Infinity;
      } else if (now - wheelLast > 300 && absX >= 8 && absX > wheelMinTail + 5) {
        wheelLocked = false; wheelAcc = 0; wheelMinTail = Infinity;
      } else {
        if (absX < wheelMinTail) wheelMinTail = absX;
        return;
      }
    }
    if (dir !== wheelDir) { wheelAcc = 0; wheelDir = dir; }
    wheelAcc += rawX;
    if (Math.abs(wheelAcc) >= 28) {
      wheelLast = now;
      wheelAcc = 0;
      wheelLocked = true;
      wheelMinTail = absX;
      clearTimeout(wheelEndTimer);
      wheelEndTimer = setTimeout(() => { wheelLocked = false; wheelAcc = 0; wheelMinTail = Infinity; }, 340);
      step(dir);
    }
  }, { passive: false });

  // Horizontal touch / pointer swipe on the cover flips the deck
  let swipe = null;
  hero.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (!hero.classList.contains("scene-on")) return;
    if (e.target.closest(".cover-below, .action-pill")) return;
    if (e.pointerType === "mouse") e.preventDefault();
    swipe = { id: e.pointerId, startX: e.clientX, startY: e.clientY, stepped: false, rejected: false };
  });
  window.addEventListener("pointermove", (e) => {
    if (!swipe || e.pointerId !== swipe.id || swipe.stepped || swipe.rejected) return;
    const dx = e.clientX - swipe.startX;
    const dy = e.clientY - swipe.startY;
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 16) {
      swipe.rejected = true;
      return;
    }
    if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      swipe.stepped = true;
      suppressClickUntil = Date.now() + 400;
      step(dx < 0 ? 1 : -1);
    }
  }, { passive: true });
  window.addEventListener("pointerup", (e) => {
    if (swipe && e.pointerId === swipe.id) swipe = null;
  });
  window.addEventListener("pointercancel", (e) => {
    if (swipe && e.pointerId === swipe.id) swipe = null;
  });

  // Browser Back / Forward sync
  window.addEventListener("popstate", () => {
    const nextIdx = idxFromPath(location.pathname);
    if (nextIdx !== active) {
      active = nextIdx;
      renderDeck(false, true);
    }
  });

  // Scroll up from the feature deck cover to return to Short Form (/fiction)
  let leavingToShortForm = false;
  window.onFeatureCoverScrollUp = () => {
    if (leavingToShortForm) return;
    leavingToShortForm = true;
    document.documentElement.classList.add("closing-pending");
    try {
      sessionStorage.setItem("aw_deck_idx", String(active));
      sessionStorage.removeItem("aw_return_scene");
      sessionStorage.setItem("aw_skip_intro", "1");
    } catch {}
    const nav = document.getElementById("viewerNav");
    const cue = document.getElementById("scrollCue");
    if (nav) nav.classList.add("hidden");
    if (cue) cue.classList.add("is-hidden");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced) {
      hero.animate(
        [{ translate: "0 0" }, { translate: "0 8px" }],
        { duration: 280, easing: "ease-in" }
      );
      hero.classList.add("scene-out");
      hero.classList.remove("scene-on");
      setTimeout(() => { location.href = "/fiction"; }, 260);
    } else {
      location.href = "/fiction";
    }
  };

  // Skip the 2.85s MPM closing animation after the logline and return straight to the Long Form deck
  window.playFeatureClosing = () => {
    try {
      sessionStorage.setItem("aw_deck_idx", String(active));
      sessionStorage.setItem("aw_return_scene", "2");
      sessionStorage.setItem("aw_skip_intro", "1");
    } catch {}
    location.href = "/#narrative";
  };
  window.addEventListener("pageshow", (e) => {
    if (leavingToShortForm) {
      leavingToShortForm = false;
      document.documentElement.classList.remove("closing-pending");
      hero.classList.remove("scene-out");
      if (!storySection?.classList.contains("scene-on")) {
        hero.classList.add("scene-on");
        const nav = document.getElementById("viewerNav");
        const cue = document.getElementById("scrollCue");
        if (nav) nav.classList.remove("hidden");
        if (cue) cue.classList.remove("is-hidden");
      }
    }
    if (e.persisted && document.getElementById("feature-closing")?.classList.contains("scene-on")) {
      window.returnToFeatureCover?.();
    }
  });
})();
