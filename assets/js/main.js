/* Main site behavior: business details, menu, forms, pest ID, season meter. */
(function () {
  const C = window.PPM, B = C.business;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- Business details from config ---------- */
  const fullAddr = [B.address, `${B.city}, ${B.state} ${B.zip}`].filter(Boolean).join(", ");
  const smsBody = encodeURIComponent("Hi Powerful Pest! I have a pest question. Here's a photo:");
  $$("[data-biz]").forEach((el) => {
    const k = el.dataset.biz;
    el.textContent = k === "address" ? fullAddr : (B[k] || "");
  });
  $$("[data-biz-row]").forEach((el) => { if (!B[el.dataset.bizRow]) el.remove(); });
  $$("[data-tel]").forEach((a) => (a.href = `tel:${B.phoneTel}`));
  $$("[data-sms]").forEach((a) => (a.href = `sms:${B.phoneTel}?&body=${smsBody}`));
  $$("[data-mail]").forEach((a) => (a.href = `mailto:${B.email}`));
  const gr = $("#google-reviews");
  if (gr) { if (B.googleReviewsUrl) gr.href = B.googleReviewsUrl; else gr.closest(".center-ctas").remove(); }
  const yr = $("#yr"); if (yr) yr.textContent = new Date().getFullYear();

  /* ---------- Mobile menu ---------- */
  const menuBtn = $(".menu-btn"), nav = $("#nav");
  if (menuBtn) {
    menuBtn.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", open);
    });
    $$("a", nav).forEach((a) => a.addEventListener("click", () => { nav.classList.remove("open"); menuBtn.setAttribute("aria-expanded", "false"); }));
  }

  /* ---------- Reveal on scroll ---------- */
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 });
    $$(".reveal").forEach((el) => io.observe(el));
  } else $$(".reveal").forEach((el) => el.classList.add("in"));

  /* ---------- Lead source tracking (UTM / referrer) ---------- */
  const SRC_KEY = "ppm_src";
  function getSource() {
    try {
      const p = new URLSearchParams(location.search);
      const utm = ["utm_source", "utm_medium", "utm_campaign"].map((k) => p.get(k)).filter(Boolean).join(" / ");
      const now = utm || (document.referrer && !document.referrer.includes(location.host) ? new URL(document.referrer).hostname : "");
      if (now) sessionStorage.setItem(SRC_KEY, now);
      return sessionStorage.getItem(SRC_KEY) || "direct";
    } catch { return "direct"; }
  }
  const SOURCE = getSource();

  /* ---------- Helpers ---------- */
  const digits = (s) => (s || "").replace(/\D/g, "");
  function fmtPhone(el) {
    el.addEventListener("input", () => {
      let d = digits(el.value);
      if (d.length === 11 && d[0] === "1") d = d.slice(1);
      d = d.slice(0, 10);
      el.value = d.length > 6 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : d.length > 3 ? `(${d.slice(0, 3)}) ${d.slice(3)}` : d;
    });
  }
  $$('input[type="tel"]').forEach(fmtPhone);
  $$('input[name="zip"], #zip-in').forEach((el) => el.addEventListener("input", () => (el.value = digits(el.value).slice(0, 5))));

  function zipInfo(zip) {
    if (!/^\d{5}$/.test(zip)) return null;
    const city = C.serviceZips[zip];
    return city ? { ok: true, city } : { ok: false };
  }
  window.PPM_zipInfo = zipInfo;

  /* ---------- Send a lead to the backend ---------- */
  async function sendLead(data) {
    const body = { ...data, source: SOURCE, page: location.pathname + location.hash };
    const r = await fetch(`${C.apiBase}/api/leads`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || "Something went wrong.");
    return j;
  }
  window.PPM_sendLead = sendLead;

  /* ---------- Thank-you modal ---------- */
  const modal = $("#thanks");
  function openThanks(msg) {
    $("#thanks-msg").textContent = msg;
    modal.classList.add("open");
    $(".modal-close", modal).focus();
  }
  window.PPM_thanks = openThanks;
  modal.addEventListener("click", (e) => { if (e.target === modal || e.target.closest("[data-close]")) modal.classList.remove("open"); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") modal.classList.remove("open"); });
  $("#save-contact").addEventListener("click", () => {
    const v = ["BEGIN:VCARD", "VERSION:3.0", `FN:${B.name}`, `ORG:${B.name}`, `TEL;TYPE=WORK,VOICE:${B.phoneTel}`,
      `ADR;TYPE=WORK:;;${B.address};${B.city};${B.state};${B.zip};USA`, B.email ? `EMAIL:${B.email}` : "", "NOTE:Pest control — Palm Desert / Coachella Valley", "END:VCARD"].filter(Boolean).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([v], { type: "text/vcard" }));
    a.download = "Powerful-Pest-Management.vcf";
    a.click();
  });

  /* ---------- Validation ---------- */
  function validate(form, needed) {
    let first = null;
    needed.forEach((n) => {
      const el = form.elements[n]; if (!el) return;
      let bad = !el.value.trim();
      if (n === "phone") bad = digits(el.value).length < 10;
      if (n === "zip") bad = !/^\d{5}$/.test(el.value);
      if (n === "email") bad = !!el.value.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(el.value.trim()); // optional
      el.closest(".field")?.classList.toggle("invalid", bad);
      if (bad && !first) first = el;
    });
    if (first) first.focus();
    return !first;
  }
  window.PPM_validate = validate;

  /* ---------- Quick request form ---------- */
  $$('[data-lead-form="appointment"]').forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!validate(form, ["name", "phone", "zip"])) return;
      const btn = form.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = "Sending…";
      const f = Object.fromEntries(new FormData(form));
      const z = zipInfo(f.zip);
      try {
        await sendLead({ type: "appointment", name: f.name, phone: f.phone, zip: f.zip, city: z?.city || "", pests: f.pest ? [f.pest] : [], preferred_time: f.preferred_time, company_website: f.company_website });
        form.reset();
        openThanks(`Thanks, ${f.name.split(" ")[0]}! We'll reach out soon${z && !z.ok ? " — your ZIP is just outside our usual area, but we'll see what we can do" : ""}.`);
      } catch (err) {
        alert(`Sorry — that didn't go through. Please call us at ${B.phone}.`);
      } finally { btn.disabled = false; btn.textContent = "Submit"; }
    });
  });

  /* ---------- ZIP checker ---------- */
  const zf = $("#zip-form");
  if (zf) zf.addEventListener("submit", (e) => {
    e.preventDefault();
    const zip = $("#zip-in").value, out = $("#zip-result"), z = zipInfo(zip);
    if (!z) { out.style.color = "var(--red)"; out.textContent = "Please enter a 5-digit ZIP code."; return; }
    if (z.ok) { out.style.color = "var(--green)"; out.innerHTML = `✓ Yes! We service ${z.city}. <a href="#estimate" style="color:var(--red)">See your price →</a>`; const ez = $("#est-zip"); if (ez) { ez.value = zip; ez.dispatchEvent(new Event("input")); } }
    else { out.style.color = "#b06000"; out.innerHTML = `That ZIP is outside our usual area — call <a data-tel href="tel:${B.phoneTel}">${B.phone}</a> and we'll see if we can help.`; }
  });

  /* ---------- Season meter ---------- */
  const S = window.PPM_SEASON;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const LV = ["", "Low", "Moderate", "High", "Peak"];
  let month = new Date().getMonth();
  function drawSeason() {
    $("#month-name").textContent = MONTHS[month];
    $("#meter-rows").innerHTML = S.rows
      .map((r) => ({ ...r, l: r.lv[month] }))
      .sort((a, b) => b.l - a.l)
      .map((r) => `<div class="meter-row"><b>${r.name}</b><div class="bar"><i style="width:${r.l * 25}%"></i></div><span class="lvl l${r.l}">${LV[r.l]}</span></div>`)
      .join("");
    $("#season-tip").innerHTML = `<b>Tip:</b> ${S.tips[month].replace(/^[A-Za-z]+: /, "")}`;
  }
  $$("[data-month]").forEach((b) => b.addEventListener("click", () => { month = (month + Number(b.dataset.month) + 12) % 12; drawSeason(); }));
  if ($("#meter-rows")) drawSeason();

  /* ---------- Pest ID helper ---------- */
  const P = window.PPM_PESTS, list = $("#pid-list"), card = $("#pid-card");
  function showPest(id) {
    const p = P.find((x) => x.id === id) || P[0];
    $$(".pid-btn", list).forEach((b) => b.setAttribute("aria-selected", b.dataset.id === p.id));
    const dots = [1, 2, 3, 4].map((i) => `<i class="${i <= p.danger ? "on" : ""}"></i>`).join("");
    card.innerHTML = `
      <div class="pimg" style="background-image:url('${p.img}')" role="img" aria-label="${p.name}">
        <span class="danger">Risk <span class="dots">${dots}</span> ${["", "Low", "Medium", "High", "Very high"][p.danger]}</span>
      </div>
      <div class="pid-body">
        <h3>${p.name}</h3><div class="sci">${p.sci}</div>
        <div class="pid-facts"><div><h4>Where they hide</h4><p>${p.where}</p></div><div><h4>Signs to look for</h4><p>${p.signs}</p></div></div>
        <div class="pid-tip"><b>Do this now:</b> ${p.now}</div>
        <div class="hero-ctas" style="margin-top:0">
          <a class="btn btn-red btn-sm" href="#estimate" data-pick="${p.pick}">Price ${p.name.toLowerCase()} control</a>
          <a class="btn btn-dark btn-sm" href="sms:${B.phoneTel}?&body=${smsBody}">Text us a photo</a>
        </div>
      </div>`;
  }
  if (list) {
    list.innerHTML = P.map((p) => `<button type="button" role="tab" class="pid-btn" data-id="${p.id}" aria-selected="false"><span class="emo">${p.emo}</span>${p.name}</button>`).join("");
    list.addEventListener("click", (e) => { const b = e.target.closest(".pid-btn"); if (b) showPest(b.dataset.id); });
    showPest("scorpions");
  }
})();
