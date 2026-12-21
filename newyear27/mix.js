/* The show that goes with the mix of the party, "MIX NEW YEAR 27 EN SAH.mp3" (9 min 50, midnight at 4:41).
   Nothing here plays or contains the music: only its times, measured on the file. The page son.html plays the file from the PC
   of the party, tv.html follows its position. If the mix is edited again, these times must be measured again. */
(function (root) {
  "use strict";
  var ART = "https://is1-ssl.mzstatic.com/image/thumb/";
  var MIX = {
    len: 589.6, over: 584,          // over = the last sound, then silence
    zero: 281.16, ten: 272.08,      // "10" and "GO" of the countdown clip of the mix
    drop: 301.8,                    // I Will Survive comes in
    drops: [19.94, 33.09, 59.39, 99.25, 126.45, 281.4, 301.8, 435.8, 510.24, 554.9],   // the bass comes (back) in
    calm: [[114.5, 126.3], [220.5, 262], [385, 435.6], [503.5, 510.1], [540.5, 554.8], [570.5, 590]],
    songs: {   // cols: for the covers that are only black or grey
      hold: { name: "Can't Hold Us", by: "Macklemore & Ryan Lewis", art: ART + "Music115/v4/5e/5f/81/5e5f81c7-849e-63f6-6ffd-8801145bfd97/707541525398.jpg/600x600bb.jpg", cols: ["#ffb52e", "#ff5a2b", "#ffe08a"], lrc: 8291757 },
      rivers: { name: "I Follow Rivers", by: "Lykke Li, The Magician", art: ART + "Music/ea/44/17/mzi.ppexxzna.jpg/600x600bb.jpg", cols: ["#2fa8ff", "#19d3c5", "#7a6bff"], lrc: 38099558 },
      final: { name: "The Final Countdown", by: "Europe", art: ART + "Music221/v4/00/4d/a9/004da9d2-9b4f-99f4-d396-72ec786fb88c/696998575721.jpg/600x600bb.jpg" },
      survive: { name: "I Will Survive", by: "Hermes House Band", art: ART + "Music/v4/61/07/0d/61070d6c-a278-e639-58c6-466f54cb7f25/WK_i_tunes.jpg/600x600bb.jpg", lrc: 4880419 },
      gala: { name: "Freed From Desire", by: "Gala", art: ART + "Music124/v4/70/a3/33/70a333a9-29d8-bfde-fe2d-79d2a9a72518/mzi.hroawrfd.tif/600x600bb.jpg", lrc: 7370392 }
    },
    // which part of each song is in the mix: from, to (seconds of the mix), what to add to a time of the song
    words: [["hold", 0, 112.05, 0.25], ["hold", 112.05, 118.4, 28.29], ["rivers", 118.45, 236.2, 90.15], ["survive", 301.75, 384.4, 135.97], ["gala", 384.45, 584, 376.05]]
  };
  // the beats: a = from this second, then either regular beats (t = one "1" of the bar, p = seconds per beat) or the list of the real ones (ms, each one after the last)
  var SEGS = [
    { s: "hold", a: 0, t: 0.208, p: 0.410956 },
    { s: "hold", a: 86.0, t: 86.0978, p: 0.410956 },
    { s: "hold", a: 112.05, t: 110.8502, p: 0.410956 },
    { s: "rivers", a: 118.45, t: 118.5845, p: 0.491805 },
    { s: "final", a: 236.24, t: 236.5145, p: 0.509903 },
    { s: "survive", a: 301.75, list: [301428, 459, 454, 459, 459, 449, 454, 459, 459, 454, 469, 469, 459, 459, 469, 464, 449, 459, 464, 459, 464, 469, 454, 458, 459, 469, 469, 464, 464, 459, 464, 474, 474, 459, 459, 459, 464, 464, 449, 449, 449, 454, 454, 454, 454, 453, 454, 459, 459, 459, 459, 454, 459, 454, 459, 459, 469, 469, 469, 469, 484, 474, 464, 459, 439, 454, 463, 469, 459, 444, 474, 459, 459, 464, 459, 464, 464, 469, 464, 459, 454, 459, 454, 464, 459, 459, 459, 463, 454, 444, 444, 454, 439, 439, 439, 444, 449, 464, 459, 459, 454, 454, 449, 464, 464, 464, 459, 459, 464, 469, 464, 469, 469, 464, 463, 459, 479, 479, 469, 459, 454, 459, 459, 459, 464, 464, 454, 459, 459, 459, 454, 459, 454, 459, 459, 463, 464, 469, 464, 464, 469, 454, 459, 454, 459, 454, 454, 454, 459, 454, 454, 459, 469, 459, 454, 454, 459, 464, 473, 469, 464, 464, 464, 464, 459, 459, 459, 459, 459, 459, 459, 459, 459, 459, 459, 464, 469, 459, 453, 454, 454, 459, 459, 459] },
    { s: "gala", a: 384.45, t: 383.7089, p: 0.46518 }
  ];
  // loudness, one digit per half second
  var LEVEL = "222222222222224354374444556444644777777887778849778688788897878888999999999999899899999998998878887877876777887778787769898989999989998998897999889998887889888877678445445727747467476674776747767578989998898998999999889999878775423222222222222354557777899988997999899979997889789988987889788889888988898879788998999799989888999898888898889899988898899889989998998899879888998899889978897888898978898889788988887898899989998988898889899998998222222222222335222222222223244428999832332222223224322335345555544564245698665565555534556467654644554355555565557566788899998787878887778889877898879999888899999976657866866833788456555466775554577778776755775756478746746776578999999999998888888888788888998999799998888898887998998899999899898799997688889887878788757866676765453222322222266532243653323356432244653322375545534543344575545524542355275546566655565686657677666726699989989988889999988999898766798877778877778898777778877857878877889798888878878889798878899888889878889998889899878898999899999888899866465666654366999989999888999998989999888888887777788778778877777788878799534344444455558556566666672669988999998888999998999999888999554566755345767444466754342222222222222";
  var base = 0;
  SEGS.forEach(function (s, i) {
    s.n = base; s.end = i + 1 < SEGS.length ? SEGS[i + 1].a : MIX.len;
    if (s.list) { var x = 0; s.list = s.list.map(function (d) { x += d; return x / 1000; }); }
    base += 4 * Math.ceil(((s.end - (s.list ? s.list[0] : s.t)) / (s.p || 0.4) + 8) / 4);   // the numbers only go up, and a multiple of 4 is always the "1"
  });
  function segAt(pos) { for (var i = SEGS.length - 1; i > 0; i--) if (pos >= SEGS[i].a) return SEGS[i]; return SEGS[0]; }
  // position in the mix (seconds) -> beat number with decimals, seconds per beat, song
  function beatAt(pos) {
    var s = segAt(pos), l = s.list; if (!l) return { b: s.n + (pos - s.t) / s.p, p: s.p, s: s.s };
    var lo = 0, hi = l.length - 2; while (lo < hi) { var m = (lo + hi + 1) >> 1; if (l[m] <= pos) lo = m; else hi = m - 1; }
    return { b: s.n + lo + (pos - l[lo]) / (l[lo + 1] - l[lo]), p: (l[Math.min(l.length - 1, lo + 5)] - l[Math.max(0, lo - 4)]) / (Math.min(l.length - 1, lo + 5) - Math.max(0, lo - 4)), s: s.s };
  }
  function levelAt(pos) { return (+LEVEL[Math.max(0, Math.min(LEVEL.length - 1, Math.floor(pos * 2)))] || 0) / 9; }
  function calmAt(pos) { return MIX.calm.some(function (c) { return pos >= c[0] && pos < c[1]; }); }
  // seconds before midnight as shown on the screen: the last ten follow the countdown clip of the mix (0.9 s each)
  function leftAt(pos) {
    if (pos >= MIX.ten) return pos >= MIX.zero ? MIX.zero - pos : (MIX.zero - pos) / (MIX.zero - MIX.ten) * 10;
    var m = MIX.zero - 60; return pos >= m ? 10 + (MIX.ten - pos) / (MIX.ten - m) * 50 : MIX.zero - pos;
  }
  function parse(text) {
    var out = []; (text || "").split("\n").forEach(function (l) { var m = /^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/.exec(l.trim()); if (m) out.push([+m[1] * 60 + +m[2], m[3].trim()]); }); return out;
  }
  // lyrics of the song -> lines at the times of the mix (ms)
  function lines(id, lrc) {
    var out = [], all = parse(lrc);
    MIX.words.forEach(function (w) {
      if (w[0] !== id) return;
      all.forEach(function (l) { var t = l[0] + w[3]; if (t >= w[1] - 1.5 && t < w[2] - 0.6) out.push({ t: Math.round(Math.max(t, w[1]) * 1000), s: l[1].replace("I'm on border", "I'm the daughter") }); });
    });
    return out;
  }
  // the lyrics come from LRCLIB when the page opens and stay in the browser: no internet needed at midnight
  async function loadLyrics() {
    var got = {}; try { got = JSON.parse(localStorage.getItem("ny_mix_lrc") || "{}"); } catch (e) {}
    for (var id in MIX.songs) {
      var n = MIX.songs[id].lrc; if (!n || got[n]) continue;
      try { var r = await fetch("https://lrclib.net/api/get/" + n); if (r.ok) { got[n] = (await r.json()).syncedLyrics || ""; localStorage.setItem("ny_mix_lrc", JSON.stringify(got)); } } catch (e) {}
      await new Promise(function (ok) { setTimeout(ok, 700); });
    }
    var out = {}; for (id in MIX.songs) out[id] = MIX.songs[id].lrc ? lines(id, got[MIX.songs[id].lrc]) : [];
    return out;
  }
  // The clock of a PC can be wrong by several seconds. The web server's is right, but it only gives whole seconds:
  // several answers narrow it down to a few hundredths.
  function Clock() { this.off = 0; this.ok = false; this.err = null; }
  Clock.prototype.now = function () { return Date.now() + this.off; };
  Clock.prototype.sync = async function () {
    var lo = -Infinity, hi = Infinity, p0 = performance.now(), d0 = Date.now();
    for (var i = 0; i < 14; i++) {
      try {
        var a = performance.now(), r = await fetch("/newyear27/mix.js?t=" + Math.random(), { method: "HEAD", cache: "no-store" }), b = performance.now(), s = Date.parse(r.headers.get("date"));
        if (s) { lo = Math.max(lo, s - (d0 + b - p0)); hi = Math.min(hi, s + 1000 - (d0 + a - p0)); }
      } catch (e) {}
      await new Promise(function (ok) { setTimeout(ok, 180 + (i * 137) % 260); });
    }
    if (hi > lo && isFinite(hi - lo)) { this.off = (lo + hi) / 2; this.err = (hi - lo) / 2; this.ok = true; }
    return this.ok;
  };
  Clock.prototype.keep = function () { var me = this; me.sync(); setInterval(function () { me.sync(); }, 180000); return me; };
  var api = { MIX: MIX, SEGS: SEGS, beatAt: beatAt, levelAt: levelAt, calmAt: calmAt, leftAt: leftAt, segAt: segAt, lines: lines, loadLyrics: loadLyrics, Clock: Clock };
  if (typeof module !== "undefined") module.exports = api; else root.NYMix = api;
})(this);
