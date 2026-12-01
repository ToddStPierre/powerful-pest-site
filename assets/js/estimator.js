/* Instant estimate tool. Prices come from window.PPM.pricing (config.js). */
(function () {
  const form = document.getElementById("est-form");
  if (!form) return;
  const P = window.PPM.pricing;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const steps = $$(".est-step", form), tabs = $$(".est-progress button");
  const out = $("#est-out");
  const money = (n) => "$" + Math.round(n).toLocaleString();
  const r5 = (n) => Math.round(n / 5) * 5;
  const RECUR = Object.keys(P.recurringAddOn);
  const SPEC = Object.keys(P.specialty);
  let step = 0;

  /* ---------- Read the form ---------- */
  function state() {
    const fd = new FormData(form);
    return {
      property: fd.get("property") || "house",
      sqft: Number(fd.get("sqft") || 2000),
      zip: (fd.get("zip") || "").trim(),
      pests: fd.getAll("pests"),
      severity: fd.get("severity") || "prevent",
      plan: fd.get("plan") || "",
    };
  }

  /* ---------- Price math ---------- */
  function calc(s) {
    if (s.property === "commercial") return { custom: true };
    const size = P.size.find((x) => s.sqft <= x.max) || P.size[P.size.length - 1];
    const m = size.mult * (P.propertyMult[s.property] || 1);
    const recur = s.pests.filter((p) => RECUR.includes(p));
    const spec = s.pests.filter((p) => SPEC.includes(p));
    const sev = s.severity === "lots" ? 1.15 : 1;
    const res = { size, recur, spec, lines: [], perVisit: null, initial: null, specialty: [0, 0], annual: [0, 0] };

    const plan = P.plans[s.plan];
    if (plan && (recur.length || !spec.length)) {
      let lo = plan.perVisit[0], hi = plan.perVisit[1];
      recur.forEach((p) => { const a = P.recurringAddOn[p]; lo += a[0]; hi += a[1]; });
      if (s.plan === "onetime") { lo *= sev; hi *= sev; }
      res.perVisit = [r5(lo * m), r5(hi * m)];
      res.plan = plan; res.planKey = s.plan;
      if (s.plan !== "onetime") {
        res.initial = [r5(P.initial[0] * m * sev), r5(P.initial[1] * m * sev)];
        res.annual = [res.perVisit[0] * (plan.visitsPerYear - 1) + res.initial[0], res.perVisit[1] * (plan.visitsPerYear - 1) + res.initial[1]];
        const one = P.plans.onetime.perVisit;
        res.savePct = Math.round((1 - (plan.perVisit[0] + plan.perVisit[1]) / (one[0] + one[1])) * 100);
      } else res.annual = [...res.perVisit];
    }
    spec.forEach((p) => {
      const sp = P.specialty[p];
      const mm = ["rodents", "termites", "birds"].includes(p) ? size.mult : 1;
      const r = [r5(sp.range[0] * mm), r5(sp.range[1] * mm)];
      res.lines.push({ label: sp.label, range: r, note: sp.note });
      res.specialty[0] += r[0]; res.specialty[1] += r[1];
    });
    res.annual = [res.annual[0] + res.specialty[0], res.annual[1] + res.specialty[1]];
    res.firstVisit = [(res.initial ? res.initial[0] : res.perVisit ? res.perVisit[0] : 0) + res.specialty[0], (res.initial ? res.initial[1] : res.perVisit ? res.perVisit[1] : 0) + res.specialty[1]];
    return res;
  }

  function recommended(s) {
    if (s.pests.includes("scorpions") || s.severity === "lots") return "monthly";
    return "bimonthly";
  }

  /* ---------- Plan options (step 3) ---------- */
  function drawPlans() {
    const s = state(), box = $("#opt-plan");
    if (s.property === "commercial") {
      box.innerHTML = `<label class="opt"><input type="radio" name="plan" value="custom" checked><span class="box"><span class="emo">🏢</span><b>Custom commercial plan</b><small>We'll build a plan and quote around your property, schedule and any HOA or health-code needs.</small></span></label>`;
      return;
    }
    const rec = recommended(s);
    const hasRecur = s.pests.some((p) => RECUR.includes(p));
    const hasSpec = s.pests.some((p) => SPEC.includes(p));
    const cur = s.plan;
    let html = "";
    if (hasRecur || !hasSpec) {
      html += Object.entries(P.plans).map(([k, p]) => {
        const c = calc({ ...s, plan: k });
        return `<label class="opt"><input type="radio" name="plan" value="${k}" ${cur === k || (!cur && k === rec) ? "checked" : ""}>
          <span class="box">${k === rec ? '<span class="tag">Recommended</span>' : ""}<b>${p.label}</b>
          <small>${c.perVisit ? `${money(c.perVisit[0])}–${money(c.perVisit[1])} per visit` : ""}</small><small>${p.note}</small></span></label>`;
      }).join("");
    }
    if (hasSpec) {
      html += `<label class="opt"><input type="radio" name="plan" value="none" ${cur === "none" || (!cur && !hasRecur) ? "checked" : ""}><span class="box"><b>${hasRecur ? "Skip the plan" : "Just this job"}</b><small>Only the specialty service${hasRecur ? " — no general pest plan" : ""}.</small></span></label>`;
    }
    box.innerHTML = html;
  }

  /* ---------- Summary panel ---------- */
  function draw() {
    const s = state(), c = calc(s);
    if (c.custom) {
      out.innerHTML = `<div class="est-price">Custom</div><div class="est-sub">Commercial &amp; HOA quotes are built around your property.</div>
        <ul class="est-lines"><li><span>Property</span><span>Business / HOA</span></li><li><span>Response</span><span>Same business day</span></li></ul>`;
      return;
    }
    const lines = [];
    lines.push(`<li><span>Property</span><span>${{ house: "House", condo: "Condo / townhome", vacation: "Seasonal home" }[s.property]} · ${s.sqft.toLocaleString()} sq ft</span></li>`);
    if (c.plan) lines.push(`<li><span>${c.plan.label} plan</span><span>${money(c.perVisit[0])}–${money(c.perVisit[1])}${c.planKey === "onetime" ? "" : "/visit"}</span></li>`);
    if (c.initial) lines.push(`<li><span>First visit (deep treatment)</span><span>${money(c.initial[0])}–${money(c.initial[1])}</span></li>`);
    c.lines.forEach((l) => lines.push(`<li><span>${l.label}${l.note ? `<br><small style="color:#8d8d97">${l.note}</small>` : ""}</span><span>${money(l.range[0])}–${money(l.range[1])}</span></li>`));
    if (c.plan && c.planKey !== "onetime") lines.push(`<li><span>First-year total</span><span>${money(c.annual[0])}–${money(c.annual[1])}</span></li>`);

    let headline, sub;
    if (c.perVisit && c.planKey !== "onetime") { headline = `${money(c.perVisit[0])}–${money(c.perVisit[1])} <small>/ visit</small>`; sub = `${c.plan.label} service · ${c.plan.visitsPerYear} visits a year`; }
    else if (c.firstVisit[1]) { headline = `${money(c.firstVisit[0])}–${money(c.firstVisit[1])}`; sub = "Estimated total for this job"; }
    else { headline = "—"; sub = "Pick what you're seeing to see a price."; }

    const save = c.plan && c.planKey !== "onetime" ? `<div class="est-save">✓ Free re-treats between visits if pests come back.</div>` : "";
    const vac = s.property === "vacation" ? `<div class="est-save" style="background:rgba(244,180,0,.12);border-color:rgba(244,180,0,.4);color:#ffe6a6">🌴 Includes photo reports by text after every visit while you're away.</div>` : "";
    const z = window.PPM_zipInfo(s.zip);
    const zipLine = z ? `<li><span>Area</span><span>${z.ok ? z.city + " ✓" : "Outside usual area"}</span></li>` : "";
    out.innerHTML = `<div class="est-price">${headline}</div><div class="est-sub">${sub}</div>${save}${vac}<ul class="est-lines">${lines.join("")}${zipLine}</ul>`;
  }

  /* ---------- Step navigation ---------- */
  function go(n) {
    step = n;
    steps.forEach((el, i) => el.classList.toggle("on", i === n));
    tabs.forEach((t, i) => { t.classList.toggle("on", i === n); t.classList.toggle("done", i < n); t.disabled = i > maxReached; });
    if (n === 2) drawPlans();
    draw();
    const card = $(".est-card");
    if (card.getBoundingClientRect().top < 60) card.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  let maxReached = 0;

  function check(n) {
    const s = state(), err = $("[data-err]", steps[n]);
    let msg = "";
    if (n === 0 && !/^\d{5}$/.test(s.zip)) msg = "Please enter your 5-digit ZIP code.";
    if (n === 1 && s.property !== "commercial" && !s.pests.length) msg = "Pick at least one pest (or “General pests”).";
    if (n === 2 && !s.plan) msg = "Pick a plan to continue.";
    err.textContent = msg;
    return !msg;
  }

  form.addEventListener("click", (e) => {
    if (e.target.closest("[data-next]")) { if (check(step)) { maxReached = Math.max(maxReached, step + 1); go(step + 1); } }
    if (e.target.closest("[data-back]")) go(step - 1);
  });
  tabs.forEach((t) => t.addEventListener("click", () => { const n = Number(t.dataset.goto); if (n <= maxReached) go(n); }));

  /* ---------- Live updates ---------- */
  const sq = $("#sqft"), sqv = $("#sqft-val"), sizeWrap = $("#size-wrap");
  form.addEventListener("input", (e) => {
    if (e.target === sq) sqv.textContent = Number(sq.value).toLocaleString() + " sq ft";
    if (e.target.name === "zip") {
      const z = window.PPM_zipInfo(e.target.value), el = $("#est-zip-ok");
      el.className = "zip-ok" + (z ? (z.ok ? " yes" : " no") : "");
      el.textContent = z ? (z.ok ? `✓ We service ${z.city}` : "Outside our usual area — we'll still try to help.") : "";
    }
    if (e.target.name === "property") sizeWrap.style.display = e.target.value === "commercial" ? "none" : "";
    if (step === 2 && e.target.name !== "plan") drawPlans();
    draw();
  });
  form.addEventListener("change", draw);

  /* ---------- Preselect from service cards / pest ID ---------- */
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-pick], [data-pick-property]");
    if (!a) return;
    if (a.dataset.pick) { const cb = form.querySelector(`input[name="pests"][value="${a.dataset.pick}"]`); if (cb) cb.checked = true; }
    if (a.dataset.pickProperty) { const r = form.querySelector(`input[name="property"][value="${a.dataset.pickProperty}"]`); if (r) { r.checked = true; sizeWrap.style.display = r.value === "commercial" ? "none" : ""; } }
    draw();
  });

  /* ---------- "From $X" badge on services ---------- */
  const fromEl = document.querySelector('[data-from="general"]');
  if (fromEl) fromEl.textContent = `Plans from ${money(P.plans.monthly.perVisit[0])}/visit`;

  /* ---------- Submit ---------- */
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!window.PPM_validate(form, ["name", "phone", "email"])) return;
    const s = state(), c = calc(s), f = Object.fromEntries(new FormData(form));
    const btn = form.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = "Sending…";
    const summary = c.custom ? "Commercial / HOA — custom quote" : out.innerText.replace(/\n{2,}/g, "\n").trim();
    const z = window.PPM_zipInfo(s.zip);
    try {
      await window.PPM_sendLead({
        type: "estimate", name: f.name, phone: f.phone, email: f.email, address: f.address, zip: s.zip, city: z?.city || "",
        property_type: s.property, sqft: s.property === "commercial" ? null : s.sqft, pests: s.pests, severity: s.severity,
        plan: c.custom ? "custom" : (s.plan || ""), preferred_time: f.preferred_time, start: f.start, message: f.message,
        est_low: c.custom ? null : Math.round(c.annual[0]), est_high: c.custom ? null : Math.round(c.annual[1]),
        per_visit: c.perVisit ? `${c.perVisit[0]}-${c.perVisit[1]}` : "", est_summary: summary, company_website: f.company_website,
      });
      window.PPM_thanks(`Thanks, ${f.name.split(" ")[0]}! Your price is locked in for 30 days. We'll reach out to confirm and schedule.`);
      form.reset(); maxReached = 0; sqv.textContent = "2,000 sq ft"; sizeWrap.style.display = ""; $("#est-zip-ok").textContent = ""; go(0);
    } catch (err) {
      $("[data-err]", steps[3]).textContent = `Sorry — that didn't send. Please call ${window.PPM.business.phone}.`;
    } finally { btn.disabled = false; btn.textContent = "Lock in my price"; }
  });

  go(0);
})();
