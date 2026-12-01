/* Admin leads dashboard. Talks to the leads Worker. */
(function () {
  const API = window.PPM.apiBase + "/api";
  const TKEY = "ppm_admin_token";
  const STATUSES = ["new", "contacted", "scheduled", "won", "lost"];
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => (n == null ? "" : "$" + Number(n).toLocaleString());
  const digits = (s) => String(s || "").replace(/\D/g, "");

  let token = null;
  try { token = sessionStorage.getItem(TKEY); } catch {}
  let leads = [], stats = {}, filter = "open", openId = null, timer = null;

  /* ---------- API ---------- */
  async function api(path, opts = {}) {
    const r = await fetch(API + path, { ...opts, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
    if (r.status === 401) { logout("Your session ended. Please log in again."); throw new Error("auth"); }
    return r;
  }

  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 2200);
  }

  /* ---------- Login ---------- */
  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("button"), err = $("#login-err");
    btn.disabled = true; err.textContent = "";
    try {
      const r = await fetch(API + "/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: $("#pw").value }) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "Login failed.");
      token = j.token;
      try { sessionStorage.setItem(TKEY, token); } catch {}
      $("#pw").value = "";
      start();
    } catch (ex) { err.textContent = ex.message === "Failed to fetch" ? "Can't reach the server." : ex.message; }
    finally { btn.disabled = false; }
  });

  function logout(msg) {
    token = null; clearInterval(timer);
    try { sessionStorage.removeItem(TKEY); } catch {}
    $("#app-view").hidden = true; $("#login-view").hidden = false;
    $("#login-err").textContent = msg || "";
    closeDrawer();
  }
  $("#logout").addEventListener("click", () => logout());

  /* ---------- Load ---------- */
  async function load(quiet) {
    try {
      const r = await api("/admin/leads");
      const j = await r.json();
      if (!j.ok) throw new Error(j.error);
      const before = new Set(leads.map((l) => l.id));
      const fresh = leads.length ? j.leads.filter((l) => !before.has(l.id)) : [];
      leads = j.leads; stats = j.stats;
      draw();
      $("#updated").textContent = "Updated " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      if (fresh.length) { toast(`🔔 ${fresh.length} new lead${fresh.length > 1 ? "s" : ""}!`); document.title = `(${fresh.length}) Leads Admin`; }
      if (openId) { const l = leads.find((x) => x.id === openId); if (l) fillDrawer(l, true); }
    } catch (e) { if (e.message !== "auth" && !quiet) toast("Couldn't load leads."); }
  }

  function start() {
    $("#login-view").hidden = true; $("#app-view").hidden = false;
    load(); clearInterval(timer); timer = setInterval(() => load(true), 60000);
  }
  $("#refresh").addEventListener("click", () => { document.title = "Leads Admin | Powerful Pest Management"; load(); });

  /* ---------- Draw ---------- */
  function ago(iso) {
    const m = Math.round((Date.now() - new Date(iso)) / 60000);
    if (m < 1) return "just now"; if (m < 60) return m + " min ago";
    const h = Math.round(m / 60); if (h < 24) return h + " hr ago";
    const d = Math.round(h / 24); return d === 1 ? "yesterday" : d + " days ago";
  }
  const when = (iso) => new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  function draw() {
    $("#stats").innerHTML = [
      ["New — call them!", stats.new, stats.new ? "hot" : ""],
      ["Leads this week", stats.week],
      ["Total leads", stats.total],
      ["Open pipeline", money(stats.pipeline)],
      ["Won (first-year)", money(stats.wonValue) + ` · ${stats.won || 0}`],
    ].map(([k, v, c]) => `<div class="a-stat ${c || ""}"><small>${k}</small><b>${v ?? 0}</b></div>`).join("");

    const counts = { open: leads.filter((l) => !["won", "lost"].includes(l.status)).length, all: leads.length };
    STATUSES.forEach((s) => (counts[s] = leads.filter((l) => l.status === s).length));
    $("#tabs").innerHTML = ["open", ...STATUSES, "all"].map((k) => `<button type="button" data-f="${k}" class="${filter === k ? "on" : ""}">${k[0].toUpperCase() + k.slice(1)}<span>${counts[k]}</span></button>`).join("");

    const q = $("#search").value.trim().toLowerCase(), type = $("#type-filter").value;
    const rows = leads.filter((l) => {
      if (filter === "open" && ["won", "lost"].includes(l.status)) return false;
      if (STATUSES.includes(filter) && l.status !== filter) return false;
      if (type && l.type !== type) return false;
      if (q) {
        const hay = [l.name, l.phone, digits(l.phone), l.email, l.zip, l.city, l.address, (l.pests || []).join(" "), l.notes, l.message].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    $("#list").innerHTML = rows.length ? rows.map((l) => {
      const waitMin = (Date.now() - new Date(l.created_at)) / 60000;
      const wait = l.status === "new" && waitMin > 30 ? `<span class="wait">⏱ waiting ${ago(l.created_at).replace(" ago", "")}</span>` : "";
      return `<div class="lead" data-id="${l.id}" tabindex="0" role="button" aria-label="Open lead ${esc(l.name)}">
        <span class="stripe st-${esc(l.status)}"></span>
        <div class="c-who"><b>${esc(l.name)}</b><small>${esc(l.phone)}${l.city ? " · " + esc(l.city) : l.zip ? " · " + esc(l.zip) : ""}</small></div>
        <div class="c-pests"><small>${l.type === "estimate" ? "Estimate" : "Service request"}${l.plan ? " · " + esc(l.plan) : ""}</small><b style="font-weight:500;font-size:.9rem">${esc((l.pests || []).join(", ") || "—")}</b></div>
        <div class="c-money">${l.est_low ? `<span class="money">${money(l.est_low)}–${money(l.est_high)}</span><small>first-year estimate</small>` : `<small>${l.property_type === "commercial" ? "Commercial — custom quote" : "No estimate"}</small>`}</div>
        <div class="c-when"><small>${when(l.created_at)}</small>${wait || `<small>${ago(l.created_at)}</small>`}</div>
        <div class="c-status"><span class="pill s-${esc(l.status)}">${esc(l.status)}</span></div>
      </div>`;
    }).join("") : `<div class="empty">${leads.length ? "No leads match this filter." : "No leads yet. When someone fills out a form on the website, it shows up here."}</div>`;
  }

  $("#tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-f]"); if (b) { filter = b.dataset.f; draw(); } });
  $("#search").addEventListener("input", draw);
  $("#type-filter").addEventListener("change", draw);
  $("#list").addEventListener("click", (e) => { const r = e.target.closest(".lead"); if (r) openDrawer(Number(r.dataset.id)); });
  $("#list").addEventListener("keydown", (e) => { const r = e.target.closest(".lead"); if (r && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openDrawer(Number(r.dataset.id)); } });

  /* ---------- Drawer ---------- */
  const drawer = $("#drawer"), bg = $("#drawer-bg");
  function openDrawer(id) {
    const l = leads.find((x) => x.id === id); if (!l) return;
    openId = id; fillDrawer(l);
    drawer.classList.add("open"); drawer.setAttribute("aria-hidden", "false"); bg.hidden = false;
    $(".x", drawer).focus();
  }
  function closeDrawer() { openId = null; drawer.classList.remove("open"); drawer.setAttribute("aria-hidden", "true"); bg.hidden = true; }
  bg.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });

  function fillDrawer(l, keepNotes) {
    const first = (l.name || "").split(" ")[0];
    const tel = "+1" + digits(l.phone).slice(-10);
    const smsText = encodeURIComponent(`Hi ${first}, this is Powerful Pest Management following up on your ${l.type === "estimate" ? "estimate" : "service request"}. When is a good time to get you on the schedule?`);
    const notesVal = keepNotes && $("#d-notes") ? $("#d-notes").value : l.notes || "";
    const row = (k, v) => (v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : "");
    drawer.innerHTML = `
      <div class="d-head">
        <button class="x" type="button" aria-label="Close">×</button>
        <h2 id="d-name">${esc(l.name)}</h2>
        <small style="color:var(--muted)">${l.type === "estimate" ? "Online estimate" : "Service request"} · ${when(l.created_at)} (${ago(l.created_at)})</small>
        <div class="d-quick">
          <a class="btn btn-red btn-sm" href="tel:${tel}">Call</a>
          <a class="btn btn-dark btn-sm" href="sms:${tel}?&body=${smsText}">Text</a>
          ${l.email ? `<a class="btn btn-outline btn-sm" href="mailto:${esc(l.email)}?subject=${encodeURIComponent("Your pest control estimate")}">Email</a>` : `<span class="btn btn-outline btn-sm" style="opacity:.4">No email</span>`}
        </div>
      </div>
      <div class="d-body">
        <div class="d-sec"><h3>STATUS</h3><div class="d-status">${STATUSES.map((s) => `<button type="button" data-s="${s}" class="${l.status === s ? "on" : ""}">${s}</button>`).join("")}</div></div>
        <div class="d-sec"><h3>CONTACT</h3><dl class="d-grid">
          ${row("Phone", l.phone)}${row("Email", l.email)}${row("Address", l.address)}${row("ZIP", [l.zip, l.city].filter(Boolean).join(" · "))}${row("Best time", l.preferred_time)}${row("Wants service", l.start)}
        </dl></div>
        <div class="d-sec"><h3>THE JOB</h3><dl class="d-grid">
          ${row("Property", l.property_type)}${row("Size", l.sqft ? Number(l.sqft).toLocaleString() + " sq ft" : "")}${row("Pests", (l.pests || []).join(", "))}${row("How bad", l.severity)}${row("Plan", l.plan)}${row("Per visit", l.per_visit ? "$" + l.per_visit.replace("-", "–$") : "")}${row("First year", l.est_low ? `${money(l.est_low)}–${money(l.est_high)}` : "")}${row("Message", l.message)}${row("Came from", l.source)}
        </dl></div>
        ${l.est_summary ? `<div class="d-sec"><h3>WHAT THEY SAW ON THE ESTIMATE</h3><div class="d-summary">${esc(l.est_summary)}</div></div>` : ""}
        <div class="d-sec"><h3>NOTES</h3><textarea id="d-notes" placeholder="Called, left voicemail…">${esc(notesVal)}</textarea>
          <button class="btn btn-dark btn-sm" type="button" id="d-save" style="margin-top:8px">Save notes</button>
          <div><button class="d-del" type="button" id="d-del">Delete this lead (spam)</button></div>
        </div>
      </div>`;
    $(".x", drawer).addEventListener("click", closeDrawer);
    drawer.querySelectorAll("[data-s]").forEach((b) => b.addEventListener("click", () => save(l.id, { status: b.dataset.s }, `Marked ${b.dataset.s}`)));
    $("#d-save").addEventListener("click", () => save(l.id, { notes: $("#d-notes").value }, "Notes saved"));
    $("#d-del").addEventListener("click", async () => {
      if (!confirm(`Delete the lead from ${l.name}? This can't be undone.`)) return;
      const r = await api("/admin/lead/delete", { method: "POST", body: JSON.stringify({ id: l.id }) });
      if ((await r.json()).ok) { closeDrawer(); toast("Lead deleted"); load(); }
    });
  }

  async function save(id, patch, msg) {
    try {
      const r = await api("/admin/lead", { method: "POST", body: JSON.stringify({ id, ...patch }) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error);
      const l = leads.find((x) => x.id === id); Object.assign(l, patch);
      toast(msg); draw(); fillDrawer(l, !("notes" in patch)); load(true);
    } catch (e) { if (e.message !== "auth") toast("Couldn't save. Try again."); }
  }

  /* ---------- Export ---------- */
  $("#export").addEventListener("click", async () => {
    try {
      const r = await api("/admin/export.csv");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob());
      a.download = `ppm-leads-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
    } catch (e) { if (e.message !== "auth") toast("Export failed."); }
  });

  if (token) start();
})();
