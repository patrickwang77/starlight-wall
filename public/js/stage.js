import { PLAYABLE_EFFECTS, getEffectMeta } from "./constants.js";
import { StageEngine } from "./effects.js";
import { renderQrToSvg } from "./qr.js";
import { SoundEngine } from "./sound.js";
import { createToastManager, initDialogLightDismiss } from "./ui.js";

const DEFAULT_MESSAGES = [
  { id: 0, text: "歡迎來到星語留言牆", author: "掃描右下角 QR Code", color: "#ffd166", effect: "firework" },
  { id: 0, text: "寫下祝福，讓文字在夜空綻放", author: "Starlight Wall", color: "#4cc9f0", effect: "particle" },
  { id: 0, text: "每一道光，都有一個故事", author: "星光舞台", color: "#ff9f43", effect: "lantern" },
  { id: 0, text: "一起點亮這片專屬星空", author: "Shine Together", color: "rainbow", effect: "drone" },
];

initDialogLightDismiss();
const toast = createToastManager();
const sound = new SoundEngine();

const canvas = document.getElementById("stage-canvas");
const nowPlayingPill = document.getElementById("now-playing-pill");
const priorityBanner = document.getElementById("priority-banner");
const qrWidget = document.getElementById("qr-widget");
const qrMiniFrame = document.getElementById("qr-mini-frame");
const qrLargeFrame = document.getElementById("qr-large-frame");
const qrDialog = document.getElementById("qr-dialog");
const qrDialogUrl = document.getElementById("qr-dialog-url");

const btnPause = document.getElementById("btn-pause");
const btnNext = document.getElementById("btn-next");
const btnMode = document.getElementById("btn-mode");
const effectOverrideSelect = document.getElementById("effect-override");
const btnSound = document.getElementById("btn-sound");
const btnQrToggle = document.getElementById("btn-qr-toggle");
const btnFullscreen = document.getElementById("btn-fullscreen");
const btnCopySubmitUrl = document.getElementById("btn-copy-submit-url");

const submitUrl = `${window.location.origin}/submit`;
qrMiniFrame.innerHTML = renderQrToSvg(submitUrl, { size: 108, fg: "#0b1224", bg: "#ffffff", margin: 2 });
qrLargeFrame.innerHTML = renderQrToSvg(submitUrl, { size: 260, fg: "#0b1224", bg: "#ffffff", margin: 2 });
qrDialogUrl.textContent = submitUrl;

let dbMessages = [];
let knownIds = new Set();
let hasLoadedOnce = false;
let lastSpotlightTs = 0;
let deck = [];
let priorityQueue = [];
let playMode = "assigned"; // "assigned" | "all-random"
let paused = false;
let lastEffect = "";
let bannerTimer;
let hudIdleTimer;

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickEffect(message) {
  const forced = effectOverrideSelect.value;
  if (forced && PLAYABLE_EFFECTS.includes(forced)) {
    return forced;
  }

  const wantsRandom = playMode === "all-random" || !message.effect || message.effect === "random";
  if (!wantsRandom && PLAYABLE_EFFECTS.includes(message.effect)) {
    return message.effect;
  }

  const candidates = PLAYABLE_EFFECTS.filter((ef) => ef !== lastEffect);
  const pool = candidates.length > 0 ? candidates : PLAYABLE_EFFECTS;
  return pool[Math.floor(Math.random() * pool.length)];
}

function showPriorityBanner(text) {
  clearTimeout(bannerTimer);
  priorityBanner.textContent = text;
  priorityBanner.classList.add("is-visible");
  bannerTimer = setTimeout(() => {
    priorityBanner.classList.remove("is-visible");
  }, 3800);
}

function getNextEntry() {
  if (priorityQueue.length > 0) {
    return priorityQueue.shift();
  }
  const source = dbMessages.length > 0 ? dbMessages : DEFAULT_MESSAGES;
  if (deck.length === 0) {
    deck = shuffle(source);
  }
  // Remove deleted messages if any
  while (deck.length > 0) {
    const candidate = deck.shift();
    if (candidate.id === 0 || dbMessages.some((m) => m.id === candidate.id)) {
      return { message: candidate, label: null };
    }
  }
  return { message: source[0], label: null };
}

function markPlayed(id) {
  if (!id || id <= 0) return;
  fetch(`/api/messages/${id}/played`, { method: "POST" }).catch(() => {});
}

const engine = new StageEngine(canvas, {
  onComplete: () => {
    playNext();
  },
});

function playNext(explicitEffect) {
  const entry = getNextEntry();
  const message = entry.message;
  const resolvedEffect =
    explicitEffect && PLAYABLE_EFFECTS.includes(explicitEffect) ? explicitEffect : pickEffect(message);
  lastEffect = resolvedEffect;

  const meta = getEffectMeta(resolvedEffect);
  const totalLabel = dbMessages.length > 0 ? ` · 共 ${dbMessages.length} 則` : " · 示範模式";
  nowPlayingPill.textContent = `${meta.icon} ${meta.label}${totalLabel}`;

  if (entry.label) {
    showPriorityBanner(entry.label);
  }

  engine.playMessage(message, resolvedEffect);
  sound.playEffect(resolvedEffect);

  if (message.id > 0) {
    markPlayed(message.id);
  }
}

async function pollMessages() {
  try {
    const res = await fetch("/api/messages?limit=200", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const list = Array.isArray(data.messages) ? data.messages : [];

    if (!hasLoadedOnce) {
      hasLoadedOnce = true;
      dbMessages = list;
      knownIds = new Set(list.map((m) => m.id));
      if (data.latestSpotlight?.spotlight_at) {
        lastSpotlightTs = data.latestSpotlight.spotlight_at;
      }
      if (list.length > 0) {
        deck = shuffle(list);
      }
      return;
    }

    const newOnes = list.filter((m) => !knownIds.has(m.id));
    dbMessages = list;
    knownIds = new Set(list.map((m) => m.id));

    if (newOnes.length > 0) {
      // Queue newest additions chronologically so none are skipped
      for (const msg of [...newOnes].reverse()) {
        priorityQueue.push({ message: msg, label: `✨ 新星語登場${msg.author ? ` · ${msg.author}` : ""}` });
      }
      // Also reset deck if DB was previously empty
      if (deck.length === 0 || deck.every((d) => d.id === 0)) {
        deck = shuffle(list);
      }
    }

    const spot = data.latestSpotlight;
    if (spot && spot.spotlight_at > lastSpotlightTs) {
      lastSpotlightTs = spot.spotlight_at;
      const target = list.find((m) => m.id === spot.id);
      if (target) {
        priorityQueue.unshift({ message: target, label: `⭐ 精選插播${target.author ? ` · ${target.author}` : ""}` });
      }
    }
  } catch {
    // Silent retry next interval
  }
}

// HUD auto-hide after inactivity
function wakeHud() {
  document.body.classList.remove("hud-idle");
  clearTimeout(hudIdleTimer);
  if (!qrDialog.open) {
    hudIdleTimer = setTimeout(() => {
      document.body.classList.add("hud-idle");
    }, 3600);
  }
}

["pointermove", "pointerdown", "keydown", "touchstart"].forEach((ev) => {
  window.addEventListener(ev, wakeHud, { passive: true });
});

function togglePause() {
  paused = !paused;
  engine.setPaused(paused);
  btnPause.textContent = paused ? "▶ 繼續" : "⏸ 暫停";
  btnPause.setAttribute("aria-pressed", String(paused));
  btnPause.classList.toggle("is-active", paused);
}

function toggleMode() {
  playMode = playMode === "assigned" ? "all-random" : "assigned";
  const isRandomAll = playMode === "all-random";
  btnMode.textContent = isRandomAll ? "🎲 全部隨機" : "🎨 依留言造型";
  btnMode.classList.toggle("is-active", isRandomAll);
  toast.show(isRandomAll ? "已切換為：全部隨機造型輪播" : "已切換為：依留言指定造型播放");
}

function toggleSound() {
  const on = sound.toggle();
  btnSound.textContent = on ? "🔊 音效" : "🔇 音效";
  btnSound.setAttribute("aria-pressed", String(on));
  btnSound.classList.toggle("is-active", on);
}

function toggleQr() {
  const hidden = qrWidget.classList.toggle("is-hidden");
  btnQrToggle.classList.toggle("is-active", !hidden);
  btnQrToggle.setAttribute("aria-pressed", String(!hidden));
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      btnFullscreen.textContent = "⛶ 離開全螢幕";
    } else {
      await document.exitFullscreen();
      btnFullscreen.textContent = "⛶ 全螢幕";
    }
  } catch {
    toast.show("此瀏覽器不支援全螢幕切換", { variant: "error" });
  }
}

btnPause.addEventListener("click", togglePause);
btnNext.addEventListener("click", () => {
  if (paused) togglePause();
  playNext();
});
btnMode.addEventListener("click", toggleMode);
effectOverrideSelect.addEventListener("change", () => {
  if (effectOverrideSelect.value) {
    if (paused) togglePause();
    playNext(effectOverrideSelect.value);
  }
});
btnSound.addEventListener("click", toggleSound);
btnQrToggle.addEventListener("click", toggleQr);
btnFullscreen.addEventListener("click", toggleFullscreen);

qrWidget.addEventListener("click", () => {
  clearTimeout(hudIdleTimer);
  document.body.classList.remove("hud-idle");
  qrDialog.showModal();
});

qrDialog.addEventListener("close", () => {
  qrDialog.returnValue = "";
  wakeHud();
});

btnCopySubmitUrl.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(submitUrl);
    btnCopySubmitUrl.textContent = "已複製 ✓";
    setTimeout(() => {
      btnCopySubmitUrl.textContent = "複製連結";
    }, 1800);
  } catch {
    btnCopySubmitUrl.textContent = "請手動複製";
  }
});

document.addEventListener("fullscreenchange", () => {
  btnFullscreen.textContent = document.fullscreenElement ? "⛶ 離開全螢幕" : "⛶ 全螢幕";
});

window.addEventListener("keydown", (e) => {
  if (qrDialog.open || e.target.matches("input, select, textarea")) return;
  if (e.code === "Space") {
    e.preventDefault();
    togglePause();
  } else if (e.key === "ArrowRight") {
    if (paused) togglePause();
    playNext();
  } else if (e.key.toLowerCase() === "f") {
    toggleFullscreen();
  } else if (e.key.toLowerCase() === "q") {
    toggleQr();
  } else if (e.key.toLowerCase() === "m") {
    toggleSound();
  }
});

// Boot sequence
(async () => {
  await pollMessages();
  engine.start();
  playNext();
  wakeHud();
  setInterval(pollMessages, 3000);
})();
