// lib/newyear/tickets.js — handlers behind /api/newyear/<route>.
const { sbGet, sbWrite } = require("./supabase");
const { requireAdmin } = require("./auth");
const ha = require("./helloasso");

const PRICE_CENTS = 3500;
const MAX_PLACES = 10;
const SALES_END = Date.parse("2026-12-28T00:00:00+01:00"); // last day is the 27th, until 23:59
const PAGE_URL = () => process.env.NEWYEAR_PAGE_URL || "https://leverculsec.com/NewYear27";
const TABLE = "newyear_tickets";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const clean = (s) => (typeof s === "string" ? s.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim() : "");
const person = (p) => ({ first_name: clean(p && p.first_name), last_name: clean(p && p.last_name) });
const validName = (s) => s.length >= 1 && s.length <= 60 && /\p{L}/u.test(s);

// Returns { error } or { ticket }. The price always comes from here, never from the browser.
function parseOrder(body) {
  const b = body && typeof body === "object" ? body : {};
  const buyer = person(b);
  const email = clean(b.email).toLowerCase();
  const guests = Array.isArray(b.guests) ? b.guests.map(person) : [];
  if (!validName(buyer.first_name) || !validName(buyer.last_name)) return { error: "Indique ton prénom et ton nom." };
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: "Cet e-mail n'a pas l'air correct." };
  if (guests.length > MAX_PLACES - 1) return { error: `${MAX_PLACES} places maximum par commande.` };
  if (guests.some((g) => !validName(g.first_name) || !validName(g.last_name))) return { error: "Indique le prénom et le nom de chaque personne." };
  const places = 1 + guests.length;
  return { ticket: { ...buyer, email, guests, places, total_cents: places * PRICE_CENTS } };
}

async function verify(ticket) {
  if (ticket.status !== "pending" || !ticket.checkout_id) return ticket;
  const intent = await ha.getCheckout(ticket.checkout_id);
  if (!ha.isPaid(intent, ticket)) return ticket;
  const paid = { status: "paid", ha_order_id: intent.order.id, paid_at: new Date(Date.parse(intent.order.date) || Date.now()).toISOString() };   // the real time of the payment, even when it is only seen later
  await sbWrite("PATCH", TABLE, `?id=eq.${ticket.id}&status=eq.pending`, paid);
  return { ...ticket, ...paid };
}

async function checkout(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST attendu" });
  if (Date.now() >= SALES_END) return res.status(403).json({ error: "Les préventes sont terminées." });
  if (!ha.configured()) return res.status(503).json({ error: "Le paiement n'est pas encore ouvert. Reviens un peu plus tard." });
  const { error, ticket } = parseOrder(req.body);
  if (error) return res.status(400).json({ error });
  let row;
  try {
    [row] = await sbWrite("POST", TABLE, "", { ...ticket, sandbox: ha.isSandbox() });
    const intent = await ha.createCheckout({
      ticket: row,
      itemName: `Nouvel An Bière Leverculsec, ${row.places} place${row.places > 1 ? "s" : ""}`,
      pageUrl: PAGE_URL(),
    });
    if (!intent || !intent.id || !intent.redirectUrl) throw new Error("HelloAsso: no redirectUrl");
    // Saved before the buyer leaves: without this id the payment could not be matched to the ticket
    await sbWrite("PATCH", TABLE, `?id=eq.${row.id}`, { checkout_id: intent.id });
    return res.status(201).json({ redirect_url: intent.redirectUrl });
  } catch (e) {
    console.error("newyear checkout", e);
    if (row) await sbWrite("PATCH", TABLE, `?id=eq.${row.id}`, { status: "cancelled" }).catch(() => {});
    return res.status(502).json({ error: "HelloAsso ne répond pas. Tu n'as rien payé, réessaie dans un instant." });
  }
}

async function status(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const id = String((req.query && req.query.id) || "");
  if (!UUID.test(id)) return res.status(400).json({ error: "Commande introuvable." });
  try {
    const [row] = await sbGet(TABLE, `?id=eq.${id}&select=*`);
    if (!row) return res.status(404).json({ error: "Commande introuvable." });
    const t = await verify(row).catch((e) => { console.error("newyear verify", e); return row; });
    const names = [t, ...t.guests].map((p) => `${p.first_name} ${p.last_name}`);
    return res.status(200).json({ status: t.status, places: t.places, total_cents: t.total_cents, names });
  } catch (e) {
    console.error("newyear status", e);
    return res.status(502).json({ error: "Vérification impossible pour le moment." });
  }
}

// Guest list for the organisers. Opening it also settles payments whose buyer never came back to the page.
async function list(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!requireAdmin(req, res)) return;
  try {
    const rows = await sbGet(TABLE, `?sandbox=is.${ha.isSandbox()}&status=in.(pending,paid)&select=*&order=created_at.asc`);
    const out = [];
    let unchecked = 0;
    for (const row of rows) {
      out.push(await verify(row).catch((e) => { console.error("newyear verify", e); unchecked++; return row; }));
    }
    const paid = out.filter((t) => t.status === "paid");
    return res.status(200).json({
      places: paid.reduce((n, t) => n + t.places, 0),
      total_cents: paid.reduce((n, t) => n + t.total_cents, 0),
      unchecked,
      tickets: paid.map(({ first_name, last_name, email, guests, places, paid_at }) => ({ first_name, last_name, email, guests, places, paid_at })),
    });
  } catch (e) {
    console.error("newyear list", e);
    return res.status(502).json({ error: "Liste indisponible pour le moment." });
  }
}
module.exports = { checkout, status, list, parseOrder, SALES_END, PRICE_CENTS };
