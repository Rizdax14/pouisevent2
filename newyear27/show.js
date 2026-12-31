/* Light show of the bar screen: listens to the music, finds the tempo, and plays everything on the beat.
   1. Tempo : beat tracker (onsets -> tempo -> phase), it predicts the next beats so the lights are never late
   2. Show  : the light patterns, chosen per song and changed on the musical phrases, plus the "drop" moments
   3. Dj    : the video loops of Santa, played at the speed that puts his moves on the beat */
(function (root) {
  "use strict";
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var mod = function (x, m) { return ((x % m) + m) % m; };
  var ease = function (x) { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 4); };   // fast start, soft landing: a "snap"

  // ───────────────────────── 1. Tempo ─────────────────────────
  var BIN = 20, LEN = 420;   // onset curve: one value per 20 ms, 8.4 s of history
  function Tempo() { this.env = new Float32Array(LEN); this.low = new Float32Array(LEN); this.reset(); }
  Tempo.prototype.reset = function () {
    this.env.fill(0); this.low.fill(0); this.head = -1; this.first = -1; this.period = 500; this.beat0 = 0; this.n0 = 0;
    this.conf = 0; this.locked = false; this.lastEst = 0; this.cand = 0; this.candN = 0; this.off = 0; this.acc = [0, 0, 0, 0]; this.shift = 0; this.good = 0; this.bad = 0;
  };
  // t in ms, v = strength of the attack heard at this moment, w = strength of the kick drum alone (tells the beat from the off-beat)
  Tempo.prototype.feed = function (t, v, w) {
    w = w || 0;
    var k = Math.floor(t / BIN);
    if (this.head < 0 || k - this.head > LEN) { this.env.fill(0); this.low.fill(0); this.head = k; this.first = k; }
    while (this.head < k) { this.head++; this.env[this.head % LEN] = this.head < k ? v * 0.5 : 0; this.low[this.head % LEN] = this.head < k ? w * 0.5 : 0; }
    if (v > this.env[k % LEN]) this.env[k % LEN] = v;
    if (w > this.low[k % LEN]) this.low[k % LEN] = w;
    if (t - this.lastEst > 240 && this.head - this.first > 150) { this.lastEst = t; this.estimate(t); }
  };
  Tempo.prototype.estimate = function (t) {
    var N = Math.min(LEN - 2, this.head - this.first), x = new Float32Array(N), i, k, me = this, sum = 0;
    for (i = 0; i < N; i++) x[i] = this.env[mod(this.head - 1 - i, LEN)];   // x[0] = most recent
    var y = new Float32Array(N), W = 15, run = 0;
    for (i = 0; i < Math.min(W, N); i++) run += x[i];
    for (i = 0; i < N; i++) { if (i + W < N) run += x[i + W]; if (i - W - 1 >= 0) run -= x[i - W - 1]; y[i] = Math.max(0, x[i] - run / (Math.min(N - 1, i + W) - Math.max(0, i - W) + 1)); sum += y[i]; }
    if (sum < 1e-3) { this.conf *= 0.8; if (this.conf < 0.15) this.locked = false; return; }
    // light blur: two attacks 20 ms apart still count as the same beat
    var z = new Float32Array(N); for (i = 0; i < N; i++) z[i] = y[i] * 0.5 + ((y[i - 1] || 0) + (y[i + 1] || 0)) * 0.25;
    var acMax = Math.min(N - 40, 330), ac = new Float32Array(acMax + 2);
    for (k = 0; k <= acMax; k++) { var s = 0; for (i = 0; i + k < N; i++) s += z[i] * z[i + k]; ac[k] = s / (N - k); }
    var acTop = 0; for (k = 14; k <= acMax; k++) acTop = Math.max(acTop, ac[k]);
    var at = function (a, p) { var f = Math.floor(p), r = p - f; return f + 1 >= a.length ? 0 : a[f] * (1 - r) + a[f + 1] * r; };
    var score = function (bpm) {
      var L = 60000 / bpm / BIN, sc = 0, w = 0, m = [1, 2, 3, 4, 8, 0.5], g = [1, 0.8, 0.3, 0.9, 0.5, 0.35];
      for (var j = 0; j < 6; j++) if (L * m[j] < acMax) { sc += g[j] * at(ac, L * m[j]); w += g[j]; }
      var a1 = at(ac, L), a2 = Math.max(a1, acTop, 1e-9); return sc / w * (0.25 + 0.75 * a1 / a2) * Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.62, 2));
    };
    var best = 0, bs = 0, b, v;
    for (b = 72; b <= 185; b += 0.5) { v = score(b); if (v > bs) { bs = v; best = b; } }
    // a single noise in a silent room has no tempo at all: without this, P would be infinite and the search below would never end (screen frozen)
    if (!best) { this.conf *= 0.8; this.good = 0; if (this.conf < 0.15) this.locked = false; return; }
    var c0 = best; for (b = c0 - 0.6; b <= c0 + 0.6; b += 0.1) { v = score(b); if (v > bs) { bs = v; best = b; } }
    var cur = 60000 / this.period;
    if (this.locked && Math.abs(best / cur - 1) > 0.04) {   // another tempo must win several times in a row
      if (this.cand && Math.abs(best / this.cand - 1) < 0.03 && bs > score(cur) * 1.12) this.candN++; else this.candN = 0;
      this.cand = best; if (this.candN < 6) best = cur; else { this.candN = 0; this.locked = false; }
    } else this.candN = 0;
    var P = 60000 / best; if (this.locked) P = this.period + (P - this.period) * 0.25;
    // phase: where a comb of beats catches the most attacks
    var lowSum = 0, kk = new Float32Array(N); for (i = 0; i < N; i++) { kk[i] = this.low[mod(this.head - 1 - i, LEN)]; lowSum += kk[i]; }
    var gain = lowSum > 0 ? 2.5 * sum / lowSum : 0; for (i = 0; i < N; i++) z[i] = z[i] + gain * (kk[i] * 0.5 + ((kk[i - 1] || 0) + (kk[i + 1] || 0)) * 0.25);
    var L2 = P / BIN, bp = 0, bv = -1, tot = 0, cnt = 0;
    for (var ph = 0; ph < L2; ph += 0.25) {
      var q = 0, wt = 1, ws = 0;
      for (var pos = ph; pos < N - 1; pos += L2) { q += wt * at(z, pos); ws += wt; wt *= 0.93; }
      q /= ws; tot += q; cnt++; if (q > bv) { bv = q; bp = ph; }
    }
    var ratio = bv / (tot / cnt + 1e-9);   // 1 = no beat at all, 3 and more = clear beat
    this.conf = this.conf * 0.7 + clamp((ratio - 1.3) / 2, 0, 1) * 0.3;
    var last = (this.head - 1 - bp) * BIN + BIN / 2;
    if (!this.locked) {
      this.good = ratio > 1.7 ? this.good + 1 : 0;
      if (this.good < 3) { this.period = P; return; }
      var n = Math.round(this.raw(t)); this.period = P; this.beat0 = last; this.n0 = isFinite(n) ? n : 0; this.locked = true; this.off = 0; return;
    }
    var nNow = this.raw(last); this.n0 = Math.round(nNow); // re-anchor on the nearest beat, then slide softly
    var err = nNow - this.n0, anchor = last - err * P;     // time where the current grid had that beat
    this.period = P;
    if (Math.abs(err) > 0.2) { if (++this.off > 5) { anchor = last; this.off = 0; } } else { this.off = 0; anchor += err * P * 0.3; }
    this.beat0 = anchor;
    if (this.conf < 0.12) { if (++this.bad > 12) { this.locked = false; this.bad = 0; this.good = 0; } } else this.bad = 0;
  };
  Tempo.prototype.raw = function (t) { return this.n0 + (t - this.beat0) / this.period; };
  // which beat is the "1" of the bar: the one that carries the most bass over time
  Tempo.prototype.weigh = function (n, v) {
    for (var i = 0; i < 4; i++) this.acc[i] *= 0.985; this.acc[mod(n, 4)] += v;
    var b = 0; for (i = 1; i < 4; i++) if (this.acc[i] > this.acc[b]) b = i;
    if (b !== this.shift && this.acc[b] > this.acc[this.shift] * 1.15 && this.acc[b] > 6) this.shift = b;
  };

  // ───────────────────────── Listening ─────────────────────────
  function Ear() { this.tempo = this.near = new Tempo(); this.kind = ""; this.ctx = null; this.level = 0; this.hitRaw = 0; this.energy = 0; this.slow = 0; this.bass = 0; this.bassSlow = 0; this.quiet = 0; this.brk = 0; this.dropAt = -1e9; this.silent = 0; }
  Ear.prototype.listen = function (ctx, stream, kind) {
    if (this.src) { try { this.src.disconnect(); } catch (e) {} }
    if (this.stream && this.stream !== stream) this.stream.getTracks().forEach(function (t) { t.stop(); });
    this.ctx = ctx; this.kind = kind; this.stream = stream; this.src = ctx.createMediaStreamSource(stream);
    this.fast = ctx.createAnalyser(); this.fast.fftSize = 1024; this.fast.smoothingTimeConstant = 0;
    this.soft = ctx.createAnalyser(); this.soft.fftSize = 1024; this.soft.smoothingTimeConstant = 0.7;
    this.src.connect(this.fast); this.src.connect(this.soft);
    var n = this.fast.frequencyBinCount; this.f = new Float32Array(n); this.prev = null; this.bytes = new Uint8Array(n); this.wave = new Float32Array(1024); this.nearWave = this.wave; this.nearBytes = this.bytes;
    this.hz = ctx.sampleRate / 1024; this.near.reset(); this.silent = 0;
  };
  // The music may play on another PC (son.html): it sends its beat a few times per second, the grid goes on between two messages.
  // offset = what to add to the clock of that PC to get ours
  Ear.prototype.pack = function (t) {
    var T = this.tempo, sp = [], i; for (i = 0; i < 28; i++) sp.push(this.bytes[2 + Math.round(Math.pow(i / 28, 2) * 180)]);
    return { l: T.locked ? 1 : 0, p: +T.period.toFixed(3), b: +T.beat0.toFixed(1), n: T.n0, s: T.shift, c: +T.conf.toFixed(2), v: +this.level.toFixed(2), q: Math.round(this.quiet), z: Math.round(this.silent), d: this.dropAt > 0 ? Math.round(this.dropAt) : 0, e: sp };
  };
  Ear.prototype.remote = function (m, offset, now) { this.link = { m: m, off: offset, at: now }; };
  Ear.prototype.linked = function (now) { return !!(this.link && (now || performance.now()) - this.link.at < 6000); };
  Ear.prototype.stepLink = function (t, dt) {
    var L = this.link, m = L.m, T = this.far = this.far || new Tempo(), i, j; this.tempo = T; this.wave = null; this.isLink = true;
    T.locked = !!m.l; T.period = m.p; T.beat0 = m.b + L.off; T.n0 = m.n; T.shift = m.s; T.conf = m.c; this.level = m.v; this.quiet = m.q; this.silent = m.z;
    if (m.d !== this.farDrop) { if (this.farDrop !== undefined && m.d && Math.abs(m.d + L.off - t) < 1500) this.dropAt = t; this.farDrop = m.d; }
    var b = this.farBytes = this.farBytes || new Uint8Array(512), k = 1 - Math.exp(-dt / 110);
    for (i = 0; i < 183; i++) { j = Math.min(27, Math.sqrt(Math.max(0, i - 2) / 180) * 28); b[i] += Math.round(((m.e[Math.floor(j)] || 0) - b[i]) * k); }
    this.bytes = b; this.hitRaw = 0;
  };
  // A mix known in advance (mix.js): nothing to guess, score(t) gives the exact beat. null = back to listening
  Ear.prototype.follow = function (score) { this.score = score; };
  Ear.prototype.stepScore = function (t) {
    var me = this, T = this.sheet = this.sheet || new Tempo(), q = this.score(t), i, j; this.tempo = T; this.wave = null; this.isLink = true;
    T.raw = function (x) { return me.score ? me.score(x - 30).b : 0; };   // -30: the show looks 75 ms ahead, 30 of them to hear the attack
    T.locked = true; T.period = q.p * 1000; T.shift = 0; T.conf = 1; this.level = q.level; this.quiet = q.calm ? 5000 : 0; this.silent = 0; this.hitRaw = 0;
    var b = this.farBytes = this.farBytes || new Uint8Array(512), f = Math.exp(-(q.b - Math.floor(q.b)) * 2.2), e = q.spec;
    for (i = 0; i < 183; i++) { j = Math.min(27, Math.sqrt(Math.max(0, i - 2) / 180) * 28); b[i] += Math.round(((e ? e[Math.floor(j)] || 0 : 255 * q.level * (0.35 + 0.5 * f * Math.exp(-j / 14) + 0.22 * Math.sin(j * 1.7 + q.b * 1.3))) - b[i]) * 0.25); }
    this.bytes = b;
  };
  Ear.prototype.on = function () { return !!this.score || this.linked() || this.local(); };
  Ear.prototype.local = function () { return !!(this.ctx && this.ctx.state === "running" && this.fast); };
  Ear.prototype.newSong = function () { var T = this.near; T.good = 0; T.locked = false; T.first = T.head; T.acc = [0, 0, 0, 0]; };
  Ear.prototype.stop = function () { this.fast = null; this.kind = ""; };
  Ear.prototype.step = function (t, dt) {
    if (this.score) return this.stepScore(t);
    if (this.linked(t)) return this.stepLink(t, dt);
    if (this.isLink) { this.isLink = false; this.tempo = this.near; this.wave = this.nearWave || null; this.bytes = this.nearBytes || new Uint8Array(512); }   // the other PC is gone: back to our own ears
    if (!this.local()) return;
    var f = this.f, hz = this.hz, i, p = this.prev; this.fast.getFloatFrequencyData(f); this.fast.getFloatTimeDomainData(this.wave); this.soft.getByteFrequencyData(this.bytes);
    var rms = 0; for (i = 0; i < 1024; i++) rms += this.wave[i] * this.wave[i]; rms = Math.sqrt(rms / 1024);
    // attacks = rise of the loudness of each frequency, compared with the loudest thing heard lately in its band:
    // the kick wins over a bass line that plays between the beats, whatever the volume
    var lo = 0, mi = 0, hi = 0, bass = 0, top = Math.min(f.length, Math.floor(9000 / hz)), cur = new Float32Array(top), pk = this.pk = this.pk || [1e-4, 1e-4, 1e-4], now = [0, 0, 0], nb = [0, 0, 0], up3 = [0, 0, 0];
    for (i = 1; i < top; i++) {
      var mag = Math.pow(10, Math.max(-100, isFinite(f[i]) ? f[i] : -100) / 20), fr = i * hz, bd = fr < 170 ? 0 : fr < 2200 ? 1 : 2;
      now[bd] = Math.max(now[bd], mag); if (bd === 0) bass += mag;
      cur[i] = Math.log(1 + 12 * mag / pk[bd]); up3[bd] += p ? Math.max(0, cur[i] - p[i]) : 0; nb[bd]++;
    }
    for (i = 0; i < 3; i++) pk[i] = Math.max(now[i], pk[i] * Math.exp(-dt / 6000), 1e-5);
    this.prev = cur; lo = up3[0] / nb[0]; mi = up3[1] / nb[1]; hi = up3[2] / nb[2];
    var flux = 1.6 * lo + mi + 0.5 * hi;
    if (rms < 0.0006) { flux = 0; this.silent += dt; } else this.silent = 0;
    var rise = Math.max(0, bass - (this.bassWas || 0)) / (this.bassTop = Math.max(bass, (this.bassTop || 1e-4) * Math.exp(-dt / 6000), 1e-4)); this.bassWas = bass;
    this.tempo.feed(t, flux, rms < 0.0006 ? 0 : rise); this.flux = flux; this.lowFlux = lo * 1.1;
    var a = 1 - Math.exp(-dt / 350), s = 1 - Math.exp(-dt / 14000);
    this.energy += (rms - this.energy) * a; this.bass += (bass - this.bass) * a;
    var brk = this.bass < this.bassSlow * 0.45 && this.bassSlow > 1e-4;
    if (!brk || this.quiet > 25000) { this.slow += (this.energy - this.slow) * (this.slow ? s : 1); this.bassSlow += (this.bass - this.bassSlow) * (this.bassSlow ? s : 1); }
    if (brk) this.quiet += dt;
    else if (this.bass > this.bassSlow * 0.55) { if (this.quiet > 1500) this.dropAt = t; this.quiet = 0; }   // the bass is back: drop
    this.level = clamp((this.energy / (this.slow + 1e-6) - 0.45) / 0.75, 0, 1);
    this.hitRaw = Math.max(this.hitRaw * Math.exp(-dt / 160), clamp(this.lowFlux, 0, 1));
  };

  // ───────────────────────── 2. Light patterns ─────────────────────────
  // each one receives s: g canvas, W H, b beats (float), n beat number, p position in the beat, hit 1→0 on each beat, c colours, r(i) random of the song
  function beam(s, x, y, a, len, col, al, w) {
    if (al < 0.02) return; var g = s.g, x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len, gr = g.createLinearGradient(x, y, x2, y2);
    gr.addColorStop(0, col); gr.addColorStop(0.55, col); gr.addColorStop(1, "transparent"); g.strokeStyle = gr; g.lineCap = "round";
    g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); w = w || 1;
    g.globalAlpha = al * 0.14; g.lineWidth = 22 * w * s.u; g.stroke(); g.globalAlpha = al * 0.35; g.lineWidth = 8 * w * s.u; g.stroke();
    g.globalAlpha = al; g.lineWidth = 2.6 * w * s.u; g.stroke(); g.strokeStyle = "#fff"; g.globalAlpha = al * 0.55; g.lineWidth = 0.9 * w * s.u; g.stroke();
  }
  function glow(s, x, y, r, col, al) {
    al *= 1.75; if (al < 0.01 || r <= 0) return; var g = s.g, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, "transparent");
    g.globalAlpha = Math.min(1, al); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function cone(s, x, y, a, wd, len, col, al) {
    al *= 1.6;
    var g = s.g, gr = g.createRadialGradient(x, y, 0, x, y, len); gr.addColorStop(0, "#fff"); gr.addColorStop(0.06, col); gr.addColorStop(1, "transparent");
    g.fillStyle = gr;
    for (var k = 0; k < 3; k++) { var w = wd * (1 - k * 0.3); g.globalAlpha = Math.min(1, al * (0.4 + k * 0.2)); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a - w) * len, y + Math.sin(a - w) * len); g.lineTo(x + Math.cos(a + w) * len, y + Math.sin(a + w) * len); g.closePath(); g.fill(); }
  }
  // value that jumps to a new target on each step and lands with a snap
  function snap(s, fn, every) { every = every || 1; var q = s.b / every, k = Math.floor(q), e = ease((q - k) * every * 2.6); return fn(k - 1) + (fn(k) - fn(k - 1)) * e; }

  var UP = -Math.PI / 2, HOT = {}, SOFT = {};
  HOT.fan = function (s) {   // a fan of lasers that snaps to a new angle on each beat
    var c = snap(s, function (k) { return [-0.55, 0.35, -0.2, 0.6, 0, -0.65, 0.5, 0.15][mod(k, 8)]; }), o = snap(s, function (k) { return k % 2 ? 0.5 : 1.25; }), n = 11;
    for (var i = 0; i < n; i++) beam(s, s.W / 2, s.H + 6, UP + c + o * (i / (n - 1) - 0.5), s.W * 1.05, s.c[i % 3], 0.35 + 0.65 * s.hit);
  };
  HOT.chase = function (s) {   // a wall of beams lit one after the other, twice per beat, mirrored
    var n = 14, st = Math.floor(s.b * 2), f = 1 - mod(s.b * 2, 1), tilt = snap(s, function (k) { return k % 2 ? 0.28 : -0.28; }, 4);
    for (var i = 0; i < n; i++) { var j = Math.min(i, n - 1 - i), d = mod(st - j, 7), al = d === 0 ? 0.35 + 0.65 * f : d === 1 ? 0.35 * f : 0.07; beam(s, s.W * (i + 0.5) / n, s.H + 6, UP + (i < n / 2 ? tilt : -tilt), s.H * 1.25, s.c[(st >> 2) % 3 === 0 ? 0 : j % 3], al, 1.3); }
  };
  HOT.scissors = function (s) {   // two corner fans that close and open like scissors
    var o = snap(s, function (k) { return k % 2 ? 0.16 : 1; }), n = 7;
    for (var i = 0; i < n; i++) { var a = (i / (n - 1) - 0.5) * 1.35 * o; beam(s, -6, -6, Math.PI * 0.2 + a, s.W * 1.1, s.c[i % 3], 0.3 + 0.7 * s.hit); beam(s, s.W + 6, -6, Math.PI * 0.8 - a, s.W * 1.1, s.c[(i + 1) % 3], 0.3 + 0.7 * s.hit); }
  };
  HOT.tunnel = function (s) {   // neon frames flying towards us, one per beat
    var g = s.g, K = 9, cx = s.W * 0.5, cy = s.H * 0.48, sides = [4, 6, 3, 40][s.v % 4];
    for (var k = 0; k < K; k++) {
      var z = (k + ease(s.p) * 0.75 + s.p * 0.25) / K, r = Math.pow(z, 2.4) * s.W * 0.95, id = s.n - k, rot = id * 0.13 + s.b * 0.05;
      g.beginPath(); for (var i = 0; i <= sides; i++) { var a = rot + i / sides * 6.2832; g[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.72); }
      g.strokeStyle = s.c[mod(id, 3)]; var al = clamp(z * 1.6, 0, 1) * (1 - z * 0.45) * (mod(id, 4) === 0 ? 1 : 0.6);
      g.globalAlpha = al * 0.22; g.lineWidth = (4 + z * 22) * s.u; g.stroke(); g.globalAlpha = al; g.lineWidth = (1 + z * 4) * s.u; g.stroke();
    }
  };
  HOT.shock = function (s) {   // rings thrown from Santa's decks on each beat
    var g = s.g, cx = s.W * 0.3, cy = s.H * 0.5;
    for (var k = 0; k < 4; k++) {
      var q = k + s.p, r = (Math.pow(q, 0.8) * 0.27) * s.W, al = Math.pow(1 - q / 4, 1.5), big = mod(s.n - k, 4) === 0;
      g.strokeStyle = s.c[mod(s.n - k, 3)]; g.beginPath(); g.arc(cx, cy, r, 0, 6.2832);
      g.globalAlpha = al * 0.25; g.lineWidth = (big ? 60 : 30) * s.u; g.stroke(); g.globalAlpha = al; g.lineWidth = (big ? 6 : 3) * s.u; g.stroke();
    }
    glow(s, cx, cy, s.H * 0.55, s.c[s.n % 3], 0.5 * s.hit);
  };
  HOT.grid = function (s) {   // 80s neon floor that moves forward one square per beat, with a sun that beats
    var g = s.g, hy = s.H * 0.56, cx = s.W / 2, i; g.lineWidth = 2 * s.u;
    glow(s, cx, hy, s.H * (0.42 + 0.12 * s.hit), s.c[0], 0.35 + 0.4 * s.hit);
    for (i = 0; i < 12; i++) { var z = (i + 1 - ease(s.p)) / 1.6 + 0.35, y = hy + (s.H - hy) * 1.05 / z; if (y > s.H + 20) continue; g.strokeStyle = s.c[1]; g.globalAlpha = clamp(1.3 / z, 0.08, 0.9); g.beginPath(); g.moveTo(0, y); g.lineTo(s.W, y); g.stroke(); }
    for (i = -14; i <= 14; i++) { g.strokeStyle = s.c[1]; g.globalAlpha = 0.28 + 0.4 * s.hit; g.beginPath(); g.moveTo(cx + i * s.W * 0.022, hy); g.lineTo(cx + i * s.W * 0.16, s.H); g.stroke(); }
    for (i = 0; i < 9; i++) beam(s, s.W * (i + 0.5) / 9, hy, UP + (i - 4) * 0.13, s.H * 0.85, s.c[2], mod(s.n + i, 3) === 0 ? 0.25 + 0.75 * s.hit : 0.08);
  };
  HOT.lamps = function (s) {   // a wall of stage lamps that draws shapes on the beat
    var nx = 12, ny = 6, sh = Math.floor(s.b / 4) % 4;
    for (var y = 0; y < ny; y++) for (var x = 0; x < nx; x++) {
      var on = sh === 0 ? (x + y + s.n) % 2 === 0 : sh === 1 ? mod(x - s.n * 2, 6) < 2 : sh === 2 ? Math.floor(Math.hypot(x - 5.5, (y - 2.5) * 1.6)) === (s.n % 4) * 2 || Math.floor(Math.hypot(x - 5.5, (y - 2.5) * 1.6)) === (s.n % 4) * 2 + 1 : s.r(x * 7 + y * 31 + s.n * 13) > 0.6;
      var px = s.W * (x + 0.5) / nx, py = s.H * (y + 0.5) / ny; glow(s, px, py, s.W * 0.05, s.c[on ? (y + s.n) % 3 : 0], on ? 0.25 + 0.75 * s.hit : 0.07); if (on) glow(s, px, py, s.W * 0.013, "#fff", 0.9 * s.hit);
    }
  };
  HOT.heads = function (s) {   // moving heads on the ceiling: all of them turn to a new place on each beat
    for (var i = 0; i < 7; i++) { var a = snap(s, function (k) { return Math.PI / 2 + (mod(k, 4) < 2 ? (i - 3) * 0.2 * (k % 2 ? 1 : -1) : (s.r(i + k * 9) - 0.5) * 1.5); }), x = s.W * (i + 0.5) / 7; cone(s, x, -8, a, 0.075, s.H * 1.3, s.c[(i + (s.n >> 2)) % 3], 0.2 + 0.5 * s.hit); glow(s, x, 0, 60 * s.u, "#fff", 0.4 + 0.6 * s.hit); }
  };
  HOT.star = function (s) {   // a star of light behind Santa that turns by one notch per beat
    var a0 = snap(s, function (k) { return k * Math.PI / 8; }), cx = s.W * 0.32, cy = s.H * 0.2;
    for (var i = 0; i < 16; i++) cone(s, cx, cy, a0 + i * Math.PI / 8, i % 2 ? 0.045 : 0.09, s.W * 0.95, s.c[i % 3], (i % 2 ? 0.1 : 0.2) + 0.32 * s.hit);
  };
  HOT.wave = function (s) {   // the real sound wave of the song, drawn in laser
    var g = s.g, w = s.wave, amp = s.H * 0.3 / Math.max(0.06, s.peak);
    for (var k = 0; k < 3; k++) {
      g.beginPath(); for (var i = 0; i <= 160; i++) { var x = i / 160, v = w ? w[Math.floor(x * 900) + k * 30] || 0 : Math.sin(x * 20 + s.b * 3 + k) * s.peak * 0.5; g[i ? "lineTo" : "moveTo"](x * s.W, s.H * (0.36 + k * 0.17) + v * amp * Math.sin(x * Math.PI) * (0.55 + 0.6 * s.hit)); }
      g.strokeStyle = s.c[k]; g.globalAlpha = 0.16; g.lineWidth = 20 * s.u; g.stroke(); g.globalAlpha = 0.6 + 0.4 * s.hit; g.lineWidth = 3 * s.u; g.stroke();
    }
  };
  HOT.halo = function (s) {   // the spectrum of the song as a crown around Santa's head
    var g = s.g, cx = s.W * 0.32, cy = s.H * 0.165, r0 = s.H * (0.17 + 0.02 * s.hit), n = 72, rot = s.b * 0.06;
    for (var i = 0; i < n; i++) { var j = Math.min(i, n - i), v = s.spec ? s.spec[2 + Math.floor(Math.pow(j / 36, 1.7) * 150)] / 255 : 0.3 + 0.3 * Math.sin(j + s.b * 3) * s.hit, a = UP + rot + i / n * 6.2832, r1 = r0 + s.H * (0.02 + v * v * 0.42); g.strokeStyle = s.c[Math.floor(j / 12) % 3]; g.globalAlpha = 0.35 + 0.6 * v; g.lineWidth = 7 * s.u; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke(); }
    for (i = 0; i < 6; i++) beam(s, s.W * (0.55 + i * 0.09), s.H + 6, UP + snap(s, function (k) { return (k % 2 ? 0.35 : -0.35); }), s.H * 1.2, s.c[i % 3], mod(s.n - i, 3) === 0 ? 0.2 + 0.7 * s.hit : 0.08);
  };
  HOT.jets = function (s) {   // spark fountains on each beat, alternately left and right
    if (s.fresh) { var L = s.n % 2, four = s.n % 4 === 0; [0.06, 0.34, 0.66, 0.94].forEach(function (x, i) { if (four || (i % 2 === L)) s.sparks(x * s.W, s.H + 4, four ? 46 : 30, s.c[i % 3]); }); }
    for (var i = 0; i < 4; i++) cone(s, s.W * [0.06, 0.34, 0.66, 0.94][i], s.H + 8, UP, 0.07, s.H * 1.1, s.c[i % 3], (i % 2 === s.n % 2 ? 0.45 : 0.1) * s.hit + 0.06);
  };
  HOT.bars = function (s) {   // columns of light that jump with the frequencies, from the floor and the ceiling
    var g = s.g, n = 24;
    for (var i = 0; i < n; i++) { var j = Math.abs(i - 11.5) - 0.5, v = s.spec ? s.spec[2 + Math.floor(Math.pow(j / 12, 1.6) * 130)] / 255 : (0.25 + 0.35 * s.r(i + s.n * 5)) * (0.5 + s.hit), h = s.H * (0.04 + v * v * 0.72), x = s.W * i / n, gr = g.createLinearGradient(0, s.H, 0, s.H - h); gr.addColorStop(0, s.c[Math.floor(j / 4) % 3]); gr.addColorStop(1, "transparent"); g.fillStyle = gr; g.globalAlpha = 0.75; g.fillRect(x + 3 * s.u, s.H - h, s.W / n - 6 * s.u, h); g.globalAlpha = 0.9; g.fillStyle = "#fff"; g.fillRect(x + 3 * s.u, s.H - h, s.W / n - 6 * s.u, 2 * s.u); }
    beam(s, 0, s.H * snap(s, function (k) { return 0.15 + 0.6 * s.r(k * 3); }), 0, s.W * 1.7, s.c[0], 0.3 + 0.7 * s.hit); beam(s, s.W * snap(s, function (k) { return 0.1 + 0.8 * s.r(k * 5 + 2); }), 0, Math.PI / 2, s.H * 1.7, s.c[1], 0.3 + 0.7 * s.hit);
  };
  HOT.helix = function (s) {   // two ribbons of lights that twist around each other
    for (var i = 0; i < 46; i++) { var x = i / 45, a = x * 9 + s.b * Math.PI / 4 + ease(s.p) * Math.PI / 4, A = s.H * (0.2 + 0.13 * s.hit); for (var k = 0; k < 2; k++) { var z = Math.cos(a + k * Math.PI), y = s.H * 0.5 + Math.sin(a + k * Math.PI) * A; glow(s, x * s.W, y, (15 + 13 * z + 10 * s.hit) * s.u, s.c[k], 0.55 + 0.4 * z); glow(s, x * s.W, y, (5 + 3 * z) * s.u, "#fff", 0.5 + 0.5 * z); } }
  };
  HOT.disco = function (s) { ball(s, snap(s, function (k) { return k * 0.16; }), 0.35 + 0.65 * s.hit); };
  function ball(s, rot, al) {   // mirror ball: rows of reflections that turn by a notch on each beat
    var cx = s.W / 2, i; glow(s, cx, 0, s.H * 0.3, "#fff", 0.35 * al);
    for (i = 0; i < 150; i++) { var row = i % 10, th = (i / 150 * 15 + row * 0.13) / 15 * 6.2832 * (row % 2 ? 1 : 1) + rot, rr = s.H * (0.18 + row * 0.135), x = cx + Math.cos(th) * rr * 1.75, y = Math.sin(th) * rr; if (y < -9 || y > s.H + 9 || x < -9 || x > s.W + 9) continue; glow(s, x, y, (8 + row * 1.6) * s.u * 2.4, i % 4 ? "#fff" : s.c[i % 3], al * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + s.n * 2.1)))); }
  }

  SOFT.snow = function (s) {   // snow that hangs, and falls a little on each beat
    for (var i = 0; i < 90; i++) { var sp = 0.02 + s.r(i) * 0.03, y = mod(s.r(i + 200) + (s.b * 0.35 + ease(s.p) * 0.65 + s.n * 0.65) * sp, 1.06) - 0.03, x = mod(s.r(i + 400) + Math.sin(s.b * 0.25 + i) * 0.012, 1); glow(s, x * s.W, y * s.H, (4 + s.r(i + 600) * 12) * s.u, i % 5 ? "#fff" : s.c[i % 3], 0.3 + 0.45 * s.hit * (i % 3 === s.n % 3 ? 1 : 0.3)); }
  };
  SOFT.aurora = function (s) {   // northern lights
    var g = s.g; for (var k = 0; k < 3; k++) for (var i = 0; i < 40; i++) { var x = i / 40, y = s.H * (0.2 + 0.12 * k + 0.1 * Math.sin(x * 5 + s.b * 0.22 + k * 2) + 0.05 * Math.sin(x * 13 - s.b * 0.3)), h = s.H * (0.4 + 0.15 * Math.sin(x * 9 + k + s.b * 0.4)), gr = g.createLinearGradient(0, y - h * 0.3, 0, y + h); gr.addColorStop(0, "transparent"); gr.addColorStop(0.3, s.c[k]); gr.addColorStop(1, "transparent"); g.fillStyle = gr; g.globalAlpha = 0.2 + 0.12 * Math.sin(x * 21 + s.b * 0.6 + k) + 0.12 * s.hit; g.fillRect(x * s.W, y - h * 0.3, s.W / 40 + 1, h * 1.3); }
  };
  SOFT.bokeh = function (s) { for (var i = 0; i < 30; i++) { var y = 1.05 - mod(s.b * (0.012 + s.r(i) * 0.02) + s.r(i + 50), 1.1), x = s.r(i + 90) + Math.sin(s.b * 0.25 + i) * 0.015; glow(s, x * s.W, y * s.H, (18 + s.r(i + 140) * 50) * s.u, s.c[i % 3], 0.28 + 0.5 * s.hit * (i % 2 === s.n % 2 ? 1 : 0.2)); } };
  SOFT.rays = function (s) { for (var i = 0; i < 9; i++) cone(s, s.W / 2, -20, Math.PI / 2 + Math.sin(s.b * 0.08 + i * 0.9) * 1.05, 0.04 + (i % 3) * 0.02, s.W, s.c[i % 3], 0.16 + 0.26 * s.hit * (i % 3 === s.n % 3 ? 1 : 0.3)); };
  SOFT.ball = function (s) { ball(s, s.b * 0.05, 0.5 + 0.3 * s.hit); };
  SOFT.spots = function (s) { for (var i = 0; i < 4; i++) glow(s, s.W * (0.5 + 0.42 * Math.sin(s.b * (0.13 + i * 0.02) + i * 1.7)), s.H * (0.5 + 0.38 * Math.sin(s.b * (0.1 + i * 0.02) + i * 2.3)), s.H * (0.36 + 0.08 * s.hit), s.c[i % 3], 0.4 + 0.3 * s.hit); };

  // a lamp shines: same hue as the cover, at full power (a dark brown becomes warm orange light, a grey becomes white)
  function lamp(col) {
    var m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(col), h = /^#(..)(..)(..)$/.exec(col), c = m ? [+m[1], +m[2], +m[3]] : h ? [parseInt(h[1], 16), parseInt(h[2], 16), parseInt(h[3], 16)] : null; if (!c) return col;
    var k = 255 / Math.max(c[0], c[1], c[2], 1); return "rgb(" + c.map(function (v) { return Math.round(Math.min(255, v * k * 0.94 + 15)); }).join(",") + ")";
  }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rnd(seed, i) { var x = Math.imul((seed ^ Math.imul(i | 0, 374761393)) >>> 0, 668265263) >>> 0; x = Math.imul(x ^ (x >>> 13), 1274126177) >>> 0; return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }
  function shuffle(list, seed) { var a = list.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd(seed, i) * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function Show(opt) {
    this.cv = opt.canvas; this.g = this.cv.getContext("2d"); this.ear = new Ear(); this.dj = opt.dj || null; this.lead = 75;   // ms: 30 to hear the attack + 45 for the picture to reach the TV
    this.seed = 1; this.cols = ["#ff8fb3", "#5fd3cf", "#ffcf6b"]; this.last = 0; this.lastN = -1e9; this.parts = []; this.kick = 0; this.party = 0; this.big = -1e9; this.free = 0; this.dtAvg = 16; this.force = null; this.lastSet = "";
    this.song("start");
  }
  // every song has its own running order: 5 strong patterns and 3 soft ones, never starting like the song before
  Show.prototype.song = function (id) {
    this.seed = hash(String(id)); var h = shuffle(Object.keys(HOT), this.seed); if (h[0] === this.lastSet) h.push(h.shift()); this.lastSet = h[0];
    this.hot = h.slice(0, 5); this.soft = shuffle(Object.keys(SOFT), this.seed ^ 99).slice(0, 3); this.phrase0 = null; this.songAt = this.last;
    this.ear.newSong();
    this.kick = 1;
  };
  Show.prototype.pulse = function (v) { this.kick = Math.max(this.kick, v); };
  Show.prototype.explode = function () { this.big = this.last || performance.now(); this.kick = 1; };   // big moment: a drop, an announcement
  Show.prototype.bpm = function () { return this.ear.on() && this.ear.tempo.locked && this.ear.tempo.conf > 0.2 ? Math.round(60000 / this.ear.tempo.period) : 0; };
  Show.prototype.sparks = function (x, y, n, col) {
    var u = this.cv.height / 540; for (var i = 0; i < n && this.parts.length < 700; i++) { var a = UP + (Math.random() - 0.5) * 0.42, v = (0.34 + Math.random() * 0.62) * u; this.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, d: 0.0009 + Math.random() * 0.0009, c: i % 3 ? "#ffe9b0" : col }); }
  };
  Show.prototype.frame = function (now, playing) {
    var dt = clamp(now - (this.last || now - 16), 1, 100), ear = this.ear, T = ear.tempo, me = this; this.last = now; this.dtAvg += (dt - this.dtAvg) * 0.02;
    ear.step(now, dt);
    var heard = ear.on() && ear.silent < 1500, sync = heard && T.locked;
    this.free += dt / 500;   // no tempo known: a quiet 120 bpm clock
    var b = sync ? T.raw(now + this.lead) - T.shift + 4000 : this.free;
    var n = Math.floor(b), p = b - n, fresh = n !== this.lastN; this.lastN = n;
    if (sync && fresh && !ear.isLink) { T.weigh(Math.floor(T.raw(now)), ear.hitRaw + 0.2); }
    this.kick *= Math.exp(-dt / 190);
    var strong = n % 4 === 0 ? 1 : 0.78, hit = sync ? Math.exp(-p * 3.4) * strong * clamp(0.45 + ear.level * 0.75, 0, 1) : heard && !ear.isLink ? ear.hitRaw : Math.exp(-p * 2.5) * 0.35;
    if (playing === false && !heard) hit *= 0.4;
    hit = clamp(Math.max(hit, this.kick), 0, 1);
    if (heard && now - ear.dropAt < 40 && now - this.big > 6000) this.explode();
    // the pattern changes every 4 bars, on the "1"
    if (this.phrase0 == null || (fresh && Math.abs(n - this.phrase0) > 4096)) this.phrase0 = n - mod(n, 4);
    var ph = Math.floor((n - this.phrase0) / 16), calm = heard ? (ear.quiet > 1200 || ear.level < 0.18) : false;
    var boom = Math.max(0, now - this.big), set = calm && boom > 5000 ? this.soft : this.hot, name = this.force || (!sync && !this.party && ph % 3 === 2 ? this.soft[ph % 3] : set[mod(ph, set.length)]);
    this.name = name; this.sync = sync; this.calm = calm; this.b = b; this.n = n; this.p = p; this.hit = hit; this.phrase = ph;
    this.draw(name, b, n, p, hit, fresh, boom, dt, calm);
    if (this.dj) this.dj.frame(now, sync ? b : null, sync ? T.period : 0, ph, fresh && mod(n, 4) === 0, calm, this.seed, boom < 60);
    return this;
  };
  Show.prototype.draw = function (name, b, n, p, hit, fresh, boom, dt, calm) {
    var g = this.g, W = this.cv.width, H = this.cv.height, u = H / 540, me = this, c = this.cols.map(lamp), k = mod(n >> 3, 3), ear = this.ear;
    if (this.dtAvg > 34 && W > 640) { this.cv.width = 640; this.cv.height = 360; this.dtAvg = 16; return; }   // slow computer: lighter drawing
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.clearRect(0, 0, W, H); g.globalCompositeOperation = "lighter";
    var on = ear.on(); if (on && ear.wave) { var m = 0; for (var i = 0; i < 1024; i += 8) m = Math.max(m, Math.abs(ear.wave[i])); this.peak = Math.max(m, (this.peak || 0.1) * 0.985); } else this.peak = 0.1;
    var s = { g: g, W: W, H: H, u: u, b: b, n: n, p: p, hit: hit, fresh: fresh, c: [c[k], c[(k + 1) % 3], c[(k + 2) % 3]], r: function (i) { return rnd(me.seed, i); }, v: this.seed + this.phrase, wave: on ? ear.wave : null, spec: on ? ear.bytes : null, peak: this.peak, sparks: function (x, y, q, col) { me.sparks(x, y, q, col); } };
    // the room itself is lit from the left, then from the right
    glow(s, n % 2 ? W : 0, H * 0.45, W * 0.42, s.c[n % 2], (calm ? 0.12 : 0.34) * hit);
    (HOT[name] || SOFT[name])(s);
    if (boom < 7000) {   // drop: white burst, giant ring, sparks, lasers everywhere
      var f = Math.exp(-boom / 260), q = boom / 1000; if (boom < 60 && !this.fired) { this.fired = 1; for (i = 0; i < 6; i++) this.sparks(W * (i + 0.5) / 6, H + 4, 55, s.c[i % 3]); }
      if (boom > 100) this.fired = 0;
      g.globalAlpha = 0.6 * f; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
      g.strokeStyle = s.c[0]; g.globalAlpha = Math.max(0, 1 - q); g.lineWidth = 26 * u * Math.max(0.05, 1 - q); g.beginPath(); g.arc(W / 2, H / 2, q * W * 0.75, 0, 6.2832); g.stroke();
      var al = clamp((7000 - boom) / 2500, 0, 1) * (0.25 + 0.75 * hit); for (i = 0; i < 12; i++) beam(s, i % 2 ? 0 : W, H * (i + 0.5) / 12, (i % 2 ? 0 : Math.PI) + Math.sin(b * Math.PI / 2 + i) * 0.5, W * 1.1, s.c[i % 3], al * 0.8);
    }
    g.globalCompositeOperation = "lighter";
    for (i = this.parts.length - 1; i >= 0; i--) { var a = this.parts[i]; a.x += a.vx * dt; a.y += a.vy * dt; a.vy += 0.00062 * u * dt; a.l -= a.d * dt; if (a.l <= 0 || a.y > H + 20) { this.parts.splice(i, 1); continue; } g.globalAlpha = a.l; g.strokeStyle = a.c; g.lineWidth = 2.2 * u; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(a.x - a.vx * 26, a.y - a.vy * 26); g.stroke(); }
    g.globalAlpha = 1;
  };

  // ───────────────────────── 3. Santa's loops ─────────────────────────
  // clip = { src, len, acc: [times in seconds of his moves] } : each move must fall on a beat
  function moveTime(clip, x) { var a = clip.acc, N = a.length, k = Math.floor(x), f = x - k, i = mod(k, N), t0 = a[i], t1 = i + 1 < N ? a[i + 1] : a[0] + clip.len; return { t: mod(t0 + (t1 - t0) * f, clip.len), slope: t1 - t0 }; }
  function gearOf(clip, period) { var m = clip.len / clip.acc.length * 1000 / period, best = 1, bd = 9; [0.25, 0.5, 1, 2].forEach(function (z) { var d = Math.abs(Math.log2(m * z)); if (d < bd) { bd = d; best = z; } }); return best; }   // one move every 1/gear beat
  function Dj(videos, clips) { this.v = videos; this.clips = clips; this.cur = 0; this.order = [0]; this.idx = [-1, -1]; this.phrase = null; this.want = 0; this.rate = 1; this.err = 0; this.nextAt = 0; this.readyAt = 0; this.cuts = 0; this.due = false; this.wasCalm = false; }
  Dj.prototype.load = function (slot, i) { if (this.idx[slot] === i) return; this.idx[slot] = i; var v = this.v[slot]; v.src = this.light ? this.clips[i].src.replace(".mp4", "l.mp4") : this.clips[i].src; v.load(); v.play().catch(function () {}); };
  // slow computer: small videos (960x540). The big one on screen stays until the next bar, so the change is not seen
  Dj.prototype.setLight = function (on) { if (!!this.light === on) return; this.light = on; if (this.idx[0] < 0) return; this.idx[1 - this.cur] = -1; this.nextAt = 0; this.readyAt = Infinity; this.due = true; };
  Dj.prototype.start = function () { this.load(0, 0); this.v[0].classList.add("on"); };
  // like a TV director: cuts on the "1" of a phrase, or right on the drop. hot = energetic loop, soft = quiet one
  Dj.prototype.frame = function (now, b, period, ph, bar, calm, seed, drop) {
    if (this.idx[0] < 0) return; var other = 1 - this.cur, key = seed + ":" + ph, me = this;
    var fits = function () { return me.idx[other] >= 0 && me.idx[other] !== me.idx[me.cur] && me.v[other].readyState >= 3 && !me.v[other].seeking && now > me.readyAt; };
    var curHot = this.clips[this.idx[this.cur]].hot, nextHot = this.idx[other] >= 0 && this.clips[this.idx[other]].hot, cut = false;
    if (key !== this.phrase) { this.phrase = key; this.due = true; }
    if (drop) cut = nextHot; else if (bar && this.due) cut = calm ? !nextHot : true;
    if (cut && fits()) { this.v[other].classList.add("on"); this.v[this.cur].classList.remove("on"); this.cur = other; other = 1 - other; this.due = false; this.nextAt = now + 900; this.cuts = (this.cuts || 0) + 1; }
    else if (calm !== this.wasCalm) { this.nextAt = now; if (calm && curHot) this.due = true; }
    this.wasCalm = calm;
    if (this.nextAt != null && now > this.nextAt) {   // prepare the next loop in the background, already in time with the music
      this.nextAt = null; var wantHot = calm ? !this.clips[this.idx[this.cur]].hot : this.cuts % 4 !== 3;
      var list = shuffle(this.clips.map(function (_, i) { return i; }), seed ^ (ph * 31)).filter(function (i) { return i !== me.idx[me.cur] && !!me.clips[i].hot === wantHot; });
      // the loop not seen for the longest time goes first, so all of them get their turn
      var past = this.past = this.past || []; list.sort(function (x, y) { return past.lastIndexOf(x) - past.lastIndexOf(y); });
      if (list.length) { past.push(list[0]); if (past.length > 40) past.shift(); this.load(other, list[0]); this.readyAt = now + 1200; }
    }
    for (var s = 0; s < 2; s++) if (this.idx[s] >= 0) this.steer(s, b, period, now);
  };
  // small changes of speed keep each move on its beat (never a visible jump)
  Dj.prototype.steer = function (s, b, period, now) {
    var v = this.v[s], c = this.clips[this.idx[s]]; if (v.readyState < 2 || v.seeking) return; if (v.paused) v.play().catch(function () {});
    if (b == null || !c.acc || c.acc.length < 2) { if (v.playbackRate !== 1) v.playbackRate = 1; return; }
    var z = gearOf(c, period), m = moveTime(c, b * z), err;
    var step = c.len / c.acc.length;
    err = mod(m.t - v.currentTime + step / 2, step) - step / 2;   // late (+) or early (-), any of his moves will do
    if (s === this.cur) this.err = err;
    var r = clamp(m.slope * z * 1000 / period + clamp(err * 1.6, -0.35, 0.35), 0.45, 2.2);
    if (this.light) { var w = this.rateAt = this.rateAt || [0, 0]; if (now - w[s] < 300) return; w[s] = now; }   // each change of speed costs a little
    if (Math.abs(r - v.playbackRate) > 0.015) v.playbackRate = Math.round(r * 100) / 100; if (s === this.cur) this.rate = v.playbackRate;
  };

  var api = { Tempo: Tempo, Ear: Ear, Show: Show, Dj: Dj, HOT: Object.keys(HOT), SOFT: Object.keys(SOFT), hash: hash, moveTime: moveTime, gearOf: gearOf };
  if (typeof module !== "undefined") module.exports = api; else root.NYShow = api;
})(this);
