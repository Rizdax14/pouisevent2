/* Live link between the PC that plays the music (son.html) and the screen of the bar (tv.html).
   Only the beat travels (tempo, position, loudness), never the sound. It uses a Supabase Realtime broadcast channel;
   the name of the channel comes from the admin key, so nobody else can find it. Nothing is stored. */
(function (root) {
  "use strict";
  var HOST = "daerxouhvmvqhirgyrjr.supabase.co";
  // public "anon" key, the same as in utopia-events.js (not a secret)
  var ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRhZXJ4b3Vodm12cWhpcmd5cmpyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ0NzM1NTMsImV4cCI6MjA5MDA0OTU1M30.CHaqQj8dd-C6NmA6JUkjzL5xtY8drzHqlYZAtJwCzGA";
  function Link(key, onMessage, onState) {
    this.on = onMessage; this.state = onState || function () {}; this.ref = 0; this.up = false; this.wait = 1000; this.seen = 0; var me = this;
    crypto.subtle.digest("SHA-256", new TextEncoder().encode("ny27-beat:" + key)).then(function (d) {
      me.topic = "realtime:ny27-" + Array.from(new Uint8Array(d)).slice(0, 16).map(function (x) { return x.toString(16).padStart(2, "0"); }).join(""); me.open();
    });
    setInterval(function () {
      if (!me.ws) return;
      if (me.ws.readyState === 1 && Date.now() - me.seen > 45000) return me.ws.close();   // dead connection (wifi cut): open a new one
      me.raw("phoenix", "heartbeat", {});
    }, 15000);
  }
  Link.prototype.open = function () {
    var me = this, ws = this.ws = new WebSocket("wss://" + HOST + "/realtime/v1/websocket?apikey=" + ANON + "&vsn=1.0.0"), again = false;
    ws.onopen = function () { me.seen = Date.now(); me.joinRef = String(++me.ref); me.raw(me.topic, "phx_join", { config: { broadcast: { ack: false, self: false }, presence: { key: "" }, postgres_changes: [], private: false } }, me.joinRef); };
    ws.onmessage = function (e) {
      me.seen = Date.now(); var m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.topic !== me.topic) return;
      if (m.event === "phx_reply" && m.ref === me.joinRef) { if (m.payload.status === "ok") { me.up = true; me.wait = 1000; me.state(true); } else ws.close(); }
      else if (m.event === "broadcast" && m.payload) me.on(m.payload.event, m.payload.payload || {});
      else if (m.event === "phx_error" || m.event === "phx_close") ws.close();
    };
    ws.onclose = function () { if (again) return; again = true; me.up = false; me.state(false); setTimeout(function () { me.open(); }, me.wait); me.wait = Math.min(10000, me.wait * 1.6); };
    ws.onerror = function () { ws.close(); };
  };
  Link.prototype.raw = function (topic, event, payload, ref) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ topic: topic, event: event, payload: payload, ref: ref || String(++this.ref), join_ref: topic === "phoenix" ? null : this.joinRef })); };
  Link.prototype.send = function (event, data) { if (this.up) this.raw(this.topic, "broadcast", { type: "broadcast", event: event, payload: data }); };
  root.NYLink = Link;
})(this);
