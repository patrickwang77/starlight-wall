import { COLOR_PRESETS, EFFECT_META, RAINBOW_GRADIENT, getEffectMeta } from "./constants.js";
import { initAriaValidation } from "./ui.js";

const form = document.getElementById("message-form");
const formSection = document.getElementById("form-section");
const successSection = document.getElementById("success-section");
const submitAlert = document.getElementById("submit-alert");
const submitBtn = document.getElementById("submit-btn");
const btnSendAnother = document.getElementById("btn-send-another");

const textInput = document.getElementById("msg-text");
const authorInput = document.getElementById("msg-author");
const textCounter = document.getElementById("text-counter");
const authorCounter = document.getElementById("author-counter");

const colorGrid = document.getElementById("color-grid");
const customColorInput = document.getElementById("custom-color");
const customColorHex = document.getElementById("custom-color-hex");
const effectGrid = document.getElementById("effect-grid");

const previewCard = document.getElementById("preview-card");
const previewBadge = document.getElementById("preview-badge");
const previewText = document.getElementById("preview-text");
const previewAuthor = document.getElementById("preview-author");

let selectedColor = "#ffd166";
let selectedEffect = "random";

// Render color chips
for (const preset of COLOR_PRESETS) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "color-chip";
  btn.dataset.color = preset.value;

  const dot = document.createElement("span");
  dot.className = "color-dot";
  dot.style.background = preset.value === "rainbow" ? RAINBOW_GRADIENT : preset.value;

  const label = document.createElement("span");
  label.textContent = preset.label;

  btn.append(dot, label);
  btn.addEventListener("click", () => {
    selectedColor = preset.value;
    if (preset.value !== "rainbow") {
      customColorInput.value = preset.value;
      customColorHex.textContent = preset.value.toUpperCase();
    } else {
      customColorHex.textContent = "幻彩漸層";
    }
    syncColorSelection();
    updatePreview();
  });
  colorGrid.append(btn);
}

function syncColorSelection() {
  for (const chip of colorGrid.querySelectorAll(".color-chip")) {
    const active = chip.dataset.color === selectedColor;
    chip.classList.toggle("is-selected", active);
    chip.setAttribute("aria-pressed", String(active));
  }
}

customColorInput.addEventListener("input", () => {
  selectedColor = customColorInput.value.toLowerCase();
  customColorHex.textContent = selectedColor.toUpperCase();
  syncColorSelection();
  updatePreview();
});

// Render effect radio cards
const effectOrder = ["random", "firework", "particle", "lantern", "drone", "neon", "meteor"];
for (const key of effectOrder) {
  const meta = EFFECT_META[key];
  const label = document.createElement("label");
  label.className = key === "random" ? "effect-option effect-option-random" : "effect-option";

  const radio = document.createElement("input");
  radio.type = "radio";
  radio.name = "effect";
  radio.value = key;
  if (key === "random") radio.checked = true;

  const head = document.createElement("span");
  head.className = "effect-option-head";
  head.textContent = `${meta.icon} ${meta.label}`;

  const desc = document.createElement("span");
  desc.className = "effect-option-desc";
  desc.textContent = meta.desc;

  radio.addEventListener("change", () => {
    if (radio.checked) {
      selectedEffect = key;
      updatePreview();
    }
  });

  label.append(radio, head, desc);
  effectGrid.append(label);
}

function updatePreview() {
  const rawText = textInput.value.trim();
  const rawAuthor = authorInput.value.trim();
  const meta = getEffectMeta(selectedEffect);

  previewBadge.textContent = `${meta.icon} ${meta.label}`;
  previewText.textContent = rawText || "願此刻光芒萬丈";
  previewAuthor.textContent = rawAuthor ? `— ${rawAuthor}` : "";

  previewCard.classList.toggle("effect-lantern", selectedEffect === "lantern");

  if (selectedColor === "rainbow") {
    previewText.classList.add("is-rainbow");
    previewText.style.color = "";
    previewText.style.textShadow = "";
  } else {
    previewText.classList.remove("is-rainbow");
    previewText.style.color = selectedEffect === "lantern" ? "#fff6dc" : selectedColor;
    previewText.style.textShadow =
      selectedEffect === "lantern"
        ? "0 0 14px rgba(255, 196, 107, 0.9)"
        : `0 0 18px ${selectedColor}aa`;
  }

  const textLen = textInput.value.length;
  textCounter.textContent = `${textLen} / 32`;
  textCounter.classList.toggle("is-near-limit", textLen >= 28);

  const authorLen = authorInput.value.length;
  authorCounter.textContent = `${authorLen} / 16`;
  authorCounter.classList.toggle("is-near-limit", authorLen >= 14);
}

textInput.addEventListener("input", updatePreview);
authorInput.addEventListener("input", updatePreview);

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  submitAlert.hidden = true;

  const trimmedText = textInput.value.trim();
  if (!trimmedText) {
    textInput.setCustomValidity("請輸入留言內容");
    textInput.reportValidity();
    textInput.setCustomValidity("");
    return;
  }

  submitBtn.disabled = true;
  const originalLabel = submitBtn.textContent;
  submitBtn.textContent = "發射中… ✨";

  try {
    const res = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: trimmedText,
        author: authorInput.value.trim(),
        color: selectedColor,
        effect: selectedEffect,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "送出失敗，請稍後再試");
    }

    formSection.hidden = true;
    successSection.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    submitAlert.textContent = err instanceof Error ? err.message : "送出失敗，請稍後再試";
    submitAlert.hidden = false;
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = originalLabel;
  }
});

btnSendAnother.addEventListener("click", () => {
  form.reset();
  textInput.value = "";
  authorInput.value = "";
  selectedEffect = "random";
  selectedColor = "#ffd166";
  customColorInput.value = "#ffd166";
  customColorHex.textContent = "#FFD166";
  const randomRadio = effectGrid.querySelector('input[value="random"]');
  if (randomRadio) randomRadio.checked = true;
  syncColorSelection();
  updatePreview();
  submitAlert.hidden = true;
  successSection.hidden = true;
  formSection.hidden = false;
  textInput.focus();
});

initAriaValidation(form);
syncColorSelection();
updatePreview();
