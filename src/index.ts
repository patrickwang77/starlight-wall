const ALLOWED_EFFECTS = new Set([
  "random",
  "firework",
  "particle",
  "lantern",
  "drone",
  "neon",
  "meteor",
]);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SESSION_COOKIE_NAME = "starlight_admin";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

interface MessageRow {
  id: number;
  text: string;
  author: string;
  color: string;
  effect: string;
  play_count: number;
  spotlight_at: number | null;
  created_at: number;
}

interface SessionPayload {
  exp: number;
  nonce: string;
}

const DEMO_MESSAGES: ReadonlyArray<{
  text: string;
  author: string;
  color: string;
  effect: string;
}> = [
  { text: "星光不問趕路人，願你閃耀此刻", author: "星語引路人", color: "#ffd166", effect: "firework" },
  { text: "遇見的每一道光，都值得被記住", author: "晨星", color: "#4cc9f0", effect: "particle" },
  { text: "願所有溫柔與夢想，都隨光升空", author: "祈願者", color: "#ff9f43", effect: "lantern" },
  { text: "一起把今天變成發光的回憶", author: "夜空隊", color: "#52e5a5", effect: "drone" },
  { text: "保持熱愛，奔赴下一場精彩", author: "光影旅人", color: "#ff5d8f", effect: "neon" },
  { text: "Hello Starlight! Shine Bright", author: "Nova", color: "rainbow", effect: "meteor" },
];

function jsonResponse(data: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(data), { status, headers });
}

function logEvent(level: "info" | "error", payload: Record<string, unknown>): void {
  const line = JSON.stringify({ level, ts: new Date().toISOString(), ...payload });
  if (level === "error") {
    console.error(line);
  } else {
    console.log(line);
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array | null {
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(`starlight-wall-session:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function timingSafeStringEqual(provided: string, expected: string): Promise<boolean> {
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
}

async function createSessionToken(secret: string): Promise<string> {
  const payload: SessionPayload = {
    exp: Date.now() + SESSION_TTL_MS,
    nonce: crypto.randomUUID(),
  };
  const payloadPart = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payloadPart)));
  return `${payloadPart}.${toBase64Url(sig)}`;
}

async function verifySessionToken(token: string, secret: string): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payloadPart, sigPart] = parts;
  if (!payloadPart || !sigPart) return false;

  const sigBytes = fromBase64Url(sigPart);
  const payloadBytes = fromBase64Url(payloadPart);
  if (!sigBytes || !payloadBytes) return false;

  const key = await importHmacKey(secret);
  const expectedSig = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payloadPart)));
  const [sigHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", sigBytes),
    crypto.subtle.digest("SHA-256", expectedSig),
  ]);
  if (!crypto.subtle.timingSafeEqual(sigHash, expectedHash)) {
    return false;
  }

  try {
    const parsed = JSON.parse(decoder.decode(payloadBytes)) as Partial<SessionPayload>;
    return typeof parsed.exp === "number" && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    if (trimmed.slice(0, eqIndex) === name) {
      return decodeURIComponent(trimmed.slice(eqIndex + 1));
    }
  }
  return null;
}

function buildSessionCookie(token: string, isHttps: boolean, maxAgeSeconds: number): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "SameSite=Strict",
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

async function isAdminAuthenticated(request: Request, env: Env): Promise<boolean> {
  if (!env.ADMIN_PASSWORD) return false;
  const token = getCookie(request, SESSION_COOKIE_NAME);
  if (!token) return false;
  return verifySessionToken(token, env.ADMIN_PASSWORD);
}

async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  const contentLength = Number(request.headers.get("Content-Length") || "0");
  if (contentLength > 16_384) {
    return null;
  }
  try {
    const value: unknown = await request.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function normalizeText(input: unknown): string {
  if (typeof input !== "string") return "";
  return input.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
}

function getStartOfTodayTaipei(nowMs: number): number {
  const shifted = new Date(nowMs + TAIPEI_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return shifted.getTime() - TAIPEI_OFFSET_MS;
}

function parsePositiveId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const num = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  const method = request.method.toUpperCase();
  const path = url.pathname;
  const isHttps = url.protocol === "https:";

  if (path === "/api/health" && method === "GET") {
    return jsonResponse({ ok: true, serverTime: Date.now() });
  }

  if (path === "/api/messages" && method === "GET") {
    const rawLimit = Number.parseInt(url.searchParams.get("limit") || "200", 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 500) : 200;

    const listResult = await env.DB.prepare(
      `SELECT id, text, author, color, effect, play_count, spotlight_at, created_at
       FROM messages
       ORDER BY created_at DESC, id DESC
       LIMIT ?`,
    )
      .bind(limit)
      .all<MessageRow>();

    const spotlightRow = await env.DB.prepare(
      `SELECT id, spotlight_at
       FROM messages
       WHERE spotlight_at IS NOT NULL
       ORDER BY spotlight_at DESC, id DESC
       LIMIT 1`,
    ).first<{ id: number; spotlight_at: number }>();

    const messages = listResult.results ?? [];
    const latestId = messages.reduce((max, row) => (row.id > max ? row.id : max), 0);

    return jsonResponse({
      messages,
      latestId,
      latestSpotlight: spotlightRow ?? null,
      serverTime: Date.now(),
    });
  }

  if (path === "/api/messages" && method === "POST") {
    const body = await readJsonBody(request);
    if (!body) {
      return jsonResponse({ error: "請提供有效的 JSON 內容" }, 400);
    }

    const text = normalizeText(body.text);
    const author = normalizeText(body.author);
    const rawColor = typeof body.color === "string" ? body.color.trim() : "#ffd166";
    const rawEffect = typeof body.effect === "string" ? body.effect.trim().toLowerCase() : "random";

    if (text.length < 1 || text.length > 32) {
      return jsonResponse({ error: "留言文字長度需為 1 到 32 個字元" }, 400);
    }
    if (author.length > 16) {
      return jsonResponse({ error: "署名長度不可超過 16 個字元" }, 400);
    }

    const color = rawColor === "rainbow" ? "rainbow" : HEX_COLOR_RE.test(rawColor) ? rawColor.toLowerCase() : null;
    if (!color) {
      return jsonResponse({ error: "文字顏色格式不正確" }, 400);
    }
    if (!ALLOWED_EFFECTS.has(rawEffect)) {
      return jsonResponse({ error: "不支援的動畫造型選項" }, 400);
    }

    const now = Date.now();
    const inserted = await env.DB.prepare(
      `INSERT INTO messages (text, author, color, effect, play_count, created_at)
       VALUES (?, ?, ?, ?, 0, ?)
       RETURNING id, text, author, color, effect, play_count, spotlight_at, created_at`,
    )
      .bind(text, author, color, rawEffect, now)
      .first<MessageRow>();

    const countRow = await env.DB.prepare("SELECT COUNT(*) AS total FROM messages").first<{ total: number }>();

    logEvent("info", { event: "message_created", id: inserted?.id, effect: rawEffect, color });
    return jsonResponse({ message: inserted, totalCount: countRow?.total ?? 1 }, 201);
  }

  const playedMatch = path.match(/^\/api\/messages\/(\d+)\/played$/);
  if (playedMatch && method === "POST") {
    const id = parsePositiveId(playedMatch[1]);
    if (!id) return jsonResponse({ error: "無效的留言編號" }, 400);

    await env.DB.prepare("UPDATE messages SET play_count = play_count + 1 WHERE id = ?").bind(id).run();
    return jsonResponse({ ok: true });
  }

  if (path === "/api/admin/session" && method === "GET") {
    const authenticated = await isAdminAuthenticated(request, env);
    return jsonResponse({ authenticated });
  }

  if (path === "/api/admin/login" && method === "POST") {
    if (!env.ADMIN_PASSWORD) {
      logEvent("error", { event: "missing_admin_password" });
      return jsonResponse({ error: "後台尚未設定管理密碼" }, 500);
    }

    const body = await readJsonBody(request);
    const password = typeof body?.password === "string" ? body.password : "";
    if (!password) {
      return jsonResponse({ error: "請輸入管理密碼" }, 400);
    }

    const valid = await timingSafeStringEqual(password, env.ADMIN_PASSWORD);
    if (!valid) {
      logEvent("info", { event: "admin_login_failed" });
      return jsonResponse({ error: "密碼錯誤，請再試一次" }, 401);
    }

    const token = await createSessionToken(env.ADMIN_PASSWORD);
    logEvent("info", { event: "admin_login_success" });
    return jsonResponse(
      { ok: true },
      200,
      { "Set-Cookie": buildSessionCookie(token, isHttps, SESSION_TTL_MS / 1000) },
    );
  }

  if (path === "/api/admin/logout" && method === "POST") {
    return jsonResponse(
      { ok: true },
      200,
      { "Set-Cookie": buildSessionCookie("", isHttps, 0) },
    );
  }

  // Protected admin endpoints
  if (path.startsWith("/api/admin/")) {
    const authed = await isAdminAuthenticated(request, env);
    if (!authed) {
      return jsonResponse({ error: "請先登入後台" }, 401);
    }

    if (path === "/api/admin/stats" && method === "GET") {
      const startOfToday = getStartOfTodayTaipei(Date.now());
      const [summary, byEffectResult, byColorResult] = await Promise.all([
        env.DB.prepare(
          `SELECT
             COUNT(*) AS total,
             COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) AS today,
             COALESCE(SUM(play_count), 0) AS totalPlays,
             COUNT(DISTINCT CASE WHEN author != '' THEN author END) AS uniqueAuthors
           FROM messages`,
        )
          .bind(startOfToday)
          .first<{ total: number; today: number; totalPlays: number; uniqueAuthors: number }>(),
        env.DB.prepare(
          `SELECT effect, COUNT(*) AS count
           FROM messages
           GROUP BY effect
           ORDER BY count DESC`,
        ).all<{ effect: string; count: number }>(),
        env.DB.prepare(
          `SELECT color, COUNT(*) AS count
           FROM messages
           GROUP BY color
           ORDER BY count DESC
           LIMIT 10`,
        ).all<{ color: string; count: number }>(),
      ]);

      return jsonResponse({
        total: summary?.total ?? 0,
        today: summary?.today ?? 0,
        totalPlays: summary?.totalPlays ?? 0,
        uniqueAuthors: summary?.uniqueAuthors ?? 0,
        byEffect: byEffectResult.results ?? [],
        byColor: byColorResult.results ?? [],
        serverTime: Date.now(),
      });
    }

    if (path === "/api/admin/messages" && method === "GET") {
      const q = (url.searchParams.get("q") || "").trim();
      const effectFilter = (url.searchParams.get("effect") || "").trim().toLowerCase();
      const sort = url.searchParams.get("sort") || "newest";

      const conditions: string[] = [];
      const bindings: Array<string | number> = [];

      if (q) {
        const pattern = `%${q}%`;
        conditions.push("(text LIKE ? OR author LIKE ?)");
        bindings.push(pattern, pattern);
      }
      if (effectFilter && ALLOWED_EFFECTS.has(effectFilter)) {
        conditions.push("effect = ?");
        bindings.push(effectFilter);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      let orderClause = "ORDER BY created_at DESC, id DESC";
      if (sort === "oldest") {
        orderClause = "ORDER BY created_at ASC, id ASC";
      } else if (sort === "plays") {
        orderClause = "ORDER BY play_count DESC, created_at DESC, id DESC";
      }

      const query = `SELECT id, text, author, color, effect, play_count, spotlight_at, created_at
                     FROM messages
                     ${whereClause}
                     ${orderClause}
                     LIMIT 500`;
      const result = await env.DB.prepare(query)
        .bind(...bindings)
        .all<MessageRow>();
      const messages = result.results ?? [];
      return jsonResponse({ messages, total: messages.length });
    }

    const deleteMatch = path.match(/^\/api\/admin\/messages\/(\d+)$/);
    if (deleteMatch && method === "DELETE") {
      const id = parsePositiveId(deleteMatch[1]);
      if (!id) return jsonResponse({ error: "無效的留言編號" }, 400);

      const res = await env.DB.prepare("DELETE FROM messages WHERE id = ?").bind(id).run();
      if ((res.meta?.changes ?? 0) === 0) {
        return jsonResponse({ error: "找不到這條留言" }, 404);
      }

      logEvent("info", { event: "admin_delete_message", id });
      return jsonResponse({ ok: true, deletedId: id });
    }

    const spotlightMatch = path.match(/^\/api\/admin\/messages\/(\d+)\/spotlight$/);
    if (spotlightMatch && method === "POST") {
      const id = parsePositiveId(spotlightMatch[1]);
      if (!id) return jsonResponse({ error: "無效的留言編號" }, 400);

      const spotlightAt = Date.now();
      const res = await env.DB.prepare("UPDATE messages SET spotlight_at = ? WHERE id = ?")
        .bind(spotlightAt, id)
        .run();
      if ((res.meta?.changes ?? 0) === 0) {
        return jsonResponse({ error: "找不到這條留言" }, 404);
      }

      logEvent("info", { event: "admin_spotlight_message", id });
      return jsonResponse({ ok: true, id, spotlight_at: spotlightAt });
    }

    if (path === "/api/admin/reset" && method === "POST") {
      const res = await env.DB.prepare("DELETE FROM messages").run();
      const deletedCount = res.meta?.changes ?? 0;
      logEvent("info", { event: "admin_reset_messages", deletedCount });
      return jsonResponse({ ok: true, deletedCount });
    }

    if (path === "/api/admin/seed" && method === "POST") {
      const now = Date.now();
      const stmt = env.DB.prepare(
        `INSERT INTO messages (text, author, color, effect, play_count, created_at)
         VALUES (?, ?, ?, ?, 0, ?)`,
      );
      const batch = DEMO_MESSAGES.map((item, idx) =>
        stmt.bind(item.text, item.author, item.color, item.effect, now - (DEMO_MESSAGES.length - idx) * 1000),
      );
      await env.DB.batch(batch);
      logEvent("info", { event: "admin_seed_messages", insertedCount: DEMO_MESSAGES.length });
      return jsonResponse({ ok: true, insertedCount: DEMO_MESSAGES.length });
    }
  }

  return jsonResponse({ error: "找不到指定的 API 路徑" }, 404);
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/api/")) {
        return await handleApi(request, env, url);
      }
      return await env.ASSETS.fetch(request);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logEvent("error", { event: "unhandled_error", method: request.method, path: url.pathname, error: message });
      return jsonResponse({ error: "伺服器發生暫時性錯誤，請稍後再試" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
