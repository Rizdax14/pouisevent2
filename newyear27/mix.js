/* The show that goes with the mix of the party, "MIX NEW YEAR 27 EN SAH.mp3" (15 min 53, midnight at 9:45.6).
   Nothing here plays or contains the music: only its times, measured on the file. The page son.html plays the file from the PC
   of the party, tv.html follows its position. If the mix is edited again, these times must be measured again. */
(function (root) {
  "use strict";
  var ART = "https://is1-ssl.mzstatic.com/image/thumb/";
  var MIX = {
    len: 953.54, over: 950.5,       // over = the last sound, then silence
    zero: 585.57, ten: 575.57,      // midnight: where the "GO" of the countdown is in the Premiere project, right after "I will survive"
    drop: 599.5,                    // the "la la la" comes in
    drops: [63.79, 93.79, 108.79, 149.95, 328.9, 336, 482, 585.57, 599.5, 654.82, 712.44, 769.68, 801.07, 876.78, 919.26],   // the bass comes (back) in
    calm: [[35, 63.6], [137.5, 149.9], [305.8, 313.5], [430.5, 481.9], [605.5, 622.5], [697, 712.4], [728, 769.6], [786, 801], [868, 876.7], [905, 919.2], [934, 953.6]],
    songs: {   // cols: for the covers that are only black or grey
      feel: { name: "I Gotta Feeling", by: "Black Eyed Peas", art: ART + "Music116/v4/b1/d1/ae/b1d1ae62-12dd-eb84-3e46-643c444da662/09UMGIM13833.rgb.jpg/600x600bb.jpg", lrc: 4210537 },
      hold: { name: "Can't Hold Us", by: "Macklemore & Ryan Lewis", art: ART + "Music115/v4/5e/5f/81/5e5f81c7-849e-63f6-6ffd-8801145bfd97/707541525398.jpg/600x600bb.jpg", cols: ["#ffb52e", "#ff5a2b", "#ffe08a"], lrc: 8291757 },
      rivers: { name: "I Follow Rivers", by: "Lykke Li, The Magician", art: ART + "Music/ea/44/17/mzi.ppexxzna.jpg/600x600bb.jpg", cols: ["#2fa8ff", "#19d3c5", "#7a6bff"], lrc: 38099558 },
      survive: { name: "I Will Survive", by: "Hermes House Band", art: ART + "Music/v4/61/07/0d/61070d6c-a278-e639-58c6-466f54cb7f25/WK_i_tunes.jpg/600x600bb.jpg", lrc: 4880419 },
      gala: { name: "Freed From Desire", by: "Gala", art: ART + "Music124/v4/70/a3/33/70a333a9-29d8-bfde-fe2d-79d2a9a72518/mzi.hroawrfd.tif/600x600bb.jpg", lrc: 7370392 }
    },
    // which part of each song is in the mix: from, to (seconds of the mix), then what to add to a time of the song,
    // or a list of [time in the song, time in the mix] where the mix changes the speed
    words: [
      ["feel", 0, 139.5, [[0, 3.36], [95.13, 98.48], [97.94, 101.3], [100.75, 104.11], [103.56, 106.92], [106.38, 109.73], [109.19, 112.51], [112.0, 115.24], [114.81, 117.93], [117.63, 120.61], [120.44, 123.24], [123.25, 125.87], [126.06, 128.43], [128.88, 130.97], [131.69, 133.49], [134.5, 135.98], [137.31, 138.45]]],
      ["hold", 139.5, 328.4, [[0, 130.22], [165, 295.22], [167.65, 297.87], [170.11, 300.33], [172.58, 302.8], [175.04, 305.26], [177.51, 307.75], [179.98, 310.22], [182.44, 312.72], [184.91, 315.25], [187.37, 317.81], [189.84, 320.4], [192.3, 323.01], [194.77, 325.68], [197.23, 328.4], [199.7, 331.18], [202.16, 334.03], [204.63, 336.96]]],
      ["rivers", 328.4, 456.6, 300.1],
      ["survive", 456.7, 705, 456.85],
      ["gala", 728, 742.4, [[196.68, 730.1], [206, 739.35]]],
      ["gala", 742.4, 950, [[3.61, 745.1], [196.04, 936.1], [206.07, 946.1]]]
    ]
  };
  // the beats: a = from this second, then either regular beats (t = one "1" of the bar, p = seconds per beat) or the list of the real ones (ms, each one after the last)
  var SEGS = [
    { s: "feel", a: 0, t: 0.0449, p: 0.46875 },
    { s: "feel", a: 99.42, list: [99422, 469, 469, 469, 469, 469, 469, 469, 464, 469, 469, 469, 469, 468, 474, 464, 469, 484, 454, 464, 469, 474, 464, 479, 469, 459, 459, 444, 474, 444, 454, 458, 459, 454, 454, 454, 449, 449, 449, 449, 444, 449, 444, 449, 444, 449, 444, 439, 444, 439, 444, 429, 434, 449, 429, 434, 434, 454, 429, 414, 424, 439, 424, 429, 434, 424, 424, 424, 425, 424, 419, 419, 424, 424, 424, 424, 404, 419, 414, 414, 419, 409, 414, 409, 409, 414, 419, 420, 399, 404, 409, 414] },
    { s: "hold", a: 139.5, t: 140.0857, p: 0.410893 },
    { s: "hold", a: 296.23, list: [296225, 419, 404, 409, 414, 409, 409, 410, 414, 409, 409, 419, 414, 404, 404, 414, 414, 409, 414, 409, 409, 414, 409, 410, 414, 419, 419, 434, 394, 404, 419, 404, 414, 409, 414, 419, 419, 429, 414, 400, 419, 419, 404, 439, 409, 424, 439, 439, 414, 429, 424, 429, 424, 434, 424, 434, 424, 439, 434, 439, 429, 439, 434, 434, 439, 444, 444, 444, 444, 449, 439, 454, 449, 454, 454, 454, 459, 459, 459, 454, 469] },
    { s: "rivers", a: 330.24, list: [330243, 469, 464, 474, 468, 474, 479, 479, 479, 484, 479, 484, 499, 484, 498] },
    { s: "rivers", a: 336.0, t: 335.9764, p: 0.491834 },
    { s: "survive", a: 456.7, list: [458374, 468, 455, 449, 445, 437, 434, 442, 447, 444, 453, 464, 462, 459, 458, 459, 459, 451, 452, 455, 455, 462, 462, 456, 445, 439, 444, 453, 456, 451, 447, 456, 469, 468, 464, 459, 449, 448, 459, 465, 460, 449, 439, 449, 468, 469, 461, 455, 450, 452, 455, 458, 466, 467, 452, 457, 465, 460, 459, 464, 469, 470, 469, 467, 461, 459, 457, 459, 463, 457, 453, 460, 463, 459, 451, 454, 468, 465, 454, 461, 472, 464, 451, 448, 458, 465, 456, 455, 472, 476, 467, 462, 464, 463, 460, 460, 461, 457, 458, 462, 465, 464, 457, 461, 467, 459, 450, 454, 461, 466, 465, 462, 461, 453, 445, 457, 469, 471, 461, 454, 462, 461, 458, 460, 462, 462, 466, 466, 466, 463, 455, 454, 459, 458, 454, 456, 463, 468, 465, 456, 459, 468, 465, 465, 466, 459, 454, 454, 459, 461, 460, 460, 464, 466, 465, 461, 460, 469, 463, 450, 454, 460, 462, 455, 457, 470, 466, 458, 463, 463, 461, 462, 467, 461, 454, 454, 458, 463, 469, 467, 465, 461, 450, 453, 464, 468, 466, 461, 462, 460, 453, 451, 464, 466, 459, 459, 464, 465, 463, 463, 465, 459, 453, 460, 468, 465, 459, 460, 460, 450, 447, 456, 467, 469, 460, 455, 464, 461, 451, 454, 469, 466, 453, 460, 475, 472, 460, 456, 459, 462, 459, 457, 462, 464, 461, 459, 462, 457, 444, 446, 467, 477, 459, 449, 461, 465, 452, 455, 474, 474, 461, 458, 463, 465, 461, 460, 467, 470, 462, 452, 457, 464, 464, 460, 460, 464, 464, 460, 460, 461, 451, 451, 467, 465, 455, 456, 460, 466, 462, 454, 459, 462, 459, 458, 460, 463, 461, 458, 459, 461, 462, 461, 462, 461, 462, 462, 463, 460, 460, 461, 459, 462, 465, 463, 459, 459, 463, 460, 455, 455, 462, 468, 465, 459, 459, 461, 459, 455, 454, 455] },
    { s: "survive", a: 605.6, list: [605260, 689, 724, 768, 761, 745, 734, 735, 758, 771, 762, 736, 703, 692, 690, 686, 685, 678, 680, 688, 700, 723, 736, 735, 749, 760, 757, 743, 717, 714, 718, 716, 716, 706, 674, 668, 686, 679, 677, 678, 656, 636, 636, 635, 622, 617, 606, 599, 591, 575, 566, 563, 557, 555, 553, 542, 535, 529, 523, 522, 522, 516, 511, 505, 497, 490, 491, 488, 480, 478, 472, 472, 461, 448, 454, 464, 464, 455, 455, 453, 430, 426, 434, 432, 434, 436, 436, 439, 435, 432, 433, 436, 442, 445, 444, 438, 435, 443, 452, 452, 444, 443, 441, 439, 440, 444, 444, 438, 438, 440, 439, 439, 434, 428, 426, 426, 418, 411, 417, 419, 414, 406, 398, 396, 396, 395, 396, 396, 395, 391, 389, 388, 388, 388, 394, 395, 391, 384, 375, 384, 398, 394, 383, 376, 382, 396, 396, 389, 385, 385, 385, 382, 375, 376, 380, 374, 368, 371, 370, 363, 359, 366, 366, 362, 357, 358, 362, 368, 375, 375, 374, 370, 373, 385, 387, 382, 368, 368, 378, 378, 374, 368, 371, 386, 394, 391, 386, 380, 372, 372, 374, 366, 363, 363, 367, 374, 374, 371, 364, 354, 347, 345, 353, 367, 373, 366, 368, 381, 389, 389, 373, 361, 375] },
    { s: "gala", a: 705.0, t: 705.0486, p: 0.461655 },
    { s: "gala", a: 926.4, t: 926.643, p: 0.46348 }
  ];
  // loudness, one digit per half second
  var LEVEL = "11111146553334344323345343333544323322443334344323345333333544333455333334554465445544654554444545333334554465445544654554444546667666777787677776776777777777667666777777677776776777767779888888888888888888888888987478888888899988988889998988899388888888878887578886398766766566575666667666755778777888879859788688888897878888899998999989899899989998988878887887876877888878878779898988989978998998897999889998887789898877678556555747757577576675776757767678989998898998999999889999889998988989888898999865565688888898797887788888887989898998799999889899988988789989898898998899899889899989999989989999899998899998756555545646777776677778787777778887887889888888888888889889877998897879887878898888787977886779787877797688677967887777768777878887777687778776778788867787778777877787678778978887778778777988787767787767676877776768777778777777786678677867777787634433333434345544443444443435554444443334445433333223354223221223222222122221112112232133435443323232337566556566666555556656555667776666557656666556566655655666775666576666675665566566566765654554555655546664565655467777766765667676666665565766667778667756777667755666665565677777677757666767565556656656677797666666556666655666666665666776666666556766666666566655566667767755677655464354464465554557634555246554454455565665645565555556645554656556767887776777666666666666666677678667776666677666667776767877777766667776556657666556556544554555565565555566666656798787888877888988887889887788865565676545576755556676545326533111354331117533111454424457654354665434556544455654434475555545654455575556545554555376656566565666676766676675666888787888888788988878988878666877777777777776887777787777678777777787877778787778887777778887887887787888888787887778888878788888788996666656666536688888899887879898888889888777798777778776778787776768787779854545555556666766666666667466988878898887899987878898788888655656675555667655556775454211000000000";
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
  // seconds before midnight as shown on the screen: the last ten are real seconds
  function leftAt(pos) {
    if (pos >= MIX.ten) return pos >= MIX.zero ? MIX.zero - pos : (MIX.zero - pos) / (MIX.zero - MIX.ten) * 10;
    var m = MIX.zero - 60; return pos >= m ? 10 + (MIX.ten - pos) / (MIX.ten - m) * 50 : MIX.zero - pos;
  }
  function parse(text) {
    var out = []; (text || "").split("\n").forEach(function (l) { var m = /^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/.exec(l.trim()); if (m) out.push([+m[1] * 60 + +m[2], m[3].trim()]); }); return out;
  }
  function at(map, x) {
    if (typeof map === "number") return x + map;
    var i = 1; while (i < map.length - 1 && map[i][0] < x) i++;
    var a = map[i - 1], b = map[i]; return a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0]);
  }
  // lyrics of the song -> lines at the times of the mix (ms)
  function lines(id, lrc) {
    var out = [], all = parse(lrc);
    MIX.words.forEach(function (w) {
      if (w[0] !== id) return;
      all.forEach(function (l) { var t = at(w[3], l[0]); if (t >= w[1] - 1.5 && t < w[2] - 0.6) out.push({ t: Math.round(Math.max(t, w[1]) * 1000), s: l[1].replace("I'm on border", "I'm the daughter") }); });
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
  // the song that everybody sings: its lyrics take the whole screen, except for the last ten seconds and midnight itself
  function bigAt(pos) { return segAt(pos).s === "survive" && (pos < MIX.ten || pos >= MIX.drop); }
  var api = { bigAt: bigAt, MIX: MIX, SEGS: SEGS, beatAt: beatAt, levelAt: levelAt, calmAt: calmAt, leftAt: leftAt, segAt: segAt, lines: lines, loadLyrics: loadLyrics, Clock: Clock };
  if (typeof module !== "undefined") module.exports = api; else root.NYMix = api;
})(this);
