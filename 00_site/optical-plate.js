(() => {
  if (typeof window === 'undefined' || !document.body) return;
  if (document.getElementById('optical-plate')) return; // home page already has its own inline plate

  const root = document.documentElement;
  if (/Instagram/i.test(navigator.userAgent)) {
    root.classList.add('instagram-viewer');
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pad2 = (n) => String(n).padStart(2, '0');
  const pathNorm = (location.pathname || '/').replace(/\/index\.html$/i, '/').replace(/\.html$/i, '').replace(/\/$/, '') || '/';
  const isHenosis = pathNorm === '/henosis';
  const isContact = pathNorm === '/contact' || pathNorm === '/bio';
  const isPress = pathNorm === '/an-unsaying/press' || pathNorm === '/an-unsaying-press';
  const isUnsaying = pathNorm === '/an-unsaying';

  /* ==================== STYLES ==================== */
  const style = document.createElement('style');
  style.id = 'optical-plate-shared-style';
  style.textContent = `
  /* Short-laptop desktop breathing room so top-border coordinates + moon + timecode never crowd the nav pill */
  @media (min-width: 821px) and (max-height: 940px) {
    body.op-contact .contact-scene { padding-top: 46px !important; }
    body.op-contact .portrait-container img {
      max-height: calc(100vh - 320px) !important;
      max-width: min(72vw, 430px) !important;
      width: auto !important;
    }
    html.film-fixed body.op-unsaying main #unsaying.film-scene > .poster-item {
      margin-top: 46px !important;
    }
    html.film-fixed body.op-unsaying main #unsaying.film-scene .poster-image {
      max-height: calc(100vh - 325px) !important;
      max-width: min(72vw, 430px) !important;
      width: auto !important;
    }
    .feature-page--cover { padding-top: 132px !important; }
    .feature-page--cover .poster-frame {
      max-width: calc((var(--viewer-height, 100dvh) - 296px) * 0.7067) !important;
    }
  }

  #optical-plate {
    position: fixed;
    inset: 0;
    z-index: 6;
    pointer-events: none;
    overflow: hidden;
    opacity: 0;
    transition: opacity 0.85s cubic-bezier(0.22, 1, 0.36, 1);
    color: #ffffff;
    font-family: Georgia, "Times New Roman", serif;
    user-select: none;
    -webkit-user-select: none;
  }
  #optical-plate.plate-ready { opacity: 1; }
  #optical-plate.plate-muted { opacity: 0 !important; transition: opacity 0.45s ease; }

  #optical-plate .plate-perimeter {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    fill: none;
    stroke: currentColor;
  }
  #optical-plate .perim-rule {
    stroke-width: 0.5;
    opacity: 0.09;
    vector-effect: non-scaling-stroke;
  }
  #optical-plate .perim-tick {
    stroke-width: 0.65;
    opacity: 0.18;
    vector-effect: non-scaling-stroke;
  }
  #optical-plate .perim-cross {
    stroke-width: 0.65;
    opacity: 0.25;
    vector-effect: non-scaling-stroke;
  }

  #plateTopCoords {
    position: fixed;
    top: 18px;
    left: 50%;
    transform: translate(-50%, -50%);
    z-index: 10002;
    font-family: Georgia, "Times New Roman", serif;
    font-size: 9.5px;
    letter-spacing: 0.24em;
    text-transform: uppercase;
    font-variant-numeric: tabular-nums;
    color: rgba(255, 255, 255, 0.32);
    white-space: nowrap;
    line-height: 1;
    pointer-events: none;
    padding: 0 12px;
  }

  #plateTimecodeBar {
    position: fixed;
    top: 42px;
    left: 50%;
    transform: translate(-50%, -50%);
    z-index: 10003;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    pointer-events: none;
    white-space: nowrap;
    line-height: 1;
    opacity: 0;
    transition: opacity 0.85s ease;
    font-family: Georgia, "Times New Roman", serif;
    user-select: none;
    -webkit-user-select: none;
  }
  #plateTimecodeBar.ready { opacity: 1; }
  #plateTimecodeBar.muted { opacity: 0 !important; }
  #plateTimecodeBar .tc-tick {
    display: inline-block;
    width: 10px;
    height: 0.5px;
    background: rgba(255, 255, 255, 0.2);
  }
  #plateTimecodeBar .tc-digits {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    letter-spacing: 0.18em;
    font-variant-numeric: tabular-nums;
    color: rgba(255, 255, 255, 0.44);
  }

  /* Desktop flank sacred-geometry schematics disabled per user preference */
  #optical-plate .flank { display: none !important; }

  @media (max-width: 820px), ((pointer: coarse) and (max-height: 500px)) {
    #plateTopCoords {
      top: 14px;
      font-size: 8.5px;
      letter-spacing: 0.2em;
      color: rgba(255, 255, 255, 0.30);
    }
    html.instagram-viewer #plateTopCoords {
      top: 14px;
    }
    #plateTimecodeBar { gap: 7px; }
    #plateTimecodeBar .tc-tick { width: 8px; }
    #plateTimecodeBar .tc-digits {
      font-size: 9.5px;
      letter-spacing: 0.16em;
      color: rgba(255, 255, 255, 0.44);
    }
    html.instagram-viewer body:not(.op-contact) .scroll-cue:not(.cue-below-contact) {
      bottom: 22px !important;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    #optical-plate .flank { display: none !important; }
  }
  /* Calibrated optical-plate vernier rails (multi-scene desktop pages) */
  #opVernier {
    position: fixed;
    inset: 0;
    z-index: 7;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.55s cubic-bezier(0.22, 1, 0.36, 1);
    color: #ffffff;
    user-select: none;
    -webkit-user-select: none;
  }
  #opVernier.ready { opacity: 1; }
  #opVernier.muted { opacity: 0 !important; }
  html[data-theme="light"] #opVernier { color: #141311; }
  #opVernier .v-rail {
    position: fixed;
    top: 50%;
    transform: translateY(-50%);
    height: min(340px, 38vh);
    width: 44px;
  }
  #opVernier .v-rail.left  { left: 24px; }
  #opVernier .v-rail.right { right: 24px; }
  #opVernier .v-ticks {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    fill: none;
    stroke: currentColor;
  }
  #opVernier .v-tick-minor { stroke-width: 0.55; opacity: 0.16; vector-effect: non-scaling-stroke; }
  #opVernier .v-tick-major { stroke-width: 0.7; opacity: 0.30; vector-effect: non-scaling-stroke; }
  #opVernier .v-cursor {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: 0;
    transform: translate3d(0, var(--v-y, 0px), 0);
    transition: transform 0.68s cubic-bezier(0.22, 1, 0.36, 1);
  }
  #opVernier .v-rail.left .v-pointer {
    position: absolute; left: 0; top: -0.5px; width: 14px; height: 1px; background: currentColor; opacity: 0.62;
  }
  #opVernier .v-rail.left .v-diamond {
    position: absolute; left: 16px; top: -2px; width: 4px; height: 4px; border: 0.75px solid currentColor; transform: rotate(45deg); opacity: 0.55;
  }
  #opVernier .v-rail.left .v-num {
    position: absolute; left: 25px; top: -5px; font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: 8.5px; letter-spacing: 0.14em; font-variant-numeric: tabular-nums; opacity: 0.42; line-height: 1;
  }
  #opVernier .v-rail.right .v-pointer {
    position: absolute; right: 0; top: -0.5px; width: 14px; height: 1px; background: currentColor; opacity: 0.62;
  }
  #opVernier .v-rail.right .v-diamond {
    position: absolute; right: 16px; top: -2px; width: 4px; height: 4px; border: 0.75px solid currentColor; transform: rotate(45deg); opacity: 0.55;
  }
  html.op-has-vernier #optical-plate .perim-tick { opacity: 0 !important; }
  #optical-plate.op-pulse .perim-cross { animation: opCrossPulse 0.65s ease-out; }
  @keyframes opCrossPulse {
    0%   { opacity: 0.25; }
    28%  { opacity: 0.52; }
    100% { opacity: 0.25; }
  }
  @media (max-width: 820px), ((pointer: coarse) and (max-height: 500px)) {
    #opVernier { display: none !important; }
  }
  @media print {
    #optical-plate, #plateTimecodeBar, #opGrainLayer, #opVernier { display: none !important; }
  }
  `;
  document.head.appendChild(style);

  if (isContact) document.body.classList.add('op-contact');
  if (isUnsaying) document.body.classList.add('op-unsaying');

  /* ==================== DOM ==================== */
  const plate = document.createElement('div');
  plate.id = 'optical-plate';
  plate.setAttribute('aria-hidden', 'true');
  plate.innerHTML =
    '<svg class="plate-perimeter" id="platePerimeterSvg" preserveAspectRatio="none"></svg>' +
    '<div id="plateTopCoords">32&deg;45&prime;N &middot; 97&deg;20&prime;W</div>' +
    '<div class="flank left" id="flankLeft"></div>' +
    '<div class="flank right" id="flankRight"></div>';
  document.body.appendChild(plate);

  const tcBar = document.createElement('div');
  tcBar.id = 'plateTimecodeBar';
  tcBar.setAttribute('aria-hidden', 'true');
  tcBar.innerHTML =
    '<span class="tc-tick"></span>' +
    '<span class="tc-digits" id="teleTc">01:00:00:00</span>' +
    '<span class="tc-tick"></span>';
  document.body.appendChild(tcBar);

  const perimSvg = document.getElementById('platePerimeterSvg');
  const topCoords = document.getElementById('plateTopCoords');
  const teleTc = document.getElementById('teleTc');
  const flankLeft = document.getElementById('flankLeft');
  const flankRight = document.getElementById('flankRight');

  /* ==================== PERIMETER ==================== */
  function renderPerimeter() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const mobile = w <= 820;
    const isIG = root.classList.contains('instagram-viewer');
    const insetX = mobile ? (isIG ? 16 : 14) : 24;
    const insetTop = mobile ? 14 : 18;
    const insetBot = mobile ? (isIG ? 34 : 14) : 22;
    const r = mobile ? 4 : 7;
    const arm = mobile ? 7 : 15;
    perimSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);

    const corners = [
      [insetX, insetTop],
      [w - insetX, insetTop],
      [insetX, h - insetBot],
      [w - insetX, h - insetBot]
    ];

    const crossMarkup = corners.map(([x, y]) =>
      `<circle class="perim-cross" cx="${x}" cy="${y}" r="${r}"/>` +
      `<path class="perim-cross" d="M${x - arm} ${y} H${x + arm} M${x} ${y - arm} V${y + arm}"/>`
    ).join('');

    const gap = arm + 8;
    const midX = w / 2;
    const coordWidth = topCoords ? Math.ceil(topCoords.getBoundingClientRect().width / 2) + 8 : (mobile ? 82 : 98);
    const topHalfBreak = Math.min(midX - insetX - gap - 8, Math.max(mobile ? 76 : 90, coordWidth));
    const topRule = `M${insetX + gap} ${insetTop} H${midX - topHalfBreak} M${midX + topHalfBreak} ${insetTop} H${w - insetX - gap} `;

    const hasCue = !!document.getElementById('scrollCue');
    const botHalfBreak = hasCue ? (mobile ? 28 : 34) : 0;
    const botRule = botHalfBreak > 0
      ? `M${insetX + gap} ${h - insetBot} H${midX - botHalfBreak} M${midX + botHalfBreak} ${h - insetBot} H${w - insetX - gap} `
      : `M${insetX + gap} ${h - insetBot} H${w - insetX - gap} `;

    const rules =
      `<path class="perim-rule" d="${topRule}${botRule}` +
      `M${insetX} ${insetTop + gap} V${h - insetBot - gap} ` +
      `M${w - insetX} ${insetTop + gap} V${h - insetBot - gap}"/>`;

    const midY = (insetTop + (h - insetBot)) / 2;
    const hasVernier = root.classList.contains('op-has-vernier');
    const sideTicks = (mobile || hasVernier) ? '' :
      `<path class="perim-tick" d="M${insetX - 4} ${midY} H${insetX + 6} M${w - insetX - 6} ${midY} H${w - insetX + 4}"/>`;

    perimSvg.innerHTML = rules + sideTicks + crossMarkup;
  }

  /* ==================== TIMECODE MIDPOINT (0px DRIFT) ==================== */
  function positionTimecode() {
    if (!tcBar || !topCoords) return;
    const coordsRect = topCoords.getBoundingClientRect();
    if (!coordsRect.height) return;

    let pillAnchorTop = NaN;

    if (isHenosis) {
      const player = document.querySelector('.narration-player:not([hidden])');
      if (player) {
        const pr = player.getBoundingClientRect();
        if (pr.height > 0 && pr.top > coordsRect.bottom) pillAnchorTop = pr.top;
      }
      if (!Number.isFinite(pillAnchorTop)) {
        const btn = document.getElementById('contents-button') || document.querySelector('.masthead .pill');
        if (btn) {
          const br = btn.getBoundingClientRect();
          if (br.height > 0 && br.top > coordsRect.bottom) pillAnchorTop = br.top;
        }
      }
      if (!Number.isFinite(pillAnchorTop)) {
        const mh = document.querySelector('.masthead');
        if (mh) {
          const mr = mh.getBoundingClientRect();
          if (mr.top > coordsRect.bottom) pillAnchorTop = mr.top;
        }
      }
    } else {
      const navTopVar = parseFloat(getComputedStyle(root).getPropertyValue('--nav-top'));
      if (Number.isFinite(navTopVar) && navTopVar > coordsRect.bottom) {
        pillAnchorTop = navTopVar;
      } else {
        const nav = document.getElementById('viewerNav') || document.querySelector('nav.nav');
        if (nav && !nav.classList.contains('hidden')) {
          const nr = nav.getBoundingClientRect();
          if (nr.height > 0 && nr.top > coordsRect.bottom) pillAnchorTop = nr.top;
        }
      }
    }

    if (Number.isFinite(pillAnchorTop) && pillAnchorTop > coordsRect.bottom) {
      const span = pillAnchorTop - coordsRect.bottom;
      const moon = document.getElementById('awThemeToggle');
      if (moon) {
        if (isHenosis && span < 38) {
          moon.style.top = Math.round(coordsRect.bottom + span * 0.50) + 'px';
          tcBar.style.visibility = 'hidden';
        } else {
          tcBar.style.visibility = '';
          moon.style.top = Math.round(coordsRect.bottom + span * 0.34) + 'px';
          tcBar.style.top = Math.round(coordsRect.bottom + span * 0.70) + 'px';
        }
      } else {
        tcBar.style.visibility = '';
        const midY = (coordsRect.bottom + pillAnchorTop + 2) / 2;
        tcBar.style.top = Math.round(midY) + 'px';
      }
    }
  }

  /* ==================== SCENE DETECTION & CALIBRATED VERNIER ==================== */
  const sceneEls = (() => {
    const film = Array.from(document.querySelectorAll('.film-scene, #credits, .film-return-home'));
    if (film.length) return film;
    const feat = Array.from(document.querySelectorAll('main > section.feature-page'));
    if (feat.length) return feat;
    const contact = Array.from(document.querySelectorAll('#contactScene, #contactBioScene'));
    if (contact.length) return contact;
    return [];
  })();
  const vernierScenes = sceneEls.filter((el) => !el.classList.contains('epk-return-home') && !el.classList.contains('film-return-home') && el.id !== 'monos-logo-section');

  let activeIdx = 0;
  let flankTimer = null;

  /* ---- Skip opening intro & clear stale feature return state on subpage nav clicks ---- */
  document.querySelectorAll('#viewerNav a[href^="/"]').forEach((a) => {
    a.addEventListener('click', () => {
      try {
        sessionStorage.setItem('aw_skip_intro', '1');
        sessionStorage.removeItem('aw_return_scene');
      } catch (_) {}
    });
  });

  /* ---- Calibrated Optical-Plate Vernier (Multi-scene desktop pages) ---- */
  let vernierEl = null;
  let vernierLeftCursor = null;
  let vernierRightCursor = null;
  let vernierNumEl = null;
  if (vernierScenes.length > 1) {
    root.classList.add('op-has-vernier');
    vernierEl = document.createElement('div');
    vernierEl.id = 'opVernier';
    vernierEl.setAttribute('aria-hidden', 'true');
    vernierEl.innerHTML =
      '<div class="v-rail left">' +
        '<svg class="v-ticks" id="opTicksLeft" viewBox="0 0 44 340" preserveAspectRatio="none"></svg>' +
        '<div class="v-cursor" id="opCursorLeft"><span class="v-pointer"></span><span class="v-diamond"></span><span class="v-num" id="opVernierNum">01</span></div>' +
      '</div>' +
      '<div class="v-rail right">' +
        '<svg class="v-ticks" id="opTicksRight" viewBox="0 0 44 340" preserveAspectRatio="none"></svg>' +
        '<div class="v-cursor" id="opCursorRight"><span class="v-pointer"></span><span class="v-diamond"></span></div>' +
      '</div>';
    document.body.appendChild(vernierEl);
    vernierLeftCursor = document.getElementById('opCursorLeft');
    vernierRightCursor = document.getElementById('opCursorRight');
    vernierNumEl = document.getElementById('opVernierNum');

    const stops = vernierScenes.length;
    let lp = '', rp = '';
    for (let i = 0; i < stops; i++) {
      const y = ((i / (stops - 1)) * 340).toFixed(1);
      lp += `<path class="v-tick-major" d="M0 ${y} H7"/>`;
      rp += `<path class="v-tick-major" d="M37 ${y} H44"/>`;
    }
    document.getElementById('opTicksLeft').innerHTML = lp;
    document.getElementById('opTicksRight').innerHTML = rp;
  }

  function updateVernier(pulse) {
    if (!vernierEl) return;
    const activeEl = sceneEls[activeIdx] || null;
    const vIdx = activeEl ? vernierScenes.indexOf(activeEl) : -1;
    const modalOpen = !!document.querySelector('.film-modal.active, .video-modal.active, #btsVideoModal.active, dialog[open]');
    const muted = vIdx < 0 || modalOpen || plate.classList.contains('plate-muted');
    vernierEl.classList.toggle('ready', plate.classList.contains('plate-ready'));
    vernierEl.classList.toggle('muted', muted);
    if (vIdx < 0) return;

    const railPx = Math.min(280, Math.round(window.innerHeight * 0.34), Math.max(60, (vernierScenes.length - 1) * 56));
    vernierEl.querySelectorAll('.v-rail').forEach((r) => { r.style.height = railPx + 'px'; });
    const y = vernierScenes.length > 1 ? (vIdx / (vernierScenes.length - 1)) * railPx : 0;
    vernierLeftCursor.style.setProperty('--v-y', `${y.toFixed(1)}px`);
    vernierRightCursor.style.setProperty('--v-y', `${y.toFixed(1)}px`);
    vernierNumEl.textContent = pad2(vIdx + 1);

    if (pulse) {
      plate.classList.remove('op-pulse');
      void plate.offsetWidth;
      plate.classList.add('op-pulse');
    }
  }

  function isWideScene(sceneEl) {
    if (!sceneEl) return false;
    const id = sceneEl.id || '';
    if ((id === 'stills' || id === 'film-bts' || id === 'film-bts-photos' || id === 'cast-gallery') && window.innerWidth < 1460) {
      return true;
    }
    return false;
  }

  function isClosingScene(sceneEl) {
    if (!sceneEl) return false;
    return sceneEl.classList.contains('epk-return-home') || sceneEl.classList.contains('film-return-home') || sceneEl.id === 'monos-logo-section';
  }

  function playFlanksFor() {
    clearTimeout(flankTimer);
    flankLeft.classList.remove('playing');
    flankRight.classList.remove('playing');
    flankLeft.innerHTML = '';
    flankRight.innerHTML = '';
  }

  function detectActiveIdx() {
    for (let i = 0; i < sceneEls.length; i++) {
      if (sceneEls[i].classList.contains('scene-on')) return i;
    }
    return -1;
  }

  function syncMute() {
    const activeEl = sceneEls[activeIdx] || null;
    const modalOpen = !!document.querySelector('.film-modal.active, .video-modal.active, #btsVideoModal.active, dialog[open]');
    const muted = isClosingScene(activeEl) || modalOpen;
    plate.classList.toggle('plate-muted', muted);
    tcBar.classList.toggle('muted', muted);
    updateVernier(false);
  }

  function onSceneChange(nextIdx) {
    if (nextIdx < 0 || nextIdx === activeIdx) return;
    activeIdx = nextIdx;
    syncMute();
    updateVernier(true);
    if (!plate.classList.contains('plate-muted')) {
      playFlanksFor(activeIdx);
    }
  }

  if (sceneEls.length) {
    const init = detectActiveIdx();
    if (init >= 0) activeIdx = init;
    window.addEventListener('schematic-step', (e) => {
      if (typeof e.detail?.index === 'number') onSceneChange(e.detail.index);
    });
    const so = new MutationObserver(() => {
      const d = detectActiveIdx();
      if (d >= 0 && d !== activeIdx) onSceneChange(d);
    });
    sceneEls.forEach((el) => so.observe(el, { attributes: true, attributeFilter: ['class'] }));
  }

  // Watch modals / dialogs for clean muting
  const modalObs = new MutationObserver(syncMute);
  document.querySelectorAll('.film-modal, .video-modal, #btsVideoModal, dialog').forEach((m) => {
    modalObs.observe(m, { attributes: true, attributeFilter: ['class', 'open'] });
  });

  // On Henosis, re-anchor moon & timecode whenever the narration player opens or closes
  if (isHenosis) {
    const syncHenosisLayout = () => requestAnimationFrame(positionTimecode);
    new MutationObserver(syncHenosisLayout).observe(document.body, {
      attributes: true,
      attributeFilter: ['class']
    });
    const narrationBar = document.querySelector('.narration-player');
    if (narrationBar) {
      new MutationObserver(syncHenosisLayout).observe(narrationBar, {
        attributes: true,
        attributeFilter: ['hidden']
      });
    }
  }
  window.addEventListener('aw-toggle-mounted', positionTimecode);

  /* ==================== 24FPS TIMECODE ==================== */
  const t0 = performance.now();
  function tick() {
    const reel = pad2(activeIdx + 1);
    if (reduced.matches) {
      teleTc.textContent = `${reel}:00:00:00`;
      return;
    }
    const elapsed = (performance.now() - t0) / 1000;
    const frames = Math.floor(elapsed * 24);
    const sec = Math.floor(frames / 24);
    teleTc.textContent = `${reel}:${pad2(Math.floor(sec / 60) % 60)}:${pad2(sec % 60)}:${pad2(frames % 24)}`;
    requestAnimationFrame(tick);
  }
  tick();

  /* ==================== BOOT & INTRO HANDOFF ==================== */
  const introEl = document.getElementById('opening-study');
  let revealed = false;

  function revealPlate() {
    const introActive = introEl && !introEl.classList.contains('cleared') && getComputedStyle(introEl).visibility !== 'hidden' && parseFloat(getComputedStyle(introEl).opacity) > 0.05;
    if (introActive) {
      plate.classList.remove('plate-ready');
      tcBar.classList.remove('ready');
      return;
    }
    renderPerimeter();
    positionTimecode();
    syncMute();
    plate.classList.add('plate-ready');
    tcBar.classList.add('ready');
    updateVernier(false);
    if (!revealed) {
      revealed = true;
      playFlanksFor(activeIdx);
    }
  }

  if (introEl) {
    new MutationObserver(revealPlate).observe(introEl, { attributes: true, attributeFilter: ['class'] });
  }

  // Keep perimeter & midpoint crisp on resize / fonts / load
  function refreshLayout() {
    renderPerimeter();
    positionTimecode();
    updateVernier(false);
  }
  window.addEventListener('resize', refreshLayout);
  window.addEventListener('load', () => { refreshLayout(); revealPlate(); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', refreshLayout);
  if (document.fonts) document.fonts.ready.then(refreshLayout);

  renderPerimeter();
  positionTimecode();
  revealPlate();
  setTimeout(refreshLayout, 250);
  setTimeout(refreshLayout, 900);
})();
