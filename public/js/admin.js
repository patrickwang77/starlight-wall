import { colorToCss, formatTime, getColorLabel, getEffectMeta } from "./constants.js";
import { downloadQrPng, renderQrToSvg } from "./qr.js";
import { createToastManager, initDialogLightDismiss } from "./ui.js";

initDialogLightDismiss();
const toast = createToastManager();

const loadingView = document.getElementById("loading-view");
const loginView = document.getElementById("login-view");
const dashboardView = document.getElementById("dashboard-view");

const loginForm = document.getElementById("login-form");
const passwordInput = document.getElementById("admin-password");
const btnLogin = document.getElementById("btn-login");
const loginError = document.getElementById("login-error");

const lastUpdated = document.getElementById("last-updated");
const btnRefresh = document.getElementById("btn-refresh");
const btnLogout = document.getElementById("btn-logout");

const kpiTotal = document.getElementById("kpi-total");
const kpiToday = document.getElementById("kpi-today");
const kpiPlays = document.getElementById("kpi-plays");
const kpiAuthors = document.getElementById("kpi-authors");
const effectStats = document.getElementById("effect-stats");
const colorStats = document.getElementById("color-stats");

const qrAdminFrame = document.getElementById("qr-admin-frame");
const qrAdminUrl = document.getElementById("qr-admin-url");
const btnCopyQrUrl = document.getElementById("btn-copy-qr-url");
const btnDownloadQr = document.getElementById("btn-download-qr");

const filterQ = document.getElementById("filter-q");
const filterEffect = document.getElementById("filter-effect");
const filterSort = document.getElementById("filter-sort");
const btnSeed = document.getElementById("btn-seed");
const btnReset = document.getElementById("btn-reset");

const tbody = document.getElementById("messages-tbody");
const tableEmpty = document.getElementById("table-empty");

const deleteDialog = document.getElementById("delete-dialog");
const deleteDialogQuote = document.getElementById("delete-dialog-quote");
const resetDialog = document.getElementById("reset-dialog");
const resetDialogDesc = document.getElementById("reset-dialog-desc");

const submitUrl = `${window.location.origin}/submit`;
qrAdminFrame.innerHTML = renderQrToSvg(submitUrl, { size: 100, fg: "#0b1224", bg: "#ffffff", margin: 2 });
qrAdminUrl.textContent = submitUrl;

let pendingDeleteId = null;
let currentTotal = 0;
let searchDebounce;

function showView(name) {
  loadingView.hidden = name !== "loading";
  loginView.hidden = name !== "login";
  dashboardView.hidden = name !== "dashboard";
}

async function apiFetch(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "/api/admin/login") {
    showView("login");
    throw new Error(data.error || "請重新登入");
  }
  if (!res.ok) {
    throw new Error(data.error || "操作失敗，請稍後再試");
  }
  return data;
}

function renderStats(stats) {
  currentTotal = stats.total ?? 0;
  kpiTotal.textContent = String(currentTotal);
  kpiToday.textContent = String(stats.today ?? 0);
  kpiPlays.textContent = String(stats.totalPlays ?? 0);
  kpiAuthors.textContent = String(stats.uniqueAuthors ?? 0);

  // Effect bars
  effectStats.textContent = "";
  const allEffects = ["random", "firework", "particle", "lantern", "drone", "neon", "meteor"];
  const countMap = new Map((stats.byEffect || []).map((item) => [item.effect, item.count]));
  const maxVal = Math.max(1, ...allEffects.map((e) => countMap.get(e) || 0));

  for (const key of allEffects) {
    const meta = getEffectMeta(key);
    const count = countMap.get(key) || 0;
    const pct = currentTotal > 0 ? Math.round((count / currentTotal) * 100) : 0;

    const row = document.createElement("div");
    row.className = "bar-row";

    const label = document.createElement("span");
    label.textContent = `${meta.icon} ${meta.short}`;

    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.width = `${Math.round((count / maxVal) * 100)}%`;
    track.append(fill);

    const num = document.createElement("span");
    num.className = "bar-count";
    num.textContent = `${count} (${pct}%)`;

    row.append(label, track, num);
    effectStats.append(row);
  }

  // Color pills
  colorStats.textContent = "";
  const colors = stats.byColor || [];
  if (colors.length === 0) {
    const empty = document.createElement("span");
    empty.style.color = "var(--text-muted)";
    empty.style.fontSize = "0.88rem";
    empty.textContent = "尚無留言色彩紀錄";
    colorStats.append(empty);
  } else {
    for (const item of colors) {
      const pill = document.createElement("span");
      pill.className = "color-stat-pill";

      const swatch = document.createElement("span");
      swatch.className = "color-stat-swatch";
      swatch.style.background = colorToCss(item.color);

      const text = document.createElement("span");
      text.textContent = `${getColorLabel(item.color)} · ${item.count}`;

      pill.append(swatch, text);
      colorStats.append(pill);
    }
  }
}

function renderMessages(messages) {
  tbody.textContent = "";
  tableEmpty.hidden = messages.length > 0;

  for (const msg of messages) {
    const tr = document.createElement("tr");

    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = msg.text;

    const tdAuthor = document.createElement("td");
    tdAuthor.textContent = msg.author || "—";

    const meta = getEffectMeta(msg.effect);
    const tdEffect = document.createElement("td");
    tdEffect.textContent = `${meta.icon} ${meta.short}`;

    const tdColor = document.createElement("td");
    const colorWrap = document.createElement("span");
    colorWrap.className = "color-cell";
    const swatch = document.createElement("span");
    swatch.className = "color-stat-swatch";
    swatch.style.background = colorToCss(msg.color);
    const colorName = document.createElement("span");
    colorName.textContent = getColorLabel(msg.color);
    colorWrap.append(swatch, colorName);
    tdColor.append(colorWrap);

    const tdPlays = document.createElement("td");
    tdPlays.textContent = String(msg.play_count ?? 0);

    const tdTime = document.createElement("td");
    tdTime.textContent = formatTime(msg.created_at);

    const tdActions = document.createElement("td");
    const actions = document.createElement("div");
    actions.className = "row-actions";

    const spotBtn = document.createElement("button");
    spotBtn.type = "button";
    spotBtn.className = "btn btn-sm";
    spotBtn.textContent = "⭐ 插播";
    spotBtn.addEventListener("click", () => spotlightMessage(msg.id));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-danger btn-sm";
    delBtn.textContent = "刪除";
    delBtn.addEventListener("click", () => openDeleteDialog(msg));

    actions.append(spotBtn, delBtn);
    tdActions.append(actions);

    tr.append(th, tdAuthor, tdEffect, tdColor, tdPlays, tdTime, tdActions);
    tbody.append(tr);
  }
}

async function refreshDashboard() {
  const params = new URLSearchParams();
  if (filterQ.value.trim()) params.set("q", filterQ.value.trim());
  if (filterEffect.value) params.set("effect", filterEffect.value);
  if (filterSort.value) params.set("sort", filterSort.value);

  try {
    const [stats, list] = await Promise.all([
      apiFetch("/api/admin/stats"),
      apiFetch(`/api/admin/messages?${params.toString()}`),
    ]);
    renderStats(stats);
    renderMessages(list.messages || []);
    lastUpdated.textContent = `上次更新：${formatTime(Date.now())}`;
  } catch (err) {
    toast.show(err instanceof Error ? err.message : "讀取失敗", { variant: "error" });
  }
}

async function spotlightMessage(id) {
  try {
    await apiFetch(`/api/admin/messages/${id}/spotlight`, { method: "POST" });
    toast.show("已送出插播指令，大螢幕將於幾秒內播放！", { variant: "success" });
    await refreshDashboard();
  } catch (err) {
    toast.show(err instanceof Error ? err.message : "插播失敗", { variant: "error" });
  }
}

function openDeleteDialog(msg) {
  pendingDeleteId = msg.id;
  deleteDialogQuote.textContent = msg.author ? `「${msg.text}」— ${msg.author}` : `「${msg.text}」`;
  deleteDialog.showModal();
}

deleteDialog.addEventListener("close", async () => {
  const choice = deleteDialog.returnValue;
  deleteDialog.returnValue = "";
  const id = pendingDeleteId;
  pendingDeleteId = null;
  if (choice !== "confirm" || !id) return;

  try {
    await apiFetch(`/api/admin/messages/${id}`, { method: "DELETE" });
    toast.show("已刪除該條留言", { variant: "success" });
    await refreshDashboard();
  } catch (err) {
    toast.show(err instanceof Error ? err.message : "刪除失敗", { variant: "error" });
  }
});

btnReset.addEventListener("click", () => {
  resetDialogDesc.textContent = `目前共有 ${currentTotal} 條留言，重置後將永久清空且無法復原。`;
  resetDialog.showModal();
});

resetDialog.addEventListener("close", async () => {
  const choice = resetDialog.returnValue;
  resetDialog.returnValue = "";
  if (choice !== "confirm") return;

  try {
    const res = await apiFetch("/api/admin/reset", { method: "POST" });
    toast.show(`已清空 ${res.deletedCount ?? 0} 條留言`, { variant: "success" });
    await refreshDashboard();
  } catch (err) {
    toast.show(err instanceof Error ? err.message : "重置失敗", { variant: "error" });
  }
});

btnSeed.addEventListener("click", async () => {
  btnSeed.disabled = true;
  try {
    const res = await apiFetch("/api/admin/seed", { method: "POST" });
    toast.show(`已補入 ${res.insertedCount ?? 6} 條示範留言`, { variant: "success" });
    await refreshDashboard();
  } catch (err) {
    toast.show(err instanceof Error ? err.message : "補入失敗", { variant: "error" });
  } finally {
    btnSeed.disabled = false;
  }
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.hidden = true;
  btnLogin.disabled = true;

  try {
    await apiFetch("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ password: passwordInput.value }),
    });
    passwordInput.value = "";
    showView("dashboard");
    await refreshDashboard();
  } catch (err) {
    loginError.textContent = err instanceof Error ? err.message : "登入失敗";
    loginError.hidden = false;
  } finally {
    btnLogin.disabled = false;
  }
});

btnLogout.addEventListener("click", async () => {
  try {
    await apiFetch("/api/admin/logout", { method: "POST" });
  } catch {
    // ignore
  }
  showView("login");
});

btnRefresh.addEventListener("click", refreshDashboard);
filterEffect.addEventListener("change", refreshDashboard);
filterSort.addEventListener("change", refreshDashboard);
filterQ.addEventListener("input", () => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(refreshDashboard, 260);
});

btnCopyQrUrl.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(submitUrl);
    toast.show("已複製留言頁網址", { variant: "success" });
  } catch {
    toast.show("複製失敗，請手動選取網址", { variant: "error" });
  }
});

btnDownloadQr.addEventListener("click", () => {
  downloadQrPng(submitUrl, "starlight-wall-qr.png");
  toast.show("已下載 QR Code PNG", { variant: "success" });
});

// Boot
(async () => {
  try {
    const res = await fetch("/api/admin/session", { cache: "no-store" });
    const data = await res.json();
    if (data.authenticated) {
      showView("dashboard");
      await refreshDashboard();
    } else {
      showView("login");
    }
  } catch {
    showView("login");
  }
})();
