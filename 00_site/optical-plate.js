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
  const isContact = pathNorm === '/contact';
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
  #optical-plate .flank.left  { left: clamp(32px, 5vw, 88px); }
  #optical-plate .flank.right { right: clamp(32px, 5vw, 88px); }
  #optical-plate .flank.playing {
    animation: opFlankEnvelope 2.25s cubic-bezier(0.25, 0.1, 0.25, 1) both;
  }
  @keyframes opFlankEnvelope {
    0%   { opacity: 0; filter: blur(2px); }
    14%  { opacity: 1; filter: blur(0); }
    64%  { opacity: 1; filter: blur(0); }
    100% { opacity: 0; filter: blur(1.5px); }
  }
  #optical-plate .flank svg {
    width: 100%;
    max-width: 170px;
    height: auto;
    overflow: visible;
    fill: none;
    stroke: rgba(255, 255, 255, 0.92);
  }
  #optical-plate .flank svg path {
    vector-effect: non-scaling-stroke;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  #optical-plate .flank svg .g-proj   { stroke-width: 0.85; opacity: 0.30; }
  #optical-plate .flank svg .g-guide  { stroke-width: 0.55; opacity: 0.14; }
  #optical-plate .flank svg .g-hidden { stroke-width: 0.6;  opacity: 0.15; stroke-dasharray: 2.5 3.5; }
  #optical-plate .flank svg .g-meas   { stroke-width: 0.65; opacity: 0.22; }
  #optical-plate .flank svg .g-reg    { stroke-width: 0.75; opacity: 0.38; }
  #optical-plate .flank.playing svg .g-draw {
    stroke-dasharray: 1.02;
    stroke-dashoffset: 1.02;
    animation: opFlankDrawThrough 2.05s cubic-bezier(0.3, 0.1, 0.25, 1) var(--fd, 0s) both;
  }
  @keyframes opFlankDrawThrough {
    0%   { stroke-dashoffset: 1.02; }
    44%  { stroke-dashoffset: 0; }
    58%  { stroke-dashoffset: 0; }
    100% { stroke-dashoffset: -1.02; }
  }
  #optical-plate .flank-caption {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 9px;
    letter-spacing: 0.24em;
    text-transform: uppercase;
    color: rgba(255, 255, 255, 0.28);
    text-align: center;
    line-height: 1.7;
  }

  @media (max-width: 1080px) {
    #optical-plate .flank { display: none !important; }
  }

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
    html.instagram-viewer .scroll-cue:not(.cue-below-contact) {
      bottom: 22px !important;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    #optical-plate .flank { display: none !important; }
  }
  /* 35mm 24fps canvas grain (full-bleed past iOS safe areas, strictly BEHIND all page content & artwork) */
  #opGrainLayer {
    position: fixed;
    top: -260px;
    right: -200px;
    bottom: -260px;
    left: -200px;
    min-height: calc(100lvh + 520px);
    z-index: 0;
    pointer-events: none;
    background-repeat: repeat;
    background-size: 384px 384px;
    opacity: 0.25;
    transition: opacity 0.45s ease;
    will-change: transform;
  }
  html[data-theme="light"] #opGrainLayer { opacity: 0.34; }
  @media (prefers-reduced-motion: reduce) {
    #opGrainLayer { opacity: 0.12; }
  }
  /* Guarantee every photo, poster, still, BTS image, cast portrait & scene paints STRICTLY ABOVE #opGrainLayer */
  html.film-fixed .film-scene,
  html.film-fixed #unsaying,
  html.film-fixed #film-story,
  html.film-fixed #stills,
  html.film-fixed #cast-gallery,
  html.film-fixed #film-bts,
  html.film-fixed #film-bts-photos,
  html.film-fixed #credits,
  html.film-fixed .film-return-home,
  main > section.feature-page,
  main.contact-scene,
  .epk-wrap,
  .book {
    z-index: 2;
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

  /* ==================== AUTHENTIC SACRED GEOMETRY STUDIES ==================== */
  const SVG_STUDIES = {
    vesica: {
      title: 'VESICA PISCIS',
      svg: '<svg viewBox="250 56 140 92"><path class="g-proj g-draw" pathLength="1" style="--fd:0.06s" d="M263 102 a37 37 0 1 0 74 0 a37 37 0 1 0 -74 0"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.14s" d="M300 102 a37 37 0 1 0 74 0 a37 37 0 1 0 -74 0"/><path class="g-meas g-draw" pathLength="1" style="--fd:0.20s" d="M255 102 H382"/></svg>'
    },
    spiral: {
      title: 'GOLDEN RATIO',
      svg: '<svg viewBox="784 814 177 114"><path class="g-meas g-draw" pathLength="1" style="--fd:0.04s" d="M790.0 820.0 h165.0 v101.976 h-165.0 Z M891.976 820.0 V921.976 M891.976 883.024 H955.0 M916.049 883.024 V921.976 M891.976 897.902 H916.049 M906.854 883.024 V897.902 M906.854 892.220 H916.049 M910.366 892.220 V897.902"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.12s" d="M790.0 921.976 A101.976 101.976 0 0 1 891.976 820.0 A63.024 63.024 0 0 1 955.0 883.024 A38.951 38.951 0 0 1 916.049 921.976 A24.073 24.073 0 0 1 891.976 897.902 A14.878 14.878 0 0 1 906.854 883.024 A9.195 9.195 0 0 1 916.049 892.220 A5.683 5.683 0 0 1 910.366 897.902 A3.512 3.512 0 0 1 906.854 894.390"/></svg>'
    },
    tetractys: {
      title: 'TETRACTYS',
      svg: '<svg viewBox="578 48 114 102"><path class="g-guide g-draw" pathLength="1" style="--fd:0.03s" d="M635 55 V145 M584 139 H686"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.10s" d="M635 65 L592 139 H678 Z"/><path class="g-reg g-draw" pathLength="1" style="--fd:0.18s" d="M634 82 H636 M626.5 96 H628.5 M641.5 96 H643.5 M619 110 H621 M634 110 H636 M649 110 H651 M611.5 124 H613.5 M626.5 124 H628.5 M641.5 124 H643.5 M656.5 124 H658.5"/></svg>'
    },
    pentagon: {
      title: 'PENTAGON',
      svg: '<svg viewBox="28 798 154 150"><path class="g-guide g-draw" pathLength="1" style="--fd:0.03s" d="M105 803 V943 M33 875 H177"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.10s" d="M105 811 L165.87 855.22 L142.62 926.78 L67.38 926.78 L44.13 855.22 Z"/><path class="g-guide g-draw" pathLength="1" style="--fd:0.16s" d="M105 811 L142.62 926.78 L44.13 855.22 L165.87 855.22 L67.38 926.78 Z"/><path class="g-meas g-draw" pathLength="1" style="--fd:0.22s" d="M44 935 H166 M44 931 V939 M166 931 V939"/></svg>'
    },
    squaring: {
      title: 'QUADRATURE',
      svg: '<svg viewBox="862 444 120 122"><path class="g-guide g-draw" pathLength="1" style="--fd:0.04s" d="M869 505 H975 M922 451 V559"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.10s" d="M884 505 a38 38 0 1 0 76 0 a38 38 0 1 0 -76 0"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.16s" d="M884 467 H960 V543 H884 Z M922 451 L976 505 L922 559 L868 505 Z"/></svg>'
    },
    metatron: {
      title: 'METATRON',
      svg: '<svg viewBox="856 244 132 126"><path class="g-guide g-draw" pathLength="1" style="--fd:0.04s" d="M922 307 L965 307 M922 307 L943.5 344.24 M922 307 L900.5 344.24 M922 307 L879 307 M922 307 L900.5 269.76 M922 307 L943.5 269.76 M965 307 L943.5 344.24 L900.5 344.24 L879 307 L900.5 269.76 L943.5 269.76 Z M965 307 L900.5 344.24 L900.5 269.76 Z M943.5 344.24 L879 307 L943.5 269.76 Z"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.12s" d="M909 307 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0 M952 307 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0 M930.5 344.24 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0 M887.5 344.24 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0 M866 307 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0 M887.5 269.76 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0 M930.5 269.76 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0"/></svg>'
    },
    flowerOfLife: {
      title: 'FLOWER OF LIFE',
      svg: '<svg viewBox="230 40 540 540"><path class="g-guide g-draw" pathLength="1" style="--fd:0.03s" d="M336 309 a164 164 0 1 0 328 0 a164 164 0 1 0 -328 0 M254 309 a246 246 0 1 0 492 0 a246 246 0 1 0 -492 0"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.08s" d="M418 309 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.13s" d="M336 309 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M500 309 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M377 237.99 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M459 237.99 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M377 380.01 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M459 380.01 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.19s" d="M254 309 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M582 309 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M295 237.99 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M541 237.99 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M295 380.01 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M541 380.01 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M336 166.97 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M418 166.97 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M500 166.97 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M336 451.03 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M418 451.03 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 M500 451.03 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0"/></svg>'
    },
    divineRuler: {
      title: 'DIVINE PROPORTION',
      svg: '<svg viewBox="298 886 404 62"><path class="g-meas g-draw" pathLength="1" style="--fd:0.06s" d="M310 913 H690 M310 905 V934 M455 905 V934 M545 905 V934 M690 905 V934 M310 930 H690"/><text x="382.5" y="900" font-size="13" text-anchor="middle" fill="rgba(255,255,255,0.34)" stroke="none" font-family="Georgia,serif">0.618</text><text x="500" y="900" font-size="13" text-anchor="middle" fill="rgba(255,255,255,0.34)" stroke="none" font-family="Georgia,serif">1.000</text><text x="617.5" y="900" font-size="13" text-anchor="middle" fill="rgba(255,255,255,0.34)" stroke="none" font-family="Georgia,serif">1.618</text><text x="500" y="946" font-size="12" text-anchor="middle" fill="rgba(255,255,255,0.26)" stroke="none" font-family="Georgia,serif">3.236</text></svg>'
    },
    tetrahedron: {
      title: 'TETRAHEDRON',
      svg: '<svg viewBox="-10 -10 120 120"><path class="g-guide g-draw" pathLength="1" d="M50 -5 V103 M-5 50 H105 M1 50 A49 49 0 1 0 99 50 A49 49 0 1 0 1 50"/><path class="g-hidden g-draw" pathLength="1" style="--fd:0.08s" d="M12 76 L92 64"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.14s" d="M50 8 L12 76 L62 91 L92 64 Z M50 8 L62 91"/></svg>'
    },
    cube: {
      title: 'CUBE',
      svg: '<svg viewBox="-10 -10 120 120"><path class="g-guide g-draw" pathLength="1" d="M50 -5 V103 M-5 50 H105 M1 50 A49 49 0 1 0 99 50 A49 49 0 1 0 1 50"/><path class="g-hidden g-draw" pathLength="1" style="--fd:0.08s" d="M29 10 V73 H92 M29 73 L8 89"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.14s" d="M8 26 H71 V89 H8 Z M8 26 L29 10 H92 V73 L71 89 M71 26 L92 10"/></svg>'
    },
    octahedron: {
      title: 'OCTAHEDRON',
      svg: '<svg viewBox="-10 -10 120 120"><path class="g-guide g-draw" pathLength="1" d="M50 -5 V103 M-5 50 H105 M1 50 A49 49 0 1 0 99 50 A49 49 0 1 0 1 50"/><path class="g-hidden g-draw" pathLength="1" style="--fd:0.08s" d="M4 49 L60 36 L96 49 M50 3 L60 36 L50 97"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.14s" d="M50 3 L4 49 L50 97 L96 49 Z M50 3 V60 L4 49 M50 60 L96 49 M50 60 V97"/></svg>'
    },
    icosahedron: {
      title: 'ICOSAHEDRON',
      svg: '<svg viewBox="-10 -10 120 120"><path class="g-guide g-draw" pathLength="1" d="M50 -5 V103 M-5 50 H105 M1 50 A49 49 0 1 0 99 50 A49 49 0 1 0 1 50"/><path class="g-hidden g-draw" pathLength="1" style="--fd:0.08s" d="M10 26 L50 18 L90 26 M10 74 L50 78 L90 74 M50 18 V97"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.14s" d="M50 3 L10 26 V74 L50 97 L90 74 V26 Z M50 3 L23 33 H77 Z M10 26 L23 33 L50 78 L10 74 M77 33 L90 26 M77 33 L50 78 L90 74 M50 78 V97 M23 33 H77"/></svg>'
    },
    dodecahedron: {
      title: 'DODECAHEDRON',
      svg: '<svg viewBox="-10 -10 120 120"><path class="g-guide g-draw" pathLength="1" d="M50 -5 V103 M-5 50 H105 M1 50 A49 49 0 1 0 99 50 A49 49 0 1 0 1 50"/><path class="g-hidden g-draw" pathLength="1" style="--fd:0.08s" d="M9 25 L50 50 L91 25 M50 3 V97 M3 56 L50 50 L97 56"/><path class="g-proj g-draw" pathLength="1" style="--fd:0.14s" d="M50 3 L73 8 L91 25 L97 56 L78 88 L50 97 L22 88 L3 56 L9 25 L27 8 Z M27 8 L33 23 H67 L73 8 M33 23 L22 50 L3 56 M67 23 L78 50 L97 56 M22 50 L36 73 H64 L78 50 M36 73 L22 88 M64 73 L78 88"/></svg>'
    }
  };

  const PAIRS = isHenosis
    ? [['flowerOfLife', 'divineRuler'], ['vesica', 'spiral'], ['tetractys', 'pentagon'], ['metatron', 'squaring']]
    : isContact || isPress
      ? [['vesica', 'spiral']]
      : [
          ['squaring', 'metatron'],
          ['tetractys', 'pentagon'],
          ['tetrahedron', 'spiral'],
          ['cube', 'vesica'],
          ['octahedron', 'divineRuler'],
          ['icosahedron', 'flowerOfLife'],
          ['dodecahedron', 'metatron']
        ];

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
    const sideTicks = mobile ? '' :
      `<path class="perim-tick" d="M${insetX - 4} ${midY} H${insetX + 6} M${w - insetX - 6} ${midY} H${w - insetX + 4} M${insetX} ${midY - 36} H${insetX + 4} M${insetX} ${midY + 36} H${insetX + 4} M${w - insetX - 4} ${midY - 36} H${w - insetX} M${w - insetX - 4} ${midY + 36} H${w - insetX}"/>`;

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
    return [];
  })();
  const vernierScenes = sceneEls.filter((el) => !el.classList.contains('epk-return-home') && !el.classList.contains('film-return-home') && el.id !== 'monos-logo-section');

  let activeIdx = 0;
  let flankTimer = null;

  /* ---- Skip opening intro when navigating from subpage nav pills to homepage scenes ---- */
  document.querySelectorAll('#viewerNav a[href^="/"]').forEach((a) => {
    a.addEventListener('click', () => {
      try { sessionStorage.setItem('aw_skip_intro', '1'); } catch (_) {}
    });
  });

  /* ---- Subtle 24fps Silver-Halide Canvas Grain (root-canvas on mobile for full iOS status/toolbar bleed) ---- */
  const useRootGrain = matchMedia('(pointer: coarse)').matches;
  const grainEl = document.createElement('div');
  grainEl.id = 'opGrainLayer';
  grainEl.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(grainEl, document.body.firstChild);
  function initGrain() {
    try {
      let currentBlobUrl = null;
      function buildTile(scaleAlpha) {
        const small = document.createElement('canvas');
        small.width = 216;
        small.height = 216;
        const sctx = small.getContext('2d');
        const img = sctx.createImageData(216, 216);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const g = (Math.random() + Math.random() + Math.random() - 1.5);
          const lum = g >= 0 ? 245 : 10;
          const alpha = Math.min(48, Math.round(Math.abs(g) * 28 * scaleAlpha));
          d[i] = lum; d[i + 1] = lum; d[i + 2] = lum; d[i + 3] = alpha;
        }
        sctx.putImageData(img, 0, 0);
        const out = document.createElement('canvas');
        out.width = 384;
        out.height = 384;
        const octx = out.getContext('2d');
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(small, 0, 0, 384, 384);
        const applyUrl = (url) => {
          if (useRootGrain) {
            root.classList.add('aw-grain-root');
            document.body.style.setProperty('background-color', 'transparent', 'important');
            const bd = document.getElementById('awCanvasBackdrop');
            if (bd) bd.style.backgroundColor = 'transparent';
            root.style.setProperty('background-image', `url("${url}")`, 'important');
            root.style.setProperty('background-repeat', 'repeat', 'important');
            root.style.setProperty('background-size', '384px 384px', 'important');
          } else {
            grainEl.style.backgroundImage = `url("${url}")`;
          }
        };
        if (out.toBlob) {
          out.toBlob((blob) => {
            if (!blob) return;
            const prev = currentBlobUrl;
            currentBlobUrl = URL.createObjectURL(blob);
            applyUrl(currentBlobUrl);
            if (prev) setTimeout(() => URL.revokeObjectURL(prev), 500);
          }, 'image/png');
        } else {
          applyUrl(out.toDataURL('image/png'));
        }
      }
      function syncGrainTile() {
        if (useRootGrain) {
          const a = reduced.matches ? 0.12 : (root.dataset.theme === 'light' ? 0.34 : 0.25);
          buildTile(a);
        } else {
          buildTile(1);
        }
      }
      syncGrainTile();
      if (useRootGrain) window.addEventListener('aw-theme-change', syncGrainTile);
      const steps = [
        [-97, -53], [61, -113], [-31, 89], [107, 29],
        [-127, 43], [19, -71], [83, 101], [-67, -19],
        [47, -127], [-11, 67], [113, -37], [-89, 107]
      ];
      let step = 0, lastTs = 0;
      const interval = 1000 / 24;
      function tickGrain(ts) {
        if (!reduced.matches && document.visibilityState === 'visible') {
          if (ts - lastTs >= interval) {
            lastTs = ts;
            step = (step + 1) % steps.length;
            const [ox, oy] = steps[step];
            if (useRootGrain) {
              root.style.setProperty('background-position', `${ox}px ${oy}px`, 'important');
            } else {
              grainEl.style.transform = `translate3d(${ox}px, ${oy}px, 0)`;
            }
          }
        }
        requestAnimationFrame(tickGrain);
      }
      if (!reduced.matches) requestAnimationFrame(tickGrain);
    } catch (_) {}
  }
  if ('requestIdleCallback' in window) requestIdleCallback(initGrain, { timeout: 600 });
  else setTimeout(initGrain, 120);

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
    const sub = stops <= 5 ? 4 : 3;
    const total = (stops - 1) * sub;
    let lp = '', rp = '';
    for (let i = 0; i <= total; i++) {
      const y = ((i / total) * 340).toFixed(1);
      const major = i % sub === 0;
      const len = major ? 8 : 3.5;
      const cls = major ? 'v-tick-major' : 'v-tick-minor';
      lp += `<path class="${cls}" d="M0 ${y} H${len}"/>`;
      rp += `<path class="${cls}" d="M${44 - len} ${y} H44"/>`;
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

    const rail = vernierEl.querySelector('.v-rail.left');
    const railH = rail ? rail.getBoundingClientRect().height : 340;
    const y = vernierScenes.length > 1 ? (vIdx / (vernierScenes.length - 1)) * railH : 0;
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
