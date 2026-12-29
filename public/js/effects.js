// Starlight Wall — 60fps HTML5 Canvas Text Animation Engine
// Effects: firework, particle, lantern, drone, neon, meteor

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

function wrapTextLines(text) {
  const clean = String(text || "").trim();
  if (!clean) return ["星光閃耀"];
  const units = isWideText(clean);
  if (units <= 10) return [clean];

  // Prefer natural punctuation or space split near middle
  const chars = Array.from(clean);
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

  const line1 = chars.slice(0, splitIdx).join("").trim().replace(/[，、,]$/, "");
  const line2 = chars.slice(splitIdx).join("").trim();
  if (!line1 || !line2) return [clean];
  return [line1, line2];
}

function sampleTextPoints(text, width, height, color, maxParticles = 1450, baseStep = 4) {
  const lines = wrapTextLines(text);
  const maxUnits = Math.max(...lines.map((l) => isWideText(l)), 4);
  const targetMaxWidth = width * 0.78;
  const targetMaxHeight = height * (lines.length === 1 ? 0.24 : 0.34);

  let fontSize = Math.floor(Math.min(targetMaxWidth / (maxUnits * 1.06), targetMaxHeight / (lines.length * 1.28)));
  fontSize = clamp(fontSize, 32, Math.min(138, Math.floor(width * 0.14)));

  const off = document.createElement("canvas");
  const w = Math.max(320, Math.floor(width));
  const h = Math.max(220, Math.floor(height * 0.62));
  off.width = w;
  off.height = h;
  const octx = off.getContext("2d", { willReadFrequently: true });
  if (!octx) return { points: [], lines, fontSize, bounds: { left: 0, right: w, top: 0, bottom: h } };

  octx.font = `800 ${fontSize}px ${FONT_STACK}`;
  let widest = Math.max(...lines.map((l) => octx.measureText(l).width), 1);
  if (widest > targetMaxWidth) {
    fontSize = Math.max(26, Math.floor((fontSize * targetMaxWidth) / widest));
    octx.font = `800 ${fontSize}px ${FONT_STACK}`;
    widest = Math.max(...lines.map((l) => octx.measureText(l).width), 1);
  }

  octx.textAlign = "center";
  octx.textBaseline = "middle";
  octx.fillStyle = "#ffffff";

  const lineHeight = fontSize * 1.3;
  const startY = h / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, idx) => {
    octx.fillText(line, w / 2, startY + idx * lineHeight);
  });

  const data = octx.getImageData(0, 0, w, h).data;
  let step = Math.max(baseStep, Math.round(Math.min(w, h) / 145));
  const collect = (st) => {
    const pts = [];
    for (let y = 0; y < h; y += st) {
      for (let x = 0; x < w; x += st) {
        const a = data[(y * w + x) * 4 + 3];
        if (a > 125) {
          pts.push({ x, y });
        }
      }
    }
    return pts;
  };

  let raw = collect(step);
  while (raw.length > maxParticles && step < 12) {
    step += 1;
    raw = collect(step);
  }
  if (raw.length < 180 && step > 2) {
    raw = collect(Math.max(2, step - 1));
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
        r: tier > 0.92 ? 1.8 + Math.random() * 1.1 : tier > 0.55 ? 1.1 + Math.random() * 0.6 : 0.6 + Math.random() * 0.5,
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
      const sampled = sampleTextPoints(text, this.width, this.height, color, 1450, 4);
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
      const sampled = sampleTextPoints(text, this.width, this.height, color, 1550, 4);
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
      const lines = wrapTextLines(text);
      return { ...base, duration: 9.6, bgLanterns, sparks, lines };
    }

    if (resolvedEffect === "drone") {
      const sampled = sampleTextPoints(text, this.width, this.height, color, 1400, 5);
      const total = sampled.points.length;
      const cols = Math.ceil(Math.sqrt(total * 2.2));
      const spacingX = Math.min(24, (this.width * 0.78) / Math.max(1, cols));
      const rows = Math.ceil(total / Math.max(1, cols));

      const drones = sampled.points.map((p, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const startX = this.width / 2 + (col - cols / 2) * spacingX + (Math.random() - 0.5) * 6;
        const startY = this.height - 28 - row * 7;
        return {
          ...p,
          sx: startX,
          sy: startY,
          delay: (idx / Math.max(1, total)) * 0.65,
          exitAngle: Math.atan2(p.ty - this.height * 0.44, p.tx - this.width / 2),
          exitDist: 160 + Math.random() * 320,
        };
      });

      return { ...base, duration: 9.5, sampled, drones };
    }

    if (resolvedEffect === "neon") {
      const lines = wrapTextLines(text);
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
    const sampled = sampleTextPoints(text, this.width, this.height, color, 1300, 4);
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

  drawAuthorCaption(scene) {
    if (!scene.author) return;
    const t = scene.elapsed;
    const dur = scene.duration;
    let alpha = 0;
    if (t > 1.7 && t < dur - 1.2) {
      alpha = Math.min(1, (t - 1.7) / 0.85);
    } else if (t >= dur - 1.2) {
      alpha = Math.max(0, 1 - (t - (dur - 1.2)) / 0.9);
    }
    if (alpha <= 0.01) return;

    const ctx = this.ctx;
    const y = scene.sampled?.bounds
      ? Math.min(this.height * 0.79, scene.sampled.bounds.bottom + 48)
      : this.height * 0.66;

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

  // 1. FIREWORK (煙火綻放)
  drawFireworkScene(s) {
    const ctx = this.ctx;
    const t = s.elapsed;
    const dur = s.duration;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Rockets & chrysanthemum bursts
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
        // Shockwave ring
        if (p < 0.42) {
          ctx.strokeStyle = rgbStr(r.burstColor, (1 - p / 0.42) * 0.42);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(r.tx, r.ty, 12 + p * 260, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Sparks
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

    // Converging text firework particles
    const formStart = 1.05;
    const formEnd = 2.65;
    const exitStart = dur - 1.75;

    for (const pt of s.particles) {
      if (t < formStart + pt.delay) continue;
      let x = pt.tx;
      let y = pt.ty;
      let alpha = 1;
      let radius = pt.size;

      if (t < formEnd + pt.delay) {
        const k = clamp((t - formStart - pt.delay) / (formEnd - formStart), 0, 1);
        const e = easeOutQuint(k);
        x = lerp(pt.ox, pt.tx, e);
        y = lerp(pt.oy, pt.ty, e);
        alpha = lerp(0.4, 1, k);
        radius = pt.size * lerp(1.5, 1, e);
      } else if (t > exitStart) {
        const ek = clamp((t - exitStart) / 1.7, 0, 1);
        x = pt.tx + pt.evx * ek * 0.65;
        y = pt.ty + pt.evy * ek * 0.3 + ek * ek * 190;
        alpha = Math.pow(1 - ek, 1.35);
      } else {
        const twinkle = 0.72 + 0.28 * Math.sin(t * 7.5 + pt.phase);
        alpha = twinkle;
        radius = pt.size * (0.9 + 0.22 * twinkle);
      }

      if (alpha <= 0.02) continue;
      const c = s.color === "rainbow" ? getColorAt("rainbow", pt.u, t * 28) : pt.color;
      ctx.fillStyle = rgbStr(c, alpha);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle hot core
      if (radius > 1.7 && alpha > 0.55) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.65).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // 2. PARTICLE (星塵粒子)
  drawParticleScene(s) {
    const ctx = this.ctx;
    const t = s.elapsed;
    const dur = s.duration;
    const formDur = 2.4;
    const exitStart = dur - 1.9;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (const pt of s.particles) {
      let x = pt.tx;
      let y = pt.ty;
      let alpha = 1;
      let size = pt.size;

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
        size = pt.size * lerp(2.1, 1.05, e);
      } else if (t > exitStart) {
        const ek = clamp((t - exitStart) / 1.85, 0, 1);
        const e = easeInOutCubic(ek);
        x = pt.tx + pt.driftX * e;
        y = pt.ty + pt.driftY * e + Math.sin(ek * Math.PI * 2 + pt.phase) * 14;
        alpha = 1 - ek;
      } else {
        const wave = Math.sin(t * 2.8 - pt.u * 5.2 + pt.phase * 0.2);
        y = pt.ty + wave * 3.5;
        alpha = 0.78 + 0.22 * wave;
        size = pt.size * (1 + 0.2 * Math.max(0, wave));
      }

      if (alpha <= 0.02) continue;
      const c = s.color === "rainbow" ? getColorAt("rainbow", pt.u, t * 42) : pt.color;
      ctx.fillStyle = rgbStr(c, alpha * 0.85);
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.5).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, size * 0.42, 0, Math.PI * 2);
      ctx.fill();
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

    // Rich dark-brown ink on bright paper for crisp readability, tinted lightly by user choice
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

  // 4. DRONE (無人機編隊)
  drawDroneScene(s) {
    const ctx = this.ctx;
    const t = s.elapsed;
    const dur = s.duration;
    const formDur = 2.3;
    const exitStart = dur - 1.8;
    const bounds = s.sampled.bounds;

    // Animated diamond frame behind the drone text during hold
    if (t > 1.7 && t < exitStart + 0.9) {
      const fa =
        t < 2.6
          ? (t - 1.7) / 0.9
          : t > exitStart
            ? Math.max(0, 1 - (t - exitStart) / 0.9)
            : 1;
      const padX = 48;
      const padY = 38;
      const x1 = bounds.left - padX;
      const x2 = bounds.right + padX;
      const y1 = bounds.top - padY;
      const y2 = bounds.bottom + padY;
      const accent = getColorAt(s.color, 0.3, t * 48);

      ctx.save();
      ctx.globalAlpha = fa * 0.55;
      ctx.strokeStyle = rgbStr(accent, 0.7);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -t * 28;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
      ctx.setLineDash([]);

      // Corner drone markers
      const corners = [
        [x1, y1],
        [x2, y1],
        [x2, y2],
        [x1, y2],
      ];
      for (const [cx, cy] of corners) {
        drawFourPointStar(ctx, cx, cy, 8 + Math.sin(t * 5) * 2, fa * 0.9, { r: 224, g: 247, b: 255 });
      }
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (const d of s.drones) {
      let x = d.tx;
      let y = d.ty;
      let alpha = 1;

      if (t < formDur + d.delay) {
        const k = clamp((t - d.delay) / formDur, 0, 1);
        const e = easeInOutCubic(k);
        x = lerp(d.sx, d.tx, e);
        y = lerp(d.sy, d.ty, e) - Math.sin(e * Math.PI) * 28;
        alpha = lerp(0.4, 1, e);
      } else if (t > exitStart) {
        const ek = clamp((t - exitStart) / 1.75, 0, 1);
        const e = easeInOutCubic(ek);
        x = d.tx + Math.cos(d.exitAngle) * d.exitDist * e;
        y = d.ty + Math.sin(d.exitAngle) * d.exitDist * e - ek * 110;
        alpha = 1 - ek;
      } else {
        // Precise hover jitter
        x = d.tx + Math.sin(t * 2.2 + d.phase) * 0.9;
        y = d.ty + Math.cos(t * 1.9 + d.phase) * 1.1;
      }

      if (alpha <= 0.02) continue;

      // Synchronized sweeping color wave across drone array
      const sweep = Math.sin(t * 3.1 - d.u * 6.4);
      const rgb =
        s.color === "rainbow"
          ? getColorAt("rainbow", d.u, t * 55)
          : sweep > 0.72
            ? { r: 224, g: 248, b: 255 }
            : d.color;

      // LED halo
      ctx.fillStyle = rgbStr(rgb, alpha * 0.26);
      ctx.beginPath();
      ctx.arc(x, y, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Sharp LED dot
      ctx.fillStyle = rgbStr(rgb, alpha * 0.98);
      ctx.beginPath();
      ctx.arc(x, y, 1.85, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255,255,255,${(alpha * 0.82).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, 0.85, 0, Math.PI * 2);
      ctx.fill();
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
      // Left-bottom & right-bottom emitters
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
