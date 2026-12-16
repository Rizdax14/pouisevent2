// Tests of the New Year's Eve ticketing with a fake Supabase and a fake HelloAsso (no network).
const test = require("node:test");
const assert = require("node:assert");
process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_dummy";
process.env.INSTA_ADMIN_KEY = "test-admin-key-123456";
const { checkout, status, list, SALES_END } = require("./lib/newyear/tickets");
const ha = require("./lib/newyear/helloasso");

const ID = "11111111-2222-4333-8444-555555555555";
const KEY = { "x-insta-admin-key": "test-admin-key-123456" };
const realFetch = global.fetch, realNow = Date.now, realError = console.error;
let row, intent, posts, refuseNames, haDown;

function mockRes() {
  const r = { code: 200, body: null, setHeader() {}, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; } };
  return r;
}
const reply = (code, body) => ({ ok: code < 400, status: code, json: async () => body, text: async () => JSON.stringify(body) });
async function run(fn, req) { const res = mockRes(); await fn({ headers: {}, query: {}, ...req }, res); return res; }

test.beforeEach(() => {
  process.env.HELLOASSO_CLIENT_ID = "id"; process.env.HELLOASSO_CLIENT_SECRET = "secret";
  ha._reset(); row = null; posts = []; refuseNames = haDown = false;
  intent = { id: 77, redirectUrl: "https://www.helloasso.com/pay/77" };
  Date.now = () => SALES_END - 1000; console.error = () => {};
  global.fetch = async (url, opts = {}) => {
    const u = String(url), body = opts.body && opts.body.startsWith("{") ? JSON.parse(opts.body) : null;
    if (u.includes("/oauth2/token")) return reply(200, { access_token: "T", expires_in: 1800 });
    if (u.includes("api.helloasso.com")) {
      if (haDown) return reply(500, {});
      if (opts.method === "POST") { posts.push(body); if (refuseNames && body.payer.firstName) return reply(400, { message: "firstName" }); }
      return reply(200, intent);
    }
    if (opts.method === "POST") { row = { id: ID, status: "pending", checkout_id: null, ...body }; return reply(201, [row]); }
    if (opts.method === "PATCH") { Object.assign(row, body); return reply(200, [row]); }
    return reply(200, row ? [row] : []);
  };
});
test.afterEach(() => { global.fetch = realFetch; Date.now = realNow; console.error = realError; });

const order = { first_name: "Léa", last_name: "Martin", email: "Lea@Example.com", guests: [{ first_name: "Tom", last_name: "Roux" }], total_cents: 1 };

test("checkout: the server sets the price and sends the buyer to HelloAsso", async () => {
  const res = await run(checkout, { method: "POST", body: order });
  assert.strictEqual(res.code, 201);
  assert.strictEqual(res.body.redirect_url, intent.redirectUrl);
  assert.strictEqual(posts[0].totalAmount, 7000);
  assert.strictEqual(posts[0].metadata.nye_ticket_id, ID);
  assert.strictEqual(row.checkout_id, 77);
  assert.strictEqual(row.email, "lea@example.com");
});

test("checkout: bad input is refused before anything is stored", async () => {
  for (const bad of [{}, { ...order, email: "nope" }, { ...order, last_name: " " }, { ...order, guests: [{ first_name: "Tom" }] }, { ...order, guests: Array(10).fill(order) }]) {
    assert.strictEqual((await run(checkout, { method: "POST", body: bad })).code, 400);
  }
  assert.strictEqual(row, null);
});

test("checkout: closed from 25 December, and while the keys are missing", async () => {
  Date.now = () => SALES_END;
  assert.strictEqual((await run(checkout, { method: "POST", body: order })).code, 403);
  Date.now = () => SALES_END - 1000; delete process.env.HELLOASSO_CLIENT_SECRET;
  assert.strictEqual((await run(checkout, { method: "POST", body: order })).code, 503);
  assert.strictEqual(row, null);
});

test("checkout: a refused payer name is retried without the name", async () => {
  refuseNames = true;
  assert.strictEqual((await run(checkout, { method: "POST", body: order })).code, 201);
  assert.deepStrictEqual(posts[1].payer, { email: "lea@example.com" });
});

test("checkout: HelloAsso down → error and cancelled ticket", async () => {
  haDown = true;
  assert.strictEqual((await run(checkout, { method: "POST", body: order })).code, 502);
  assert.strictEqual(row.status, "cancelled");
});

test("status: paid only when HelloAsso says so, for the right amount and ticket", async () => {
  await run(checkout, { method: "POST", body: order });
  const ask = async () => (await run(status, { method: "GET", query: { id: ID } })).body.status;
  assert.strictEqual(await ask(), "pending");
  intent = { id: 77, order: { id: 9, amount: { total: 3500 }, payments: [{ state: "Authorized" }] } };
  assert.strictEqual(await ask(), "pending");
  intent.order.amount.total = 7000; intent.order.payments[0].state = "Refused";
  assert.strictEqual(await ask(), "pending");
  intent.order.payments[0].state = "Authorized"; intent.metadata = { nye_ticket_id: "other" };
  assert.strictEqual(await ask(), "pending");
  intent.metadata.nye_ticket_id = ID;
  assert.strictEqual(await ask(), "paid");
  assert.strictEqual(row.ha_order_id, 9);
});

test("status: never exposes the e-mail, and rejects a malformed id", async () => {
  await run(checkout, { method: "POST", body: order });
  const res = await run(status, { method: "GET", query: { id: ID } });
  assert.ok(!JSON.stringify(res.body).includes("example.com"));
  assert.strictEqual((await run(status, { method: "GET", query: { id: "1&or=x" } })).code, 400);
});

test("list: admin key required; settles a payment whose buyer never came back", async () => {
  await run(checkout, { method: "POST", body: order });
  intent.order = { id: 9, amount: { total: 7000 }, payments: [{ state: "Authorized" }] };
  assert.strictEqual((await run(list, { method: "GET" })).code, 401);
  assert.strictEqual(row.status, "pending");
  const res = await run(list, { method: "GET", headers: KEY });
  assert.strictEqual(res.body.places, 2);
  assert.strictEqual(res.body.tickets[0].guests[0].first_name, "Tom");
});
