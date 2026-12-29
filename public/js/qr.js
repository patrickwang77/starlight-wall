// Self-hosted QR Code helper wrapping vendor qrcode-generator (classic script global `qrcode`)

function createMatrix(text) {
  const factory = globalThis.qrcode;
  if (typeof factory !== "function") {
    throw new Error("QR code generator library is not loaded.");
  }
  const qr = factory(0, "M");
  qr.addData(text, "Byte");
  qr.make();
  return qr;
}

export function renderQrToSvg(text, { size = 160, fg = "#0b1224", bg = "#ffffff", margin = 2 } = {}) {
  const qr = createMatrix(text);
  const count = qr.getModuleCount();
  const total = count + margin * 2;
  const rects = [];

  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (qr.isDark(row, col)) {
        rects.push(`<rect x="${col + margin}" y="${row + margin}" width="1" height="1"/>`);
      }
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" ` +
    `shape-rendering="crispEdges" role="img" aria-label="留言頁面 QR Code">` +
    `<rect width="${total}" height="${total}" fill="${bg}" rx="${Math.max(1, margin * 0.4)}"/>` +
    `<g fill="${fg}">${rects.join("")}</g>` +
    `</svg>`
  );
}

export function renderQrToCanvas(
  canvas,
  text,
  { size = 512, fg = "#0b1224", bg = "#ffffff", margin = 4 } = {},
) {
  const qr = createMatrix(text);
  const count = qr.getModuleCount();
  const total = count + margin * 2;
  const scale = Math.max(1, Math.floor(size / total));
  const actualSize = total * scale;

  canvas.width = actualSize;
  canvas.height = actualSize;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, actualSize, actualSize);

  ctx.fillStyle = fg;
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (qr.isDark(row, col)) {
        ctx.fillRect((col + margin) * scale, (row + margin) * scale, scale, scale);
      }
    }
  }
}

export function downloadQrPng(text, filename = "starlight-wall-qr.png", options = {}) {
  const canvas = document.createElement("canvas");
  renderQrToCanvas(canvas, text, {
    size: 720,
    fg: "#0b1224",
    bg: "#ffffff",
    margin: 4,
    ...options,
  });
  const link = document.createElement("a");
  link.download = filename;
  link.href = canvas.toDataURL("image/png");
  document.body.append(link);
  link.click();
  link.remove();
}
