/*
 * MovenRun admin panel.
 *
 * Security notes for this page:
 * - The admin session token lives only in a variable in this tab. It is never
 *   written to storage, a cookie or the address bar, so closing the tab ends
 *   it, and other pages on this site cannot read it.
 * - The page shows or greys out buttons by role only to explain things. The
 *   API checks every permission on every call; nothing here grants anything.
 * - Everything from the API is put on the page with textContent, never as
 *   HTML, so a player's name or a reason cannot inject script.
 */
(function () {
  "use strict";

  var Auth = window.MovenRunAuth;
  var api = (function () {
    var el = document.querySelector('meta[name="movenrun-api"]');
    var v = el ? (el.getAttribute("content") || "").trim().replace(/\/+$/, "") : "";
    if (/^\{\{.*\}\}$/.test(v)) return "";
    return /^https:\/\//.test(v) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(v) ? v : "";
  })();

  // ---------------------------------------------------------------- state
  var token = null;        // admin session token (memory only)
  var pending = null;      // sign-in step 2 token (memory only)
  var me = null;           // { userId, role, permissions, stepUpPermissions, stepUpUntil, sessionExpiresAt, recoveryCodesLeft }
  var lastActivity = Date.now();
  var IDLE_MS = 15 * 60 * 1000;
  var current = "overview";

  // ---------------------------------------------------------------- tiny DOM helpers
  function $(id) { return document.getElementById(id); }
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "text") el.textContent = String(v);
      else if (k === "class") el.className = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : String(v));
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { add(el, c); }); return; }
    el.appendChild(typeof child === "string" || typeof child === "number" ? document.createTextNode(String(child)) : child);
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  function show(el, on) { el.hidden = !on; }
  var ICONS = {
    overview: "M3 12l9-8 9 8M5 10v10h14V10",
    players: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 19v-1a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.8",
    runs: "M13 4a2 2 0 1 0 0-.01M7 21l3-6 3 2v5M10 15l-1-5 4-1 3 3 3 1M6 12l3-2",
    consents: "M9 12l2 2 4-4M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z",
    safety: "M12 2v6M5.6 6.6a8 8 0 1 0 12.8 0",
    team: "M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6zM9 12l2 2 4-4",
    audit: "M4 4h16v16H4zM8 9h8M8 13h8M8 17h5",
    account: "M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10M3 22a9 9 0 0 1 18 0",
  };
  function icon(name) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    var p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", ICONS[name] || ICONS.overview);
    svg.appendChild(p);
    return svg;
  }

  function when(iso) {
    if (!iso) return "never";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "unknown";
    return d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function ago(iso) {
    var s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago";
    return Math.round(s / 86400) + " days ago";
  }
  function short(id) { return id && id.length > 14 ? id.slice(0, 8) + "…" + id.slice(-4) : id || ""; }
  function km(m) { return m === null || m === undefined ? "–" : (m / 1000).toFixed(2) + " km"; }
  function mins(s) { return s === null || s === undefined ? "–" : Math.round(s / 60) + " min"; }

  var toastTimer = null;
  function toast(text) {
    var t = $("toast");
    t.textContent = text;
    show(t, true);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { show(t, false); }, 3200);
  }

  // ---------------------------------------------------------------- API
  var MESSAGES = {
    admin_not_configured: "The admin panel isn't switched on yet on the server (its two-step key is missing).",
    unauthenticated: "Your admin session ended. Please sign in again.",
    session_expired: "Your admin session timed out. Please sign in again.",
    not_admin: "This account isn't on the admin team. An owner can add it.",
    forbidden: "Your role can't do this. An owner or admin can, or can give you a higher role.",
    step_up_required: "This needs a fresh code from your authenticator app.",
    code_invalid: "That code didn't work. Check the time on your phone and use the newest code.",
    too_many_attempts: "Too many wrong codes. Admin sign-in is paused for 15 minutes for this account.",
    not_found: "That record wasn't found. It may have been deleted.",
    conflict: "Someone already did this. Refresh to see the latest.",
    last_owner: "There must always be at least one owner.",
    invalid_request: "Something in the form isn't right. A reason needs at least 5 characters.",
    network: "Couldn't reach MovenRun. Check your connection and try again.",
    timeout: "MovenRun took too long to answer. It may be waking up; try again in a moment.",
  };
  function say(code) { return MESSAGES[code] || "Something went wrong. Please try again."; }

  function call(method, path, body) {
    if (!api) return Promise.reject({ code: "admin_not_configured" });
    var headers = { "content-type": "application/json" };
    if (token) headers.authorization = "Bearer " + token;
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 90000);
    lastActivity = Date.now();
    return fetch(api + "/admin" + path, {
      method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
    }).then(function (r) {
      clearTimeout(timer);
      return r.json().catch(function () { return null; }).then(function (data) {
        if (r.ok) return data;
        var code = data && data.error && typeof data.error.code === "string" ? data.error.code : "failed";
        if ((code === "unauthenticated" || code === "session_expired") && token) endSession(code);
        throw { code: code, extra: data && data.error };
      });
    }, function () {
      clearTimeout(timer);
      throw { code: controller.signal.aborted ? "timeout" : "network" };
    });
  }

  function can(p) { return !!(me && me.permissions.indexOf(p) >= 0); }
  function needsFresh(p) { return !!(me && me.stepUpPermissions.indexOf(p) >= 0); }
  function fresh() { return !!(me && me.stepUpUntil && new Date(me.stepUpUntil).getTime() > Date.now() + 5000); }

  // ---------------------------------------------------------------- sign-in
  function gateMsg(text, ok) {
    var m = $("gate-msg");
    m.textContent = text || "";
    m.className = ok ? "msg ok" : "msg";
    show(m, !!text);
  }
  function gateStep(name) {
    ["gate-account", "gate-enroll", "gate-code", "gate-recovery"].forEach(function (id) { show($(id), false); });
    var steps = document.querySelectorAll(".steps li");
    steps[0].className = name === "account" ? "on" : "";
    steps[1].className = name === "account" ? "" : "on";
    if (name === "account") show($("gate-account"), true);
    if (name === "enroll") { show($("gate-enroll"), true); show($("gate-code"), true); }
    if (name === "code") show($("gate-code"), true);
    if (name === "recovery") show($("gate-recovery"), true);
    if (name === "enroll" || name === "code") setTimeout(function () { $("code-input").focus(); }, 50);
  }

  function beginAdmin(playerToken) {
    gateMsg("Checking your admin access…", true);
    return call("POST", "/auth/start", { playerAccessToken: playerToken }).then(function (r) {
      gateMsg("");
      pending = r.pendingToken;
      if (r.stage === "enroll") {
        $("secret-text").textContent = r.secret.replace(/(.{4})/g, "$1 ").trim();
        $("otpauth-link").setAttribute("href", r.otpauthUri);
        gateStep("enroll");
      } else {
        gateStep("code");
      }
    }, function (e) {
      if (e.code === "not_admin" && e.extra && typeof e.extra.accountId === "string") {
        gateMsg("This account isn't on the admin team yet. Your account id is " + e.extra.accountId + ". An owner can add it in Team.");
      } else gateMsg(say(e.code));
      gateStep("account");
    });
  }

  function setupGate() {
    if (!Auth || !Auth.googleReady || !api) {
      gateMsg("The admin panel isn't connected to the MovenRun server on this site yet.");
      $("btn-google").disabled = true;
    }
    $("btn-google").addEventListener("click", function () {
      gateMsg("");
      Auth.startGoogle().catch(function (e) { gateMsg(Auth.message(e)); });
    });
    if (Auth && Auth.hasWallet && Auth.hasWallet()) {
      show($("btn-wallet"), true);
      $("btn-wallet").addEventListener("click", function () {
        gateMsg("");
        Auth.signInWithWallet({ chooser: $("wallet-chooser"), deviceLabel: "MovenRun admin panel" })
          .then(beginAdmin, function (e) { gateMsg(Auth.message(e)); });
      });
    }
    $("btn-copy-secret").addEventListener("click", function () {
      copy($("secret-text").textContent.replace(/\s/g, ""), "Key copied");
    });
    $("btn-use-backup").addEventListener("click", function () {
      show($("backup-row"), true);
      $("code-input").required = false;
      $("backup-input").focus();
    });
    $("code-input").addEventListener("input", function (ev) {
      ev.target.value = ev.target.value.replace(/\D/g, "").slice(0, 6);
      if (ev.target.value.length === 6) $("gate-code").requestSubmit();
    });
    $("gate-code").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var code = $("code-input").value.trim();
      var backup = $("backup-input").value.trim();
      var body = { pendingToken: pending };
      if (/^\d{6}$/.test(code)) body.code = code; else if (backup) body.recoveryCode = backup; else { gateMsg("Enter the 6-digit code."); return; }
      gateMsg("Verifying…", true);
      call("POST", "/auth/verify", body).then(function (r) {
        pending = null;
        token = r.token;
        me = r.me;
        gateMsg("");
        $("code-input").value = "";
        $("backup-input").value = "";
        if (r.recoveryCodes) showRecovery(r.recoveryCodes); else openApp();
      }, function (e) {
        $("code-input").value = "";
        gateMsg(say(e.code));
        if (e.code === "session_expired" || e.code === "too_many_attempts") { pending = null; gateStep("account"); }
      });
    });
    $("recovery-saved").addEventListener("change", function (ev) { $("btn-recovery-done").disabled = !ev.target.checked; });
    $("btn-recovery-done").addEventListener("click", function () { clear($("recovery-list")); openApp(); });

    if (Auth) Auth.finishGoogle("MovenRun admin panel").then(function (playerToken) {
      if (playerToken) beginAdmin(playerToken);
    }, function (e) { gateMsg(Auth.message(e)); });
  }

  function showRecovery(codes) {
    var list = clear($("recovery-list"));
    codes.forEach(function (c) { list.appendChild(h("li", { text: c })); });
    var text = "MovenRun admin backup codes (each works once)\n\n" + codes.join("\n") + "\n";
    $("btn-copy-recovery").onclick = function () { copy(text, "Backup codes copied"); };
    $("btn-download-recovery").onclick = function () { download("movenrun-admin-backup-codes.txt", text, "text/plain"); };
    gateStep("recovery");
  }

  function copy(text, done) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast(done); }, function () { toast("Copy didn't work; select the text instead."); });
  }
  function download(name, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var a = h("a", { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function endSession(code) {
    token = null;
    me = null;
    closeSheet();
    closeDrawer();
    clear($("main"));
    show($("app"), false);
    show($("gate"), true);
    gateStep("account");
    gateMsg(code ? say(code) : "You're signed out.", !code);
  }

  // ---------------------------------------------------------------- shell
  var SECTIONS = [
    { id: "overview", label: "Overview", need: "dashboard.read" },
    { id: "players", label: "Players", need: "users.read" },
    { id: "runs", label: "Run review", tab: "Runs", need: "runs.read" },
    { id: "consents", label: "Consents", need: "consents.read" },
    { id: "safety", label: "Safety switches", tab: "Safety", need: "flags.read" },
    { id: "team", label: "Admin team", tab: "Team", need: "members.read" },
    { id: "audit", label: "Audit log", need: "audit.read" },
    { id: "account", label: "My account", tab: "Me", need: null },
  ];
  var TAB_IDS = ["overview", "players", "runs", "safety", "account"];

  function openApp() {
    show($("gate"), false);
    show($("app"), true);
    buildNav();
    refreshChips();
    go(location.hash.replace("#", "") || "overview");
  }

  function buildNav() {
    var nav = clear($("nav"));
    var bar = clear($("tabbar"));
    SECTIONS.forEach(function (s) {
      if (s.need && !can(s.need)) return;
      nav.appendChild(h("button", { class: "nav-item", type: "button", "data-go": s.id, onclick: function () { go(s.id); } }, icon(s.id), s.label));
      if (TAB_IDS.indexOf(s.id) >= 0) bar.appendChild(h("button", { class: "tab", type: "button", "data-go": s.id, onclick: function () { go(s.id); } }, icon(s.id), s.tab || s.label));
    });
    var card = clear($("me-card"));
    card.appendChild(h("strong", { text: roleName(me.role) }));
    card.appendChild(document.createTextNode("Account " + short(me.userId)));
  }

  function roleName(r) { return { owner: "Owner", admin: "Admin", moderator: "Moderator", viewer: "Viewer (read only)" }[r] || r; }

  function refreshChips() {
    if (!me) return;
    $("chip-role").textContent = roleName(me.role);
    var left = Math.max(0, Math.min(new Date(me.sessionExpiresAt).getTime() - Date.now(), IDLE_MS - (Date.now() - lastActivity)));
    $("chip-session").textContent = "Session " + Math.ceil(left / 60000) + " min left";
    if (fresh()) {
      var s = Math.round((new Date(me.stepUpUntil).getTime() - Date.now()) / 1000);
      $("chip-fresh").textContent = "Code active " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
      show($("chip-fresh"), true);
    } else show($("chip-fresh"), false);
    if (left <= 0 && token) endSession("session_expired");
  }
  setInterval(refreshChips, 1000);

  function go(id) {
    var s = SECTIONS.filter(function (x) { return x.id === id && (!x.need || can(x.need)); })[0] || SECTIONS[0];
    current = s.id;
    if (location.hash !== "#" + s.id) history.replaceState(null, "", "#" + s.id);
    document.querySelectorAll("[data-go]").forEach(function (b) {
      if (b.getAttribute("data-go") === s.id) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    var main = clear($("main"));
    main.appendChild(h("div", { class: "skeleton" }));
    VIEWS[s.id](main).catch(function (e) { if (token) { clear(main); main.appendChild(h("p", { class: "msg", text: say(e.code) })); } });
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function rerender() { go(current); }

  function head(main, title, text) {
    clear(main);
    main.appendChild(h("div", { class: "page-head" }, h("h1", { text: title }), h("p", { text: text })));
  }

  // ---------------------------------------------------------------- confirmation sheet
  var sheetSubmit = null;
  function openSheet(opts) {
    $("sheet-title").textContent = opts.title;
    $("sheet-what").textContent = opts.what;
    var fields = clear($("sheet-fields"));
    (opts.fields || []).forEach(function (f) { fields.appendChild(f); });
    $("sheet-reason").value = "";
    $("sheet-code").value = "";
    var codeNeeded = opts.permission && needsFresh(opts.permission) && !fresh();
    show($("sheet-code-row"), !!codeNeeded);
    $("sheet-code").required = !!codeNeeded;
    $("sheet-go").textContent = opts.confirm || "Confirm";
    $("sheet-go").className = "btn " + (opts.danger ? "danger" : "primary");
    $("sheet-go").disabled = false;
    show($("sheet-msg"), false);
    sheetSubmit = function () {
      var reason = $("sheet-reason").value.trim();
      if (reason.length < 5) return Promise.reject({ code: "invalid_request" });
      var step = Promise.resolve();
      if (!$("sheet-code-row").hidden) {
        var code = $("sheet-code").value.trim();
        if (!/^\d{6}$/.test(code)) return Promise.reject({ code: "step_up_required" });
        step = call("POST", "/auth/step-up", { code: code }).then(function (r) { me.stepUpUntil = r.stepUpUntil; });
      }
      return step.then(function () { return opts.run(reason); });
    };
    show($("sheet"), true);
    setTimeout(function () { (fields.querySelector("input,select") || $("sheet-reason")).focus(); }, 60);
  }
  function closeSheet() { show($("sheet"), false); sheetSubmit = null; }
  $("sheet-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (!sheetSubmit) return;
    $("sheet-go").disabled = true;
    sheetSubmit().then(function (msg) {
      closeSheet();
      if (typeof msg === "string") toast(msg);
    }, function (e) {
      $("sheet-go").disabled = false;
      if (e.code === "step_up_required") { show($("sheet-code-row"), true); $("sheet-code").required = true; }
      var m = $("sheet-msg");
      m.textContent = say(e.code);
      m.className = "msg";
      show(m, true);
    });
  });
  document.querySelectorAll("[data-close]").forEach(function (el) { el.addEventListener("click", closeSheet); });

  function openDrawer(title) {
    $("drawer-title").textContent = title;
    var body = clear($("drawer-body"));
    body.appendChild(h("div", { class: "skeleton" }));
    show($("drawer"), true);
    return body;
  }
  function closeDrawer() { show($("drawer"), false); }
  document.querySelectorAll("[data-close-drawer]").forEach(function (el) { el.addEventListener("click", closeDrawer); });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") { if (!$("sheet").hidden) closeSheet(); else closeDrawer(); }
  });

  /** One row in a list of actions: what it does in plain words, and why it's greyed out if it is. */
  function actionRow(name, what, permission, button) {
    var allowed = can(permission);
    if (!allowed) { button.disabled = true; button.setAttribute("aria-disabled", "true"); }
    return h("div", { class: "action" },
      h("div", null, h("div", { class: "name", text: name }), h("div", { class: "what", text: what }),
        allowed ? (needsFresh(permission) ? h("div", { class: "why-not", text: "Asks for a fresh authenticator code" }) : null)
          : h("div", { class: "why-not", text: "Your role can't do this" })),
      button);
  }

  // ---------------------------------------------------------------- views
  var VIEWS = {};

  VIEWS.overview = function (main) {
    return call("GET", "/dashboard").then(function (d) {
      head(main, "Overview", "How MovenRun looks right now. Numbers update each time you open this page.");
      var c = d.counts;
      var paused = (d.flags || []).some(function (f) { return f.key === "movement_uploads_paused" && f.enabled; });
      main.appendChild(h("div", { class: "tiles" },
        tile("Players", c.players, c.activePlayers + " can sign in"),
        tile("Runs today", c.runsLast24h, "last 24 hours"),
        tile("Runs to review", c.flaggedRunsToReview, "flagged by anti-cheat", c.flaggedRunsToReview > 0 ? "alert" : "ok"),
        tile("Suspended or banned", c.suspended + c.banned, c.suspended + " suspended, " + c.banned + " banned"),
        tile("Accepted current terms", c.consentsCurrentVersion, "players on the latest terms"),
        tile("Admin team", c.admins, "people with admin access"),
        tile("Run uploads", paused ? "Paused" : "On", paused ? "new runs are being refused" : "working normally", paused ? "alert" : "ok")));
      var next = h("div", { class: "card" }, h("h2", { text: "What needs you" }));
      var items = [];
      if (c.flaggedRunsToReview > 0 && can("runs.review")) items.push(h("button", { class: "item", type: "button", onclick: function () { go("runs"); } },
        h("div", { class: "grow" }, h("div", { class: "title", text: c.flaggedRunsToReview + " flagged runs waiting" }), h("div", { class: "meta", text: "Approve the real ones and void the cheats" }))));
      if (paused) items.push(h("button", { class: "item", type: "button", onclick: function () { go("safety"); } },
        h("div", { class: "grow" }, h("div", { class: "title", text: "Run uploads are paused" }), h("div", { class: "meta", text: "Players can't save runs until someone turns uploads back on" }))));
      if (me.recoveryCodesLeft <= 3) items.push(h("button", { class: "item", type: "button", onclick: function () { go("account"); } },
        h("div", { class: "grow" }, h("div", { class: "title", text: "Only " + me.recoveryCodesLeft + " backup codes left" }), h("div", { class: "meta", text: "Ask an owner to reset your two-step sign-in for a new set" }))));
      if (!items.length) items.push(h("p", { class: "sub", text: "Nothing waiting. All clear." }));
      add(next, h("div", { class: "list" }, items));
      main.appendChild(h("div", { class: "grid" }, h("div"), next));
    });
  };
  function tile(k, v, e, tone) {
    return h("div", { class: "tile" + (tone ? " " + tone : "") }, h("div", { class: "k", text: k }), h("div", { class: "v", text: v }), h("div", { class: "e", text: e }));
  }

  function statusPill(p) {
    if (p.moderation && p.moderation.state === "banned") return h("span", { class: "pill red", text: "Banned" });
    if (p.moderation && p.moderation.state === "suspended") return h("span", { class: "pill gold", text: "Suspended" });
    if (p.status !== "active") return h("span", { class: "pill", text: "Disabled" });
    return h("span", { class: "pill green", text: "Active" });
  }

  VIEWS.players = function (main) {
    head(main, "Players", "Find a player by email, account id or wallet address. Tap a player to see their account and what you can do.");
    var input = h("input", { type: "search", placeholder: "Search email, account id or wallet", "aria-label": "Search players", maxlength: "120" });
    var list = h("div", { class: "list" });
    var timer = null;
    function search() {
      clear(list).appendChild(h("div", { class: "skeleton" }));
      return call("GET", "/players?q=" + encodeURIComponent(input.value.trim())).then(function (r) {
        clear(list);
        if (!r.players.length) { list.appendChild(h("p", { class: "empty", text: "No players match that." })); return; }
        r.players.forEach(function (p) {
          list.appendChild(h("button", { class: "item", type: "button", onclick: function () { openPlayer(p.userId); } },
            h("div", { class: "avatar", text: (p.email || p.userId).slice(0, 1).toUpperCase() }),
            h("div", { class: "grow" },
              h("div", { class: "title", text: p.email || short(p.userId) }),
              h("div", { class: "meta", text: "Joined " + when(p.createdAt) + (p.adminRole ? " · Admin team: " + roleName(p.adminRole) : "") })),
            statusPill(p)));
        });
      });
    }
    input.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(search, 300); });
    main.appendChild(h("div", { class: "toolbar" }, input));
    if (!can("users.read_contact")) main.appendChild(h("p", { class: "hint", text: "Emails are partly hidden for your role." }));
    main.appendChild(list);
    setTimeout(function () { input.focus(); }, 50);
    return search();
  };

  function openPlayer(userId) {
    var body = openDrawer("Player");
    return call("GET", "/players/" + encodeURIComponent(userId)).then(function (r) {
      var p = r.player;
      $("drawer-title").textContent = p.email || short(p.userId);
      clear(body);
      body.appendChild(h("div", { class: "card" },
        h("div", { class: "row" }, statusPill(p), p.adminRole ? h("span", { class: "pill violet", text: "Admin team: " + roleName(p.adminRole) }) : null),
        h("dl", { class: "kv" },
          h("dt", { text: "Account id" }), h("dd", { class: "mono", text: p.userId }),
          h("dt", { text: "Email" }), h("dd", { text: p.email || "none" }),
          h("dt", { text: "Signs in with" }), h("dd", { text: p.providers.join(", ") || "none" }),
          h("dt", { text: "Joined" }), h("dd", { text: when(p.createdAt) }),
          h("dt", { text: "Signed in on" }), h("dd", { text: p.activeSessions + " device" + (p.activeSessions === 1 ? "" : "s") }),
          h("dt", { text: "Last seen" }), h("dd", { text: when(p.lastSeenAt) }),
          h("dt", { text: "Runs" }), h("dd", { text: p.runs.total + " total, " + p.runs.verified + " verified, " + p.runs.rejected + " rejected, " + p.runs.flagged + " flagged" }),
          h("dt", { text: "Current terms" }), h("dd", { text: p.consent ? "Accepted " + when(p.consent.acceptedAt) : "Not accepted yet" }))));
      if (p.moderation) body.appendChild(h("div", { class: "card" },
        h("h2", { text: p.moderation.state === "banned" ? "Banned" : "Suspended" }),
        h("p", { class: "sub", text: "Why: " + p.moderation.reason }),
        h("p", { class: "sub", text: p.moderation.until ? "Ends " + when(p.moderation.until) + " (lifted automatically)" : "No end date" })));

      var acts = h("div", { class: "actions" });
      var target = p.email || short(p.userId);
      var days = h("select", { "aria-label": "How long" },
        [1, 3, 7, 14, 30, 90].map(function (n) { return h("option", { value: n, text: n + (n === 1 ? " day" : " days") }); }));
      acts.appendChild(actionRow("Suspend", "Signs them out and blocks sign-in for a set time. Ends on its own.", "users.suspend",
        h("button", { class: "btn small warn", type: "button", onclick: function () {
          openSheet({ title: "Suspend " + target + "?", what: "They are signed out on every device and can't sign in until the suspension ends.",
            fields: [h("label", { class: "label", text: "How long" }), days], permission: "users.suspend", confirm: "Suspend",
            run: function (reason) { return call("POST", "/players/" + p.userId + "/suspend", { reason: reason, days: Number(days.value) }).then(function () { openPlayer(p.userId); return "Suspended"; }); } });
        } }, "Suspend")));
      acts.appendChild(actionRow("Ban", "Signs them out and blocks sign-in with no end date.", "users.ban",
        h("button", { class: "btn small danger", type: "button", onclick: function () {
          openSheet({ title: "Ban " + target + "?", what: "They are signed out everywhere and can't sign in again unless an admin restores the account.",
            permission: "users.ban", confirm: "Ban player", danger: true,
            run: function (reason) { return call("POST", "/players/" + p.userId + "/ban", { reason: reason }).then(function () { openPlayer(p.userId); return "Banned"; }); } });
        } }, "Ban")));
      if (p.moderation || p.status !== "active") acts.appendChild(actionRow("Restore", "Lifts a suspension or ban so they can sign in again.", "users.restore",
        h("button", { class: "btn small good", type: "button", onclick: function () {
          openSheet({ title: "Restore " + target + "?", what: "Their account works again straight away. Their runs and data were never removed.",
            permission: "users.restore", confirm: "Restore",
            run: function (reason) { return call("POST", "/players/" + p.userId + "/restore", { reason: reason }).then(function () { openPlayer(p.userId); return "Restored"; }); } });
        } }, "Restore")));
      acts.appendChild(actionRow("Sign out everywhere", "Ends their sessions on every phone. They can sign in again. Use if an account looks taken over.", "users.revoke_sessions",
        h("button", { class: "btn small ghost", type: "button", onclick: function () {
          openSheet({ title: "Sign " + target + " out everywhere?", what: "Every device they use is signed out now. Nothing else changes.",
            permission: "users.revoke_sessions", confirm: "Sign out",
            run: function (reason) { return call("POST", "/players/" + p.userId + "/sign-out", { reason: reason }).then(function (x) { openPlayer(p.userId); return x.signedOutSessions + " sessions ended"; }); } });
        } }, "Sign out")));
      acts.appendChild(actionRow("Download their data", "A file with everything MovenRun holds about them, for a data request under India's DPDP Act.", "users.export",
        h("button", { class: "btn small ghost", type: "button", onclick: function () {
          openSheet({ title: "Download " + target + "'s data?", what: "You'll get a JSON file with their account, sign-ins, devices, consents and runs. Handle it carefully and delete it after sending.",
            permission: "users.export", confirm: "Download",
            run: function (reason) { return call("POST", "/players/" + p.userId + "/export", { reason: reason }).then(function (x) { download("movenrun-player-" + p.userId + ".json", JSON.stringify(x, null, 2), "application/json"); return "Downloaded"; }); } });
        } }, "Download")));
      var confirmInput = h("input", { type: "text", placeholder: p.userId, "aria-label": "Type the account id to confirm", class: "mono" });
      acts.appendChild(actionRow("Delete account for good", "Erases the account and its data. This can't be undone.", "users.delete",
        h("button", { class: "btn small danger", type: "button", onclick: function () {
          openSheet({ title: "Delete " + target + " for good?", what: "Their account, sign-ins, sessions, wallets, consents and runs are erased now. This can't be undone. Type the account id below to confirm.",
            fields: [h("label", { class: "label", text: "Type the account id: " + p.userId }), confirmInput], permission: "users.delete", confirm: "Delete forever", danger: true,
            run: function (reason) { return call("POST", "/players/" + p.userId + "/delete", { reason: reason, confirm: confirmInput.value.trim() }).then(function () { closeDrawer(); rerender(); return "Account deleted"; }); } });
        } }, "Delete")));
      body.appendChild(h("div", { class: "card" }, h("h2", { text: "What you can do" }), h("p", { class: "sub", text: "Each action asks for a reason and is recorded with your name." }), acts));
      if (r.history) body.appendChild(h("div", { class: "card" }, h("h2", { text: "Admin history for this player" }),
        r.history.length ? h("div", { class: "list" }, r.history.map(auditRow)) : h("p", { class: "sub", text: "No admin actions yet." })));
    }, function (e) { clear(body).appendChild(h("p", { class: "msg", text: say(e.code) })); });
  }

  VIEWS.runs = function (main) {
    head(main, "Run review", "Runs the anti-cheat flagged as unusual. Approve real ones; void ones that were driven, faked or impossible. Voided runs stop counting.");
    var flagged = h("input", { type: "checkbox", checked: true });
    var unreviewed = h("input", { type: "checkbox", checked: true });
    var list = h("div", { class: "list" });
    function load() {
      clear(list).appendChild(h("div", { class: "skeleton" }));
      return call("GET", "/runs?flagged=" + (flagged.checked ? 1 : 0) + "&unreviewed=" + (unreviewed.checked ? 1 : 0)).then(function (r) {
        clear(list);
        if (!r.runs.length) { list.appendChild(h("p", { class: "empty", text: "No runs to show. Nice." })); return; }
        r.runs.forEach(function (run) { list.appendChild(runCard(run, load)); });
      });
    }
    flagged.addEventListener("change", load);
    unreviewed.addEventListener("change", load);
    main.appendChild(h("div", { class: "toolbar" },
      h("label", { class: "toggle" }, flagged, "Only flagged"), h("label", { class: "toggle" }, unreviewed, "Only not yet reviewed")));
    main.appendChild(list);
    return load();
  };
  var FLAG_WORDS = {
    fast_for_on_foot: "too fast for walking or running", uniform_speed: "speed barely changed", too_straight: "path unusually straight",
    constant_accuracy: "GPS accuracy never changed", rounded_coordinates: "rounded GPS points", repeated_points: "same points repeated",
    sharp_acceleration: "sudden speed jumps", jump_across_break: "jumped far during a gap", too_few_steps: "too few steps for the distance",
  };
  function flagWords(f) { return FLAG_WORDS[f] || f.replace(/_/g, " "); }
  function runCard(run, reload) {
    var flags = run.riskFlags.map(flagWords);
    var buttons = h("div", { class: "row" });
    if (!run.review) {
      var mk = function (decision, label, cls, what) {
        var b = h("button", { class: "btn small " + cls, type: "button", onclick: function () {
          openSheet({ title: label + " this run?", what: what, permission: "runs.review", confirm: label, danger: decision === "voided",
            run: function (reason) { return call("POST", "/runs/" + run.id + "/review", { decision: decision, reason: reason }).then(function () { reload(); return decision === "voided" ? "Run voided" : "Run approved"; }); } });
        } }, label);
        if (!can("runs.review")) b.disabled = true;
        return b;
      };
      buttons.appendChild(mk("approved", "Approve", "good", "The run stays verified and won't be shown here again."));
      buttons.appendChild(mk("voided", "Void", "danger", "The run is marked rejected and stops counting toward the player's progress."));
    }
    return h("div", { class: "card" },
      h("div", { class: "row" },
        h("span", { class: "pill " + (run.status === "verified" ? "green" : "red"), text: run.status === "verified" ? "Verified" : "Rejected" }),
        run.review ? h("span", { class: "pill blue", text: (run.review.decision === "voided" ? "Voided " : "Approved ") + ago(run.review.reviewedAt) }) : null,
        run.movementMode ? h("span", { class: "pill", text: run.movementMode }) : null),
      h("dl", { class: "kv" },
        h("dt", { text: "Player" }), h("dd", null, h("button", { class: "link mono", type: "button", text: short(run.userId), onclick: function () { openPlayer(run.userId); } })),
        h("dt", { text: "When" }), h("dd", { text: when(run.startTime) }),
        h("dt", { text: "Distance" }), h("dd", { text: km(run.distanceMeters) + " in " + mins(run.durationSeconds) }),
        h("dt", { text: "Confidence" }), h("dd", { text: run.confidence === null ? "–" : Math.round(run.confidence * 100) + "%" }),
        h("dt", { text: "Flags" }), h("dd", { text: flags.length ? flags.join(", ") : "none" }),
        run.review ? h("dt", { text: "Review note" }) : null, run.review ? h("dd", { text: run.review.reason }) : null),
      buttons);
  }

  VIEWS.consents = function (main) {
    return call("GET", "/consents").then(function (r) {
      head(main, "Consents", "Who accepted the Terms and Privacy Policy, which version, and whether they allowed motion sensors. Current version: " + r.currentVersion + ".");
      if (!r.consents.length) { main.appendChild(h("p", { class: "empty", text: "No consent records yet." })); return; }
      main.appendChild(h("div", { class: "list" }, r.consents.map(function (c) {
        return h("button", { class: "item", type: "button", onclick: function () { openPlayer(c.userId); } },
          h("div", { class: "grow" }, h("div", { class: "title mono", text: short(c.userId) }),
            h("div", { class: "meta", text: "Accepted " + when(c.acceptedAt) + " · Age confirmed: " + (c.ageConfirmed ? "yes" : "no") + " · Motion sensors: " + (c.motionSensors ? "allowed" : "not allowed") })),
          h("span", { class: "pill " + (c.version === r.currentVersion ? "green" : "gold"), text: c.version === r.currentVersion ? "Current" : "Older version" }));
      })));
    });
  };

  VIEWS.safety = function (main) {
    return call("GET", "/controls").then(function (r) {
      head(main, "Safety switches", "Big levers for incidents. Use them when something is going wrong for many players at once.");
      var paused = (r.flags || []).filter(function (f) { return f.key === "movement_uploads_paused"; })[0];
      var on = paused && paused.enabled;
      var btn = h("button", { class: "btn " + (on ? "good" : "danger"), type: "button", onclick: function () {
        openSheet({ title: on ? "Turn run uploads back on?" : "Pause all run uploads?",
          what: on ? "Players can save runs again straight away." : "New runs from every player are refused with a message until someone turns uploads back on. Runs already saved are not touched.",
          permission: "flags.write", confirm: on ? "Turn on" : "Pause uploads", danger: !on,
          run: function (reason) { return call("POST", "/controls/flags/movement_uploads_paused", { enabled: !on, reason: reason }).then(function () { rerender(); return on ? "Uploads are on" : "Uploads paused"; }); } });
      } }, on ? "Turn uploads on" : "Pause uploads");
      main.appendChild(h("div", { class: "card" },
        h("div", { class: "switch" },
          h("div", null, h("h2", { text: "Run uploads" }),
            h("p", { class: "sub" }, "Now: ", h("span", { class: on ? "state-on" : "state-off", text: on ? "Paused" : "On" }),
              paused && paused.updatedBy ? " · changed " + ago(paused.updatedAt) : "")),
          actionRow("", "", "flags.write", btn))));
      var cap = r.capacity || { maxAccounts: 0, maxNewPerHour: 0 };
      var maxA = h("input", { type: "text", inputmode: "numeric", value: cap.maxAccounts, "aria-label": "Most accounts in total" });
      var maxH = h("input", { type: "text", inputmode: "numeric", value: cap.maxNewPerHour, "aria-label": "Most new accounts per hour" });
      var capBtn = h("button", { class: "btn ghost", type: "button", onclick: function () {
        openSheet({ title: "Change sign-up limits?", what: "New sign-ups stop when either limit is reached. Existing players are never affected.",
          fields: [h("label", { class: "label", text: "Most accounts in total" }), maxA, h("label", { class: "label", text: "Most new accounts per hour" }), maxH],
          permission: "capacity.write", confirm: "Save limits",
          run: function (reason) { return call("POST", "/controls/capacity", { maxAccounts: Number(maxA.value), maxNewPerHour: Number(maxH.value), reason: reason }).then(function () { rerender(); return "Limits saved"; }); } });
      } }, "Change limits");
      main.appendChild(h("div", { class: "card" },
        h("h2", { text: "Sign-up limits" }),
        h("p", { class: "sub", text: "Keeps the free servers safe during a rush. Now: up to " + cap.maxAccounts + " accounts, " + cap.maxNewPerHour + " new per hour." }),
        h("div", { class: "row end" }, actionRow("", "", "capacity.write", capBtn))));
    });
  };

  VIEWS.team = function (main) {
    return call("GET", "/members").then(function (r) {
      head(main, "Admin team", "Who can use this panel and what each role may do. Only owners can change the team.");
      main.appendChild(h("div", { class: "card" }, h("h2", { text: "Roles in plain words" }),
        h("dl", { class: "kv" },
          h("dt", { text: "Viewer" }), h("dd", { text: "Looks only. Emails are partly hidden." }),
          h("dt", { text: "Moderator" }), h("dd", { text: "Reviews flagged runs and suspends players for a set time." }),
          h("dt", { text: "Admin" }), h("dd", { text: "Bans and restores, signs players out, downloads data, pauses uploads, reads the audit log." }),
          h("dt", { text: "Owner" }), h("dd", { text: "Everything, plus deleting accounts, sign-up limits and managing the team." }))));
      var roleSelect = function (value) {
        return h("select", { "aria-label": "Role" }, ["viewer", "moderator", "admin", "owner"].map(function (x) { return h("option", { value: x, selected: x === value, text: roleName(x) }); }));
      };
      var newId = h("input", { type: "text", placeholder: "Player account id", class: "mono", "aria-label": "Player account id" });
      var newRole = roleSelect("viewer");
      main.appendChild(h("div", { class: "card" }, h("h2", { text: "Add someone" }),
        h("p", { class: "sub", text: "They sign in to this page once with their MovenRun account; it shows their account id. Paste it here." }),
        actionRow("Add to the team", "They set up their own authenticator on first sign-in.", "members.manage",
          h("button", { class: "btn small primary", type: "button", onclick: function () {
            openSheet({ title: "Add to the admin team?", what: "Pick their role. They'll need their own authenticator code to get in.", fields: [h("label", { class: "label", text: "Account id" }), newId, h("label", { class: "label", text: "Role" }), newRole],
              permission: "members.manage", confirm: "Add",
              run: function (reason) { return call("POST", "/members", { userId: newId.value.trim(), role: newRole.value, reason: reason }).then(function () { rerender(); return "Team updated"; }); } });
          } }, "Add"))));
      main.appendChild(h("div", { class: "list" }, r.members.map(function (m) {
        var self = m.userId === me.userId;
        var row = h("div", { class: "card" },
          h("div", { class: "row" }, h("strong", { class: "mono", text: short(m.userId) }),
            h("span", { class: "pill " + (m.active ? "violet" : ""), text: m.active ? roleName(m.role) : "Removed" }),
            h("span", { class: "pill " + (m.twoStepOn ? "green" : "gold"), text: m.twoStepOn ? "Two-step on" : "Not set up yet" }),
            m.lockedUntil && new Date(m.lockedUntil) > new Date() ? h("span", { class: "pill red", text: "Locked" }) : null,
            self ? h("span", { class: "pill blue", text: "You" }) : null),
          h("p", { class: "sub", text: "Added " + when(m.createdAt) }));
        if (m.active && !self && can("members.manage")) {
          var sel = roleSelect(m.role);
          add(row, h("div", { class: "row end" },
            h("button", { class: "btn small ghost", type: "button", onclick: function () {
              openSheet({ title: "Change role?", what: "They are signed out of the panel and sign in again with the new role.", fields: [sel], permission: "members.manage", confirm: "Change role",
                run: function (reason) { return call("POST", "/members", { userId: m.userId, role: sel.value, reason: reason }).then(function () { rerender(); return "Role changed"; }); } });
            } }, "Change role"),
            h("button", { class: "btn small ghost", type: "button", onclick: function () {
              openSheet({ title: "Reset their two-step sign-in?", what: "Use when they lost their phone. Their old codes and backup codes stop working, and they set up a new authenticator next time.", permission: "members.manage", confirm: "Reset",
                run: function (reason) { return call("POST", "/members/" + m.userId + "/reset-two-step", { reason: reason }).then(function () { rerender(); return "Two-step reset"; }); } });
            } }, "Reset two-step"),
            h("button", { class: "btn small danger", type: "button", onclick: function () {
              openSheet({ title: "Remove from the admin team?", what: "They lose panel access now. Their player account is not affected.", permission: "members.manage", confirm: "Remove", danger: true,
                run: function (reason) { return call("POST", "/members/" + m.userId + "/remove", { reason: reason }).then(function () { rerender(); return "Removed"; }); } });
            } }, "Remove")));
        }
        return row;
      })));
    });
  };

  var ACTION_WORDS = {
    "sign_in": "Signed in", "sign_out": "Signed out", "step_up": "Confirmed with a fresh code", "two_step_enrolled": "Set up two-step sign-in", "locked_out": "Locked after wrong codes",
    "users.suspend": "Suspended a player", "users.ban": "Banned a player", "users.restore": "Restored a player", "users.revoke_sessions": "Signed a player out everywhere",
    "users.export": "Downloaded a player's data", "users.delete.requested": "Asked to delete an account", "users.delete": "Deleted an account", "users.suspension_expired": "Suspensions ended on time",
    "runs.review": "Reviewed a run", "flags.write": "Changed a safety switch", "capacity.write": "Changed sign-up limits",
    "members.add": "Added a team member", "members.change_role": "Changed a role", "members.remove": "Removed a team member", "members.reset_two_step": "Reset someone's two-step", "audit.verify": "Checked the audit log",
  };
  function auditRow(e) {
    var bits = [];
    if (e.targetId) bits.push((e.targetType || "target") + " " + short(e.targetId));
    if (e.reason) bits.push("why: " + e.reason);
    if (e.metadata) Object.keys(e.metadata).forEach(function (k) { bits.push(k + ": " + e.metadata[k]); });
    return h("div", { class: "audit-row" },
      h("div", { class: "line" },
        h("span", { class: "pill " + (e.outcome === "ok" ? "green" : "red"), text: e.outcome === "ok" ? "Done" : e.outcome === "denied" ? "Refused" : "Failed" }),
        h("span", { class: "act", text: ACTION_WORDS[e.action] || e.action }),
        h("span", { class: "when", text: when(e.at) })),
      h("div", { class: "det", text: (e.actorUserId ? "By " + short(e.actorUserId) + (e.actorRole ? " (" + e.actorRole + ")" : "") : "By the system") + (bits.length ? " · " + bits.join(" · ") : "") }),
      h("div", { class: "det mono", text: "#" + e.seq }));
  }

  VIEWS.audit = function (main) {
    head(main, "Audit log", "Every sign-in and every action in this panel, including refused ones. Entries can't be changed or removed, and each one is sealed to the one before it.");
    var result = h("p", { class: "sub" });
    var verify = h("button", { class: "btn ghost", type: "button", onclick: function () {
      verify.disabled = true;
      call("GET", "/audit/verify").then(function (r) {
        verify.disabled = false;
        result.textContent = r.intact ? "Checked " + r.entries + " entries: nothing has been changed." : "Warning: entry #" + r.brokenAtSeq + " doesn't match. The log may have been tampered with. Tell the owner now.";
        result.className = r.intact ? "msg ok" : "msg";
      }, function (e) { verify.disabled = false; result.textContent = say(e.code); result.className = "msg"; });
    } }, "Check nothing was changed");
    main.appendChild(h("div", { class: "card" }, h("div", { class: "switch" }, h("div", null, h("h2", { text: "Integrity check" }), h("p", { class: "sub", text: "Recomputes every seal from the first entry." })), verify), result));
    var list = h("div", { class: "list" });
    var more = h("button", { class: "btn ghost wide", type: "button", hidden: true });
    var oldest = null;
    function page() {
      return call("GET", "/audit" + (oldest ? "?before=" + oldest : "")).then(function (r) {
        r.entries.forEach(function (e) { list.appendChild(auditRow(e)); oldest = e.seq; });
        more.textContent = "Show older";
        show(more, r.entries.length === 100);
        if (!list.firstChild) list.appendChild(h("p", { class: "empty", text: "Nothing recorded yet." }));
      });
    }
    more.addEventListener("click", page);
    main.appendChild(h("div", { class: "card" }, list, more));
    return page();
  };

  VIEWS.account = function (main) {
    return call("GET", "/me").then(function (r) {
      me = r.me;
      head(main, "My account", "Your role, your session and your sign-in safety.");
      main.appendChild(h("div", { class: "card" },
        h("dl", { class: "kv" },
          h("dt", { text: "Account id" }), h("dd", { class: "mono", text: me.userId }),
          h("dt", { text: "Role" }), h("dd", { text: roleName(me.role) }),
          h("dt", { text: "Session ends" }), h("dd", { text: when(me.sessionExpiresAt) + " at the latest, or after 15 quiet minutes" }),
          h("dt", { text: "Backup codes left" }), h("dd", { text: String(me.recoveryCodesLeft) }))));
      main.appendChild(h("div", { class: "card" }, h("h2", { text: "What your role can do" }),
        h("p", { class: "sub", text: me.permissions.map(function (p) { return PERM_WORDS[p] || p; }).join(" · ") })));
      main.appendChild(h("div", { class: "card" }, h("h2", { text: "Good habits" }),
        h("ul", { class: "howto" },
          h("li", { text: "Sign out when you step away. Closing this tab also signs you out." }),
          h("li", { text: "Never share codes or backup codes, even with another admin." }),
          h("li", { text: "If your phone is lost, ask an owner to reset your two-step sign-in right away." }))),
        h("div", { class: "row end" }, h("button", { class: "btn primary", type: "button", onclick: function () {
          call("POST", "/auth/sign-out").then(function () { endSession(null); }, function () { endSession(null); });
        } }, "Sign out")));
    });
  };
  var PERM_WORDS = {
    "dashboard.read": "see the overview", "users.read": "look up players", "runs.read": "see runs", "consents.read": "see consents", "flags.read": "see safety switches",
    "runs.review": "review runs", "users.suspend": "suspend players", "users.read_contact": "see full emails", "users.ban": "ban players", "users.restore": "restore players",
    "users.revoke_sessions": "sign players out", "users.export": "download player data", "flags.write": "pause uploads", "audit.read": "read the audit log", "members.read": "see the team",
    "users.delete": "delete accounts", "members.manage": "manage the team", "capacity.write": "change sign-up limits",
  };

  // Signing out on the way out of the tab ends the server session too.
  window.addEventListener("pagehide", function () {
    if (!token || !api) return;
    try { fetch(api + "/admin/auth/sign-out", { method: "POST", keepalive: true, headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: "{}" }); } catch (e) { /* ignore */ }
    token = null;
  });

  setupGate();
})();
