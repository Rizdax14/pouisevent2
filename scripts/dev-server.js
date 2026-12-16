// Local dev server: serves the static site and runs api/<group>/[route].js like Vercel Node functions.
// Usage: node scripts/dev-server.js [port]   (reads .env.local if present)
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PORT = Number(process.argv[2] || 3300);

const envFile = path.join(ROOT, ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
  }
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2" };

function readBody(req) {
  return new Promise((resolve) => {
    let d = "";
    req.on("data", (c) => (d += c));
    req.on("end", () => {
      try { resolve(d ? JSON.parse(d) : {}); } catch (e) { resolve({}); }
    });
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname.startsWith("/api/")) {
    // like Vercel: /api/<group>/<route> → api/<group>/[route].js with req.query.route
    const m = url.pathname.match(/^\/api\/(insta|newyear)\/([a-z-]+)$/);
    const file = m ? path.join(ROOT, `api/${m[1]}/[route].js`) : null;
    if (!file) { res.writeHead(404); return res.end("not found"); }
    delete require.cache[require.resolve(file)];
    req.query = { ...Object.fromEntries(url.searchParams), route: m[2] };
    req.body = req.method === "POST" ? await readBody(req) : undefined;
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (o) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); };
    res.send = (b) => res.end(b);
    try { await require(file)(req, res); } catch (e) { res.statusCode = 500; res.end(String(e.stack || e)); }
    return;
  }
  let p = path.join(ROOT, decodeURIComponent(url.pathname === "/" ? "/index.html" : /^\/newyear27\/?$/i.test(url.pathname) ? "/newyear27/index.html" : url.pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end("not found"); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
}).listen(PORT, () => console.log(`dev server on http://localhost:${PORT}`));
