const $ = (s) => document.querySelector(s);
const { base, demo, admin: adminAttr, view } = document.documentElement.dataset;
const admin =
    adminAttr === "true" ||
    base === "/admin" ||
    base.startsWith("/admin/"),
  local = demo === "true";
const form = $("#login"),
  fields = form.elements,
  submit = $("#submit"),
  note = $("#notice");
const token = new URLSearchParams(location.hash.slice(1)).get("invite") || "";
let challenge = false,
  busy = false,
  timer;
export async function api(action, body = {}, options = {}) {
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
if (admin) {
  $("#names").hidden = true;
  if ($("#disclosure")) $("#disclosure").hidden = true;
  fields.first.disabled = fields.last.disabled = true;
  $("#overline").textContent = "Alec Wisdom";
  $("#heading").textContent = "Admin";
  if (local) fields.email.value = "director@example.test";
  else {
    try {
      const saved = localStorage.getItem("aw_admin_email");
      if (saved) fields.email.value = saved;
    } catch {}
  }
}
const sample = $("#sample");
function demoHint() {
  if (!local) return;
  sample.hidden = false;
  sample.textContent = admin
    ? "Private test · Sample data only"
    : "Private test · Sample data only";
}
async function load() {
  const info = await api("state", { token });
  if (info.verified) {
    if (token) history.replaceState(null, "", base);
    $("#entry").hidden = true;
    if (admin) {
      const { dashboard } = await import("./dashboard.js?v=47");
      await dashboard(api, logout, local, view || "activity", base);
    } else room(info);
    return;
  }
  if (info.prefill)
    for (const [k, v] of Object.entries(info.prefill)) fields[k].value = v;
  demoHint();
  submit.disabled = false;
}
function setSubmitLabel(text) {
  const span = submit.querySelector("span");
  if (span) span.textContent = text;
  else submit.textContent = text;
}
function stage(next) {
  challenge = next;
  $("#identity").hidden = next;
  $("#challenge").hidden = $("#again").hidden = !next;
  fields.code.disabled = !next;
  fields.code.value = "";
  $("#heading").textContent = next
    ? "Enter your verification code"
    : admin
      ? "Admin"
      : "Private screening";
  setSubmitLabel(
    next
      ? admin
        ? "Open dashboard"
        : "Enter screening"
      : "Send code",
  );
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
  if (admin && !local && data.email) {
    try {
      localStorage.setItem("aw_admin_email", data.email.trim());
    } catch {}
  }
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
  if (local && location.protocol === "https:") {
    sample.textContent = previewCode
      ? "Test inbox · " + previewCode
      : "Use your previous code or wait to resend.";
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
      await new Promise((resolve) => setTimeout(resolve, 100));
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
    if (challenge) {
      fields.code.select();
    }
  } finally {
    busy = submit.disabled = $("#change").disabled = false;
  }
}
form.onsubmit = (e) => {
  e.preventDefault();
  task(async () => {
    if (!challenge) return send();
    await api("verify", { ...Object.fromEntries(new FormData(form)), token });
    clearInterval(timer);
    await load();
  });
};
$("#resend").onclick = () => task(send);
$("#change").onclick = () => stage(false);
fields.code.oninput = () => {
  if (/^\d{6}$/.test(fields.code.value)) form.requestSubmit();
};
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
load().catch((e) => {
  note.textContent = e.message;
});
const clock = (n) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
function room(info) {
  const v = $("video"),
    box = $("#room"),
    screen = $(".screen"),
    notice = $("#playerNotice"),
    watch = $("#watch"),
    qualityWrap = $("#qualityWrap"),
    qualityBtn = $("#qualityBtn"),
    qualityMenu = $("#qualityMenu");
  box.hidden = false;
  $("#leave").onclick = logout;
  $("#length").textContent =
    clock(info.seconds) + (local ? " · Sample reel" : "");
  const packetSection = $("#packetSection");
  if (packetSection && info.packet) {
    const pkt = info.packet;
    box.classList.add("has-packet");
    packetSection.hidden = false;
    const posterEl = $("#packetPoster");
    if (posterEl) {
      posterEl.src = pkt.poster;
      posterEl.alt = pkt.title + " poster";
    }
    $("#packetTitle").textContent = pkt.title;
    $("#packetFacts").textContent = pkt.facts;
    $("#packetNote").textContent = pkt.directorNote;
    const openDeckBtn = $("#openPacketDeck");
    const openScriptBtn = $("#openPacketScript");
    const packetNotice = $("#packetNotice");
    if (openScriptBtn && pkt.scriptPages) {
      const sp = openScriptBtn.querySelector("span");
      if (sp) sp.textContent = "Read Screenplay (" + pkt.scriptPages + " pp.)";
    }
    async function launchPacket(target, btn) {
      if (btn.disabled) return;
      btn.disabled = true;
      if (packetNotice) packetNotice.textContent = "";
      try {
        const res = await api("packet-open", { target });
        location.assign(res.url);
      } catch (e) {
        if (packetNotice) packetNotice.textContent = e.message || "Unable to open material.";
        btn.disabled = false;
      }
    }
    if (openDeckBtn) {
      openDeckBtn.onclick = () => launchPacket("deck", openDeckBtn);
    }
    if (openScriptBtn) {
      openScriptBtn.onclick = () => launchPacket("script", openScriptBtn);
    }
  }
  const qualities =
    Array.isArray(info.qualities) && info.qualities.length
      ? info.qualities
      : ["1080p"];
  let quality = qualities[0];
  try {
    const savedQ = localStorage.getItem("aw_screener_quality");
    if (savedQ && qualities.includes(savedQ)) quality = savedQ;
  } catch {}
  let position =
    info.position > 1 && info.position < info.seconds - 1 ? info.position : 0;
  let play = null,
    currentUrl = "",
    seq = 0,
    last = 0,
    active = false,
    queue = Promise.resolve(),
    born = 0,
    refreshing = false,
    ended = false,
    renewing = false,
    awakeTimer = 0;
  const cover = $("#cover");
  function syncQualityMenu() {
    if (!qualityMenu) return;
    qualityMenu.querySelectorAll("button[data-quality]").forEach((btn) => {
      const q = btn.dataset.quality;
      btn.hidden = !qualities.includes(q);
      btn.setAttribute("aria-checked", q === quality ? "true" : "false");
    });
  }
  function setQualityMenuOpen(open) {
    if (!qualityWrap || !qualityBtn || !qualityMenu) return;
    qualityWrap.classList.toggle("open", open);
    qualityBtn.setAttribute("aria-expanded", open ? "true" : "false");
    qualityMenu.hidden = !open;
  }
  function wakeUi() {
    if (!screen) return;
    screen.classList.add("ui-awake");
    clearTimeout(awakeTimer);
    awakeTimer = setTimeout(() => screen.classList.remove("ui-awake"), 2200);
  }
  syncQualityMenu();
  if (qualityWrap) qualityWrap.hidden = qualities.length < 2;
  if (screen) {
    screen.addEventListener("mousemove", wakeUi, { passive: true });
    screen.addEventListener("touchstart", wakeUi, { passive: true });
  }
  if (qualityBtn) {
    qualityBtn.onclick = (e) => {
      e.stopPropagation();
      wakeUi();
      setQualityMenuOpen(qualityMenu.hidden);
    };
  }
  if (qualityMenu) {
    qualityMenu.onclick = async (e) => {
      const btn = e.target.closest("button[data-quality]");
      if (!btn) return;
      e.stopPropagation();
      const nextQ = btn.dataset.quality;
      setQualityMenuOpen(false);
      if (!qualities.includes(nextQ) || nextQ === quality) return;
      quality = nextQ;
      try {
        localStorage.setItem("aw_screener_quality", quality);
      } catch {}
      syncQualityMenu();
  if (qualityWrap) qualityWrap.hidden = qualities.length < 2;
      if (!play || !currentUrl) return;
      const at = v.currentTime || last || 0,
        resume = !v.paused,
        cc = v.textTracks[0]?.mode;
      refreshing = true;
      v.pause();
      attach(currentUrl, at);
      await new Promise((resolve) => {
        if (v.readyState >= 1) return resolve();
        const done = () => {
          v.removeEventListener("loadedmetadata", done);
          v.removeEventListener("error", done);
          resolve();
        };
        v.addEventListener("loadedmetadata", done, { once: true });
        v.addEventListener("error", done, { once: true });
      });
      if (at) v.currentTime = at;
      if (cc && v.textTracks[0]) v.textTracks[0].mode = cc;
      refreshing = false;
      if (resume) await v.play().catch(() => {});
    };
  }
  document.addEventListener("click", (e) => {
    if (qualityWrap && !qualityWrap.contains(e.target))
      setQualityMenuOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && qualityWrap?.classList.contains("open")) {
      setQualityMenuOpen(false);
      qualityBtn?.focus();
    }
  });
  function label() {
    $("#action").textContent = position
      ? "Resume at " + clock(position)
      : "Play film";
    $("#restart").hidden = !position;
  }
  label();
  function reset(message) {
    play = null;
    currentUrl = "";
    active = false;
    ended = true;
    v.pause();
    v.removeAttribute("src");
    v.replaceChildren();
    v.load();
    box.classList.remove("playing");
    cover.hidden = false;
    if (qualityWrap) {
      setQualityMenuOpen(false);
      qualityWrap.hidden = qualities.length < 2;
    }
    v.controls = false;
    notice.textContent = message;
    watch.disabled = false;
    label();
  }
  function fail(e) {
    if (e.status === 401) {
      location.replace(base);
      return;
    }
    reset(e.status === 403 ? e.message : "Playback interrupted. Please retry.");
  }
  function push(kind, pos = v.currentTime, extra = {}) {
    if (!play || refreshing) return;
    const data = { play, kind, seq: ++seq, position: pos, ...extra };
    queue = queue
      .then(async () => {
        if (
          data.play !== play &&
          kind !== "close" &&
          kind !== "ended" &&
          kind !== "error"
        )
          return;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            return await api("event", data, { keepalive: true });
          } catch (e) {
            if (e.status || attempt) throw e;
          }
        }
      })
      .catch((e) => {
        if (play === data.play) fail(e);
      });
    return queue;
  }
  function attach(url, at) {
    born = Date.now();
    currentUrl = url;
    v.replaceChildren();
    if (info.captioned) {
      const track = document.createElement("track");
      Object.assign(track, {
        kind: "captions",
        label: "English",
        srclang: "en",
        src: url + "/captions.vtt",
      });
      v.append(track);
    }
    v.src = url + (quality === "720p" ? "/film-720p.mp4" : "/film.mp4");
    if (at) v.currentTime = at;
    last = at;
  }
  async function start() {
    if (watch.disabled || play) return;
    watch.disabled = true;
    notice.textContent = "";
    try {
      const res = await api("begin");
      play = res.play;
      seq = 0;
      ended = false;
      attach(res.url, position);
      cover.hidden = true;
      if (qualityWrap) qualityWrap.hidden = qualities.length < 2;
      v.controls = true;
      await v.play().catch((e) => {
        if (e.name === "NotAllowedError")
          notice.textContent = "Press play to begin.";
      });
    } catch (e) {
      fail(e);
    } finally {
      watch.disabled = false;
    }
  }
  watch.onclick = start;
  $("#restart").onclick = () => {
    position = 0;
    start();
  };
  v.onplaying = () => {
    if (!play || refreshing || active) return;
    active = true;
    last = v.currentTime;
    box.classList.add("playing");
    notice.textContent = "";
    push("playing");
  };
  v.ontimeupdate = () => {
    if (!v.seeking && !refreshing) last = v.currentTime;
  };
  v.onwaiting = () => {
    if (active && !v.seeking) {
      active = false;
      push("stall");
    }
  };
  v.onseeking = () => {
    if (!play || refreshing) return;
    active = false;
    push("seek", v.currentTime, { from: last });
  };
  v.onseeked = () => {
    last = v.currentTime;
    if (!v.paused && v.readyState >= 3) v.onplaying();
  };
  v.onpause = () => {
    box.classList.remove("playing");
    if (!play || refreshing || v.ended) return;
    active = false;
    position = v.currentTime;
    push("pause", v.seeking ? last : position);
  };
  v.onended = async () => {
    if (!play || refreshing) return;
    active = false;
    position = 0;
    ended = true;
    await push("ended", Math.min(info.seconds, v.duration));
    reset("");
  };
  v.onerror = () => {
    if (!play || ended) return;
    push("error", last, { error: v.error?.code || 0 });
    position = last;
    reset("Unable to load this screening. Please try again.");
  };
  async function tick() {
    if (!play || ended || renewing) return;
    if (active && !v.paused && !v.seeking && v.readyState >= 3)
      await push("beat");
    if (!play) return;
    if (Date.now() - born < 10 * 60000 && active) return;
    renewing = true;
    try {
      const data = await api("renew", { play });
      if (!play || Date.now() - born < 10 * 60000) return;
      const at = v.currentTime,
        resume = !v.paused,
        cc = v.textTracks[0]?.mode;
      if (active) await push("pause");
      active = false;
      refreshing = true;
      v.pause();
      attach(data.url, at);
      if (cc && v.textTracks[0]) v.textTracks[0].mode = cc;
      refreshing = false;
      if (resume) await v.play().catch(() => {});
    } catch (e) {
      fail(e);
    } finally {
      renewing = false;
    }
  }
  setInterval(tick, 10000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && active && !v.seeking) push("beat");
    else if (!document.hidden) tick();
  });
  window.addEventListener("pagehide", () => {
    if (play && !ended) push("close", v.seeking ? last : v.currentTime);
  });
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("button,input") || e.metaKey || e.ctrlKey || e.altKey)
      return;
    const k = e.key.toLowerCase();
    if (k === " " || k === "k")
      !play ? start() : v.paused ? v.play() : v.pause();
    else if (!play) return;
    else if (k === "arrowleft" || k === "arrowright")
      v.currentTime = Math.max(
        0,
        Math.min(v.duration, v.currentTime + (k === "arrowright" ? 5 : -5)),
      );
    else if (k === "arrowup" || k === "arrowdown")
      v.volume = Math.min(
        1,
        Math.max(0, v.volume + (k === "arrowup" ? 0.1 : -0.1)),
      );
    else if (k === "m") v.muted = !v.muted;
    else if (k === "f")
      document.fullscreenElement
        ? document.exitFullscreen()
        : screen?.requestFullscreen
          ? screen.requestFullscreen()
          : v.requestFullscreen
            ? v.requestFullscreen()
            : v.webkitEnterFullscreen?.();
    else if (k === "c" && v.textTracks[0])
      v.textTracks[0].mode =
        v.textTracks[0].mode === "showing" ? "disabled" : "showing";
    else return;
    e.preventDefault();
  });
}
