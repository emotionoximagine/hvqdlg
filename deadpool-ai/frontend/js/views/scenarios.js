import { esc, pct, pct1, pts } from "../format.js";
import { scenarios, messageOf } from "../api.js";
import { store } from "../store.js";
import { scenarioChart } from "../charts.js";

export function gate(root, title, text) {
  root.innerHTML = `<div class="panel gate"><h3>${esc(title)}</h3><p>${esc(text)}</p><a class="btn btn-primary" href="#/assess">Assess a startup first</a></div>`;
}

export async function renderScenarios(root) {
  const input = store.getInput();
  if (!input) return gate(root, "No startup yet", "Scenarios and the forecast build on your assessment. Enter your numbers first.");

  root.innerHTML = `<div class="view-head"><h2>Scenarios and forecast</h2>
    <p>How the estimated risk moves over the next 12 months, and what cutting burn or raising capital would change. Every figure comes from re-scoring your startup with the same model.</p></div>
    <div class="panel"><span class="thinking"><i></i><i></i><i></i>&nbsp;Running scenarios</span></div>`;
  let data;
  try { data = await scenarios(input); }
  catch (err) { root.querySelector(".panel").innerHTML = `<h3>Could not run the scenarios</h3><p class="sub">${esc(messageOf(err))}</p>`; return; }

  const status = data.projection.find((p) => p.id === "status_quo").series;
  const kd = data.key_dates;
  const below = input.runway_months < 12;
  const rows = data.what_if.map((w) => {
    if (!w.applicable) return `<tr class="na"><td>${esc(w.label)}</td><td colspan="5">Not needed: your runway is already past this target.</td></tr>`;
    const cls = w.change < -0.0005 ? "delta-down" : w.change > 0.0005 ? "delta-up" : "";
    return `<tr><td><strong>${esc(w.label)}</strong><div class="muted" style="font-size:13px">${esc(w.description)}</div></td>
      <td class="num">${w.runway_months} mo</td><td class="num">${w.monthly_burn_usd_m}</td><td class="num">${pct1(w.distress_probability)}</td>
      <td><span class="level-chip level-${w.risk_level.toLowerCase()}">${esc(w.risk_level)}</span></td>
      <td class="num ${cls}">${w.id === "status_quo" ? "baseline" : pts(w.change)}</td></tr>`;
  }).join("");

  root.innerHTML = `
    <div class="view-head"><h2>Scenarios and forecast</h2>
      <p>How the estimated risk moves over the next 12 months, and what cutting burn or raising capital would change. Every figure comes from re-scoring your startup with the same model.</p></div>
    <div class="callouts">
      <div class="callout"><strong>${kd.cash_out_months} months</strong><span>until cash runs out at the current burn</span></div>
      <div class="callout"><strong>${below ? "Under the line" : kd.crosses_12_month_line_in + " months"}</strong><span>${below ? "your runway is already below 12 months" : "until your runway falls under 12 months"}</span></div>
      <div class="callout"><strong>${pct1(status[12])}</strong><span>estimated chance of severe distress in 12 months if nothing changes (${pct1(status[0])} today)</span></div>
    </div>
    <div class="chart-card"><h3>Estimated risk over the next 12 months</h3>
      <p class="sub">Each line re-scores your startup as the runway shrinks by one month per month. Illustrative, not a prediction of dates.</p>
      <div class="chart-wrap tall"><canvas id="proj" aria-label="Projected distress risk by month"></canvas></div></div>
    <div class="chart-card" style="margin-top:20px"><h3>What if you changed something today?</h3>
      <p class="sub">Cutting burn keeps the same cash, so the runway gets longer. Raising capital adds the cash needed to reach the target runway.</p>
      <div class="table-scroll"><table class="data"><thead><tr><th>Scenario</th><th class="num">Runway after</th><th class="num">Monthly burn (USD M)</th><th class="num">Distress risk</th><th>Level</th><th class="num">Change</th></tr></thead><tbody>${rows}</tbody></table></div>
      <ul class="plain" style="margin-top:18px">${data.notes.map((n) => `<li class="muted">${esc(n)}</li>`).join("")}</ul></div>
    <div class="next" style="margin-top:24px"><a class="btn btn-primary" href="#/advisor">Turn this into a plan with the AI advisor</a><a class="btn btn-ghost" href="#/assess">Edit my numbers</a></div>`;
  scenarioChart(root.querySelector("#proj"), data.months, data.projection);
}
