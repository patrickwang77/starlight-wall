// Starlight Wall — 60fps HTML5 Canvas Text Animation Engine
// Effects: firework, particle, lantern, drone, neon, meteor
// Enhanced Traditional Chinese clarity: medium-weight spaced sampling,
// offscreen crisp LED/spark sprites, source-over hold blending, subtle
// pixel-aligned underlay, and 2-act mid-air drone morphing for long messages.

const FONT_STACK =
  '"Noto Sans TC", "PingFang TC", "Hiragino Sans TC", "Microsoft JhengHei", system-ui, -apple-system, sans-serif';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOutCubic(t) {
  const x = 1 - clamp(t, 0, 1);
  return 1 - x * x * x;
}

function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutQuint(t) {
  const x = 1 - clamp(t, 0, 1);
  return 1 - x * x * x * x * x;
}

function hexToRgb(hex) {
  if (!hex || hex === "rainbow") return { r: 255, g: 209, b: 102 };
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return { r: 255, g: 209, b: 102 };
  return {
    r: parseInt(clean.slice(0, 2), 16) || 255,
    g: parseInt(clean.slice(2, 4), 16) || 209,
    b: parseInt(clean.slice(4, 6), 16) || 102,
  };
}

function hslToRgb(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

function getColorAt(color, u, hueShift = 0) {
  if (color === "rainbow") {
    return hslToRgb(u * 300 + 320 + hueShift, 0.92, 0.68);
  }
  return hexToRgb(color);
}

function rgbStr(c, a = 1) {
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${clamp(a, 0, 1).toFixed(3)})`;
}

function isWideText(text) {
  let units = 0;
  for (const ch of text) {
    units += /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.58;
  }
  return units;
}

function findBestSplitIndex(chars) {
  const mid = Math.floor(chars.length / 2);
  let splitIdx = mid;
  let bestScore = Infinity;

  for (let i = Math.max(2, mid - 5); i <= Math.min(chars.length - 2, mid + 5); i += 1) {
    const prev = chars[i - 1];
    const dist = Math.abs(i - mid);
    let score = dist;
    if (/[，。！？、,.\s·!?:;]/.test(prev)) {
      score -= 4.5;
    }
    if (score < bestScore) {
      bestScore = score;
      splitIdx = i;
    }
  }
  return splitIdx;
}

function wrapTextLines(text, maxLineUnits = 10) {
  const clean = String(text || "").trim();
  if (!clean) return ["星光閃耀"];
  const units = isWideText(clean);
  if (units <= maxLineUnits) return [clean];

  const chars = Array.from(clean);
  const splitIdx = findBestSplitIndex(chars);
  const line1 = chars.slice(0, splitIdx).join("").trim().replace(/[，、,]$/, "");
  const line2 = chars.slice(splitIdx).join("").trim();
  if (!line1 || !line2) return [clean];
  return [line1, line2];
}

function splitDroneActs(text) {
  const clean = String(text || "").trim();
  if (!clean) return ["星光閃耀"];
  if (isWideText(clean) <= 9.5) return [clean];

  const chars = Array.from(clean);
  const splitIdx = findBestSplitIndex(chars);
  const act1 = chars.slice(0, splitIdx).join("").trim().replace(/[，、,]$/, "");
  const act2 = chars.slice(splitIdx).join("").trim().replace(/^[，、,]/, "");
  if (!act1 || !act2) return [clean];
  return [act1, act2];
}

// Consistent cross-browser letter spacing helper (used by both sampling and underlay)
function measureTextWithTracking(ctx, text, trackingPx) {
  const chars = Array.from(text);
  if (chars.length === 0) return { chars, widths: [], totalWidth: 0 };
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) + trackingPx * Math.max(0, chars.length - 1);
  return { chars, widths, totalWidth };
}

function drawTextWithTracking(ctx, text, cx, y, trackingPx, mode = "fill") {
  const { chars, widths, totalWidth } = measureTextWithTracking(ctx, text, trackingPx);
  if (chars.length === 0) return 0;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = "left";
  let x = cx - totalWidth / 2;
  for (let i = 0; i < chars.length; i += 1) {
    if (mode === "stroke") {
      ctx.strokeText(chars[i], x, y);
    } else {
      ctx.fillText(chars[i], x, y);
    }
    x += widths[i] + trackingPx;
  }
  ctx.textAlign = prevAlign;
  return totalWidth;
}

function perimeterPoint(bounds, fraction, padX = 44, padY = 34) {
  const left = bounds.left - padX;
  const right = bounds.right + padX;
  const top = bounds.top - padY;
  const bottom = bounds.bottom + padY;
  const w = Math.max(10, right - left);
  const h = Math.max(10, bottom - top);
  const p = 2 * (w + h);
  let d = (((fraction % 1) + 1) % 1) * p;
  if (d <= w) return { x: left + d, y: top };
  d -= w;
  if (d <= h) return { x: right, y: top + d };
  d -= h;
  if (d <= w) return { x: right - d, y: bottom };
  d -= w;
  return { x: left, y: bottom - d };
}

function lerpBounds(b1, b2, t) {
  return {
    left: lerp(b1.left, b2.left, t),
    right: lerp(b1.right, b2.right, t),
    top: lerp(b1.top, b2.top, t),
    bottom: lerp(b1.bottom, b2.bottom, t),
    cx: lerp(b1.cx, b2.cx, t),
    cy: lerp(b1.cy, b2.cy, t),
    width: lerp(b1.width, b2.width, t),
    height: lerp(b1.height, b2.height, t),
  };
}

// Pre-rendered offscreen sprite cache for ultra-crisp, high-FPS LED & spark dots
class DotSpriteCache {
  constructor(maxEntries = 96) {
    this.maxEntries = maxEntries;
    this.cache = new Map();
    this.size = 32;
  }

  get(rgb, style = "drone") {
    const rq = Math.min(255, Math.round(rgb.r / 16) * 16);
    const gq = Math.min(255, Math.round(rgb.g / 16) * 16);
    const bq = Math.min(255, Math.round(rgb.b / 16) * 16);
    const key = `${style}:${rq},${gq},${bq}`;
    const existing = this.cache.get(key);
    if (existing) {
      // Refresh LRU position
      this.cache.delete(key);
      this.cache.set(key, existing);
      return existing;
    }

    const canvas = document.createElement("canvas");
    const s = this.size;
    const half = s / 2;
    canvas.width = s;
    canvas.height = s;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
      if (style === "drone") {
        // Crisp bright white center, pure saturated LED ring, tight restrained halo
        grad.addColorStop(0, "rgba(255, 255, 255, 1)");
        grad.addColorStop(0.28, "rgba(255, 255, 255, 0.96)");
        grad.addColorStop(0.46, `rgba(${rq}, ${gq}, ${bq}, 0.96)`);
        grad.addColorStop(0.68, `rgba(${rq}, ${gq}, ${bq}, 0.34)`);
        grad.addColorStop(1, `rgba(${rq}, ${gq}, ${bq}, 0)`);
      } else {
        // Spark sprite for firework / particle: bright core with clean controlled bloom
        grad.addColorStop(0, "rgba(255, 255, 255, 1)");
        grad.addColorStop(0.24, "rgba(255, 255, 255, 0.9)");
        grad.addColorStop(0.52, `rgba(${rq}, ${gq}, ${bq}, 0.88)`);
        grad.addColorStop(0.76, `rgba(${rq}, ${gq}, ${bq}, 0.28)`);
        grad.addColorStop(1, `rgba(${rq}, ${gq}, ${bq}, 0)`);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    }

    if (this.cache.size >= this.maxEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) this.cache.delete(oldestKey);
    }
    this.cache.set(key, canvas);
    return canvas;
  }
}

function sampleTextPoints(text, width, height, color, options = {}) {
  const {
    maxParticles = 2400,
    baseStep = 3,
    fontWeight = 500,
    alphaThreshold = 165,
    maxLineUnits = 8,
    trackingRatio = 0.07,
    maxWidthRatio = 0.82,
    maxHeightRatioSingle = 0.28,
    maxHeightRatioMulti = 0.38,
    stepDivisor = 210,
  } = typeof options === "number" ? { maxParticles: options } : options;

  const lines = wrapTextLines(text, maxLineUnits);
  const maxUnits = Math.max(...lines.map((l) => isWideText(l)), 4);
  const targetMaxWidth = width * maxWidthRatio;
  const targetMaxHeight = height * (lines.length === 1 ? maxHeightRatioSingle : maxHeightRatioMulti);

  let fontSize = Math.floor(
    Math.min(
      targetMaxWidth / (maxUnits * (1 + trackingRatio + 0.06)),
      targetMaxHeight / (lines.length * 1.32),
    ),
  );
  fontSize = clamp(fontSize, 36, Math.min(168, Math.floor(width * 0.16)));

  const off = document.createElement("canvas");
  const w = Math.max(320, Math.floor(width));
  const h = Math.max(240, Math.floor(height * 0.68));
  off.width = w;
  off.height = h;
  const octx = off.getContext("2d", { willReadFrequently: true });
  if (!octx) {
    return {
      points: [],
      lines,
      fontSize,
      step: baseStep,
      bounds: { left: 0, right: w, top: 0, bottom: h, cx: w / 2, cy: h / 2, width: w, height: h },
      layout: { lines, fontSize, fontWeight, lineHeight: fontSize * 1.36, startY: height * 0.44, trackingPx: 0, cx: w / 2 },
    };
  }

  let trackingPx = Math.round(fontSize * trackingRatio);
  octx.font = `${fontWeight} ${fontSize}px ${FONT_STACK}`;
  let widest = Math.max(...lines.map((l) => measureTextWithTracking(octx, l, trackingPx).totalWidth), 1);
  if (widest > targetMaxWidth) {
    fontSize = Math.max(28, Math.floor((fontSize * targetMaxWidth) / widest));
    trackingPx = Math.round(fontSize * trackingRatio);
    octx.font = `${fontWeight} ${fontSize}px ${FONT_STACK}`;
    widest = Math.max(...lines.map((l) => measureTextWithTracking(octx, l, trackingPx).totalWidth), 1);
  }

  octx.textBaseline = "middle";
  octx.fillStyle = "#ffffff";

  const lineHeight = fontSize * 1.36;
  const offStartY = h / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, idx) => {
    drawTextWithTracking(octx, line, w / 2, offStartY + idx * lineHeight, trackingPx, "fill");
  });

  const data = octx.getImageData(0, 0, w, h).data;
  let step = Math.max(baseStep, Math.round(Math.min(w, h) / stepDivisor));
  const collect = (st) => {
    const pts = [];
    for (let y = 0; y < h; y += st) {
      for (let x = 0; x < w; x += st) {
        const a = data[(y * w + x) * 4 + 3];
        if (a > alphaThreshold) {
          pts.push({ x, y });
        }
      }
    }
    return pts;
  };

  let raw = collect(step);
  while (raw.length > maxParticles && step < 10) {
    step += 1;
    raw = collect(step);
  }
  if (raw.length < 260 && step > 2) {
    const denser = collect(step - 1);
    if (denser.length <= maxParticles * 1.15) {
      step -= 1;
      raw = denser;
    }
  }

  // Shuffle so progressive reveals look organic
  for (let i = raw.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = raw[i];
    raw[i] = raw[j];
    raw[j] = tmp;
  }

  let left = w;
  let right = 0;
  let top = h;
  let bottom = 0;
  for (const p of raw) {
    if (p.x < left) left = p.x;
    if (p.x > right) right = p.x;
    if (p.y < top) top = p.y;
    if (p.y > bottom) bottom = p.y;
  }
  if (raw.length === 0) {
    left = w * 0.25;
    right = w * 0.75;
    top = h * 0.35;
    bottom = h * 0.65;
  }

  const spanX = Math.max(1, right - left);
  const centerYOffset = height * 0.44 - h / 2;

  const points = raw.map((p) => {
    const u = (p.x - left) / spanX;
    const rgb = getColorAt(color, u);
    return {
      tx: p.x,
      ty: p.y + centerYOffset,
      u,
      color: rgb,
      phase: Math.random() * Math.PI * 2,
      size: 1.5 + Math.random() * 1.4,
    };
  });

  return {
    points,
    lines,
    fontSize,
    step,
    bounds: {
      left,
      right,
      top: top + centerYOffset,
      bottom: bottom + centerYOffset,
      cx: (left + right) / 2,
      cy: (top + bottom) / 2 + centerYOffset,
      width: spanX,
      height: Math.max(1, bottom - top),
    },
    layout: {
      lines,
      fontSize,
      fontWeight,
      lineHeight,
      startY: offStartY + centerYOffset,
      trackingPx,
      cx: w / 2,
    },
  };
}

function drawFourPointStar(ctx, x, y, r, alpha, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = rgbStr(color, alpha);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
  ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
  ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export class StageEngine {
  constructor(canvas, { onComplete } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onComplete = onComplete;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.paused = false;
    this.running = false;
    this.rafId = 0;
    this.lastFrameTime = 0;
    this.bgTime = 0;

    this.stars = [];
    this.ambientMeteors = [];
    this.current = null;
    this.spriteCache = new DotSpriteCache(96);
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    this.resize();
    this.handleResize = () => this.resize();
    window.addEventListener("resize", this.handleResize);
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
  }

  resize() {
    this.width = Math.max(320, window.innerWidth);
    this.height = Math.max(320, window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.initStars();

    if (this.current) {
      const { message, resolvedEffect, elapsed } = this.current;
      this.current = this.buildScene(message, resolvedEffect);
      this.current.elapsed = Math.min(elapsed, this.current.duration * 0.85);
    }
  }

  initStars() {
    const count = clamp(Math.floor((this.width * this.height) / 5600), 120, 260);
    this.stars = [];
    for (let i = 0; i < count; i += 1) {
      const tier = Math.random();
      this.stars.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height * 0.9,
        r:
          tier > 0.92
            ? 1.8 + Math.random() * 1.1
            : tier > 0.55
              ? 1.1 + Math.random() * 0.6
              : 0.6 + Math.random() * 0.5,
        baseAlpha: 0.25 + Math.random() * 0.62,
        speed: 0.6 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        hue: tier > 0.86 ? (Math.random() > 0.5 ? "#ffe5a3" : "#b8e6ff") : "#ffffff",
      });
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
      this.lastFrameTime = now;
      this.updateAndDraw(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
  }

  playMessage(message, resolvedEffect) {
    this.current = this.buildScene(message, resolvedEffect);
  }

  buildScene(message, resolvedEffect) {
    const color = message.color || "#ffd166";
    const text = message.text || "星光閃耀";
    const author = message.author || "";

    const base = {
      message,
      text,
      author,
      color,
      resolvedEffect,
      elapsed: 0,
      duration: this.reducedMotion ? 5.5 : 9.4,
      finished: false,
    };

    if (resolvedEffect === "firework") {
      const sampled = sampleTextPoints(text, this.width, this.height, color, {
        maxParticles: 2400,
        baseStep: 3,
        fontWeight: 500,
        alphaThreshold: 165,
        maxLineUnits: 8,
        trackingRatio: 0.07,
        maxWidthRatio: 0.82,
        maxHeightRatioSingle: 0.28,
        maxHeightRatioMulti: 0.38,
      });
      const rockets = [0, 1, 2].map((i) => ({
        sx: this.width * (0.28 + i * 0.22 + (Math.random() - 0.5) * 0.06),
        tx: this.width * (0.25 + i * 0.25 + (Math.random() - 0.5) * 0.06),
        ty: this.height * (0.3 + Math.random() * 0.16),
        launchAt: i * 0.22,
        explodeAt: 0.92 + i * 0.22,
        burstColor: getColorAt(color, i / 2),
        burstSparks: Array.from({ length: 54 }, (_, s) => {
          const angle = (s / 54) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
          const speed = 70 + Math.random() * 190;
          return {
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 1.4 + Math.random() * 1.8,
            fade: 0.9 + Math.random() * 0.5,
          };
        }),
      }));

      const particles = sampled.points.map((p) => {
        const origin = rockets[Math.floor(Math.random() * rockets.length)];
        const angle = Math.random() * Math.PI * 2;
        const spread = 30 + Math.random() * 110;
        return {
          ...p,
          ox: origin.tx + Math.cos(angle) * spread,
          oy: origin.ty + Math.sin(angle) * spread,
          evx: (Math.random() - 0.5) * 160,
          evy: -30 - Math.random() * 130 + (p.ty - origin.ty) * 0.3,
          delay: Math.random() * 0.28,
        };
      });

      return { ...base, duration: 9.6, sampled, rockets, particles };
    }

    if (resolvedEffect === "particle") {
      const sampled = sampleTextPoints(text, this.width, this.height, color, {
        maxParticles: 2400,
        baseStep: 3,
        fontWeight: 500,
        alphaThreshold: 165,
        maxLineUnits: 8,
        trackingRatio: 0.07,
        maxWidthRatio: 0.82,
        maxHeightRatioSingle: 0.28,
        maxHeightRatioMulti: 0.38,
      });
      const particles = sampled.points.map((p, i) => {
        const arm = i % 2 === 0 ? 1 : -1;
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.max(this.width, this.height) * (0.28 + Math.random() * 0.36);
        return {
          ...p,
          sx: this.width / 2 + Math.cos(angle) * dist * arm,
          sy: this.height * 0.45 + Math.sin(angle) * dist * 0.65,
          spin: arm * (2.1 + Math.random() * 2.3),
          delay: Math.random() * 0.55,
          driftX: 110 + Math.random() * 220,
          driftY: -90 - Math.random() * 140,
        };
      });

      return { ...base, duration: 9.2, sampled, particles };
    }

    if (resolvedEffect === "lantern") {
      const bgLanterns = Array.from({ length: 12 }, () => ({
        x: Math.random() * this.width,
        y: this.height * (0.1 + Math.random() * 0.95),
        scale: 0.22 + Math.random() * 0.38,
        speed: 14 + Math.random() * 24,
        swayAmp: 12 + Math.random() * 22,
        swayFreq: 0.4 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.45,
      }));
      const sparks = Array.from({ length: 34 }, () => ({
        ox: (Math.random() - 0.5) * 180,
        oy: Math.random() * 260,
        speed: 25 + Math.random() * 55,
        size: 1.2 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
      }));
      const lines = wrapTextLines(text, 10);
      return { ...base, duration: 9.6, bgLanterns, sparks, lines };
    }

    if (resolvedEffect === "drone") {
      const acts = splitDroneActs(text);
      const droneSampleOpts = {
        maxParticles: 2550,
        baseStep: 3,
        fontWeight: 500,
        alphaThreshold: 165,
        maxLineUnits: 8,
        trackingRatio: 0.08,
        maxWidthRatio: 0.84,
        maxHeightRatioSingle: 0.3,
        maxHeightRatioMulti: 0.42,
      };

      const act1 = sampleTextPoints(acts[0], this.width, this.height, color, droneSampleOpts);

      if (acts.length === 1) {
        const total = act1.points.length;
        const cols = Math.ceil(Math.sqrt(total * 2.4));
        const spacingX = Math.min(22, (this.width * 0.8) / Math.max(1, cols));

        const drones = act1.points.map((p, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const startX = this.width / 2 + (col - cols / 2) * spacingX + (Math.random() - 0.5) * 5;
          const startY = this.height - 26 - row * 6;
          return {
            ...p,
            tx1: p.tx,
            ty1: p.ty,
            tx2: p.tx,
            ty2: p.ty,
            u1: p.u,
            u2: p.u,
            sx: startX,
            sy: startY,
            delay: (idx / Math.max(1, total)) * 0.58,
            exitAngle: Math.atan2(p.ty - this.height * 0.44, p.tx - this.width / 2),
            exitDist: 160 + Math.random() * 320,
            isBorder1: false,
            isBorder2: false,
          };
        });

        return {
          ...base,
          duration: 9.5,
          sampled: act1,
          acts: [act1],
          isTwoAct: false,
          drones,
        };
      }

      // Two-act mid-air morph formation for long Traditional Chinese messages
      const act2 = sampleTextPoints(acts[1], this.width, this.height, color, droneSampleOpts);
      const sortSpatial = (arr) =>
        [...arr].sort((a, b) => a.tx + a.ty * 0.35 - (b.tx + b.ty * 0.35));
      const p1Sorted = sortSpatial(act1.points);
      const p2Sorted = sortSpatial(act2.points);

      const total = Math.max(p1Sorted.length, p2Sorted.length);
      const extra1 = Math.max(0, total - p1Sorted.length);
      const extra2 = Math.max(0, total - p2Sorted.length);
      const cols = Math.ceil(Math.sqrt(total * 2.4));
      const spacingX = Math.min(22, (this.width * 0.8) / Math.max(1, cols));

      // Pair points cleanly along left-to-right sweep; surplus drones form illuminated border
      const drones = Array.from({ length: total }, (_, idx) => {
        const isBorder1 = idx >= p1Sorted.length;
        const isBorder2 = idx >= p2Sorted.length;

        let tx1;
        let ty1;
        let u1;
        let c1;
        if (!isBorder1) {
          const pt = p1Sorted[idx];
          tx1 = pt.tx;
          ty1 = pt.ty;
          u1 = pt.u;
          c1 = pt.color;
        } else {
          const bIdx = idx - p1Sorted.length;
          const frac = (bIdx + 0.5) / Math.max(1, extra1);
          const bp = perimeterPoint(act1.bounds, frac, 44, 34);
          tx1 = bp.x;
          ty1 = bp.y;
          u1 = clamp((bp.x - act1.bounds.left) / Math.max(1, act1.bounds.width), 0, 1);
          c1 = getColorAt(color, u1);
        }

        let tx2;
        let ty2;
        let u2;
        let c2;
        if (!isBorder2) {
          const pt = p2Sorted[idx];
          tx2 = pt.tx;
          ty2 = pt.ty;
          u2 = pt.u;
          c2 = pt.color;
        } else {
          const bIdx = idx - p2Sorted.length;
          const frac = (bIdx + 0.5) / Math.max(1, extra2);
          const bp = perimeterPoint(act2.bounds, frac, 44, 34);
          tx2 = bp.x;
          ty2 = bp.y;
          u2 = clamp((bp.x - act2.bounds.left) / Math.max(1, act2.bounds.width), 0, 1);
          c2 = getColorAt(color, u2);
        }

        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const startX = this.width / 2 + (col - cols / 2) * spacingX + (Math.random() - 0.5) * 5;
        const startY = this.height - 26 - row * 6;

        return {
          tx1,
          ty1,
          tx2,
          ty2,
          u1,
          u2,
          c1,
          c2,
          color: c1,
          sx: startX,
          sy: startY,
          phase: Math.random() * Math.PI * 2,
          delay: (idx / Math.max(1, total)) * 0.45,
          morphDelay: ((idx % 200) / 200) * 0.22,
          exitAngle: Math.atan2(ty2 - this.height * 0.44, tx2 - this.width / 2),
          exitDist: 160 + Math.random() * 320,
          isBorder1,
          isBorder2,
        };
      });

      return {
        ...base,
        duration: 12.6,
        sampled: act1,
        acts: [act1, act2],
        isTwoAct: true,
        drones,
      };
    }

    if (resolvedEffect === "neon") {
      const lines = wrapTextLines(text, 10);
      const maxUnits = Math.max(...lines.map((l) => isWideText(l)), 4);
      const fontSize = clamp(
        Math.floor(Math.min((this.width * 0.76) / (maxUnits * 1.08), (this.height * 0.28) / lines.length)),
        32,
        Math.min(126, Math.floor(this.width * 0.13)),
      );
      const sparks = Array.from({ length: 42 }, () => ({
        x: Math.random() * this.width,
        y: Math.random() * this.height * 0.8,
        r: 1 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
      }));
      return { ...base, duration: 8.6, lines, fontSize, sparks };
    }

    // meteor
    const sampled = sampleTextPoints(text, this.width, this.height, color, {
      maxParticles: 1600,
      baseStep: 4,
      fontWeight: 600,
      alphaThreshold: 145,
      maxLineUnits: 10,
      trackingRatio: 0.05,
    });
    const particles = sampled.points.map((p) => ({
      ...p,
      revealAt: 0.45 + p.u * 1.85 + Math.random() * 0.18,
      scatterX: 50 + Math.random() * 140,
      scatterY: -40 - Math.random() * 90,
    }));
    const cometTrail = Array.from({ length: 44 }, (_, i) => ({
      offset: i * 0.015,
      jitter: (Math.random() - 0.5) * 26,
      size: 1.5 + Math.random() * 2.6,
    }));

    return { ...base, duration: 9.2, sampled, particles, cometTrail };
  }

  updateAndDraw(dt) {
    if (!this.paused) {
      this.bgTime += dt;
      if (this.current) {
        this.current.elapsed += dt;
        if (this.current.elapsed >= this.current.duration) {
          this.current.finished = true;
        }
      }
    }

    this.drawBackground(dt);

    if (this.current) {
      const s = this.current;
      switch (s.resolvedEffect) {
        case "firework":
          this.drawFireworkScene(s);
          break;
        case "particle":
          this.drawParticleScene(s);
          break;
        case "lantern":
          this.drawLanternScene(s);
          break;
        case "drone":
          this.drawDroneScene(s);
          break;
        case "neon":
          this.drawNeonScene(s);
          break;
        case "meteor":
          this.drawMeteorScene(s);
          break;
        default:
          this.drawParticleScene(s);
      }

      if (s.resolvedEffect !== "lantern") {
        this.drawAuthorCaption(s);
      }

      if (s.finished && !this.paused && typeof this.onComplete === "function") {
        s.finished = false;
        this.onComplete(s.message);
      }
    }
  }

  drawTextUnderlay(layout, color, alpha, t = 0) {
    if (!layout || alpha <= 0.005) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.textBaseline = "middle";
    ctx.font = `${layout.fontWeight} ${layout.fontSize}px ${FONT_STACK}`;

    let fillStyle;
    let glowColor;
    if (color === "rainbow") {
      const grad = ctx.createLinearGradient(this.width * 0.16, 0, this.width * 0.84, 0);
      const shift = (t * 24) % 360;
      grad.addColorStop(0, rgbStr(hslToRgb(shift + 330, 0.9, 0.68), 1));
      grad.addColorStop(0.5, rgbStr(hslToRgb(shift + 140, 0.9, 0.68), 1));
      grad.addColorStop(1, rgbStr(hslToRgb(shift + 240, 0.9, 0.68), 1));
      fillStyle = grad;
      glowColor = "#4cc9f0";
    } else {
      fillStyle = color;
      glowColor = color;
    }

    ctx.fillStyle = fillStyle;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 10;
    layout.lines.forEach((line, idx) => {
      drawTextWithTracking(ctx, line, layout.cx, layout.startY + idx * layout.lineHeight, layout.trackingPx, "fill");
    });
    ctx.restore();
  }

  drawBackground(dt) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#040714");
    grad.addColorStop(0.55, "#09122b");
    grad.addColorStop(0.86, "#111b3b");
    grad.addColorStop(1, "#18213e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Soft atmospheric nebula glows
    const g1 = ctx.createRadialGradient(w * 0.2, h * 0.22, 0, w * 0.2, h * 0.22, w * 0.45);
    g1.addColorStop(0, "rgba(76, 201, 240, 0.08)");
    g1.addColorStop(1, "rgba(76, 201, 240, 0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const g2 = ctx.createRadialGradient(w * 0.82, h * 0.34, 0, w * 0.82, h * 0.34, w * 0.42);
    g2.addColorStop(0, "rgba(199, 125, 255, 0.07)");
    g2.addColorStop(1, "rgba(199, 125, 255, 0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    // Stars
    for (const star of this.stars) {
      const twinkle = 0.62 + 0.38 * Math.sin(this.bgTime * star.speed + star.phase);
      ctx.globalAlpha = star.baseAlpha * twinkle;
      ctx.fillStyle = star.hue;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Occasional subtle background shooting star
    if (!this.paused && !this.reducedMotion && Math.random() < dt * 0.28 && this.ambientMeteors.length < 2) {
      this.ambientMeteors.push({
        x: Math.random() * w * 0.8 + w * 0.1,
        y: Math.random() * h * 0.28,
        vx: -260 - Math.random() * 140,
        vy: 110 + Math.random() * 90,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.5,
      });
    }

    for (let i = this.ambientMeteors.length - 1; i >= 0; i -= 1) {
      const m = this.ambientMeteors[i];
      if (!this.paused) {
        m.life += dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
      }
      const p = m.life / m.maxLife;
      if (p >= 1) {
        this.ambientMeteors.splice(i, 1);
        continue;
      }
      const alpha = Math.sin(p * Math.PI) * 0.55;
      const tailX = m.x - m.vx * 0.22;
      const tailY = m.y - m.vy * 0.22;
      const mg = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
      mg.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
      mg.addColorStop(1, "rgba(186, 230, 253, 0)");
      ctx.strokeStyle = mg;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
    }

    // Subtle distant horizon hills silhouette
    ctx.fillStyle = "rgba(5, 8, 22, 0.82)";
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.93);
    ctx.bezierCurveTo(w * 0.22, h * 0.885, w * 0.36, h * 0.955, w * 0.56, h * 0.92);
    ctx.bezierCurveTo(w * 0.74, h * 0.89, w * 0.86, h * 0.945, w, h * 0.91);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  getActiveBounds(scene) {
    if (scene.resolvedEffect === "drone" && scene.isTwoAct) {
      const b1 = scene.acts[0].bounds;
      const b2 = scene.acts[1].bounds;
      const t = scene.elapsed;
      if (t < 5.3) return b1;
      if (t < 7.2) return lerpBounds(b1, b2, easeInOutCubic((t - 5.3) / 1.9));
      return b2;
    }
    return scene.sampled?.bounds || null;
  }

  drawAuthorCaption(scene) {
    if (!scene.author) return;
    const t = scene.elapsed;
    const dur = scene.duration;
    const startShow = scene.resolvedEffect === "drone" && scene.isTwoAct ? 2.0 : 1.7;
    let alpha = 0;
    if (t > startShow && t < dur - 1.3) {
      alpha = Math.min(1, (t - startShow) / 0.85);
    } else if (t >= dur - 1.3) {
      alpha = Math.max(0, 1 - (t - (dur - 1.3)) / 0.9);
    }
    if (alpha <= 0.01) return;

    const ctx = this.ctx;
    const bounds = this.getActiveBounds(scene);
    const y = bounds ? Math.min(this.height * 0.82, bounds.bottom + 54) : this.height * 0.66;

    ctx.save();
    ctx.globalAlpha = alpha * 0.92;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `500 ${clamp(Math.floor(this.width * 0.019), 15, 22)}px ${FONT_STACK}`;
    ctx.fillStyle = "#e2e8f0";
    ctx.shadowColor = scene.color === "rainbow" ? "#4cc9f0" : scene.color;
    ctx.shadowBlur = 12;
    ctx.fillText(`— ${scene.author}`, this.width / 2, y);
    ctx.restore();
  }

  // 1. FIREWORK (煙火綻放) — rockets use lighter; formed text uses crisp source-over sprites + subtle underlay
  drawFireworkScene(s) {
    const ctx = this.ctx;
    const t = s.elapsed;
    const dur = s.duration;

    // Rockets & chrysanthemum bursts (additive glow)
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const r of s.rockets) {
      if (t >= r.launchAt && t < r.explodeAt) {
        const lt = (t - r.launchAt) / (r.explodeAt - r.launchAt);
        const eased = easeOutCubic(lt);
        const x = lerp(r.sx, r.tx, eased);
        const y = lerp(this.height + 10, r.ty, eased);
        const tailX = lerp(r.sx, r.tx, Math.max(0, eased - 0.14));
        const tailY = lerp(this.height + 10, r.ty, Math.max(0, eased - 0.14));

        const g = ctx.createLinearGradient(x, y, tailX, tailY);
        g.addColorStop(0, "rgba(255, 240, 200, 0.95)");
        g.addColorStop(1, "rgba(255, 160, 60, 0)");
        ctx.strokeStyle = g;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        ctx.fillStyle = "#fff7d6";
        ctx.beginPath();
        ctx.arc(x, y, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (t >= r.explodeAt && t < r.explodeAt + 1.9) {
        const bt = t - r.explodeAt;
        const p = bt / 1.9;
        if (p < 0.42) {
          ctx.strokeStyle = rgbStr(r.burstColor, (1 - p / 0.42) * 0.42);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(r.tx, r.ty, 12 + p * 260, 0, Math.PI * 2);
          ctx.stroke();
        }
        for (const sp of r.burstSparks) {
          const drag = 1 - Math.exp(-bt * 2.1);
          const x = r.tx + sp.vx * drag * 0.72;
          const y = r.ty + sp.vy * drag * 0.72 + bt * bt * 48;
          const a = Math.max(0, (1 - p / sp.fade) * 0.9);
          ctx.fillStyle = rgbStr(r.burstColor, a);
          ctx.beginPath();
          ctx.arc(x, y, sp.size * (1 - p * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();

    const formStart = 1.05;
    const formEnd = 2.65;
    const exitStart = dur - 1.75;

    // Subtle pixel-aligned core underlay during hold for razor-sharp Traditional Chinese strokes
    if (t > formEnd - 0.35 && t < exitStart + 0.35) {
      let ua = 0.16;
      if (t < formEnd + 0.35) ua *= clamp((t - (formEnd - 0.35)) / 0.7, 0, 1);
      else if (t > exitStart - 0.2) ua *= clamp((exitStart + 0.35 - t) / 0.55, 0, 1);
      this.drawTextUnderlay(s.sampled.layout, s.color, ua, t);
    }

    // Crisp firework text sparks (source-over prevents over-exposure blur)
    const baseDrawSize = clamp(s.sampled.step * 1.38, 3.6, 6.2);
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    for (const pt of s.particles) {
      if (t < formStart + pt.delay) continue;
      let x = pt.tx;
      let y = pt.ty;
      let alpha = 1;
      let drawSize = baseDrawSize;

      if (t < formEnd + pt.delay) {
        const k = clamp((t - formStart - pt.delay) / (formEnd - formStart), 0, 1);
        const e = easeOutQuint(k);
        x = lerp(pt.ox, pt.tx, e);
        y = lerp(pt.oy, pt.ty, e);
        alpha = lerp(0.45, 1, k);
        drawSize = baseDrawSize * lerp(1.65, 1, e);
      } else if (t > exitStart) {
        const ek = clamp((t - exitStart) / 1.7, 0, 1);
        x = pt.tx + pt.evx * ek * 0.65;
        y = pt.ty + pt.evy * ek * 0.3 + ek * ek * 190;
        alpha = Math.pow(1 - ek, 1.35);
      } else {
        const twinkle = 0.78 + 0.22 * Math.sin(t * 7.2 + pt.phase);
        alpha = twinkle;
        drawSize = baseDrawSize * (0.94 + 0.14 * twinkle);
      }

      if (alpha <= 0.02) continue;
      const c = s.color === "rainbow" ? getColorAt("rainbow", pt.u, t * 28) : pt.color;
      const sprite = this.spriteCache.get(c, "spark");
      const half = drawSize / 2;
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.drawImage(sprite, x - half, y - half, drawSize, drawSize);
    }
    ctx.restore();
  }

  // 2. PARTICLE (星塵粒子) — crisp source-over stardust sprites + subtle underlay + gentle wave
  drawParticleScene(s) {
    const ctx = this.ctx;
    const t = s.elapsed;
    const dur = s.duration;
    const formDur = 2.4;
    const exitStart = dur - 1.9;

    // Subtle aligned underlay during hold
    if (t > formDur - 0.15 && t < exitStart + 0.3) {
      let ua = 0.15;
      if (t < formDur + 0.55) ua *= clamp((t - (formDur - 0.15)) / 0.7, 0, 1);
      else if (t > exitStart - 0.2) ua *= clamp((exitStart + 0.3 - t) / 0.5, 0, 1);
      this.drawTextUnderlay(s.sampled.layout, s.color, ua, t);
    }

    const baseDrawSize = clamp(s.sampled.step * 1.32, 3.4, 5.8);
    ctx.save();
    ctx.globalCompositeOperation = "source-over";

    for (const pt of s.particles) {
      let x = pt.tx;
      let y = pt.ty;
      let alpha = 1;
      let drawSize = baseDrawSize;

      if (t < formDur + pt.delay) {
        const raw = clamp((t - pt.delay * 0.7) / (formDur - 0.15), 0, 1);
        const e = easeInOutCubic(raw);
        const swirl = (1 - e) * pt.spin;
        const dx = pt.sx - pt.tx;
        const dy = pt.sy - pt.ty;
        const cos = Math.cos(swirl);
        const sin = Math.sin(swirl);
        x = pt.tx + (dx * cos - dy * sin) * (1 - e);
        y = pt.ty + (dx * sin + dy * cos) * (1 - e);
        alpha = clamp(raw * 1.4, 0, 1);
        drawSize = baseDrawSize * lerp(2.0, 1.0, e);
      } else if (t > exitStart) {
        const ek = clamp((t - exitStart) / 1.85, 0, 1);
        const e = easeInOutCubic(ek);
        x = pt.tx + pt.driftX * e;
        y = pt.ty + pt.driftY * e + Math.sin(ek * Math.PI * 2 + pt.phase) * 14;
        alpha = 1 - ek;
      } else {
        const wave = Math.sin(t * 2.6 - pt.u * 5.0 + pt.phase * 0.16);
        y = pt.ty + wave * 1.6;
        alpha = 0.84 + 0.16 * wave;
        drawSize = baseDrawSize * (0.95 + 0.12 * Math.max(0, wave));
      }

      if (alpha <= 0.02) continue;
      const c = s.color === "rainbow" ? getColorAt("rainbow", pt.u, t * 42) : pt.color;
      const sprite = this.spriteCache.get(c, "spark");
      const half = drawSize / 2;
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.drawImage(sprite, x - half, y - half, drawSize, drawSize);
    }

    ctx.restore();
  }

  // 3. LANTERN (祈福天燈)
  drawLanternScene(s) {
    const ctx = this.ctx;
    const t = s.elapsed;
    const dur = s.duration;
    const p = clamp(t / dur, 0, 1);

    // Background floating sky lanterns
    for (const bl of s.bgLanterns) {
      const y = ((bl.y - t * bl.speed) % (this.height + 160) + (this.height + 160)) % (this.height + 160) - 80;
      const x = bl.x + Math.sin(t * bl.swayFreq + bl.phase) * bl.swayAmp;
      this.drawMiniLantern(ctx, x, y, bl.scale, bl.alpha, t + bl.phase);
    }

    // Hero lantern gently ascends into the sky
    const cx = this.width / 2 + Math.sin(t * 0.9) * 14;
    const cy = lerp(this.height * 0.78, this.height * 0.14, easeInOutCubic(p));
    const fadeIn = clamp(t / 0.95, 0, 1);
    const fadeOut = p > 0.82 ? clamp((1 - p) / 0.18, 0, 1) : 1;
    const alpha = fadeIn * fadeOut;

    const lw = clamp(this.width * 0.34, 240, 390);
    const lh = clamp(lw * 1.16, 280, 440);
    const accent = s.color === "rainbow" ? getColorAt("rainbow", 0.12, t * 40) : hexToRgb(s.color);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(t * 0.85) * 0.025);

    // Outer warm atmospheric glow
    const halo = ctx.createRadialGradient(0, 0, lh * 0.15, 0, 0, lh * 0.98);
    halo.addColorStop(0, "rgba(255, 196, 107, 0.34)");
    halo.addColorStop(0.55, "rgba(255, 130, 52, 0.12)");
    halo.addColorStop(1, "rgba(255, 100, 30, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, lh * 0.98, 0, Math.PI * 2);
    ctx.fill();

    // Paper lantern silhouette
    const drawBody = () => {
      ctx.beginPath();
      ctx.moveTo(-lw * 0.28, -lh * 0.48);
      ctx.quadraticCurveTo(0, -lh * 0.56, lw * 0.28, -lh * 0.48);
      ctx.bezierCurveTo(lw * 0.55, -lh * 0.24, lw * 0.48, lh * 0.24, lw * 0.24, lh * 0.46);
      ctx.lineTo(-lw * 0.24, lh * 0.46);
      ctx.bezierCurveTo(-lw * 0.48, lh * 0.24, -lw * 0.55, -lh * 0.24, -lw * 0.28, -lh * 0.48);
      ctx.closePath();
    };

    const flicker = 0.92 + 0.08 * Math.sin(t * 11) * Math.sin(t * 7.3);
    const bodyGrad = ctx.createRadialGradient(0, lh * 0.22, lh * 0.05, 0, 0, lh * 0.62);
    bodyGrad.addColorStop(0, `rgba(255, 248, 214, ${flicker.toFixed(3)})`);
    bodyGrad.addColorStop(0.38, "rgba(255, 200, 112, 0.96)");
    bodyGrad.addColorStop(0.75, "rgba(235, 112, 54, 0.93)");
    bodyGrad.addColorStop(1, "rgba(176, 62, 34, 0.92)");
    drawBody();
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Soft paper ribs
    ctx.strokeStyle = "rgba(120, 40, 18, 0.22)";
    ctx.lineWidth = 1.5;
    [-0.18, 0, 0.18].forEach((frac) => {
      ctx.beginPath();
      ctx.moveTo(lw * frac * 0.72, -lh * 0.5);
      ctx.quadraticCurveTo(lw * frac * 1.45, 0, lw * frac * 0.62, lh * 0.46);
      ctx.stroke();
    });

    // Rim & flame
    ctx.strokeStyle = "rgba(92, 42, 22, 0.72)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-lw * 0.25, lh * 0.46);
    ctx.lineTo(lw * 0.25, lh * 0.46);
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 244, 180, ${flicker.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, lh * 0.44, 11, 16 * flicker, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle rising golden embers beneath
    ctx.fillStyle = "rgba(255, 220, 140, 0.7)";
    for (const sp of s.sparks) {
      const sy = lh * 0.52 + ((sp.oy + t * sp.speed) % 210);
      const sx = sp.ox * 0.45 + Math.sin(t * 2.4 + sp.phase) * 14;
      const sa = Math.max(0, 1 - (sy - lh * 0.52) / 210) * 0.65;
      ctx.globalAlpha = alpha * sa;
      ctx.beginPath();
      ctx.arc(sx, sy, sp.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Message calligraphy on lantern
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lines = s.lines;
    const maxUnits = Math.max(...lines.map((l) => isWideText(l)), 4);
    const fontSize = clamp(Math.floor((lw * 0.74) / Math.max(4, maxUnits)), 20, lines.length === 1 ? 36 : 30);
    ctx.font = `800 ${fontSize}px ${FONT_STACK}`;

    const inkColor =
      s.color === "#f8fafc" || s.color === "#ffd166" || s.color === "rainbow"
        ? "#4a1b0b"
        : `rgb(${Math.round(accent.r * 0.36)}, ${Math.round(accent.g * 0.24)}, ${Math.round(accent.b * 0.24)})`;

    ctx.fillStyle = inkColor;
    ctx.shadowColor = "rgba(255, 240, 190, 0.65)";
    ctx.shadowBlur = 8;
    const lineHeight = fontSize * 1.42;
    const startY = -lh * 0.04 - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, 0, startY + idx * lineHeight);
    });

    if (s.author) {
      ctx.font = `600 ${Math.max(13, Math.floor(fontSize * 0.52))}px ${FONT_STACK}`;
      ctx.fillStyle = "rgba(74, 27, 11, 0.85)";
      ctx.shadowBlur = 0;
      ctx.fillText(`— ${s.author}`, 0, startY + lines.length * lineHeight + 12);
    }

    ctx.restore();
  }

  drawMiniLantern(ctx, x, y, scale, alpha, t) {
    const lw = 34 * scale;
    const lh = 44 * scale;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);

    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, lh * 1.15);
    glow.addColorStop(0, "rgba(255, 198, 110, 0.45)");
    glow.addColorStop(1, "rgba(255, 130, 50, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, lh * 1.15, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createLinearGradient(0, -lh / 2, 0, lh / 2);
    body.addColorStop(0, "#d95d39");
    body.addColorStop(0.6, "#ffad4f");
    body.addColorStop(1, "#fff1c2");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(-lw / 2, -lh / 2, lw, lh, lw * 0.34);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 250, 210, ${(0.8 + 0.2 * Math.sin(t * 9)).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(0, lh * 0.42, 2.2 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawDroneFrame(ctx, bounds, alpha, color, t) {
    if (!bounds || alpha <= 0.01) return;
    const padX = 44;
    const padY = 34;
    const x1 = bounds.left - padX;
    const x2 = bounds.right + padX;
    const y1 = bounds.top - padY;
    const y2 = bounds.bottom + padY;
    const accent = getColorAt(color, 0.3, t * 48);

    ctx.save();
    ctx.globalAlpha = alpha * 0.5;
    ctx.strokeStyle = rgbStr(accent, 0.72);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = -t * 28;
    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
    ctx.setLineDash([]);

    const corners = [
      [x1, y1],
      [x2, y1],
      [x2, y2],
      [x1, y2],
    ];
    for (const [cx, cy] of corners) {
      drawFourPointStar(ctx, cx, cy, 8 + Math.sin(t * 5) * 1.8, alpha * 0.9, { r: 224, g: 247, b: 255 });
    }
    ctx.restore();
  }

  // 4. DRONE (無人機編隊) — crisp source-over LED sprites, tight jitter, subtle underlay,
  // and 2-act mid-air formation morphing for long Traditional Chinese messages.
  drawDroneScene(s) {
    const ctx = this.ctx;
    const t = s.elapsed;
    const dur = s.duration;
    const whiteFlash = { r: 230, g: 250, b: 255 };

    if (!s.isTwoAct) {
      const formDur = 2.2;
      const exitStart = dur - 1.8;
      const bounds = s.acts[0].bounds;

      // Subtle dashed perimeter frame
      if (t > 1.7 && t < exitStart + 0.9) {
        const fa =
          t < 2.5
            ? (t - 1.7) / 0.8
            : t > exitStart
              ? Math.max(0, 1 - (t - exitStart) / 0.9)
              : 1;
        this.drawDroneFrame(ctx, bounds, fa, s.color, t);
      }

      // Subtle aligned underlay once formed
      if (t > formDur - 0.1 && t < exitStart + 0.25) {
        let ua = 0.18;
        if (t < formDur + 0.45) ua *= clamp((t - (formDur - 0.1)) / 0.55, 0, 1);
        else if (t > exitStart - 0.2) ua *= clamp((exitStart + 0.25 - t) / 0.45, 0, 1);
        this.drawTextUnderlay(s.acts[0].layout, s.color, ua, t);
      }

      const drawSize = clamp(s.acts[0].step * 1.48, 4.2, 6.6);
      const half = drawSize / 2;

      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      for (const d of s.drones) {
        let x = d.tx1;
        let y = d.ty1;
        let alpha = 1;

        if (t < formDur + d.delay) {
          const k = clamp((t - d.delay) / formDur, 0, 1);
          const e = easeInOutCubic(k);
          x = lerp(d.sx, d.tx1, e);
          y = lerp(d.sy, d.ty1, e) - Math.sin(e * Math.PI) * 28;
          alpha = lerp(0.45, 1, e);
        } else if (t > exitStart) {
          const ek = clamp((t - exitStart) / 1.75, 0, 1);
          const e = easeInOutCubic(ek);
          x = d.tx1 + Math.cos(d.exitAngle) * d.exitDist * e;
          y = d.ty1 + Math.sin(d.exitAngle) * d.exitDist * e - ek * 110;
          alpha = 1 - ek;
        } else {
          // Disciplined aerial hover precision
          x = d.tx1 + Math.sin(t * 2.1 + d.phase) * 0.32;
          y = d.ty1 + Math.cos(t * 1.8 + d.phase) * 0.32;
        }

        if (alpha <= 0.02) continue;
        const sweep = Math.sin(t * 3.1 - d.u1 * 6.4);
        const rgb =
          s.color === "rainbow"
            ? getColorAt("rainbow", d.u1, t * 55)
            : sweep > 0.78
              ? whiteFlash
              : d.color;

        const sprite = this.spriteCache.get(rgb, "drone");
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.drawImage(sprite, x - half, y - half, drawSize, drawSize);
      }
      ctx.restore();
      return;
    }

    // Two-act choreographed morph timeline (12.6s)
    const formEnd = 2.2;
    const hold1End = 5.3;
    const morphEnd = 7.2;
    const exitStart = 10.7;

    const bounds1 = s.acts[0].bounds;
    const bounds2 = s.acts[1].bounds;
    let activeBounds = bounds1;
    let frameAlpha = 0;
    if (t > 1.7 && t < exitStart + 0.9) {
      if (t < 2.4) {
        frameAlpha = (t - 1.7) / 0.7;
      } else if (t > exitStart) {
        frameAlpha = Math.max(0, 1 - (t - exitStart) / 0.9);
        activeBounds = bounds2;
      } else if (t >= hold1End && t <= morphEnd) {
        frameAlpha = 0.85;
        activeBounds = lerpBounds(bounds1, bounds2, easeInOutCubic((t - hold1End) / (morphEnd - hold1End)));
      } else {
        frameAlpha = 1;
        activeBounds = t < hold1End ? bounds1 : bounds2;
      }
      this.drawDroneFrame(ctx, activeBounds, frameAlpha, s.color, t);
    }

    // Subtle underlay for Act 1 during Hold 1
    if (t > formEnd - 0.1 && t < hold1End + 0.25) {
      let ua = 0.18;
      if (t < formEnd + 0.4) ua *= clamp((t - (formEnd - 0.1)) / 0.5, 0, 1);
      else if (t > hold1End - 0.35) ua *= clamp((hold1End + 0.25 - t) / 0.6, 0, 1);
      this.drawTextUnderlay(s.acts[0].layout, s.color, ua, t);
    }

    // Subtle underlay for Act 2 during Hold 2
    if (t > morphEnd - 0.1 && t < exitStart + 0.25) {
      let ua = 0.18;
      if (t < morphEnd + 0.45) ua *= clamp((t - (morphEnd - 0.1)) / 0.55, 0, 1);
      else if (t > exitStart - 0.25) ua *= clamp((exitStart + 0.25 - t) / 0.5, 0, 1);
      this.drawTextUnderlay(s.acts[1].layout, s.color, ua, t);
    }

    const drawSize1 = clamp(s.acts[0].step * 1.48, 4.2, 6.6);
    const drawSize2 = clamp(s.acts[1].step * 1.48, 4.2, 6.6);

    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    for (const d of s.drones) {
      let x = d.tx1;
      let y = d.ty1;
      let alpha = 1;
      let u = d.u1;
      let baseRgb = d.c1;
      let drawSize = drawSize1;

      if (t < formEnd + d.delay) {
        const k = clamp((t - d.delay) / formEnd, 0, 1);
        const e = easeInOutCubic(k);
        x = lerp(d.sx, d.tx1, e);
        y = lerp(d.sy, d.ty1, e) - Math.sin(e * Math.PI) * 28;
        alpha = lerp(0.45, d.isBorder1 ? 0.62 : 1, e);
      } else if (t < hold1End) {
        x = d.tx1 + Math.sin(t * 2.1 + d.phase) * 0.32;
        y = d.ty1 + Math.cos(t * 1.8 + d.phase) * 0.32;
        alpha = d.isBorder1 ? 0.58 : 1;
      } else if (t < morphEnd) {
        const localSpan = Math.max(0.8, morphEnd - hold1End - 0.22);
        const mk = clamp((t - hold1End - d.morphDelay) / localSpan, 0, 1);
        const e = easeInOutCubic(mk);
        x = lerp(d.tx1, d.tx2, e);
        y = lerp(d.ty1, d.ty2, e) - Math.sin(e * Math.PI) * 24;
        u = lerp(d.u1, d.u2, e);
        baseRgb = {
          r: Math.round(lerp(d.c1.r, d.c2.r, e)),
          g: Math.round(lerp(d.c1.g, d.c2.g, e)),
          b: Math.round(lerp(d.c1.b, d.c2.b, e)),
        };
        alpha = lerp(d.isBorder1 ? 0.58 : 1, d.isBorder2 ? 0.58 : 1, e);
        drawSize = lerp(drawSize1, drawSize2, e);
      } else if (t < exitStart) {
        x = d.tx2 + Math.sin(t * 2.1 + d.phase) * 0.32;
        y = d.ty2 + Math.cos(t * 1.8 + d.phase) * 0.32;
        u = d.u2;
        baseRgb = d.c2;
        alpha = d.isBorder2 ? 0.58 : 1;
        drawSize = drawSize2;
      } else {
        const ek = clamp((t - exitStart) / 1.85, 0, 1);
        const e = easeInOutCubic(ek);
        x = d.tx2 + Math.cos(d.exitAngle) * d.exitDist * e;
        y = d.ty2 + Math.sin(d.exitAngle) * d.exitDist * e - ek * 110;
        u = d.u2;
        baseRgb = d.c2;
        alpha = (d.isBorder2 ? 0.58 : 1) * (1 - ek);
        drawSize = drawSize2;
      }

      if (alpha <= 0.02) continue;
      const sweep = Math.sin(t * 3.1 - u * 6.4);
      const rgb =
        s.color === "rainbow"
          ? getColorAt("rainbow", u, t * 55)
          : sweep > 0.78
            ? whiteFlash
            : baseRgb;

      const sprite = this.spriteCache.get(rgb, "drone");
      const half = drawSize / 2;
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.drawImage(sprite, x - half, y - half, drawSize, drawSize);
    }
    ctx.restore();
  }

  // 5. NEON (霓虹雷射)
  drawNeonScene(s) {
    const ctx = this.ctx;
    const t = s.elapsed;
    const dur = s.duration;
    const cy = this.height * 0.44;
    const lineHeight = s.fontSize * 1.32;
    const startY = cy - ((s.lines.length - 1) * lineHeight) / 2;

    // Laser beam scan-in
    if (t < 2.2) {
      const lp = clamp(t / 1.5, 0, 1);
      const la = Math.sin(lp * Math.PI) * 0.85;
      const beamX = lerp(this.width * 0.14, this.width * 0.86, easeInOutCubic(lp));
      const beamColor = getColorAt(s.color, lp, t * 60);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = rgbStr(beamColor, la);
      ctx.shadowColor = rgbStr(beamColor, 1);
      ctx.shadowBlur = 18;
      [
        [this.width * 0.06, this.height],
        [this.width * 0.94, this.height],
      ].forEach(([ex, ey]) => {
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(beamX, cy);
        ctx.stroke();
      });
      drawFourPointStar(ctx, beamX, cy, 18, la, { r: 255, g: 255, b: 255 });
      ctx.restore();
    }

    // Electric neon ignition flicker
    let power = 1;
    if (t < 1.35) {
      power = clamp(t / 1.1, 0, 1);
      const flicker = Math.sin(t * 48) > 0.1 ? 1 : 0.35;
      power *= t > 0.3 && t < 0.95 ? flicker : 1;
    } else if (t > dur - 1.35) {
      power = Math.max(0, 1 - (t - (dur - 1.35)) / 1.2);
    }

    if (power <= 0.01) return;

    // Background bokeh sparkles
    ctx.save();
    for (const sp of s.sparks) {
      const sa = power * (0.25 + 0.3 * Math.sin(t * 3 + sp.phase));
      ctx.fillStyle = rgbStr(getColorAt(s.color, sp.x / this.width, t * 35), sa);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${s.fontSize}px ${FONT_STACK}`;

    let fillStyle;
    let glowColor;
    if (s.color === "rainbow") {
      const grad = ctx.createLinearGradient(this.width * 0.18, 0, this.width * 0.82, 0);
      grad.addColorStop(0, "#ff6b9d");
      grad.addColorStop(0.25, "#ffd166");
      grad.addColorStop(0.5, "#52e5a5");
      grad.addColorStop(0.75, "#4cc9f0");
      grad.addColorStop(1, "#c77dff");
      fillStyle = grad;
      glowColor = "#4cc9f0";
    } else {
      fillStyle = s.color;
      glowColor = s.color;
    }

    // Subtle pulsing neon frame
    const maxW = Math.max(...s.lines.map((l) => ctx.measureText(l).width), 180);
    const frameW = Math.min(this.width * 0.88, maxW + 76);
    const frameH = s.lines.length * lineHeight + 52;
    ctx.globalAlpha = power * (0.45 + 0.15 * Math.sin(t * 3));
    ctx.strokeStyle = glowColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 22;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(this.width / 2 - frameW / 2, cy - frameH / 2, frameW, frameH, 22);
    ctx.stroke();

    // Multi-pass bloom text
    ctx.globalAlpha = power;
    s.lines.forEach((line, idx) => {
      const y = startY + idx * lineHeight;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 46;
      ctx.strokeStyle = fillStyle;
      ctx.lineWidth = 3;
      ctx.strokeText(line, this.width / 2, y);

      ctx.shadowBlur = 18;
      ctx.fillStyle = fillStyle;
      ctx.fillText(line, this.width / 2, y);

      ctx.shadowBlur = 8;
      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      ctx.fillText(line, this.width / 2, y);
    });
    ctx.restore();
  }

  // 6. METEOR (流星許願)
  drawMeteorScene(s) {
    const ctx = this.ctx;
    const t = s.elapsed;
    const dur = s.duration;
    const cometStart = 0.15;
    const cometEnd = 2.55;
    const exitStart = dur - 1.7;
    const bounds = s.sampled.bounds;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Sweeping wishing comet arc
    if (t >= cometStart && t < cometEnd + 0.7) {
      const cp = clamp((t - cometStart) / (cometEnd - cometStart), 0, 1);
      const cometAt = (u) => ({
        x: lerp(bounds.left - 130, bounds.right + 140, u),
        y: bounds.cy - Math.sin(u * Math.PI) * 58 + lerp(-35, 30, u),
      });

      const head = cometAt(cp);
      const headAlpha = t > cometEnd ? Math.max(0, 1 - (t - cometEnd) / 0.7) : 1;

      for (const tr of s.cometTrail) {
        const u = cp - tr.offset;
        if (u < 0 || u > 1) continue;
        const pos = cometAt(u);
        const fade = (1 - tr.offset / 0.66) * headAlpha;
        const c = getColorAt(s.color, u, t * 40);
        ctx.fillStyle = rgbStr(c, fade * 0.78);
        ctx.beginPath();
        ctx.arc(pos.x, pos.y + tr.jitter * (1 - fade), tr.size * fade, 0, Math.PI * 2);
        ctx.fill();
      }

      if (t <= cometEnd + 0.2) {
        drawFourPointStar(ctx, head.x, head.y, 26 * headAlpha, headAlpha, { r: 255, g: 250, b: 225 });
      }
    }

    // Text revealed along the comet's wake
    for (const pt of s.particles) {
      if (t < pt.revealAt) continue;
      let x = pt.tx;
      let y = pt.ty;
      let alpha = 1;
      let size = pt.size;

      if (t < pt.revealAt + 0.55) {
        const k = (t - pt.revealAt) / 0.55;
        alpha = easeOutCubic(k);
        size = pt.size * lerp(2.2, 1.05, alpha);
      } else if (t > exitStart) {
        const ek = clamp((t - exitStart) / 1.65, 0, 1);
        x = pt.tx + pt.scatterX * ek;
        y = pt.ty + pt.scatterY * ek;
        alpha = 1 - ek;
      } else {
        const shimmer = 0.75 + 0.25 * Math.sin(t * 4.5 + pt.phase);
        alpha = shimmer;
      }

      if (alpha <= 0.02) continue;
      const c = s.color === "rainbow" ? getColorAt("rainbow", pt.u, t * 35) : pt.color;
      ctx.fillStyle = rgbStr(c, alpha);
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();

      if (t < pt.revealAt + 0.32) {
        drawFourPointStar(ctx, x, y, 5.5, alpha * 0.8, { r: 255, g: 255, b: 255 });
      }
    }

    ctx.restore();
  }
}
