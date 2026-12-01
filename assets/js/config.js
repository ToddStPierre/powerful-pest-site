/* ============================================================
   SITE SETTINGS — change business details and prices here.
   Everything on the site reads from this one file.
   ============================================================ */
window.PPM = {
  business: {
    name: "Powerful Pest Management",
    phone: "760-341-7770",
    phoneTel: "+17603417770",
    // VERIFY with owner before launch (found on a public directory listing):
    address: "44850 Las Palmas Ave, Ste A",
    city: "Palm Desert",
    state: "CA",
    zip: "92260",
    email: "", // add the office email when known
    license: "", // CA Structural Pest Control Board license # — add before launch
    hours: "Mon–Fri 7am–5pm · Sat by appointment", // VERIFY
    googleReviewsUrl: "", // paste the Google Business Profile reviews link
  },

  // Where form leads are sent. On localhost the dev server answers /api.
  // After the Cloudflare Worker is deployed, put its URL here.
  apiBase: (["localhost", "127.0.0.1"].includes(location.hostname))
    ? ""
    : "https://ppm-leads.toddstpierre.workers.dev",

  // ZIP codes we serve (Coachella Valley + nearby).
  serviceZips: {
    "92260": "Palm Desert", "92211": "Palm Desert", "92255": "Palm Desert", "92261": "Palm Desert",
    "92262": "Palm Springs", "92264": "Palm Springs", "92263": "Palm Springs",
    "92270": "Rancho Mirage", "92210": "Indian Wells", "92253": "La Quinta", "92247": "La Quinta", "92248": "La Quinta",
    "92201": "Indio", "92203": "Indio / Bermuda Dunes", "92202": "Indio",
    "92234": "Cathedral City", "92235": "Cathedral City", "92240": "Desert Hot Springs", "92241": "Desert Hot Springs",
    "92236": "Coachella", "92276": "Thousand Palms", "92258": "North Palm Springs", "92274": "Thermal / Mecca",
  },

  /* ---------------- ESTIMATE PRICES ----------------
     These are typical Coachella Valley ranges, not the owner's real
     price list. Change the numbers to match Powerful Pest's prices.
     "visit" = price per service visit. */
  pricing: {
    // Base general pest price per visit, by plan.
    plans: {
      monthly:   { label: "Monthly",       visitsPerYear: 12, perVisit: [55, 69],  note: "Best for scorpions & heavy pressure" },
      bimonthly: { label: "Every 2 months", visitsPerYear: 6,  perVisit: [79, 95],  note: "Most popular in the valley" },
      quarterly: { label: "Quarterly",      visitsPerYear: 4,  perVisit: [109, 135], note: "Light pressure, newer homes" },
      onetime:   { label: "One-time",       visitsPerYear: 1,  perVisit: [189, 259], note: "No contract" },
    },
    // First visit (deep initial treatment) for recurring plans.
    initial: [99, 149],
    // Home size multiplier.
    size: [
      { max: 1500, label: "Under 1,500 sq ft", mult: 1.0 },
      { max: 2500, label: "1,500–2,500 sq ft", mult: 1.1 },
      { max: 4000, label: "2,500–4,000 sq ft", mult: 1.25 },
      { max: 99999, label: "Over 4,000 sq ft", mult: 1.45 },
    ],
    propertyMult: { house: 1.0, condo: 0.85, vacation: 1.0, commercial: null },
    // Extra per visit on recurring plans (added to the base).
    recurringAddOn: { scorpions: [15, 25], widows: [0, 10], ants: [0, 0], roaches: [0, 10], crickets: [0, 0], general: [0, 0] },
    // One-time specialty jobs (shown as a separate line).
    specialty: {
      rodents:  { label: "Rodent trapping & exclusion", range: [295, 695] },
      termites: { label: "Termite inspection & local treatment", range: [95, 895], note: "Fumigation quoted after inspection" },
      bees:     { label: "Bee / wasp removal", range: [149, 295] },
      birds:    { label: "Bird / pigeon exclusion", range: [395, 1200] },
      bedbugs:  { label: "Bed bug treatment", range: [450, 1250] },
      gophers:  { label: "Gopher control", range: [175, 325] },
    },
  },
};
