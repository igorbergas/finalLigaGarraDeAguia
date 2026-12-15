const {
  HttpError, redis, handler, hashPassword, safeEqual, makeCookie, clearCookie,
  sessionUser, getAdmins, saveAdmins, requireAdmin, requireJson,
} = require("./_lib");

const normUser = (u) => String(u || "").trim().toLowerCase();
const publicAdmin = (a) => ({ name: a.name, user: a.user, created: a.created });

function validateNew({ name, user, pass }) {
  if (String(name || "").trim().length < 2) return "Informe o nome do administrador.";
  if (!/^[a-z0-9._-]{3,20}$/.test(normUser(user)))
    return "Usuário: 3 a 20 caracteres, só letras, números, ponto, hífen ou _.";
  if (typeof pass !== "string" || pass.length < 6 || pass.length > 200)
    return "A senha precisa ter pelo menos 6 caracteres.";
  return "";
}

/* Limite de tentativas de login por IP: 8 a cada 5 minutos. */
async function rateLimit(req) {
  const ip = String(req.headers["x-forwarded-for"] || "ip").split(",")[0].trim();
  const key = `liga:rl:${ip}`;
  const n = await redis().incr(key);
  if (n === 1) await redis().expire(key, 300);
  if (n > 8) throw new HttpError(429, "Muitas tentativas. Aguarde alguns minutos.");
  return key;
}

const DUMMY = hashPassword("dummy-password");

module.exports = handler(async (req, res) => {
  if (req.method === "GET") {
    const admins = await getAdmins();
    const u = sessionUser(req);
    const me = u && admins.find((a) => a.user === u);
    return res.json({ setupNeeded: admins.length === 0, user: me ? publicAdmin(me) : null });
  }
  if (req.method !== "POST") throw new HttpError(405, "Método não permitido.");
  requireJson(req);
  const b = req.body || {};

  if (b.action === "setup") {
    if ((await getAdmins()).length) throw new HttpError(403, "O administrador inicial já foi criado.");
    const code = process.env.SETUP_CODE;
    if (!code) throw new HttpError(500, "SETUP_CODE não configurado na Vercel.");
    if (!safeEqual(b.code || "", code)) throw new HttpError(403, "Código de instalação incorreto.");
    const err = validateNew(b);
    if (err) throw new HttpError(400, err);
    const admin = { name: b.name.trim(), user: normUser(b.user), ...hashPassword(b.pass), created: new Date().toISOString().slice(0, 10) };
    await saveAdmins([admin]);
    res.setHeader("Set-Cookie", makeCookie(admin.user));
    return res.json({ user: publicAdmin(admin) });
  }

  if (b.action === "login") {
    const rlKey = await rateLimit(req);
    const admin = (await getAdmins()).find((a) => a.user === normUser(b.user));
    const pass = typeof b.pass === "string" ? b.pass : "";
    const h = hashPassword(pass.slice(0, 200), (admin || DUMMY).salt);
    if (!admin || !safeEqual(h.hash, admin.hash)) throw new HttpError(401, "Usuário ou senha incorretos");
    await redis().del(rlKey);
    res.setHeader("Set-Cookie", makeCookie(admin.user));
    return res.json({ user: publicAdmin(admin) });
  }

  if (b.action === "logout") {
    res.setHeader("Set-Cookie", clearCookie());
    return res.json({ ok: true });
  }

  /* A partir daqui é preciso estar logado */
  const me = await requireAdmin(req);

  if (b.action === "list_admins") return res.json({ admins: (await getAdmins()).map(publicAdmin) });

  if (b.action === "add_admin") {
    const err = validateNew(b);
    if (err) throw new HttpError(400, err);
    const list = await getAdmins();
    if (list.some((a) => a.user === normUser(b.user))) throw new HttpError(400, "Esse usuário já existe.");
    list.push({ name: b.name.trim(), user: normUser(b.user), ...hashPassword(b.pass), created: new Date().toISOString().slice(0, 10) });
    await saveAdmins(list);
    return res.json({ admins: list.map(publicAdmin) });
  }

  if (b.action === "remove_admin") {
    const list = await getAdmins();
    const target = normUser(b.user);
    if (list.length <= 1 || target === me.user || !list.some((a) => a.user === target))
      throw new HttpError(400, "Não é possível remover este administrador");
    const next = list.filter((a) => a.user !== target);
    await saveAdmins(next);
    return res.json({ admins: next.map(publicAdmin) });
  }

  if (b.action === "change_password") {
    if (typeof b.next !== "string" || b.next.length < 6 || b.next.length > 200)
      throw new HttpError(400, "A nova senha precisa ter pelo menos 6 caracteres.");
    const h = hashPassword(String(b.current || "").slice(0, 200), me.salt);
    if (!safeEqual(h.hash, me.hash)) throw new HttpError(400, "Senha atual incorreta");
    const list = (await getAdmins()).map((a) => (a.user === me.user ? { ...a, ...hashPassword(b.next) } : a));
    await saveAdmins(list);
    return res.json({ ok: true });
  }

  throw new HttpError(400, "Ação desconhecida.");
});
