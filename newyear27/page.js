(function () {
  var PRICE = 35, MAX = 10, SALES_END = Date.parse("2026-12-25T00:00:00+01:00");
  var $ = function (id) { return document.getElementById(id); };
  var form = $("form"), pay = $("pay"), guests = $("guests"), places = 1;

  // No pinch zoom: iPhones ignore the viewport setting, so the gesture itself is cancelled
  document.addEventListener("gesturestart", function (e) { e.preventDefault(); });

  // Glitter: same colours and same spread as the poster (denser at the top)
  var seed = 7, html = "";
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  for (var i = 0; i < 90; i++) {
    var y = Math.pow(rnd(), 1.8) * 88 + 4, x = rnd() * 100, r = 0.8 + rnd() * 1.7;
    var c = rnd() < 0.72 ? "#ffd889" : rnd() < 0.5 ? "#ff9ec0" : "#8ff0ea";
    html += '<i style="left:' + x.toFixed(1) + "%;top:" + y.toFixed(1) + "%;width:" + (r * 2).toFixed(1) + "px;height:" + (r * 2).toFixed(1) +
      "px;background:" + c + ";opacity:" + (0.4 + rnd() * 0.6).toFixed(2) + ";box-shadow:0 0 " + (r * 4).toFixed(0) + "px " + c + ";--t:" + (2 + rnd() * 4).toFixed(1) + 's"></i>';
  }
  document.querySelector(".sparks").innerHTML = html;

  function notice(text) { $("notice").textContent = text; $("notice").hidden = !text; }
  function fail(text, input) {
    $("error").textContent = text; $("error").hidden = !text;
    if (input) { input.setAttribute("aria-invalid", "true"); input.focus(); }
  }
  function payLabel() { pay.textContent = "Payer " + places * PRICE + " €"; }

  function setPlaces(n) {
    places = Math.min(MAX, Math.max(1, n));
    while (guests.children.length > places - 1) guests.lastChild.remove();
    while (guests.children.length < places - 1) {
      var f = document.createElement("fieldset"), k = guests.children.length + 2;
      f.innerHTML = "<legend>Personne " + k + '</legend><div class="two">' +
        '<label>Prénom<input data-k="first_name" maxlength="60" autocomplete="off" required></label>' +
        '<label>Nom<input data-k="last_name" maxlength="60" autocomplete="off" required></label></div>';
      guests.appendChild(f);
    }
    $("places").textContent = places;
    $("less").disabled = places === 1; $("more").disabled = places === MAX;
    payLabel();
  }
  $("less").onclick = function () { setPlaces(places - 1); };
  $("more").onclick = function () { setPlaces(places + 1); };
  setPlaces(1);

  form.addEventListener("input", function (e) { e.target.removeAttribute("aria-invalid"); });
  form.addEventListener("submit", async function (e) {
    e.preventDefault(); fail("");
    var bad = Array.prototype.find.call(form.querySelectorAll("input"), function (i) { return !i.value.trim() || !i.checkValidity(); });
    if (bad) return fail(bad.type === "email" && bad.value.trim() ? "Cet e-mail n'a pas l'air correct." : "Il manque une information.", bad);
    var body = { first_name: form.first_name.value, last_name: form.last_name.value, email: form.email.value };
    body.guests = Array.prototype.map.call(guests.children, function (f) {
      return { first_name: f.querySelector("[data-k=first_name]").value, last_name: f.querySelector("[data-k=last_name]").value };
    });
    pay.disabled = true; pay.textContent = "Ouverture de HelloAsso…";
    try {
      var r = await fetch("/api/newyear/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok || !j.redirect_url) throw new Error(j.error || "Le paiement n'a pas pu s'ouvrir. Réessaie dans un instant.");
      location.href = j.redirect_url;
    } catch (err) {
      pay.disabled = false; payLabel();
      fail(err instanceof TypeError ? "Pas de connexion. Réessaie dans un instant." : err.message);
    }
  });
  // Back button from HelloAsso: the browser may restore the page with its button still disabled
  window.addEventListener("pageshow", function (e) { if (e.persisted) { pay.disabled = false; payLabel(); } });

  function showPaid(t) {
    notice(""); form.hidden = true; $("go").hidden = true; $("paid").hidden = false;
    $("paid-text").textContent = t.places > 1 ? "Tes " + t.places + " places sont payées." : "Ta place est payée.";
    $("paid-names").replaceChildren.apply($("paid-names"), t.names.map(function (n) { var li = document.createElement("li"); li.textContent = n; return li; }));
    $("reserver").scrollIntoView();
  }
  async function follow(id) {
    form.hidden = true; $("go").hidden = true;
    notice("On vérifie ton paiement auprès de HelloAsso…"); $("reserver").scrollIntoView();
    for (var n = 0; n < 10; n++) {
      var r = await fetch("/api/newyear/status?id=" + encodeURIComponent(id)).catch(function () { return null; });
      var t = r && (await r.json().catch(function () { return null; }));
      if (r && r.ok && t && t.status === "paid") return showPaid(t);
      if (r && (r.status === 404 || r.status === 400)) { form.hidden = false; $("go").hidden = false; return notice("On ne retrouve pas cette commande."); }
      await new Promise(function (ok) { setTimeout(ok, 3000); });
    }
    notice("HelloAsso n'a pas encore confirmé ton paiement. Si tu as payé, ne paie pas une deuxième fois : recharge cette page dans quelques minutes.");
  }

  var q = new URLSearchParams(location.search), id = q.get("billet");
  if (id && (q.get("erreur") || q.get("code") === "refused")) { notice("Le paiement n'est pas passé. Tu peux réessayer ci-dessous."); $("reserver").scrollIntoView(); }
  else if (id) follow(id);
  else if (q.get("retour")) { notice("Tu as quitté HelloAsso avant de payer. Ta place n'est pas réservée."); $("reserver").scrollIntoView(); }

  if (Date.now() >= SALES_END && !id) { form.hidden = true; $("go").hidden = true; notice("Les préventes sont terminées."); }
})();
