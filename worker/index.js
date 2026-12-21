/**
 * Peta Digital Desa Muncang — Cloudflare Worker Admin Auto-Publish API
 *
 * Arsitektur Static-First (Rp 0/bulan, 0 auto-pause, riwayat Git lengkap):
 * - Memverifikasi sandi admin di sisi server (SHA-256 + constant-time compare).
 * - Menerbitkan token sesi HMAC-SHA256 stateless (masa berlaku 8 jam).
 * - Hanya mengizinkan tulis ke 3 file data resmi & foto lapangan terkompresi:
 *     1. data/lokasi-desa.geojson
 *     2. data/batas-dusun-muncang.geojson
 *     3. data/profil-desa-muncang.json
 *     4. assets/foto/<slug>.(webp|jpg|jpeg|png)
 *   Tidak pernah mengizinkan penulisan file .js/.html/.css demi keamanan.
 * - Menggabungkan seluruh perubahan dalam 1 commit atomik via GitHub Git Data API.
 */

const ALLOWED_JSON_PATHS = new Set([
  "data/lokasi-desa.geojson",
  "data/batas-dusun-muncang.geojson",
  "data/profil-desa-muncang.json"
]);

const SAFE_PHOTO_PATH_RE = /^assets\/foto\/[a-z0-9][a-z0-9_-]{1,70}\.(webp|jpg|jpeg|png)$/;
const MAX_PHOTO_BYTES = 450 * 1024; // 450 KB decoded limit
const MAX_JSON_BYTES = 1800 * 1024; // 1.8 MB (batas-dusun ~140 KB, aman hingga >10x)
const MAX_FILES_PER_COMMIT = 12;
const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 jam

// Per-isolate brute-force guard (lapisan tambahan di luar Cloudflare WAF)
const LOGIN_FAIL_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILS = 8;
const loginFailures = new Map();

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function getAllowedOrigins(env) {
  const raw = (env.ALLOWED_ORIGINS || "https://peta-muncang.vedora.my.id").trim();
  return raw
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

function resolveCorsOrigin(request, env) {
  const origin = (request.headers.get("Origin") || "").trim().replace(/\/+$/, "");
  if (!origin) return null;
  const allowed = getAllowedOrigins(env);
  if (allowed.includes(origin)) return origin;
  return null;
}

function buildHeaders(corsOrigin, extra = {}) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Vary": "Origin",
    ...extra
  };
  if (corsOrigin) {
    headers["Access-Control-Allow-Origin"] = corsOrigin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}

function jsonResponse(data, status, corsOrigin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: buildHeaders(corsOrigin)
  });
}

function toBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqualBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function getHmacKey(env) {
  const secretSource =
    (env.SESSION_SECRET && env.SESSION_SECRET.trim()) ||
    `${env.GITHUB_TOKEN || ""}:${env.ADMIN_PASSWORD_HASH || env.ADMIN_PASSWORD || ""}`;
  const keyBytes = await crypto.subtle.digest("SHA-256", encoder.encode(secretSource));
  return crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function issueSessionToken(env) {
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + SESSION_TTL_SECONDS;
  const payload = {
    sub: "muncang-admin",
    iat: nowSec,
    exp
  };
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await getHmacKey(env);
  const sigBuf = await crypto.subtle.sign("HMAC", key, encoder.encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt: new Date(exp * 1000).toISOString()
  };
}

async function verifySessionToken(request, env) {
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const key = await getHmacKey(env);
    const expectedBuf = await crypto.subtle.sign("HMAC", key, encoder.encode(payloadB64));
    const expectedBytes = new Uint8Array(expectedBuf);
    const providedBytes = fromBase64Url(sigB64);
    if (!timingSafeEqualBytes(expectedBytes, providedBytes)) return null;

    const payload = JSON.parse(decoder.decode(fromBase64Url(payloadB64)));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload || payload.sub !== "muncang-admin" || typeof payload.exp !== "number" || payload.exp <= nowSec) {
      return null;
    }
    return payload;
  } catch (_err) {
    return null;
  }
}

async function verifyAdminPassword(password, env) {
  if (typeof password !== "string" || !password) return false;
  const inputHash = await sha256Hex(password);

  let expectedHash = "";
  if (env.ADMIN_PASSWORD_HASH && env.ADMIN_PASSWORD_HASH.trim()) {
    expectedHash = env.ADMIN_PASSWORD_HASH.trim().toLowerCase();
  } else if (env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.trim()) {
    expectedHash = await sha256Hex(env.ADMIN_PASSWORD.trim());
  } else {
    return false;
  }

  return timingSafeEqualBytes(encoder.encode(inputHash), encoder.encode(expectedHash));
}

function checkLoginRateLimit(ip) {
  const now = Date.now();
  const rec = loginFailures.get(ip);
  if (!rec) return { blocked: false };
  if (now - rec.firstAt > LOGIN_FAIL_WINDOW_MS) {
    loginFailures.delete(ip);
    return { blocked: false };
  }
  if (rec.count >= LOGIN_MAX_FAILS) {
    const retrySec = Math.ceil((LOGIN_FAIL_WINDOW_MS - (now - rec.firstAt)) / 1000);
    return { blocked: true, retrySec };
  }
  return { blocked: false };
}

function recordLoginFailure(ip) {
  const now = Date.now();
  const rec = loginFailures.get(ip);
  if (!rec || now - rec.firstAt > LOGIN_FAIL_WINDOW_MS) {
    loginFailures.set(ip, { count: 1, firstAt: now });
  } else {
    rec.count += 1;
  }
}

function getRepoConfig(env) {
  const owner = (env.GITHUB_OWNER || "").trim();
  const repo = (env.GITHUB_REPO || "").trim();
  const branch = (env.GITHUB_BRANCH || "main").trim();
  const token = (env.GITHUB_TOKEN || "").trim();
  return { owner, repo, branch, token };
}

async function githubFetch(url, token, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Accept": "application/vnd.github+json",
      "Authorization": `Bearer ${token}`,
      "User-Agent": "peta-desa-muncang-admin-worker/1.0",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.headers || {})
    }
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (_err) {
    json = null;
  }
  return { ok: res.ok, status: res.status, json, text };
}

function validateFileEntry(entry) {
  if (!entry || typeof entry !== "object") {
    return "Format file tidak valid.";
  }
  const path = String(entry.path || "").trim();
  const encoding = entry.encoding === "base64" ? "base64" : "utf-8";
  const content = entry.content;

  if (typeof content !== "string" || !content) {
    return `Isi file "${path}" kosong.`;
  }

  // Case 1: Foto lapangan terkompresi
  if (SAFE_PHOTO_PATH_RE.test(path)) {
    if (encoding !== "base64") {
      return `Foto "${path}" harus dikirim dalam format base64.`;
    }
    const cleanB64 = content.replace(/\s+/g, "");
    const approxBytes = Math.floor((cleanB64.length * 3) / 4);
    if (approxBytes > MAX_PHOTO_BYTES) {
      return `Ukuran foto "${path}" melebihi batas 450 KB.`;
    }
    return null;
  }

  // Case 2: 3 file data resmi
  if (!ALLOWED_JSON_PATHS.has(path)) {
    return `Path "${path}" tidak diizinkan untuk dimodifikasi oleh pengelola peta.`;
  }
  if (encoding !== "utf-8") {
    return `File data "${path}" harus berupa teks UTF-8.`;
  }
  if (encoder.encode(content).byteLength > MAX_JSON_BYTES) {
    return `Ukuran file "${path}" melebihi batas aman.`;
  }

  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch (_err) {
    return `File "${path}" bukan JSON yang valid.`;
  }

  if (path === "data/lokasi-desa.geojson") {
    if (!parsed || parsed.type !== "FeatureCollection" || !Array.isArray(parsed.features)) {
      return "lokasi-desa.geojson harus berupa GeoJSON FeatureCollection.";
    }
    if (parsed.features.length === 0) {
      return "Daftar lokasi tidak boleh dikosongkan seluruhnya.";
    }
    for (let i = 0; i < parsed.features.length; i++) {
      const f = parsed.features[i];
      const coords = f?.geometry?.coordinates;
      if (
        !f ||
        f.type !== "Feature" ||
        f.geometry?.type !== "Point" ||
        !Array.isArray(coords) ||
        coords.length < 2 ||
        !Number.isFinite(coords[0]) ||
        !Number.isFinite(coords[1])
      ) {
        return `Titik lokasi urutan #${i + 1} memiliki geometri Point yang tidak valid.`;
      }
      if (!f.properties?.nama || !f.properties?.kategori) {
        return `Titik lokasi urutan #${i + 1} wajib memiliki nama dan kategori.`;
      }
    }
  } else if (path === "data/batas-dusun-muncang.geojson") {
    if (!parsed || parsed.type !== "FeatureCollection" || !Array.isArray(parsed.features)) {
      return "batas-dusun-muncang.geojson harus berupa GeoJSON FeatureCollection.";
    }
    if (parsed.features.length !== 9) {
      return "Data dusun wajib mempertahankan tepat 9 poligon dusun Desa Muncang.";
    }
    for (let i = 0; i < parsed.features.length; i++) {
      const f = parsed.features[i];
      const gType = f?.geometry?.type;
      if (!f || (gType !== "Polygon" && gType !== "MultiPolygon") || !f.properties?.nama_dusun) {
        return `Poligon dusun #${i + 1} tidak valid.`;
      }
    }
  } else if (path === "data/profil-desa-muncang.json") {
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !parsed.identitas ||
      !parsed.wilayah ||
      !parsed.demografi ||
      !parsed.pemerintahan
    ) {
      return "profil-desa-muncang.json kehilangan struktur wajib (identitas, wilayah, demografi, pemerintahan).";
    }
  }

  return null;
}

async function handleHealth(env, corsOrigin) {
  const { owner, repo, branch, token } = getRepoConfig(env);
  const configured = Boolean(owner && repo && token && (env.ADMIN_PASSWORD_HASH || env.ADMIN_PASSWORD));
  return jsonResponse(
    {
      ok: configured,
      service: "peta-desa-muncang-admin-api",
      repo: configured ? `${owner}/${repo}` : null,
      branch: configured ? branch : null
    },
    configured ? 200 : 503,
    corsOrigin
  );
}

async function handleLogin(request, env, corsOrigin) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const rl = checkLoginRateLimit(ip);
  if (rl.blocked) {
    return jsonResponse(
      { ok: false, error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(rl.retrySec / 60)} menit.` },
      429,
      corsOrigin
    );
  }

  let body;
  try {
    body = await request.json();
  } catch (_err) {
    return jsonResponse({ ok: false, error: "Format permintaan tidak valid." }, 400, corsOrigin);
  }

  const valid = await verifyAdminPassword(body?.password, env);
  if (!valid) {
    recordLoginFailure(ip);
    return jsonResponse({ ok: false, error: "Kata sandi pengelola tidak sesuai." }, 401, corsOrigin);
  }

  loginFailures.delete(ip);
  const { owner, repo, branch } = getRepoConfig(env);
  const session = await issueSessionToken(env);
  return jsonResponse(
    {
      ok: true,
      token: session.token,
      expiresAt: session.expiresAt,
      repo: `${owner}/${repo}`,
      branch
    },
    200,
    corsOrigin
  );
}

async function handleStatus(request, env, corsOrigin) {
  const session = await verifySessionToken(request, env);
  if (!session) {
    return jsonResponse({ ok: false, error: "Sesi pengelola berakhir. Silakan masuk kembali." }, 401, corsOrigin);
  }

  const { owner, repo, branch, token } = getRepoConfig(env);
  const commitsRes = await githubFetch(
    `https://api.github.com/repos/${owner}/${repo}/commits?sha=${encodeURIComponent(branch)}&per_page=8`,
    token
  );
  if (!commitsRes.ok || !Array.isArray(commitsRes.json)) {
    return jsonResponse(
      { ok: false, error: `Gagal membaca riwayat GitHub (HTTP ${commitsRes.status}).` },
      502,
      corsOrigin
    );
  }

  const commits = commitsRes.json.map((c) => ({
    sha: (c.sha || "").slice(0, 7),
    message: (c.commit?.message || "").split("\n")[0],
    date: c.commit?.author?.date || c.commit?.committer?.date || "",
    author: c.commit?.author?.name || "Pengelola Peta",
    url: c.html_url || ""
  }));

  return jsonResponse(
    {
      ok: true,
      repo: `${owner}/${repo}`,
      branch,
      commits
    },
    200,
    corsOrigin
  );
}

async function handlePublish(request, env, corsOrigin) {
  const session = await verifySessionToken(request, env);
  if (!session) {
    return jsonResponse({ ok: false, error: "Sesi pengelola berakhir. Silakan masuk kembali." }, 401, corsOrigin);
  }

  let body;
  try {
    body = await request.json();
  } catch (_err) {
    return jsonResponse({ ok: false, error: "Isi permintaan publikasi bukan JSON valid." }, 400, corsOrigin);
  }

  const files = Array.isArray(body?.files) ? body.files : [];
  if (files.length === 0) {
    return jsonResponse({ ok: false, error: "Tidak ada file perubahan yang dikirim." }, 400, corsOrigin);
  }
  if (files.length > MAX_FILES_PER_COMMIT) {
    return jsonResponse(
      { ok: false, error: `Maksimal ${MAX_FILES_PER_COMMIT} file dalam satu kali publikasi.` },
      400,
      corsOrigin
    );
  }

  // Validasi semua file sebelum menyentuh GitHub
  const seenPaths = new Set();
  for (const entry of files) {
    const err = validateFileEntry(entry);
    if (err) {
      return jsonResponse({ ok: false, error: err }, 400, corsOrigin);
    }
    const cleanPath = String(entry.path).trim();
    if (seenPaths.has(cleanPath)) {
      return jsonResponse({ ok: false, error: `Duplikat path file "${cleanPath}" dalam satu publikasi.` }, 400, corsOrigin);
    }
    seenPaths.add(cleanPath);
  }

  const rawMsg = String(body?.message || "Pembaruan data Peta Digital Desa Muncang").trim();
  const commitMessage = rawMsg.replace(/[\r\n]+/g, " ").slice(0, 140) || "Pembaruan data Peta Digital Desa Muncang";

  const { owner, repo, branch, token } = getRepoConfig(env);
  const apiBase = `https://api.github.com/repos/${owner}/${repo}`;

  // 1. Ambil SHA HEAD branch saat ini
  const refRes = await githubFetch(`${apiBase}/git/ref/heads/${encodeURIComponent(branch)}`, token);
  if (!refRes.ok || !refRes.json?.object?.sha) {
    return jsonResponse(
      { ok: false, error: `Gagal membaca branch "${branch}" di GitHub (HTTP ${refRes.status}).` },
      502,
      corsOrigin
    );
  }
  const headCommitSha = refRes.json.object.sha;

  // 2. Ambil base tree SHA dari commit HEAD
  const commitRes = await githubFetch(`${apiBase}/git/commits/${headCommitSha}`, token);
  if (!commitRes.ok || !commitRes.json?.tree?.sha) {
    return jsonResponse({ ok: false, error: "Gagal membaca tree commit terbaru dari GitHub." }, 502, corsOrigin);
  }
  const baseTreeSha = commitRes.json.tree.sha;

  // 3. Buat Git blob untuk tiap file (termasuk foto base64 & file JSON UTF-8)
  const treeEntries = [];
  for (const entry of files) {
    const cleanPath = String(entry.path).trim();
    const encoding = entry.encoding === "base64" ? "base64" : "utf-8";
    const blobContent = encoding === "base64" ? entry.content.replace(/\s+/g, "") : entry.content;

    const blobRes = await githubFetch(`${apiBase}/git/blobs`, token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: blobContent, encoding })
    });
    if (!blobRes.ok || !blobRes.json?.sha) {
      return jsonResponse(
        { ok: false, error: `Gagal mengunggah "${cleanPath}" ke GitHub (HTTP ${blobRes.status}).` },
        502,
        corsOrigin
      );
    }
    treeEntries.push({
      path: cleanPath,
      mode: "100644",
      type: "blob",
      sha: blobRes.json.sha
    });
  }

  // 4. Buat tree baru di atas baseTreeSha
  const newTreeRes = await githubFetch(`${apiBase}/git/trees`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: treeEntries
    })
  });
  if (!newTreeRes.ok || !newTreeRes.json?.sha) {
    return jsonResponse({ ok: false, error: "Gagal menyusun struktur perubahan di GitHub." }, 502, corsOrigin);
  }

  // 5. Buat commit atomik tunggal
  const newCommitRes = await githubFetch(`${apiBase}/git/commits`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: `data(admin): ${commitMessage}`,
      tree: newTreeRes.json.sha,
      parents: [headCommitSha]
    })
  });
  if (!newCommitRes.ok || !newCommitRes.json?.sha) {
    return jsonResponse({ ok: false, error: "Gagal membuat commit publikasi di GitHub." }, 502, corsOrigin);
  }
  const newCommitSha = newCommitRes.json.sha;

  // 6. Majukan branch HEAD secara fast-forward (tanpa force)
  const updateRefRes = await githubFetch(`${apiBase}/git/refs/heads/${encodeURIComponent(branch)}`, token, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sha: newCommitSha,
      force: false
    })
  });
  if (!updateRefRes.ok) {
    if (updateRefRes.status === 422 || updateRefRes.status === 409) {
      return jsonResponse(
        {
          ok: false,
          error: "Terjadi pembaruan bersamaan di GitHub. Muat ulang halaman pengelola lalu coba publikasikan lagi."
        },
        409,
        corsOrigin
      );
    }
    return jsonResponse(
      { ok: false, error: `Gagal memperbarui branch "${branch}" (HTTP ${updateRefRes.status}).` },
      502,
      corsOrigin
    );
  }

  return jsonResponse(
    {
      ok: true,
      commitSha: newCommitSha.slice(0, 7),
      commitUrl: `https://github.com/${owner}/${repo}/commit/${newCommitSha}`,
      filesCommitted: treeEntries.map((t) => t.path)
    },
    200,
    corsOrigin
  );
}

export default {
  async fetch(request, env) {
    const corsOrigin = resolveCorsOrigin(request, env);
    const hasOriginHeader = Boolean(request.headers.get("Origin"));

    // Preflight CORS
    if (request.method === "OPTIONS") {
      if (hasOriginHeader && !corsOrigin) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, {
        status: 204,
        headers: buildHeaders(corsOrigin)
      });
    }

    // Tolak permintaan browser lintas-domain yang tidak ada di ALLOWED_ORIGINS
    if (hasOriginHeader && !corsOrigin) {
      return jsonResponse({ ok: false, error: "Origin tidak diizinkan." }, 403, null);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    try {
      if (request.method === "GET" && (path === "/" || path === "/api/health")) {
        return await handleHealth(env, corsOrigin);
      }
      if (request.method === "POST" && path === "/api/login") {
        return await handleLogin(request, env, corsOrigin);
      }
      if (request.method === "GET" && path === "/api/status") {
        return await handleStatus(request, env, corsOrigin);
      }
      if (request.method === "POST" && path === "/api/publish") {
        return await handlePublish(request, env, corsOrigin);
      }
      return jsonResponse({ ok: false, error: "Endpoint tidak ditemukan." }, 404, corsOrigin);
    } catch (_err) {
      return jsonResponse({ ok: false, error: "Terjadi kendala internal pada layanan publikasi." }, 500, corsOrigin);
    }
  }
};
