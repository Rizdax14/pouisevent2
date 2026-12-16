// lib/newyear/helloasso.js — HelloAsso Checkout (API v5) for the New Year's Eve tickets.
const ORG = () => process.env.HELLOASSO_ORG || "biere-leverculsec";
const isSandbox = () => process.env.HELLOASSO_SANDBOX === "1";
const base = () => (isSandbox() ? "https://api.helloasso-sandbox.com" : "https://api.helloasso.com");
const configured = () => !!(process.env.HELLOASSO_CLIENT_ID && process.env.HELLOASSO_CLIENT_SECRET);

let cached = null; // HelloAsso limits how many tokens can be requested: one is reused while the function is warm
async function token() {
  if (cached && cached.until > Date.now()) return cached.value;
  const r = await fetch(base() + "/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: process.env.HELLOASSO_CLIENT_ID,
      client_secret: process.env.HELLOASSO_CLIENT_SECRET,
    }).toString(),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`HelloAsso token ${r.status}`);
  cached = { value: j.access_token, until: Date.now() + Math.max(0, Number(j.expires_in || 0) - 120) * 1000 };
  return cached.value;
}

async function call(method, path, body) {
  const r = await fetch(`${base()}/v5/organizations/${encodeURIComponent(ORG())}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await token()}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  if (!r.ok) {
    if (r.status === 401) cached = null;
    const e = new Error(`HelloAsso ${r.status}: ${text.slice(0, 300)}`);
    e.status = r.status;
    throw e;
  }
  return text ? JSON.parse(text) : null;
}

async function createCheckout({ ticket, itemName, pageUrl }) {
  const body = {
    totalAmount: ticket.total_cents,
    initialAmount: ticket.total_cents,
    itemName,
    backUrl: `${pageUrl}?retour=1`,
    errorUrl: `${pageUrl}?billet=${ticket.id}&erreur=1`,
    returnUrl: `${pageUrl}?billet=${ticket.id}`,
    containsDonation: false,
    payer: { firstName: ticket.first_name, lastName: ticket.last_name, email: ticket.email },
    metadata: { nye_ticket_id: ticket.id },
  };
  try {
    return await call("POST", "/checkout-intents", body);
  } catch (e) {
    // HelloAsso has strict rules on payer names: the buyer can type them on its page instead
    if (e.status !== 400) throw e;
    return call("POST", "/checkout-intents", { ...body, payer: { email: ticket.email } });
  }
}
const getCheckout = (id) => call("GET", `/checkout-intents/${id}`);

// HelloAsso attaches an order to the checkout only once the payment is accepted.
function isPaid(intent, ticket) {
  const order = intent && intent.order;
  if (!order) return false;
  if ((order.payments || []).some((p) => /refus|cancel|refund/i.test(p.state || ""))) return false;
  const meta = intent.metadata && intent.metadata.nye_ticket_id;
  if (meta && meta !== ticket.id) return false;
  const total = order.amount && order.amount.total;
  return typeof total !== "number" || total >= ticket.total_cents;
}
module.exports = { configured, isSandbox, createCheckout, getCheckout, isPaid, _reset: () => { cached = null; } };
