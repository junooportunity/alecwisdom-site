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
  const scale = width / 612;
  const fontSize = Math.round(38 * scale);
  const spacing = 4.56 * scale;
  ctx.font = `400 ${fontSize}px "Times New Roman", Times, serif`;
  ctx.fillStyle = isLightPage
    ? "rgba(105, 105, 105, 0.22)"
    : "rgba(128, 128, 128, 0.14)";
  ctx.textBaseline = "alphabetic";

  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
  let x = -totalWidth / 2;
  const y = 12.3 * scale;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], x, y);
    x += widths[i] + spacing;
  }
  ctx.restore();
}

async function openReader(info) {
  $("#entry").hidden = true;
  const roomEl = $("#scriptRoom");
  roomEl.hidden = false;
  $("#leaveScript").onclick = logout;
  const statusEl = $("#scriptStatus");
  const canvas = $("#scriptCanvas");
  const ctx = canvas.getContext("2d");

  const sub = String(info.subtitle || "").toLowerCase();
  const docLabel = sub.includes("deck")
    ? "pitch deck"
    : sub.includes("screenplay") || sub.includes("script")
      ? "screenplay"
      : "document";
  canvas.setAttribute("aria-label", docLabel + " page");

  if (!info.hasPdf) {
    statusEl.textContent = "This " + docLabel + " has not been uploaded yet.";
    $("#prevPage").disabled = $("#nextPage").disabled = true;
    return;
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
    statusEl.textContent = "Unable to load " + docLabel + ". Please refresh.";
    return;
  }

  const totalPages = doc.numPages;
  const readId = crypto.randomUUID();
  let currentPage = Math.min(totalPages, Math.max(1, info.lastPage || 1));
  let pageEnteredAt = Date.now();
  let rendering = false;
  let queuedPage = null;

  function pushRead(pageNum, deltaSec, keepalive = false) {
    api(
      "read",
      {
        read: readId,
        page: pageNum,
        delta: Math.min(60, Math.max(0, Math.round(deltaSec * 10) / 10)),
        totalPages,
      },
      { keepalive },
    ).catch(() => {});
  }

  function flushCurrent(keepalive = false) {
    if (document.visibilityState !== "visible" && !keepalive) return;
    const elapsed = (Date.now() - pageEnteredAt) / 1000;
    pageEnteredAt = Date.now();
    if (elapsed >= 0.2) pushRead(currentPage, elapsed, keepalive);
  }

  async function render(num) {
    if (rendering) {
      queuedPage = num;
      return;
    }
    rendering = true;
    statusEl.textContent = "";
    try {
      const page = await doc.getPage(num);
      const baseViewport = page.getViewport({ scale: 1 });
      const landscape = baseViewport.width > baseViewport.height;
      roomEl.classList.toggle("is-landscape", landscape);

      let cssScale;
      if (landscape) {
        const maxW = Math.min(1440, window.innerWidth - 36);
        const maxH = Math.max(220, window.innerHeight - 132);
        cssScale = Math.min(
          maxW / baseViewport.width,
          maxH / baseViewport.height,
        );
      } else {
        const maxW = Math.min(860, window.innerWidth - 28);
        const maxH = Math.max(420, window.innerHeight - 124);
        cssScale = Math.min(
          maxW / baseViewport.width,
          maxH / baseViewport.height,
        );
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const viewport = page.getViewport({ scale: cssScale * dpr });

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = Math.round(baseViewport.width * cssScale) + "px";
      canvas.style.height = Math.round(baseViewport.height * cssScale) + "px";

      await page.render({ canvasContext: ctx, viewport }).promise;
      if (info.watermark) {
        drawWatermark(ctx, canvas.width, canvas.height, info.watermark);
      }
      canvas.classList.add("ready");

      $("#pageIndicator").textContent = num + " / " + totalPages;
      $("#prevPage").disabled = num <= 1;
      $("#nextPage").disabled = num >= totalPages;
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
    resizeTimer = setTimeout(() => render(currentPage), 160);
  });

  function go(nextPage) {
    const clamped = Math.min(totalPages, Math.max(1, nextPage));
    if (clamped === currentPage) return;
    flushCurrent(false);
    currentPage = clamped;
    pageEnteredAt = Date.now();
    pushRead(currentPage, 0);
    render(currentPage);
    window.scrollTo({ top: 0, behavior: "instant" });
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
      if (roomEl.hidden) return;
      const docEl = document.documentElement;
      const scrollable = docEl.scrollHeight - window.innerHeight > 8;
      if (scrollable) {
        const canDown = window.scrollY < docEl.scrollHeight - window.innerHeight - 2;
        const canUp = window.scrollY > 2;
        if ((e.deltaY > 0 && canDown) || (e.deltaY < 0 && canUp)) return;
      }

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
      if (!swipeStart || swipeStart.consumed || e.touches.length !== 1) return;
      const docEl = document.documentElement;
      if (docEl.scrollHeight - window.innerHeight > 8) return;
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
      if (!swipeStart || swipeStart.consumed || !e.changedTouches.length) {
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

  pushRead(currentPage, 0);
  await render(currentPage);
}

async function load() {
  const info = await api("state", { token });
  hasPassword = !!info.hasPassword;
  if (info.returnHref) $("#returnLink").href = info.returnHref;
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
