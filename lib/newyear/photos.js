// lib/newyear/photos.js — the live photo wall of the party: guests send photos from their phone,
// the two TVs of the bar show them, guests browse them in the album, the organisers can take one down or erase it.
const crypto = require("crypto");
const { sbGet, sbWrite, storage, publicUrl } = require("./supabase");
const { requireAdmin } = require("./auth");

const BUCKET = "newyear-photos";
const TABLE = "newyear_photos";
const MAX_BYTES = 3 * 1024 * 1024;
const PURGE_FROM = Date.parse("2027-01-31T00:00:00+01:00"); // promised on the upload page
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The code printed in the QR on the TVs: only people in the bar can post.
function codeOk(got) {
  const want = process.env.NEWYEAR_PHOTO_CODE || "";
  const g = String(got || "");
  return want.length >= 8 && g.length === want.length && crypto.timingSafeEqual(Buffer.from(g), Buffer.from(want));
}
const uuid = (s) => (UUID.test(String(s || "")) ? String(s).toLowerCase() : null);
const small = (path) => path.replace(/\.jpg$/, "-s.jpg"); // the small version, for the grid of the album
const cleanName = (s) => (typeof s === "string" ? s.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 30) : "");
const out = (p) => ({ id: p.id, url: publicUrl(BUCKET, p.path), name: p.name || "", hidden: !!p.hidden, created_at: p.created_at });

function jpeg(s) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(s || ""));
  const bytes = m ? Buffer.from(m[1], "base64") : null;
  return bytes && bytes.length >= 1000 && bytes[0] === 0xff && bytes[1] === 0xd8 ? bytes : null;
}
// The browser shrinks the photo to a JPEG first; here it is only checked and stored.
function parseUpload(body) {
  const b = body && typeof body === "object" ? body : {};
  if (!codeOk(b.code)) return { status: 403, error: "Ce lien ne marche plus : rescanne le QR code sur l'écran du bar." };
  const bytes = jpeg(b.image), thumb = jpeg(b.thumb);
  if (!bytes) return { status: 400, error: "Cette photo n'a pas pu être lue. Essaie avec une autre." };
  if (bytes.length > MAX_BYTES) return { status: 413, error: "Photo trop lourde." };
  return { bytes, thumb: thumb && thumb.length <= 200 * 1024 ? thumb : null, device: uuid(b.device), name: cleanName(b.name) };
}

async function upload(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST attendu" });
  const p = parseUpload(req.body);
  if (p.error) return res.status(p.status).json({ error: p.error });
  try {
    const id = crypto.randomUUID(), path = `${id}.jpg`;
    const put = (to, bytes) => storage("POST", `object/${BUCKET}/${to}`, bytes, { "Content-Type": "image/jpeg", "x-upsert": "false", "Cache-Control": "max-age=86400" });
    const [, thumb] = await Promise.all([put(path, p.bytes), p.thumb ? put(small(path), p.thumb).then(() => true, () => false) : false]);
    await sbWrite("POST", TABLE, "", { id, path, name: p.name || null, device: p.device, thumb });
    return res.status(201).json({ ok: true });
  } catch (e) {
    console.error("newyear photo upload", e);
    return res.status(502).json({ error: "L'envoi n'a pas marché. Réessaie dans un instant." });
  }
}

// For the TVs and the organisers' page (admin key): the code for the QR, and the photos.
async function list(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!requireAdmin(req, res)) return;
  try {
    const all = String((req.query && req.query.all) || "") === "1";
    const rows = await sbGet(TABLE, `?select=*&order=created_at.asc${all ? "" : "&hidden=is.false"}`);
    return res.status(200).json({ code: process.env.NEWYEAR_PHOTO_CODE || null, photos: rows.map(out) });
  } catch (e) {
    console.error("newyear photos", e);
    return res.status(502).json({ error: "Photos indisponibles pour le moment." });
  }
}

// For the guests' phones (code of the QR): every photo on the screen, and which ones this phone sent.
// The numbers of the other phones are never given.
async function album(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST attendu" });
  const b = req.body || {}, me = uuid(b.device);
  if (!codeOk(b.code)) return res.status(403).json({ error: "Ce lien ne marche plus : rescanne le QR code sur l'écran du bar." });
  try {
    const rows = await sbGet(TABLE, "?select=id,path,thumb,device,created_at&hidden=is.false&order=created_at.asc");
    return res.status(200).json({ photos: rows.map((p) => ({ id: p.id, url: publicUrl(BUCKET, p.path), thumb: p.thumb ? publicUrl(BUCKET, small(p.path)) : null, mine: !!me && p.device === me, created_at: p.created_at })) });
  } catch (e) {
    console.error("newyear photo album", e);
    return res.status(502).json({ error: "Album indisponible pour le moment." });
  }
}

// The organisers' gallery (newyear27/galerie.html) is opened by a long private link. Only the fingerprint of its
// key is written here, so reading the code does not give the link.
const GALLERY_SHA256 = "79cce4bd2c80366edd2df3ad2a623e9d04a842f9a4b402a2831ff6ff7a2fdd07";
async function gallery(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST attendu" });
  const got = crypto.createHash("sha256").update(String((req.body || {}).key || "")).digest("hex");
  if (got !== GALLERY_SHA256) return res.status(403).json({ error: "Ce lien n'est pas le bon." });
  try {
    const rows = await sbGet(TABLE, "?select=id,path,thumb,created_at&hidden=is.false&order=created_at.asc");
    return res.status(200).json({ photos: rows.map((p) => ({ id: p.id, url: publicUrl(BUCKET, p.path), thumb: p.thumb ? publicUrl(BUCKET, small(p.path)) : null, created_at: p.created_at })) });
  } catch (e) {
    console.error("newyear photo gallery", e);
    return res.status(502).json({ error: "Album indisponible pour le moment." });
  }
}

// Files first, then the rows: a photo whose file is still there can always be found again.
async function erase(rows) {
  await storage("DELETE", `object/${BUCKET}`, JSON.stringify({ prefixes: rows.flatMap((r) => [r.path, small(r.path)]) }), { "Content-Type": "application/json" });
  await sbWrite("DELETE", TABLE, `?id=in.(${rows.map((r) => r.id).join(",")})`);
}

// Organisers' page: erases one photo for good.
async function remove(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST attendu" });
  if (!requireAdmin(req, res)) return;
  const id = uuid((req.body || {}).id);
  if (!id) return res.status(400).json({ error: "Photo introuvable." });
  try {
    const rows = await sbGet(TABLE, `?select=id,path&id=eq.${id}`);
    if (rows.length) await erase(rows);
    return res.status(200).json({ ok: true, erased: rows.length });
  } catch (e) {
    console.error("newyear photo delete", e);
    return res.status(502).json({ error: "Impossible pour le moment." });
  }
}

async function hide(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST attendu" });
  if (!requireAdmin(req, res)) return;
  const b = req.body || {};
  if (!UUID.test(String(b.id || ""))) return res.status(400).json({ error: "Photo introuvable." });
  try {
    await sbWrite("PATCH", TABLE, `?id=eq.${b.id}`, { hidden: b.hidden !== false });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("newyear photo hide", e);
    return res.status(502).json({ error: "Impossible pour le moment." });
  }
}

// Daily (Vercel cron). Does nothing before 31 January 2027, then erases every photo, files included.
async function purge(req, res) {
  const secret = process.env.CRON_SECRET || "";
  const auth = String(req.headers.authorization || "");
  const ok = secret.length >= 16 && auth.length === secret.length + 7 && crypto.timingSafeEqual(Buffer.from(auth), Buffer.from(`Bearer ${secret}`));
  if (!ok) return res.status(401).json({ error: "non autorisé" });
  if (Date.now() < PURGE_FROM) return res.status(200).json({ ok: true, purged: 0 });
  try {
    const rows = await sbGet(TABLE, "?select=id,path&limit=1000");
    for (let i = 0; i < rows.length; i += 100) await erase(rows.slice(i, i + 100));
    return res.status(200).json({ ok: true, purged: rows.length });
  } catch (e) {
    console.error("newyear photo purge", e);
    return res.status(502).json({ error: e.message });
  }
}
module.exports = { upload, list, album, gallery, hide, remove, purge, parseUpload, PURGE_FROM };
