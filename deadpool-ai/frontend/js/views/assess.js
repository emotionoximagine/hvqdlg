import { $, esc, pct } from "../format.js";
import { assess, messageOf } from "../api.js";
import { store } from "../store.js";

export const EXAMPLES = {
  healthy: { funding_usd_m: 40, arr_usd_m: 12, monthly_burn_usd_m: 1.0, runway_months: 26, peak_headcount: 120, layoffs: 0, founding_year: 2018,
             funding_stage: "Series B", investor_tier: "Tier 1 (e.g. Sequoia, a16z)", domain: "Generative AI", ai_adoption: "High" },
  short:   { funding_usd_m: 5.2, arr_usd_m: 1.8, monthly_burn_usd_m: 0.4, runway_months: 7, peak_headcount: 50, layoffs: 8, founding_year: 2021,
             funding_stage: "Series A", investor_tier: "Tier 2 (Mid-size VC)", domain: "FinTech", ai_adoption: "High" },
  web3:    { funding_usd_m: 8, arr_usd_m: 0.6, monthly_burn_usd_m: 0.9, runway_months: 5, peak_headcount: 60, layoffs: 38, founding_year: 2021,
             funding_stage: "Seed", investor_tier: "Tier 3 (Angel/Seed)", domain: "Web3/Crypto", ai_adoption: "Low" },
};

const PROFILES = {
  "Heavy layoffs": "Close to half of staff or more laid off, with about 8 months of runway on average.",
  "Stable middle": "Average runway and funding, and very few layoffs.",
  "Self-funded growers": "Long runway (about 26 months) and revenue well above burn.",
  "Well-funded giants": "Very large funding and about 26 months of runway.",
  "Running on empty": "About one month of runway and very little funding.",
};

const FIELD = (name, label, attrs = "", help = "") =>
  `<label class="field"><span>${label}</span><input name="${name}" type="number" inputmode="decimal" step="any" required ${attrs}>${help ? `<small>${help}</small>` : ""}</label>`;
const SELECT = (name, label) => `<label class="field"><span>${label}</span><select name="${name}" required></select></label>`;

export function renderAssess(root, ctx) {
  root.innerHTML = `
    <div class="view-head"><h2>Assess a startup</h2>
      <p>Enter your numbers. You get the chance of severe distress and of closing, what is driving it, and what to fix first.</p></div>
    <div class="assess-grid">
      <form class="panel entry" id="form" novalidate>
        <fieldset><legend>Money and runway</legend>
          ${FIELD("funding_usd_m", "Total funding raised (USD millions)", 'min="0"')}
          ${FIELD("arr_usd_m", "Annual recurring revenue (USD millions)", 'min="0"')}
          ${FIELD("monthly_burn_usd_m", "Monthly burn (USD millions)", 'min="0"')}
          ${FIELD("runway_months", "Runway (months of cash left)", 'min="0"')}
        </fieldset>
        <fieldset><legend>Team</legend>
          ${FIELD("peak_headcount", "Peak headcount (2023)", 'min="1" step="1" inputmode="numeric"')}
          ${FIELD("layoffs", "Employees laid off (2024 to 2025)", 'min="0" step="1" inputmode="numeric"', "Used for the distress alert and the profile, never for the risk score.")}
        </fieldset>
        <fieldset><legend>Company</legend>
          ${FIELD("founding_year", "Founding year", 'min="1990" max="2026" step="1" inputmode="numeric"')}
          ${SELECT("funding_stage", "Funding stage")}${SELECT("investor_tier", "Investor tier")}
          ${SELECT("domain", "Domain")}${SELECT("ai_adoption", "AI adoption")}
        </fieldset>
        <p class="form-error" id="form-error" role="alert" hidden></p>
        <button class="btn btn-primary" id="submit" type="submit">Assess startup</button>
        <div class="examples"><span>Or start from an example:</span>
          <button type="button" class="link" data-example="healthy">Healthy</button>
          <button type="button" class="link" data-example="short">Short runway</button>
          <button type="button" class="link" data-example="web3">Web3 in distress</button></div>
      </form>
      <section class="panel result empty" id="result" aria-live="polite" aria-label="Assessment result">
        <h3>Your assessment appears here</h3>
        <p>Fill in the form or load an example. You get a risk level, the chance of severe distress and of closing, the main drivers, and what to do first.</p>
      </section>
    </div>`;

  const form = $("#form", root), result = $("#result", root), errorBox = $("#form-error", root), submit = $("#submit", root);
  const cats = ctx.options.categories;
  const map = { funding_stage: "Funding_Stage", investor_tier: "Investor_Tier", domain: "Domain", ai_adoption: "AI_Adoption_Level" };
  for (const [field, key] of Object.entries(map)) {
    form.elements[field].innerHTML = '<option value="" disabled selected>Select</option>' + cats[key].map((v) => `<option>${esc(v)}</option>`).join("");
  }

  const setError = (m) => { errorBox.textContent = m; errorBox.hidden = !m; };
  const clearErrors = () => { form.querySelectorAll(".field-error").forEach((n) => n.remove()); form.querySelectorAll("[aria-invalid]").forEach((n) => n.removeAttribute("aria-invalid")); setError(""); };
  const fieldError = (name, message) => {
    const input = form.elements[name]; if (!input) return false;
    input.setAttribute("aria-invalid", "true");
    const p = document.createElement("p"); p.className = "field-error"; p.textContent = message;
    input.closest(".field").appendChild(p); return true;
  };
  const fill = (values) => { for (const [k, v] of Object.entries(values)) form.elements[k].value = v; };

  root.querySelectorAll("[data-example]").forEach((b) => b.addEventListener("click", () => { clearErrors(); fill(EXAMPLES[b.dataset.example]); }));

  form.addEventListener("submit", async (event) => {
    event.preventDefault(); clearErrors();
    const payload = {}; let missing = false;
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.value === "") { fieldError(el.name, "Enter a value."); missing = true; continue; }
      payload[el.name] = el.type === "number" ? Number(el.value) : el.value;
    }
    if (missing) { setError("Complete the highlighted fields."); return; }
    submit.disabled = true; submit.textContent = "Assessing";
    try {
      const data = await assess(payload);
      store.setInput(payload); store.setAssessment(data);
      renderResult(result, data, payload);
    } catch (err) {
      if (err.status === 422 && Array.isArray(err.detail)) {
        const general = [];
        for (const d of err.detail) {
          const message = d.msg.replace(/^Value error, /, "");
          if (!fieldError(d.loc[d.loc.length - 1], message)) general.push(message);
        }
        setError(general.length ? general.join(" ") : "Check the highlighted fields.");
      } else setError(messageOf(err));
    } finally { submit.disabled = false; submit.textContent = "Assess startup"; }
  });

  // restore the last assessment when the user comes back to this view
  const input = store.getInput(), saved = store.getAssessment();
  if (input && saved) { fill(input); renderResult(result, saved, input, false); }
}

function renderResult(root, a, input, scroll = true) {
  const level = a.risk_level.toLowerCase();
  const runway = Number(input.runway_months);
  let runwayNote = runway < 12
    ? "Runway is under the 12-month line. Outside Web3, startups in this zone were severely distressed about 11% of the time."
    : "Runway is past the 12-month line. Outside Web3, startups with 12 months or more were almost never severely distressed (0.1%).";
  if (input.domain === "Web3/Crypto") runwayNote += " Web3/Crypto is the exception: 73% of those startups were distressed, and even those with the longest runways were distressed about 44% of the time.";

  root.className = `panel result level-${level}`;
  root.innerHTML = `
    ${a.already_in_distress ? `<section><div class="alert" role="alert"><strong>Already in distress</strong>${esc(a.alert_message)}</div></section>` : ""}
    <section>
      <div class="verdict"><h3>${esc(a.risk_level)} risk of severe distress</h3><span class="badge">${esc(a.risk_level)}</span></div>
      <div class="stats">
        <div><div class="figure">${pct(a.distress_probability)}</div><div class="figure-label">Estimated chance of severe distress</div></div>
        <div><div class="figure">${pct(a.closure_probability)}</div><div class="figure-label">Estimated chance of closing</div></div>
      </div>
    </section>
    <section>
      <h4>Where this sits on the risk scale</h4>
      <div class="scale"><div class="track"><i></i><i></i><i></i></div><div class="marker" id="marker"></div></div>
      <div class="legend"><span><b style="background:rgba(52,120,247,.7)"></b><em>Low</em> under 10%</span><span><b style="background:rgba(243,210,198,.6)"></b><em>Medium</em> 10% to 50%</span><span><b style="background:rgba(236,86,46,.8)"></b><em>High</em> 50% or more</span></div>
    </section>
    <section>
      <h4>Your runway against the 12-month line</h4>
      <div class="runway"><div class="track"><div class="fill" id="fill"></div><div class="line"><span>12 months</span></div></div></div>
      <div class="ticks"><span style="left:0">0</span><span style="left:33.333%;transform:translateX(-50%)">12</span><span style="left:66.667%;transform:translateX(-50%)">24</span><span style="right:0">36+ months</span></div>
      <p class="note">${esc(runwayNote)}</p>
    </section>
    <section><h4>What is driving this</h4><ul class="plain">${a.risk_factors.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></section>
    <section><h4>What to do first</h4><ul class="plain">${a.recommendations.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></section>
    <section><h4>Startup profile</h4>
      <dl class="ledger"><dt>${esc(a.profile)}</dt><dd>${esc(PROFILES[a.profile] || "")}</dd></dl>
      <p class="note">The profile is descriptive and uses your layoffs figure. The risk score does not.</p></section>
    <section><h4>Go further</h4>
      <div class="next"><a class="btn btn-primary" href="#/scenarios">See scenarios and forecast</a><a class="btn btn-ghost" href="#/advisor">Ask the AI advisor</a><a class="btn btn-ghost" href="#/dashboard">Compare with the market</a></div>
      <p class="disclaimer">Estimates come from patterns in 25,000 startups. They are general guidance, not financial advice.</p></section>`;

  requestAnimationFrame(() => requestAnimationFrame(() => {
    const marker = root.querySelector("#marker"), fill = root.querySelector("#fill");
    if (marker) marker.style.left = Math.min(a.distress_probability * 100, 99.6) + "%";
    if (fill) fill.style.width = Math.min(runway / 36, 1) * 100 + "%";
  }));
  if (scroll && window.matchMedia("(max-width: 1100px)").matches) root.scrollIntoView({ behavior: "smooth", block: "start" });
}
