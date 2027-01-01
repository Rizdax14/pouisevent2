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

// ── photo wall ──
const photos = require("./lib/newyear/photos");
const JPEG = "data:image/jpeg;base64," + Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(2000, 1)]).toString("base64");

test("photo upload: needs the code from the bar's QR and a real JPEG", async () => {
  process.env.NEWYEAR_PHOTO_CODE = "code-du-bar-123";
  assert.strictEqual(photos.parseUpload({ code: "nope", image: JPEG }).status, 403);
  assert.strictEqual(photos.parseUpload({ code: "code-du-bar-123", image: "data:image/png;base64,AAAA" }).status, 400);
  assert.strictEqual(photos.parseUpload({ code: "code-du-bar-123", image: "data:image/jpeg;base64," + Buffer.alloc(2000, 1).toString("base64") }).status, 400);
  const ok = photos.parseUpload({ code: "code-du-bar-123", image: JPEG, name: "  Léa <b> " });
  assert.strictEqual(ok.name, "Léa b");
  delete process.env.NEWYEAR_PHOTO_CODE;
  assert.strictEqual(photos.parseUpload({ code: "", image: JPEG }).status, 403);
});

test("photo upload: stores the file then the row", async () => {
  process.env.NEWYEAR_PHOTO_CODE = "code-du-bar-123";
  const seen = [];
  global.fetch = async (url, opts = {}) => { seen.push(`${opts.method} ${String(url).replace(/.*supabase\.co/, "")}`); return reply(201, [{}]); };
  const res = await run(photos.upload, { method: "POST", body: { code: "code-du-bar-123", image: JPEG, name: "Léa" } });
  assert.strictEqual(res.code, 201);
  assert.match(seen[0], /^POST \/storage\/v1\/object\/newyear-photos\/[0-9a-f-]{36}\.jpg$/);
  assert.match(seen[1], /^POST \/rest\/v1\/newyear_photos/);
});

test("photo list and hide: admin key only", async () => {
  assert.strictEqual((await run(photos.list, { method: "GET" })).code, 401);
  assert.strictEqual((await run(photos.hide, { method: "POST", body: { id: ID } })).code, 401);
  global.fetch = async () => reply(200, [{ id: ID, path: ID + ".jpg", name: "Léa", hidden: false }]);
  const res = await run(photos.list, { method: "GET", headers: KEY });
  assert.match(res.body.photos[0].url, /\/object\/public\/newyear-photos\//);
});

test("photo album: code of the bar, never the other phones' numbers", async () => {
  process.env.NEWYEAR_PHOTO_CODE = "code-du-bar-123";
  const me = "11111111-1111-4111-8111-111111111111", other = "22222222-2222-4222-8222-222222222222";
  let asked = "";
  global.fetch = async (u) => { asked = String(u); return reply(200, [{ id: ID, path: ID + ".jpg", thumb: true, device: me }, { id: other, path: other + ".jpg", thumb: false, device: other }, { id: me, path: me + ".jpg", thumb: false, device: null }]); };
  assert.strictEqual((await run(photos.album, { method: "POST", body: { code: "nope", device: me } })).code, 403);
  const res = await run(photos.album, { method: "POST", body: { code: "code-du-bar-123", device: me } });
  assert.match(asked, /hidden=is\.false/);
  assert.deepStrictEqual(res.body.photos.map((p) => p.mine), [true, false, false]);
  assert.match(res.body.photos[0].thumb, /-s\.jpg$/);
  assert.ok(res.body.photos.every((p) => !("device" in p)));
  const anon = await run(photos.album, { method: "POST", body: { code: "code-du-bar-123" } });
  assert.ok(anon.body.photos.every((p) => !p.mine));
});

test("photo upload: keeps the phone's number and the small version; a bad small version is not blocking", async () => {
  process.env.NEWYEAR_PHOTO_CODE = "code-du-bar-123";
  const dev = "11111111-1111-4111-8111-111111111111"; let row, files;
  const go = async (body, bad) => { files = []; global.fetch = async (u, o = {}) => { u = String(u); if (u.includes("/storage/")) { files.push(u); return bad && u.endsWith("-s.jpg") ? reply(500, {}) : reply(200, {}); } row = JSON.parse(o.body); return reply(201, [{}]); }; return run(photos.upload, { method: "POST", body: { code: "code-du-bar-123", image: JPEG, ...body } }); };
  assert.strictEqual((await go({ thumb: JPEG, device: dev })).code, 201);
  assert.strictEqual(files.length, 2); assert.strictEqual(row.device, dev); assert.strictEqual(row.thumb, true);
  assert.strictEqual((await go({ thumb: JPEG, device: "x" }, true)).code, 201);
  assert.strictEqual(row.device, null); assert.strictEqual(row.thumb, false);
});

test("photo delete: admin key only, files then row", async () => {
  const seen = [];
  global.fetch = async (u, o = {}) => { seen.push([o.method || "GET", o.body]); return reply(200, [{ id: ID, path: ID + ".jpg" }]); };
  assert.strictEqual((await run(photos.remove, { method: "POST", body: { id: ID } })).code, 401);
  assert.strictEqual((await run(photos.remove, { method: "POST", headers: KEY, body: { id: "x" } })).code, 400);
  assert.strictEqual(seen.length, 0);
  assert.strictEqual((await run(photos.remove, { method: "POST", headers: KEY, body: { id: ID } })).body.erased, 1);
  assert.deepStrictEqual(seen.map((s) => s[0]), ["GET", "DELETE", "DELETE"]);
  assert.deepStrictEqual(JSON.parse(seen[1][1]).prefixes, [ID + ".jpg", ID + "-s.jpg"]);
});

test("photo purge: cron secret required, nothing erased before 31 January 2027", async () => {
  process.env.CRON_SECRET = "cron-secret-1234567890";
  let calls = 0;
  global.fetch = async (u, o = {}) => { calls++; return reply(200, o.method ? null : [{ id: ID, path: ID + ".jpg" }]); };
  assert.strictEqual((await run(photos.purge, { method: "GET" })).code, 401);
  Date.now = () => photos.PURGE_FROM - 1;
  assert.strictEqual((await run(photos.purge, { method: "GET", headers: { authorization: "Bearer cron-secret-1234567890" } })).body.purged, 0);
  assert.strictEqual(calls, 0);
  Date.now = () => photos.PURGE_FROM;
  assert.strictEqual((await run(photos.purge, { method: "GET", headers: { authorization: "Bearer cron-secret-1234567890" } })).body.purged, 1);
  assert.strictEqual(calls, 3);
});

test("mix de minuit : temps toujours croissants, chrono et minuit au bon endroit", () => {
  const m = require("./newyear27/mix.js");
  let last = -1;
  for (let t = 0; t < m.MIX.over; t += 0.02) { const b = m.beatAt(t); assert.ok(b.b >= last, "recul à " + t); assert.ok(b.p > 0.34 && b.p < 0.8, "tempo à " + t); last = b.b; }
  assert.equal(Math.ceil(m.leftAt(575.56)), 11);
  assert.equal(Math.ceil(m.leftAt(575.58)), 10);
  assert.equal(Math.ceil(m.leftAt(585.5)), 1);
  assert.ok(m.leftAt(585.58) < 0);
  for (const d of [63.79, 149.95, 336, 482, 801.07, 919.26]) { const b = m.beatAt(d).b, r = Math.abs(b / 4 - Math.round(b / 4)) * 4; assert.ok(r < 0.06, d + " n'est pas sur le 1 : " + r); }
  assert.deepEqual(m.lines("gala", "[00:13.58] a\n[04:00.00] trop tard").map((l) => l.s), ["a"]);
});

test("tempo : un seul bruit dans le silence ne bloque pas l'écran, et le tempo est retrouvé ensuite", () => {
  const { Tempo } = require("./newyear27/show.js"), T = new Tempo();
  for (let t = 0; t < 9000; t += 16) T.feed(t, t > 4000 && t < 4030 ? 1 : 0, 0);
  assert.ok(!T.locked && isFinite(T.period));
  for (let t = 9000; t < 25000; t += 16) { const hit = t % 500 < 16 ? 1 : 0; T.feed(t, hit, hit); }
  assert.ok(T.locked && Math.abs(60000 / T.period - 120) < 2, "tempo " + 60000 / T.period);
  for (let t = 25000; t < 40000; t += 16) T.feed(t, t > 34500 && t < 34530 ? 1 : 0, 0);
  assert.ok(isFinite(T.period) && T.period > 0);
});

test("photo gallery: refused without the private key", async () => {
  for (const body of [{}, { key: "" }, { key: "test-admin-key-123456" }]) {
    let status = 0;
    const res = { setHeader() {}, status(s) { status = s; return this; }, json() { return this; } };
    await photos.gallery({ method: "POST", headers: {}, body }, res);
    assert.strictEqual(status, 403);
  }
});
