export const EFFECT_META = {
  random: {
    id: "random",
    label: "隨機造型",
    short: "隨機",
    icon: "🎲",
    desc: "由系統隨機挑選一場驚喜動畫",
  },
  firework: {
    id: "firework",
    label: "煙火綻放",
    short: "煙火",
    icon: "🎆",
    desc: "升空引爆後，化作璀璨煙火字樣",
  },
  particle: {
    id: "particle",
    label: "星塵粒子",
    short: "粒子",
    icon: "✨",
    desc: "雙旋銀河星塵旋轉凝聚成發光文字",
  },
  lantern: {
    id: "lantern",
    label: "祈福天燈",
    short: "天燈",
    icon: "🏮",
    desc: "溫暖紙燈籠載著文字緩緩升向夜空",
  },
  drone: {
    id: "drone",
    label: "無人機編隊",
    short: "無人機",
    icon: "🛸",
    desc: "空中光點陣列整齊編隊並掃描變色",
  },
  neon: {
    id: "neon",
    label: "霓虹雷射",
    short: "霓虹",
    icon: "⚡",
    desc: "雷射光束匯聚點亮酷炫霓虹文字",
  },
  meteor: {
    id: "meteor",
    label: "流星許願",
    short: "流星",
    icon: "🌠",
    desc: "劃破天際的彗星尾跡映出祝福文字",
  },
};

export const PLAYABLE_EFFECTS = [
  "firework",
  "particle",
  "lantern",
  "drone",
  "neon",
  "meteor",
];

export const COLOR_PRESETS = [
  { value: "#ffd166", label: "璀璨金" },
  { value: "#ff5d8f", label: "煙火紅" },
  { value: "#4cc9f0", label: "極光青" },
  { value: "#c77dff", label: "紫羅蘭" },
  { value: "#52e5a5", label: "翡翠綠" },
  { value: "#ff9f43", label: "珊瑚橘" },
  { value: "#f8fafc", label: "星光白" },
  { value: "rainbow", label: "幻彩漸層" },
];

export const RAINBOW_GRADIENT =
  "linear-gradient(90deg, #ff6b9d 0%, #ffd166 25%, #52e5a5 50%, #4cc9f0 75%, #c77dff 100%)";

export function getEffectMeta(effect) {
  return EFFECT_META[effect] || EFFECT_META.random;
}

export function getColorLabel(color) {
  const match = COLOR_PRESETS.find((c) => c.value.toLowerCase() === String(color || "").toLowerCase());
  return match ? match.label : String(color || "").toUpperCase();
}

export function colorToCss(color) {
  if (color === "rainbow") return RAINBOW_GRADIENT;
  return color || "#ffd166";
}

export function formatTime(ms) {
  if (!ms) return "—";
  try {
    return new Intl.DateTimeFormat("zh-TW", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}
