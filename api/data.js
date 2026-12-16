const { DB_KEY, HttpError, redis, handler, asObject, requireAdmin, requireJson } = require("./_lib");

const MAX_BYTES = 3 * 1024 * 1024;
const ARRAYS = ["students", "payments", "notices", "attendance", "classes"];

/* Grava só se a revisão ainda for a mesma (evita dois aparelhos se sobrescreverem). */
const CAS = `
local cur = redis.call('GET', KEYS[1])
local rev = 0
if cur then rev = cjson.decode(cur).rev end
if rev ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
return 1`;

module.exports = handler(async (req, res) => {
  await requireAdmin(req);

  if (req.method === "GET") {
    const rec = asObject(await redis().get(DB_KEY));
    return res.json({ rev: rec?.rev || 0, data: rec?.data || null });
  }

  if (req.method === "PUT") {
    requireJson(req);
    const { rev, data } = req.body || {};
    if (!Number.isInteger(rev) || rev < 0) throw new HttpError(400, "Revisão inválida.");
    if (!data || typeof data !== "object" || ARRAYS.some((k) => !Array.isArray(data[k])) || typeof data.settings !== "object")
      throw new HttpError(400, "Dados inválidos.");
    const payload = JSON.stringify({ rev: rev + 1, data });
    if (payload.length > MAX_BYTES) throw new HttpError(413, "Dados grandes demais.");
    const ok = await redis().eval(CAS, [DB_KEY], [String(rev), payload]);
    if (Number(ok) !== 1) throw new HttpError(409, "Os dados foram alterados em outro aparelho.");
    return res.json({ rev: rev + 1 });
  }

  throw new HttpError(405, "Método não permitido.");
});
