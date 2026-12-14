// /api/license — the single server-side entry point for the Boo! licence system.
//
// The desktop launcher and the website dashboard both call this endpoint. The
// Supabase service-role key never leaves this function, so neither the binary
// nor the browser ever holds database credentials.
//
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   SUPABASE_URL                 https://xxxx.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY    service_role key (never expose client-side)
//   ADMIN_TOKEN                  long random string shared with keygen.bat
//   SESSION_SECRET               long random string used to sign session tokens

const crypto = require("node:crypto");

const PLANS = {
  "1D": { seconds: 86400, label: "1 Day" },
  "3D": { seconds: 3 * 86400, label: "3 Days" },
  "1W": { seconds: 7 * 86400, label: "1 Week" },
  "1M": { seconds: 30 * 86400, label: "1 Month" },
  "3M": { seconds: 90 * 86400, label: "3 Months" },
  "LT": { seconds: 0, label: "Lifetime" },
};

const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const SESSION_SECRET = process.env.SESSION_SECRET || "";

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
function reply(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Admin-Token");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.end(JSON.stringify(body));
}

function fail(res, status, code, message) {
  reply(res, status, { ok: false, code, error: message });
}

function readBody(req) {
  if (req.body && typeof req.body === "object") return Promise.resolve(req.body);
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 64 * 1024) reject(new Error("Body too large"));
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

async function supabase(path, options = {}) {
  if (!SUPABASE_URL || !SERVICE_KEY) {
    throw new Error("Supabase is not configured");
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      Prefer: options.prefer || "return=representation",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const detail = data && (data.message || data.error_description || data.error);
    throw new Error(detail || `Supabase ${res.status}`);
  }
  return data;
}

function normaliseKey(value) {
  return String(value || "")
    .replace(/\s+/g, "")
    .toUpperCase();
}

// Account names are stored lowercase with collapsed whitespace so "John" and
// " john " count as the same owner. A key binds to the first account + HWID
// that redeems it; a different username on the same PC is rejected.
function normaliseAccount(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function suffixOf(key) {
  const parts = key.split("-");
  return parts[parts.length - 1] || key.slice(-4);
}

function randomChunk(length = 4) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

function makeKey(plan) {
  return `BOO-${plan}-${randomChunk()}-${randomChunk()}-${randomChunk()}`;
}

function b64url(input) {
  return Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(input) {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  return Buffer.from(input.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64").toString("utf8");
}

function signSession(payload) {
  const body = b64url(JSON.stringify(payload));
  const mac = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${body}.${mac}`;
}

function verifySession(token) {
  if (!token || !token.includes(".")) return null;
  const [body, mac] = token.split(".");
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const a = Buffer.from(mac || "");
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(fromB64url(body));
  } catch {
    return null;
  }
}

function isAdmin(req) {
  const provided = req.headers["x-admin-token"];
  if (!ADMIN_TOKEN || !provided) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(ADMIN_TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function expiryUnix(row) {
  if (!row.expires_at) return 0;
  const ms = Date.parse(row.expires_at);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
}

function isExpired(row) {
  return row.expires_at ? Date.now() >= Date.parse(row.expires_at) : false;
}

async function fetchLicense(key) {
  const rows = await supabase(
    `licenses?license_key=eq.${encodeURIComponent(key)}&select=*&limit=1`
  );
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

async function patchLicense(id, patch) {
  const rows = await supabase(`licenses?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

async function logEvent(licenseId, event, detail) {
  try {
    await supabase("license_events", {
      method: "POST",
      prefer: "return=minimal",
      body: JSON.stringify({ license_id: licenseId, event, detail: detail || null }),
    });
  } catch {
    // Events are best-effort; never fail an activation over telemetry.
  }
}

function clientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length) return fwd.split(",")[0].trim();
  return req.socket ? req.socket.remoteAddress || null : null;
}

// ---------------------------------------------------------------------------
// Public actions
// ---------------------------------------------------------------------------
async function activate(req, res, body) {
  const key = normaliseKey(body.key);
  const hwid = String(body.hwid || "").slice(0, 128);
  const account = normaliseAccount(body.user);
  if (!key) return fail(res, 400, "missing_key", "Enter a license key.");
  if (!hwid) return fail(res, 400, "missing_hwid", "This PC could not be identified.");
  if (!account) return fail(res, 400, "missing_user", "Enter the account username that will own this key.");
  if (account.length < 3 || account.length > 32) {
    return fail(res, 400, "bad_user", "Username must be between 3 and 32 characters.");
  }

  let row = await fetchLicense(key);
  if (!row) return fail(res, 404, "not_found", "That key does not exist. Check it for typos.");
  if (row.status === "blocked") {
    await logEvent(row.id, "activate_blocked", clientIp(req));
    return fail(res, 403, "blocked", "This key has been blocked. Contact support.");
  }
  if (isExpired(row)) {
    await logEvent(row.id, "activate_expired", clientIp(req));
    return fail(res, 403, "expired", "This key has expired. Renew it from the website.");
  }

  const boundAccount = normaliseAccount(row.account);

  if (!row.hwid) {
    // First activation binds the key to this machine AND this account.
    row = await patchLicense(row.id, {
      hwid,
      account,
      activated_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
      last_ip: clientIp(req),
    });
    await logEvent(row.id, "activated", `${hwid} account=${account}`);
  } else if (row.hwid !== hwid) {
    await logEvent(row.id, "hwid_mismatch", `${row.hwid} != ${hwid}`);
    return fail(
      res,
      403,
      "hwid_mismatch",
      "This key is already bound to another PC. Open the dashboard or contact support to reset it."
    );
  } else if (boundAccount && boundAccount !== account) {
    await logEvent(row.id, "account_mismatch", `${boundAccount} != ${account}`);
    return fail(
      res,
      403,
      "account_mismatch",
      "This key is already bound to another account. Sign in with the account that redeemed it."
    );
  } else {
    // Same PC and same owner (or a legacy row created before account binding):
    // claim the account on legacy rows and refresh timestamps.
    const patch = {
      last_seen_at: new Date().toISOString(),
      last_ip: clientIp(req),
    };
    if (!boundAccount) patch.account = account;
    row = await patchLicense(row.id, patch);
    if (!boundAccount) await logEvent(row.id, "account_bound", account);
  }

  const lifetime = row.plan === "LT";
  let expiresUnix = expiryUnix(row);
  if (!lifetime && !row.expires_at) {
    // Plans start counting down once the key is used for the first time.
    const seconds = (PLANS[row.plan] || PLANS["1D"]).seconds;
    const when = new Date(Date.now() + seconds * 1000).toISOString();
    row = await patchLicense(row.id, { expires_at: when });
    expiresUnix = Math.floor(Date.parse(when) / 1000);
  }

  const token = signSession({ k: key, h: hwid, u: account, exp: lifetime ? 0 : expiresUnix });
  return reply(res, 200, {
    ok: true,
    token,
    plan: row.plan,
    suffix: suffixOf(key),
    user: account,
    expires_unix: lifetime ? 0 : expiresUnix,
    lifetime,
  });
}

async function session(req, res, body) {
  const token = String(body.token || "");
  const hwid = String(body.hwid || "").slice(0, 128);
  const account = normaliseAccount(body.user);
  const payload = verifySession(token);
  if (!payload) return fail(res, 401, "bad_token", "Saved session is invalid. Enter your key again.");
  if (!payload.u) return fail(res, 401, "bad_token", "Saved session is outdated. Enter your key again.");
  if (payload.h !== hwid) return fail(res, 403, "hwid_mismatch", "This session belongs to another PC.");
  if (payload.u !== account) return fail(res, 403, "account_mismatch", "This session belongs to another account.");

  const row = await fetchLicense(payload.k);
  if (!row) return fail(res, 404, "not_found", "License no longer exists.");
  if (row.status === "blocked") return fail(res, 403, "blocked", "This key has been blocked.");
  if (isExpired(row)) return fail(res, 403, "expired", "This key has expired.");
  if (row.hwid && row.hwid !== hwid) {
    return fail(res, 403, "hwid_mismatch", "This key is bound to another PC.");
  }
  const boundAccount = normaliseAccount(row.account);
  if (boundAccount && boundAccount !== account) {
    return fail(res, 403, "account_mismatch", "This key is bound to another account.");
  }
  if (!boundAccount) {
    // Legacy row: stamp the account that owns the signed session.
    await patchLicense(row.id, { account });
  }

  await patchLicense(row.id, { last_seen_at: new Date().toISOString(), last_ip: clientIp(req) });

  const lifetime = row.plan === "LT";
  return reply(res, 200, {
    ok: true,
    token: signSession({ k: payload.k, h: hwid, u: account, exp: lifetime ? 0 : expiryUnix(row) }),
    plan: row.plan,
    suffix: suffixOf(payload.k),
    user: account,
    expires_unix: lifetime ? 0 : expiryUnix(row),
    lifetime,
  });
}

async function lookup(req, res, body) {
  const key = normaliseKey(body.key);
  if (!key) return fail(res, 400, "missing_key", "Enter your license key.");

  const row = await fetchLicense(key);
  if (!row) return fail(res, 404, "not_found", "That key does not exist. Check it for typos.");

  const hwid = row.hwid || "";
  const masked = hwid.length > 8 ? `${hwid.slice(0, 4)}…${hwid.slice(-4)}` : hwid;
  return reply(res, 200, {
    ok: true,
    key: key,
    suffix: suffixOf(key),
    plan: row.plan,
    plan_label: (PLANS[row.plan] || {}).label || row.plan,
    status: row.status,
    expires_unix: expiryUnix(row),
    lifetime: row.plan === "LT",
    activated: Boolean(row.activated_at),
    hwid: masked,
    account: row.account ? String(row.account).slice(0, 1) + "***" : "",
    last_seen_at: row.last_seen_at,
    note: row.note || "",
  });
}

async function launcher(req, res) {
  const rows = await supabase(
    "launcher_releases?published=eq.true&select=version,file_url,sha256,notes,mandatory,created_at&order=created_at.desc&limit=1"
  );
  if (!Array.isArray(rows) || !rows.length) {
    return reply(res, 200, { ok: false, error: "No launcher release has been published yet." });
  }
  const row = rows[0];
  return reply(res, 200, {
    ok: true,
    version: row.version,
    file_url: row.file_url,
    sha256: row.sha256 || "",
    notes: row.notes || "",
    mandatory: Boolean(row.mandatory),
  });
}

// ---------------------------------------------------------------------------
// Admin actions (called by keygen.bat with X-Admin-Token)
// ---------------------------------------------------------------------------
async function adminCreate(req, res, body) {
  const plan = String(body.plan || "").toUpperCase();
  if (!PLANS[plan]) return fail(res, 400, "bad_plan", "Plan must be one of 1D,3D,1W,1M,3M,LT.");
  const count = Math.max(1, Math.min(100, Number(body.count) || 1));
  const note = body.note ? String(body.note).slice(0, 200) : null;

  const rows = [];
  const keys = [];
  const seen = new Set();
  for (let i = 0; i < count; i += 1) {
    let key = makeKey(plan);
    while (seen.has(key)) key = makeKey(plan);
    seen.add(key);
    keys.push(key);
    rows.push({ license_key: key, plan, status: "active", note });
  }

  const inserted = await supabase("licenses?select=*", {
    method: "POST",
    body: JSON.stringify(rows),
  });

  return reply(res, 200, {
    ok: true,
    plan,
    label: PLANS[plan].label,
    keys: (inserted || []).map((r) => r.license_key),
  });
}

async function adminExtend(req, res, body) {
  const key = normaliseKey(body.key);
  const days = Math.max(1, Math.min(3650, Number(body.days) || 30));
  const row = await fetchLicense(key);
  if (!row) return fail(res, 404, "not_found", "Key not found.");
  if (row.plan === "LT") return fail(res, 400, "lifetime", "Lifetime keys never expire.");

  const anchor = row.expires_at && Date.parse(row.expires_at) > Date.now()
    ? Date.parse(row.expires_at)
    : Date.now();
  const when = new Date(anchor + days * 86400 * 1000).toISOString();
  const updated = await patchLicense(row.id, { expires_at: when });
  await logEvent(row.id, "extended", `+${days}d -> ${when}`);

  return reply(res, 200, {
    ok: true,
    key,
    days,
    expires_unix: expiryUnix(updated || { expires_at: when }),
    expires_at: when,
  });
}

async function adminBlock(req, res, body) {
  const key = normaliseKey(body.key);
  const row = await fetchLicense(key);
  if (!row) return fail(res, 404, "not_found", "Key not found.");
  await patchLicense(row.id, { status: "blocked" });
  await logEvent(row.id, "blocked", "admin");
  return reply(res, 200, { ok: true, key, status: "blocked" });
}

async function adminUnblock(req, res, body) {
  const key = normaliseKey(body.key);
  const row = await fetchLicense(key);
  if (!row) return fail(res, 404, "not_found", "Key not found.");
  await patchLicense(row.id, { status: "active" });
  await logEvent(row.id, "unblocked", "admin");
  return reply(res, 200, { ok: true, key, status: "active" });
}

async function adminResetHwid(req, res, body) {
  const key = normaliseKey(body.key);
  const row = await fetchLicense(key);
  if (!row) return fail(res, 404, "not_found", "Key not found.");
  // Full unbind: the next activation may pick a new PC and a new account.
  await patchLicense(row.id, { hwid: null, account: null, activated_at: null });
  await logEvent(row.id, "hwid_reset", "admin");
  return reply(res, 200, { ok: true, key, hwid: null, account: null });
}

async function adminList(req, res, body) {
  const term = String(body.query || "").trim();
  const filter = term ? `&license_key=ilike.*${encodeURIComponent(term)}*` : "";
  const rows = await supabase(
    `licenses?select=license_key,plan,status,hwid,account,expires_at,activated_at,last_seen_at,note,created_at&order=created_at.desc&limit=200${filter}`
  );
  return reply(res, 200, { ok: true, licenses: rows || [] });
}

async function adminRelease(req, res, body) {
  const version = String(body.version || "").trim();
  const file_url = String(body.file_url || "").trim();
  if (!version || !file_url) {
    return fail(res, 400, "missing_fields", "version and file_url are required.");
  }
  const row = {
    version,
    file_url,
    sha256: body.sha256 ? String(body.sha256) : null,
    notes: body.notes ? String(body.notes).slice(0, 500) : null,
    mandatory: Boolean(body.mandatory),
    published: true,
  };
  const inserted = await supabase("launcher_releases?select=*", {
    method: "POST",
    body: JSON.stringify(row),
  });
  return reply(res, 200, { ok: true, release: inserted && inserted[0] });
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------
module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") return reply(res, 200, { ok: true });
  if (req.method !== "POST") return fail(res, 405, "method", "Use POST.");

  let body;
  try {
    body = await readBody(req);
  } catch (err) {
    return fail(res, 400, "bad_body", err.message || "Invalid request body.");
  }

  const action = String(body.action || "").toLowerCase();

  try {
    switch (action) {
      case "activate":
        return await activate(req, res, body);
      case "session":
        return await session(req, res, body);
      case "lookup":
        return await lookup(req, res, body);
      case "launcher":
        return await launcher(req, res, body);
      default:
        break;
    }

    if (action.startsWith("admin_")) {
      if (!isAdmin(req)) return fail(res, 401, "unauthorized", "Invalid admin token.");
      switch (action) {
        case "admin_create":
          return await adminCreate(req, res, body);
        case "admin_extend":
          return await adminExtend(req, res, body);
        case "admin_block":
          return await adminBlock(req, res, body);
        case "admin_unblock":
          return await adminUnblock(req, res, body);
        case "admin_reset_hwid":
          return await adminResetHwid(req, res, body);
        case "admin_list":
          return await adminList(req, res, body);
        case "admin_release":
          return await adminRelease(req, res, body);
        default:
          return fail(res, 404, "unknown_action", "Unknown admin action.");
      }
    }

    return fail(res, 400, "unknown_action", "Unknown action.");
  } catch (err) {
    console.error("[license]", action, err);
    return fail(res, 500, "server", "Licence service error. Try again in a moment.");
  }
};
