/* galerie.js — every photo of the party for the organisers, by hour, with downloads.
   Phones get the share sheet ("save the images"), in groups; computers get one .zip. */
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var GROUP = 30, photos = [], picking = false, picked = new Set(), at = 0, ready = null, job = 0;
  var phone = matchMedia("(pointer:coarse)").matches && !!navigator.canShare;
  var F = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  function when(iso) {
    var p = {}; F.formatToParts(new Date(iso)).forEach(function (x) { p[x.type] = x.value; });
    return { key: p.year + p.month + p.day + p.hour, h: p.hour + "h", time: p.hour + ":" + p.minute, file: "nouvel-an-" + p.hour + "h" + p.minute + "m" + p.second };
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(text, fn) { var b = el("button", "", text); b.type = "button"; b.onclick = fn; return b; }
  function say(t) { $("msg").textContent = t; $("msg").hidden = !t; }

  function render() {
    var groups = [];
    photos.forEach(function (p) {
      var g = groups[groups.length - 1];
      if (!g || g.key !== p.w.key) groups.push(g = { key: p.w.key, h: p.w.h, list: [] });
      g.list.push(p);
    });
    groups.forEach(function (g) {
      var head = el("div", "hour"), grid = el("div", "grid");
      head.id = "h" + g.key;
      head.append(el("h2", "", g.h), btn("Télécharger " + g.h + " (" + g.list.length + ")", function () { download(g.list, g.h); }));
      g.list.forEach(function (p) {
        var b = btn("", function () {
          if (!picking) return look(photos.indexOf(p));
          if (!picked.delete(p.id)) picked.add(p.id);
          b.setAttribute("aria-pressed", picked.has(p.id)); bar();
        });
        var i = el("img"); i.loading = "lazy"; i.decoding = "async"; i.alt = "Photo de " + p.w.time; i.src = p.thumb || p.url;
        b.append(i); grid.append(b);
      });
      $("hours").append(btn(g.h + " (" + g.list.length + ")", function () { head.scrollIntoView({ behavior: "smooth" }); }));
      $("list").append(head, grid);
    });
    $("sub").textContent = photos.length ? photos.length + " photos, rangées par heure" : "Aucune photo.";
    $("sheet").hidden = !photos.length;
  }

  function reset() { job++; ready = null; $("go").hidden = true; say(""); }
  function bar() {
    reset();
    $("pick").textContent = picking ? "Annuler" : "Choisir des photos";
    $("all").textContent = picking ? "Télécharger la sélection (" + picked.size + ")" : "Tout télécharger";
    $("all").disabled = picking && !picked.size;
  }
  $("pick").onclick = function () {
    picking = !picking; picked.clear();
    document.querySelectorAll(".grid button").forEach(function (b) { if (picking) b.setAttribute("aria-pressed", "false"); else b.removeAttribute("aria-pressed"); });
    bar();
  };
  $("all").onclick = function () { download(picking ? photos.filter(function (p) { return picked.has(p.id); }) : photos, picking ? "selection" : "toutes"); };

  async function file(p) {
    var r = await fetch(p.url);
    if (!r.ok) throw new Error();
    return new File([await r.blob()], p.w.file + "-" + p.id.slice(0, 4) + ".jpg", { type: "image/jpeg" });
  }

  // The photos are fetched first; the share sheet and the download then need their own tap.
  async function download(list, name) {
    reset();
    var me = job, files = [];
    $("go").hidden = false; $("go").disabled = true;
    try {
      for (var i = 0; i < list.length; i += 6) {
        $("go").textContent = "Préparation… " + i + " / " + list.length;
        var part = await Promise.all(list.slice(i, i + 6).map(file));
        if (me !== job) return;
        files.push.apply(files, part);
      }
      ready = { files: files, name: name, from: 0 };
      if (!phone || !navigator.canShare({ files: files.slice(0, 1) })) ready.zip = await zip(files);
      if (me !== job) return;
      offer();
    } catch (e) { if (me === job) { $("go").hidden = true; say("Le téléchargement a échoué. Vérifie la connexion et réessaie."); } }
  }
  function offer() {
    var n = ready.files.length;
    $("go").disabled = false;
    $("go").textContent = ready.zip ? "Enregistrer le fichier .zip (" + n + " photos)"
      : "Enregistrer les photos " + (ready.from + 1) + " à " + Math.min(ready.from + GROUP, n) + " sur " + n;
    say(ready.zip ? "" : "Dans le menu qui s'ouvre, touche « Enregistrer les images ».");
  }
  $("go").onclick = async function () {
    if (!ready) return;
    if (ready.zip) return keep(ready.zip, "new-year-27-" + ready.name + ".zip");
    try { await navigator.share({ files: ready.files.slice(ready.from, ready.from + GROUP) }); }
    catch (e) { if (e && e.name !== "AbortError") say("Ce navigateur refuse le partage : ouvre le lien dans Safari ou Chrome."); return; }
    ready.from += GROUP;
    if (ready.from >= ready.files.length) { reset(); say("C'est fait !"); } else offer();
  };
  function keep(blob, name) {
    var a = el("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  }

  // a .zip without compression (JPEGs do not shrink)
  var TABLE = new Uint32Array(256).map(function (_, n) { for (var k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
  async function zip(files) {
    var parts = [], dir = [], offset = 0, size = 0;
    function head(len, fields) {
      var v = new DataView(new ArrayBuffer(len)), o = 0;
      fields.forEach(function (f) { if (f[0] === 4) v.setUint32(o, f[1], true); else v.setUint16(o, f[1], true); o += f[0]; });
      return v.buffer;
    }
    for (var i = 0; i < files.length; i++) {
      var data = new Uint8Array(await files[i].arrayBuffer()), name = new TextEncoder().encode(files[i].name), c = 0xffffffff;
      for (var j = 0; j < data.length; j++) c = TABLE[(c ^ data[j]) & 255] ^ (c >>> 8);
      c = (c ^ 0xffffffff) >>> 0;
      var common = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x5c21], [4, c], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
      parts.push(head(30, [[4, 0x04034b50]].concat(common)), name, data);
      dir.push(head(46, [[4, 0x02014b50], [2, 20]].concat(common, [[2, 0], [2, 0], [2, 0], [4, 0], [4, offset]])), name);
      offset += 30 + name.length + data.length; size += 46 + name.length;
    }
    return new Blob(parts.concat(dir, [head(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]])]), { type: "application/zip" });
  }

  // one photo, full screen
  function look(i) {
    at = Math.max(0, Math.min(photos.length - 1, i));
    var p = photos[at];
    $("big").src = p.url; $("cap").textContent = p.w.time; $("save").textContent = "Enregistrer"; $("view").hidden = false;
    $("prev").disabled = at === 0; $("next").disabled = at === photos.length - 1;
  }
  $("prev").onclick = function () { look(at - 1); };
  $("next").onclick = function () { look(at + 1); };
  $("close").onclick = function () { $("view").hidden = true; };
  $("save").onclick = async function () {
    var b = $("save"); b.textContent = "Un instant…";
    try {
      var f = await file(photos[at]);
      if (phone && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else keep(f, f.name);
      b.textContent = "Enregistrer";
    } catch (e) { b.textContent = e && e.name === "AbortError" ? "Enregistrer" : "Réessayer"; }
  };

  var key = new URLSearchParams(location.hash.slice(1)).get("k");
  fetch("/api/newyear/photo-gallery", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: key || "" }), cache: "no-store" })
    .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j.photos; }); })
    .then(function (l) { photos = l; l.forEach(function (p) { p.w = when(p.created_at); }); render(); })
    .catch(function (e) { $("sub").textContent = e instanceof TypeError || !e.message ? "Pas de connexion. Recharge la page." : e.message; });
})();
