/* Utilidades compartilhadas das funções da Vercel (arquivos com _ não viram rota). */
const crypto = require("crypto");
const { Redis } = require("@upstash/redis");

const DB_KEY = "liga:db";
const ADMINS_KEY = "liga:admins";
const COOKIE = "liga_session";
const SESSION_SECONDS = 60 * 60 * 24 * 7; // 7 dias

let client = null;
function redis() {
  if (client) return client;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new HttpError(500, "Banco de dados não configurado na Vercel.");
  client = new Redis({ url, token });
  return client;
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new HttpError(500, "SESSION_SECRET não configurada (mínimo 16 caracteres).");
  return s;
}

const b64u = (buf) => Buffer.from(buf).toString("base64url");
const hmac = (text) => crypto.createHmac("sha256", secret()).update(text).digest("base64url");
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/* Senhas: scrypt com sal aleatório. Nunca guardamos a senha em texto. */
function hashPassword(pass, saltB64) {
  const salt = saltB64 ? Buffer.from(saltB64, "base64") : crypto.randomBytes(16);
  const hash = crypto.scryptSync(pass, salt, 64).toString("base64");
  return { salt: salt.toString("base64"), hash };
}

/* Sessão: cookie assinado (HMAC), HttpOnly, só trafega por HTTPS. */
function makeCookie(user) {
  const payload = b64u(JSON.stringify({ u: user, exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS }));
  return `${COOKIE}=${payload}.${hmac(payload)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_SECONDS}`;
}
const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

function sessionUser(req) {
  const raw = (req.headers.cookie || "")
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(COOKIE + "="));
  if (!raw) return null;
  const [payload, sig] = raw.slice(COOKIE.length + 1).split(".");
  if (!payload || !sig || !safeEqual(sig, hmac(payload))) return null;
  try {
    const { u, exp } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return exp > Date.now() / 1000 ? u : null;
  } catch {
    return null;
  }
}

/* Valores gravados via eval podem voltar como texto; normaliza para objeto. */
const asObject = (v) => {
  if (typeof v === "string") {
    try {
      return JSON.parse(v);
    } catch {
      return null;
    }
  }
  return v ?? null;
};

async function getAdmins() {
  const list = asObject(await redis().get(ADMINS_KEY));
  return Array.isArray(list) ? list : [];
}
const saveAdmins = (list) => redis().set(ADMINS_KEY, list);

/* Exige sessão válida E que o administrador ainda exista (remoção vale na hora). */
async function requireAdmin(req) {
  const user = sessionUser(req);
  const admin = user && (await getAdmins()).find((a) => a.user === user);
  if (!admin) throw new HttpError(401, "Sessão expirada. Entre novamente.");
  return admin;
}

function requireJson(req) {
  if (!String(req.headers["content-type"] || "").includes("application/json"))
    throw new HttpError(415, "Requisição inválida.");
}

function handler(fn) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      await fn(req, res);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500 && !(e instanceof HttpError)) console.error(e);
      res.status(status).json({ error: status === 500 && !(e instanceof HttpError) ? "Erro interno do servidor." : e.message });
    }
  };
}

module.exports = {
  DB_KEY, ADMINS_KEY, HttpError, redis, handler, asObject,
  hashPassword, safeEqual, makeCookie, clearCookie, sessionUser,
  getAdmins, saveAdmins, requireAdmin, requireJson,
};
