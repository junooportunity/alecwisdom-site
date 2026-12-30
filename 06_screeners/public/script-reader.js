const $ = (s) => document.querySelector(s);
const { base, demo } = document.documentElement.dataset;
const local = demo === "true";
const form = $("#login"),
  fields = form.elements,
  submit = $("#submit"),
  note = $("#notice");
const token = new URLSearchParams(location.hash.slice(1)).get("invite") || "";
let challenge = false,
  passwordMode = false,
  hasPassword = false,
  busy = false,
  timer;

async function api(action, body = {}, options = {}) {
  const response = await fetch(base + "/api/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Screening": "1" },
    body: JSON.stringify(body),
    cache: "no-store",
    ...options,
  });
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(data.error || "Please try again."), {
      status: response.status,
    });
  return data;
}

async function logout() {
  await api("logout");
  location.replace(base);
}

function setSubmitLabel(text) {
  const span = submit.querySelector("span");
  if (span) span.textContent = text;
  else submit.textContent = text;
}

const sample = $("#sample");
function demoHint() {
  if (!local) return;
  sample.hidden = false;
  sample.textContent = "Private test · Sample data only";
}

function applyAuthMode(usePassword) {
  passwordMode = usePassword && hasPassword;
  $("#passwordWrap").hidden = !passwordMode;
  fields.password.disabled = !passwordMode;
  if (!passwordMode) fields.password.value = "";
  $("#altAccess").hidden = !hasPassword || challenge;
  $("#modeSwitch").textContent = passwordMode ? "Use email code" : "Use password";
  if (!challenge) {
    setSubmitLabel(passwordMode ? "Unlock" : "Send code");
  }
}

function stage(next) {
  challenge = next;
  $("#identity").hidden = next;
  $("#challenge").hidden = $("#again").hidden = !next;
  $("#altAccess").hidden = !hasPassword || next;
  fields.code.disabled = !next;
  fields.code.value = "";
  setSubmitLabel(next ? "Open" : passwordMode ? "Unlock" : "Send code");
  note.textContent = "";
  if (next) {
    $("#sent").textContent =
      "Check " + fields.email.value + " for a 6-digit code.";
    fields.code.focus();
  } else {
    clearInterval(timer);
    fields.email.focus();
    demoHint();
  }
}

async function send() {
  const data = Object.fromEntries(new FormData(form));
  const { cooldown, previewCode } = await api("request", { ...data, token });
  stage(true);
  let end = Date.now() + cooldown * 1000;
  function update() {
    const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    $("#resend").disabled = seconds > 0;
    $("#resend").textContent = seconds
      ? "Resend in " + seconds + "s"
      : "Resend code";
    if (!seconds) clearInterval(timer);
  }
  clearInterval(timer);
  update();
  timer = setInterval(update, 500);
  if (local && previewCode) {
    sample.textContent = "Test inbox · " + previewCode;
    return;
  }
  if (local) {
    for (let i = 0; i < 10; i++) {
      const messages = await (
        await fetch("/__mail", { headers: { "X-Screening": "1" } })
      ).json();
      const msg = messages.find(
        (m) =>
          m.to === fields.email.value.trim().toLowerCase() &&
          m.subject.includes("Verification code"),
      );
      if (msg) {
        sample.textContent = "Local inbox · " + msg.text.match(/\b\d{6}\b/)[0];
        break;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
  }
}

async function task(fn) {
  if (busy) return;
  note.textContent = "";
  busy = submit.disabled = $("#change").disabled = true;
  try {
    await fn();
  } catch (e) {
    note.textContent = e.message;
    if (challenge) fields.code.select();
  } finally {
    busy = submit.disabled = $("#change").disabled = false;
  }
}

form.onsubmit = (e) => {
  e.preventDefault();
  task(async () => {
    if (passwordMode && !challenge) {
      await api("unlock", Object.fromEntries(new FormData(form)));
      await load();
      return;
    }
    if (!challenge) return send();
    await api("verify", { ...Object.fromEntries(new FormData(form)), token });
    clearInterval(timer);
    await load();
  });
};
$("#resend").onclick = () => task(send);
$("#change").onclick = () => stage(false);
$("#modeSwitch").onclick = () => {
  note.textContent = "";
  applyAuthMode(!passwordMode);
};
fields.code.oninput = () => {
  if (/^\d{6}$/.test(fields.code.value)) form.requestSubmit();
};

function drawWatermark(ctx, width, height, text) {
  if (!text) return;
  let isLightPage = false;
  try {
    const cx = Math.max(0, Math.floor(width / 2) - 4);
    const cy = Math.max(0, Math.floor(height / 2) - 4);
    const sample = ctx.getImageData(cx, cy, Math.min(8, width), Math.min(8, height)).data;
    let sum = 0;
    for (let i = 0; i < sample.length; i += 4) {
      sum += 0.299 * sample[i] + 0.587 * sample[i + 1] + 0.114 * sample[i + 2];
    }
    const avgLum = sum / (sample.length / 4);
    isLightPage = avgLum > 160;
  } catch {}

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate((-38 * Math.PI) / 180);
  let scale = Math.min(width / 612, height / 580);
  const chars = [...text];
  const measureAt = (s) => {
    const fs = Math.max(12, Math.round(38 * s));
    const sp = 4.56 * s;
    ctx.font = `400 ${fs}px "Times New Roman", Times, serif`;
    const ws = chars.map((ch) => ctx.measureText(ch).width);
    const total = ws.reduce((a, b) => a + b, 0) + sp * Math.max(0, chars.length - 1);
    return { fs, sp, ws, total };
  };
  let m = measureAt(scale);
  const maxSpan = Math.min(width / Math.cos((38 * Math.PI) / 180), height / Math.sin((38 * Math.PI) / 180)) * 0.78;
  if (m.total > maxSpan && m.total > 0) {
    scale *= maxSpan / m.total;
    m = measureAt(scale);
  }
  ctx.fillStyle = isLightPage
    ? "rgba(105, 105, 105, 0.22)"
    : "rgba(128, 128, 128, 0.14)";
  ctx.textBaseline = "alphabetic";

  let x = -m.total / 2;
  const y = 12.3 * scale;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], x, y);
    x += m.ws[i] + m.sp;
  }
  ctx.restore();
}

async function openReader(info) {
  $("#entry").hidden = true;
  document.documentElement.classList.add("script-locked");
  document.body.classList.add("script-locked");
  const roomEl = $("#scriptRoom");
  roomEl.hidden = false;
  $("#leaveScript").onclick = logout;
  const stageEl = $(".script-stage");
  const statusEl = $("#scriptStatus");
  const placeholderEl = $("#scriptPlaceholder");
  const firstBtn = $("#firstPage");
  const zoomBtn = $("#zoomToggle");
  const pageIndBtn = $("#pageIndicator");
  const pageJumpInput = $("#pageJump");
  const backLinkEl = $("#scriptRoomTitle");
  const canvas = $("#scriptCanvas");
  const ctx = canvas.getContext("2d");

  const fromKey = "aw_script_from:" + base;
  const qs = new URLSearchParams(location.search);
  let fromScreening = false;
  try {
    if (qs.get("from") === "screening") {
      sessionStorage.setItem(fromKey, "screening");
      fromScreening = true;
      history.replaceState(null, "", base);
    } else {
      fromScreening = sessionStorage.getItem(fromKey) === "screening";
    }
  } catch {}
  if (backLinkEl) {
    if (fromScreening) {
      backLinkEl.href = "/an-unsaying/screener";
      backLinkEl.textContent = "← Screening · " + info.title;
    } else {
      backLinkEl.href = info.returnHref || "/";
      backLinkEl.textContent = "← " + info.title;
    }
  }

  const sub = String(info.subtitle || "").toLowerCase();
  const isDeck = sub.includes("deck");
  const docLabel = isDeck
    ? "pitch deck"
    : sub.includes("screenplay") || sub.includes("script")
      ? "screenplay"
      : "document";
  canvas.setAttribute("aria-label", docLabel + " page");
  if (placeholderEl) {
    placeholderEl.classList.toggle("is-landscape", isDeck);
    placeholderEl.hidden = false;
  }

  if (!info.hasPdf) {
    if (placeholderEl) placeholderEl.hidden = true;
    statusEl.textContent = "This " + docLabel + " has not been uploaded yet.";
    $("#prevPage").disabled = $("#nextPage").disabled = true;
    return;
  }

  const placeKey = "aw_script_page:" + base;
  let savedLocalPage = 0;
  try {
    const raw = Number(localStorage.getItem(placeKey));
    if (Number.isInteger(raw) && raw >= 1) savedLocalPage = raw;
  } catch {}
  const initialHint = savedLocalPage || Math.max(1, Number(info.lastPage) || 1);
  if (info.pages) {
    $("#pageIndicator").textContent = Math.min(info.pages, initialHint) + " / " + info.pages;
  }

  statusEl.textContent = "Loading " + docLabel + "…";
  const pdfjs = await import(base + "/vendor/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = base + "/vendor/pdf.worker.min.mjs";

  let doc;
  try {
    doc = await pdfjs.getDocument({
      url: base + "/pdf",
      withCredentials: true,
    }).promise;
  } catch (e) {
    if (placeholderEl) placeholderEl.hidden = true;
    statusEl.textContent = "Unable to load " + docLabel + ". Please refresh.";
    return;
  }

  const totalPages = doc.numPages;
  const readId = crypto.randomUUID();
  let currentPage = Math.min(totalPages, Math.max(1, initialHint));
  let pageEnteredAt = Date.now();
  let rendering = false;
  let queuedPage = null;
  let zoomed = false;
  let renderGen = 0;
  let prefetchRunning = false;
  const renderCache = new Map();
  const MAX_CACHE = 5;

  function clearRenderCache() {
    renderCache.clear();
  }

  function cacheSet(key, bmp) {
    if (renderCache.has(key)) renderCache.delete(key);
    renderCache.set(key, bmp);
    while (renderCache.size > MAX_CACHE) {
      const oldest = renderCache.keys().next().value;
      renderCache.delete(oldest);
    }
  }

  function savePlace(pageNum) {
    try {
      if (pageNum <= 1) localStorage.removeItem(placeKey);
      else localStorage.setItem(placeKey, String(pageNum));
    } catch {}
  }

  let readChain = Promise.resolve();
  function pushRead(pageNum, deltaSec, keepalive = false) {
    const payload = {
      read: readId,
      page: pageNum,
      delta: Math.min(60, Math.max(0, Math.round(deltaSec * 10) / 10)),
      totalPages,
    };
    if (keepalive) {
      api("read", payload, { keepalive: true }).catch(() => {});
      return;
    }
    readChain = readChain
      .then(() => api("read", payload))
      .catch(() => {});
  }

  function flushCurrent(keepalive = false) {
    if (document.visibilityState !== "visible" && !keepalive) return;
    const elapsed = (Date.now() - pageEnteredAt) / 1000;
    pageEnteredAt = Date.now();
    if (elapsed >= 0.2) pushRead(currentPage, elapsed, keepalive);
  }

  async function computeMetrics(page) {
    const baseViewport = page.getViewport({ scale: 1 });
    const landscape = baseViewport.width > baseViewport.height;
    const stageRect = stageEl.getBoundingClientRect();
    const availW = Math.max(240, Math.floor(stageRect.width) - 4);
    const availH = Math.max(240, Math.floor(stageRect.height) - 4);
    const maxW = landscape ? Math.min(1440, availW) : Math.min(860, availW);
    const fitScale = Math.min(
      maxW / baseViewport.width,
      availH / baseViewport.height,
    );
    const cssScale = zoomed ? (availW * 1.45) / baseViewport.width : fitScale;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const viewport = page.getViewport({ scale: cssScale * dpr });
    return {
      landscape,
      viewport,
      pixelW: Math.floor(viewport.width),
      pixelH: Math.floor(viewport.height),
      cssW: Math.round(baseViewport.width * cssScale),
      cssH: Math.round(baseViewport.height * cssScale),
    };
  }

  async function rasterizePage(num) {
    const page = await doc.getPage(num);
    const m = await computeMetrics(page);
    const cacheKey = `${num}@${m.pixelW}x${m.pixelH}`;
    const cached = renderCache.get(cacheKey);
    if (cached) return { ...m, bitmap: cached, fromCache: true };

    const off = document.createElement("canvas");
    off.width = m.pixelW;
    off.height = m.pixelH;
    const offCtx = off.getContext("2d");
    await page.render({ canvasContext: offCtx, viewport: m.viewport }).promise;
    if (info.watermark) {
      drawWatermark(offCtx, m.pixelW, m.pixelH, info.watermark);
    }
    cacheSet(cacheKey, off);
    return { ...m, bitmap: off, fromCache: false };
  }

  async function prefetchAround(center, gen) {
    if (prefetchRunning) return;
    prefetchRunning = true;
    try {
      for (const target of [center + 1, center - 1]) {
        if (gen !== renderGen || rendering) break;
        if (target < 1 || target > totalPages) continue;
        await rasterizePage(target);
      }
    } catch {
      // ignore speculative prefetch errors
    } finally {
      prefetchRunning = false;
    }
  }

  async function render(num) {
    if (rendering) {
      queuedPage = num;
      return;
    }
    rendering = true;
    const gen = ++renderGen;
    statusEl.textContent = "";
    try {
      const m = await rasterizePage(num);
      roomEl.classList.toggle("is-landscape", m.landscape);
      if (canvas.width !== m.pixelW) canvas.width = m.pixelW;
      if (canvas.height !== m.pixelH) canvas.height = m.pixelH;
      canvas.style.width = m.cssW + "px";
      canvas.style.height = m.cssH + "px";
      ctx.clearRect(0, 0, m.pixelW, m.pixelH);
      ctx.drawImage(m.bitmap, 0, 0);
      canvas.classList.add("ready");
      if (placeholderEl) placeholderEl.hidden = true;

      if (pageIndBtn) pageIndBtn.textContent = num + " / " + totalPages;
      $("#prevPage").disabled = num <= 1;
      $("#nextPage").disabled = num >= totalPages;
      if (firstBtn) firstBtn.disabled = num <= 1;
      if (zoomed && stageEl) stageEl.scrollTop = 0;

      queueMicrotask(() => prefetchAround(num, gen));
    } finally {
      rendering = false;
      if (queuedPage !== null && queuedPage !== num) {
        const next = queuedPage;
        queuedPage = null;
        render(next);
      } else {
        queuedPage = null;
      }
    }
  }

  let resizeTimer;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      clearRenderCache();
      render(currentPage);
    }, 160);
  });

  function setZoom(next) {
    zoomed = !!next;
    roomEl.classList.toggle("is-zoomed", zoomed);
    if (zoomBtn) {
      zoomBtn.textContent = zoomed ? "Fit" : "Zoom";
      zoomBtn.setAttribute("aria-pressed", String(zoomed));
    }
    clearRenderCache();
    render(currentPage);
  }

  if (zoomBtn) {
    zoomBtn.onclick = (e) => {
      e.currentTarget.blur();
      setZoom(!zoomed);
    };
  }

  // Click-to-jump inline page input
  function openPageJump() {
    if (!pageIndBtn || !pageJumpInput) return;
    pageIndBtn.hidden = true;
    pageJumpInput.hidden = false;
    pageJumpInput.value = String(currentPage);
    pageJumpInput.focus();
    pageJumpInput.select();
  }
  function closePageJump(commit) {
    if (!pageIndBtn || !pageJumpInput || pageJumpInput.hidden) return;
    const raw = parseInt(pageJumpInput.value.trim(), 10);
    pageJumpInput.hidden = true;
    pageIndBtn.hidden = false;
    if (commit && Number.isFinite(raw)) {
      go(raw);
    }
  }
  if (pageIndBtn && pageJumpInput) {
    pageIndBtn.onclick = openPageJump;
    pageJumpInput.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        closePageJump(true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        closePageJump(false);
      }
    };
    pageJumpInput.onblur = () => closePageJump(false);
  }

  let lastTap = 0;
  canvas.addEventListener("dblclick", () => setZoom(!zoomed));
  canvas.addEventListener(
    "touchend",
    (e) => {
      if (e.changedTouches.length !== 1) return;
      const now = Date.now();
      if (now - lastTap < 280) {
        e.preventDefault();
        setZoom(!zoomed);
        lastTap = 0;
      } else {
        lastTap = now;
      }
    },
    { passive: false },
  );

  function go(nextPage) {
    const clamped = Math.min(totalPages, Math.max(1, nextPage));
    if (clamped === currentPage) return;
    flushCurrent(false);
    currentPage = clamped;
    savePlace(currentPage);
    pageEnteredAt = Date.now();
    pushRead(currentPage, 0);
    render(currentPage);
  }

  if (firstBtn) {
    firstBtn.onclick = (e) => {
      e.currentTarget.blur();
      go(1);
    };
  }
  $("#prevPage").onclick = (e) => {
    e.currentTarget.blur();
    go(currentPage - 1);
  };
  $("#nextPage").onclick = (e) => {
    e.currentTarget.blur();
    go(currentPage + 1);
  };

  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input,textarea,select")) return;
    if (e.key === " " && e.target.closest("button,a")) return;
    if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) {
      e.preventDefault();
      go(currentPage + 1);
    } else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) {
      e.preventDefault();
      go(currentPage - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      go(1);
    } else if (e.key === "End") {
      e.preventDefault();
      go(totalPages);
    }
  });

  /* ---- Wheel / trackpad page turning ---- */
  let recentWheel = [];
  let accSlow = 0;
  let prevAbs = 0;
  let slowDir = 0;
  let lastWheelFlip = 0;
  const WHEEL_REFRACTORY = 360;

  window.addEventListener(
    "wheel",
    (e) => {
      if (roomEl.hidden || zoomed) return;
      const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (!d) return;
      e.preventDefault();
      const now = Date.now();
      const dir = d > 0 ? 1 : -1;
      const abs = Math.abs(d);

      recentWheel.push({ t: now, d });
      while (recentWheel.length && now - recentWheel[0].t > 160) recentWheel.shift();

      if (now - lastWheelFlip < WHEEL_REFRACTORY) {
        accSlow = 0;
        prevAbs = abs;
        return;
      }

      let sum = 0;
      for (let k = 0; k < recentWheel.length; k++) {
        if ((recentWheel[k].d > 0 ? 1 : -1) === dir) sum += recentWheel[k].d;
      }
      if (abs >= 24 && Math.abs(sum) >= 72) {
        recentWheel = [];
        accSlow = 0;
        prevAbs = abs;
        lastWheelFlip = now;
        go(currentPage + dir);
        return;
      }

      if (dir !== slowDir) {
        accSlow = 0;
        slowDir = dir;
      }
      if (abs <= 24 && abs >= prevAbs) accSlow += d;
      prevAbs = abs;
      if (Math.abs(accSlow) >= 110) {
        recentWheel = [];
        accSlow = 0;
        lastWheelFlip = now;
        go(currentPage + dir);
      }
    },
    { passive: false },
  );

  /* ---- Touch swipe (horizontal or vertical) ---- */
  let swipeStart = null;
  roomEl.addEventListener(
    "touchstart",
    (e) => {
      if (e.target.closest("button,a")) {
        swipeStart = null;
        return;
      }
      swipeStart =
        e.touches.length === 1
          ? { x: e.touches[0].clientX, y: e.touches[0].clientY, consumed: false }
          : null;
    },
    { passive: true },
  );
  roomEl.addEventListener(
    "touchmove",
    (e) => {
      if (zoomed || !swipeStart || swipeStart.consumed || e.touches.length !== 1) return;
      const dx = swipeStart.x - e.touches[0].clientX;
      const dy = swipeStart.y - e.touches[0].clientY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= 44) {
        if (e.cancelable) e.preventDefault();
        swipeStart.consumed = true;
        const primary = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
        go(currentPage + (primary > 0 ? 1 : -1));
      }
    },
    { passive: false },
  );
  roomEl.addEventListener(
    "touchend",
    (e) => {
      if (zoomed || !swipeStart || swipeStart.consumed || !e.changedTouches.length) {
        swipeStart = null;
        return;
      }
      const dx = swipeStart.x - e.changedTouches[0].clientX;
      const dy = swipeStart.y - e.changedTouches[0].clientY;
      swipeStart = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= 44) {
        const primary = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
        go(currentPage + (primary > 0 ? 1 : -1));
      }
    },
    { passive: true },
  );

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushCurrent(true);
    else pageEnteredAt = Date.now();
  });
  window.addEventListener("pagehide", () => flushCurrent(true));
  setInterval(() => flushCurrent(false), 10000);

  savePlace(currentPage);
  pushRead(currentPage, 0);
  await render(currentPage);
}

async function load() {
  const info = await api("state", { token });
  hasPassword = !!info.hasPassword;
  if (info.returnHref) $("#returnLink").href = info.returnHref;
  if (!info.hasPdf) {
    const sub = String(info.subtitle || "").toLowerCase();
    const docLabel = sub.includes("deck")
      ? "pitch deck"
      : sub.includes("screenplay") || sub.includes("script")
        ? "screenplay"
        : "document";
    $("#identity").hidden = true;
    $("#challenge").hidden = true;
    $("#again").hidden = true;
    $("#altAccess").hidden = true;
    submit.hidden = true;
    const box = $("#unavailableBox");
    const txt = $("#unavailableText");
    const ret = $("#unavailableReturn");
    if (txt) txt.textContent = "This " + docLabel + " has not been uploaded yet.";
    if (ret && info.returnHref) ret.href = info.returnHref;
    if (box) box.hidden = false;
    return;
  }
  if (info.verified) {
    if (token) history.replaceState(null, "", base);
    await openReader(info);
    return;
  }
  if (info.prefill)
    for (const [k, v] of Object.entries(info.prefill)) fields[k].value = v;
  applyAuthMode(hasPassword && !token);
  demoHint();
  submit.disabled = false;
}

load().catch((e) => {
  note.textContent = e.message;
});
