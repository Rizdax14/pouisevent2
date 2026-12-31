/* album.js — the album on the guests' phones, opened over the camera page (so the camera stays allowed).
   NYAlbum.setup(code, device) once, then NYAlbum.open("all" | "mine"). */
(function () {
  var code, device, tab = "all", hour = "", newest = true, photos = null, error = "", timer = null, viewing = null, blobs = {};
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, fn) { var b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; }

  // hours are those of the bar, whatever the phone's settings; the day is kept so that 00h comes after 23h
  var F = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  function when(iso) {
    var p = {}; F.formatToParts(new Date(iso)).forEach(function (x) { p[x.type] = x.value; });
    return { key: p.year + p.month + p.day + p.hour, h: p.hour + "h", time: p.hour + ":" + p.minute };
  }

  var box = el("section", "alb"), head = el("div", "alb-head"), tabs = el("div", "alb-tabs"), hours = el("div", "alb-hours"), body = el("div", "alb-body");
  var tAll = btn("", "Album", function () { pick("all"); }), tMine = btn("", "Mes photos", function () { pick("mine"); });
  var order = btn("alb-order", "", function () { newest = !newest; render(true); });
  box.hidden = true; box.setAttribute("aria-label", "Album photo");
  tabs.append(tAll, tMine);
  var x = btn("alb-x", "×", function () { history.back(); }); x.setAttribute("aria-label", "Fermer l'album");
  head.append(tabs, x); box.append(head, hours, body);

  var view = el("div", "alb-view"), big = el("img"), cap = el("p"), foot = el("div", "alb-foot");
  var prev = btn("alb-x", "‹", function () { step(-1); }), next = btn("alb-x", "›", function () { step(1); }), save = btn("btn", "Enregistrer", keep);
  prev.setAttribute("aria-label", "Photo précédente"); next.setAttribute("aria-label", "Photo suivante"); big.alt = "";
  var vx = btn("alb-x alb-close", "×", function () { history.back(); }); vx.setAttribute("aria-label", "Fermer la photo");
  foot.append(prev, save, next); view.append(vx, big, cap, foot); view.hidden = true;

  function pick(t) { tab = t; hour = ""; render(true); }
  function inTab() { return (photos || []).filter(function (p) { return tab === "all" || p.mine; }); }
  function shown() {
    var l = inTab().filter(function (p) { return !hour || p.w.key === hour; });
    return newest ? l.reverse() : l;
  }
  function render(top) {
    tAll.setAttribute("aria-pressed", tab === "all"); tMine.setAttribute("aria-pressed", tab === "mine");
    var list = inTab(), by = {}, keys = [];
    list.forEach(function (p) { if (!by[p.w.key]) { by[p.w.key] = { h: p.w.h, n: 0 }; keys.push(p.w.key); } by[p.w.key].n++; });
    if (hour && !by[hour]) hour = "";
    var left = hours.scrollLeft;
    hours.replaceChildren(order); order.textContent = newest ? "↓ Récentes" : "↑ Anciennes";
    order.setAttribute("aria-label", newest ? "Les plus récentes d'abord. Toucher pour inverser" : "Les plus anciennes d'abord. Toucher pour inverser");
    [""].concat(keys).forEach(function (k) {
      var b = btn("", k ? by[k].h + " (" + by[k].n + ")" : "Tout (" + list.length + ")", function () { hour = k; render(true); });
      b.setAttribute("aria-pressed", k === hour); hours.append(b);
    });
    hours.scrollLeft = left; hours.hidden = !list.length;
    var y = body.scrollTop; body.replaceChildren();
    if (!list.length) {
      body.append(el("p", "alb-empty", error || (!photos ? "Chargement…" : tab === "mine" ? "Tu n'as pas encore envoyé de photo avec ce téléphone." : "Pas encore de photo. À toi de lancer l'album !")));
      return;
    }
    var grid, cur = null;
    shown().forEach(function (p) {
      if (p.w.key !== cur) { cur = p.w.key; grid = el("div", "alb-grid"); body.append(el("h2", "", p.w.h), grid); }
      var b = btn("", null, function () { look(p); }), i = el("img"); i.loading = "lazy"; i.decoding = "async"; i.alt = "Photo de " + p.w.time; i.src = p.thumb || p.url;
      b.append(i); grid.append(b);
    });
    body.scrollTop = top ? 0 : y;
  }
  function load() {
    return fetch("/api/newyear/photo-album", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code, device: device }), cache: "no-store" })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j.photos; }); })
      .then(function (l) {
        var same = photos && !error && photos.map(function (p) { return p.id; }).join() === l.map(function (p) { return p.id; }).join();
        error = ""; if (same) return;
        l.forEach(function (p) { p.w = when(p.created_at); }); photos = l; render();
      })
      .catch(function (e) { if (!photos || !photos.length) { error = e instanceof TypeError || !e.message ? "Pas de connexion. Réessaie dans un instant." : e.message; render(); } });
  }

  // one photo, full screen: swipe or arrows
  function show(p) {
    viewing = p; big.src = p.url; cap.textContent = "New Year 27' | " + p.w.time; save.textContent = "Enregistrer"; save.disabled = false;
    var l = shown(), i = l.findIndex(function (q) { return q.id === p.id; });
    prev.disabled = i <= 0; next.disabled = i < 0 || i >= l.length - 1;
    if (l[i + 1]) new Image().src = l[i + 1].url;
  }
  function look(p) { show(p); view.hidden = false; history.pushState({ alb: 2 }, ""); }
  function step(d) { var l = shown(), i = l.findIndex(function (q) { return q.id === viewing.id; }); if (i >= 0 && l[i + d]) show(l[i + d]); }
  var sx = null;
  view.addEventListener("touchstart", function (e) { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  view.addEventListener("touchend", function (e) { if (sx === null) return; var d = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(d) > 50) step(d < 0 ? 1 : -1); });
  async function keep() {
    var p = viewing; save.disabled = true; save.textContent = "Un instant…";
    try {
      var b = blobs[p.id] || await fetch(p.url).then(function (r) { if (!r.ok) throw new Error(); return r.blob(); });
      blobs = {}; blobs[p.id] = b;
      var f = new File([b], "nouvel-an-" + p.w.time.replace(":", "h") + ".jpg", { type: "image/jpeg" });
      // phones: the share sheet has "save the image"; elsewhere a plain download
      if (navigator.canShare && navigator.canShare({ files: [f] }) && matchMedia("(pointer:coarse)").matches) await navigator.share({ files: [f] });
      else { var a = el("a"); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); }
      if (viewing === p) save.textContent = "Enregistrer";
    } catch (e) { if (viewing === p) save.textContent = e && e.name === "AbortError" ? "Enregistrer" : "Réessayer"; }
    if (viewing === p) save.disabled = false;
  }

  // the phone's back button closes the photo, then the album
  addEventListener("popstate", function () {
    if (!view.hidden) { view.hidden = true; big.removeAttribute("src"); return; }
    if (!box.hidden) { box.hidden = true; clearInterval(timer); if (NYAlbum.onclose) NYAlbum.onclose(); }
  });

  window.NYAlbum = {
    setup: function (c, d) { code = c; device = d; document.body.append(box, view); },
    open: function (t) {
      box.hidden = false; history.pushState({ alb: 1 }, ""); pick(t); load();
      clearInterval(timer); timer = setInterval(function () { if (!document.hidden && view.hidden) load(); }, 20000);
    }
  };
})();
