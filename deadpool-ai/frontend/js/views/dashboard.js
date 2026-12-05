import { esc } from "../format.js";
import { getJSON } from "../format.js";
import { store } from "../store.js";
import { cliffChart, barH, barV, outcomesChart, riskLevelsChart } from "../charts.js";

const BANDS = [3, 6, 9, 12, 15, 20];
const bandIndex = (runway) => { const i = BANDS.findIndex((edge) => runway < edge); return i === -1 ? BANDS.length : i; };

export async function renderDashboard(root) {
  root.innerHTML = `<div class="view-head"><h2>Dashboard</h2>
    <p>What the data of 24,999 startups says about severe distress, and how well the Deadpool AI model separates the risky from the safe.</p></div><div id="dash"></div>`;
  const dash = root.querySelector("#dash");
  let s;
  try { s = await getJSON("/api/dashboard"); } catch { dash.innerHTML = '<div class="panel"><h3>Could not load the dashboard data</h3></div>'; return; }

  const k = s.kpis, m = s.model, input = store.getInput();
  const userBand = input ? bandIndex(Number(input.runway_months)) : null;
  const kpi = (value, label, cls = "") => `<div class="kpi ${cls}"><div class="figure">${value}</div><div class="figure-label">${label}</div></div>`;

  dash.innerHTML = `
    <div class="kpis">
      ${kpi(k.startups.toLocaleString("en-US"), "startups analysed")}
      ${kpi(k.distress_rate + "%", "severely distressed (more than half of staff laid off)", "hot")}
      ${kpi(k.closure_rate + "%", "closed")}
      ${kpi(k.fire_sale_rate + "%", "sold in a fire sale")}
      ${kpi(k.median_runway + " mo", "median runway")}
      ${kpi(m.roc_auc.toFixed(3), "model ROC-AUC on 6,250 unseen startups", "cool")}
    </div>

    <h3 class="section-title">The market</h3>
    <div class="grid-2">
      <div class="chart-card wide"><h3>The 12-month line</h3>
        <p class="sub">Share of startups that became severely distressed, by months of runway. Outside Web3 the risk almost disappears past 12 months.</p>
        <div class="chart-wrap tall"><canvas id="c-cliff" aria-label="Distress rate by runway band"></canvas></div>
        ${userBand !== null ? `<p class="you"><i></i>Your runway of ${esc(input.runway_months)} months falls in the highlighted band.</p>` : ""}</div>
      <div class="chart-card"><h3>Distress by domain</h3><p class="sub">Web3/Crypto is the outlier.</p><div class="chart-wrap tall"><canvas id="c-domain" aria-label="Distress rate by domain"></canvas></div></div>
      <div class="chart-card"><h3>What happened to distressed startups</h3><p class="sub">Outcome shares. Every severely distressed startup ended closed or in a fire sale.</p><div class="chart-wrap"><canvas id="c-outcomes" aria-label="Outcomes by distress group"></canvas></div></div>
      <div class="chart-card"><h3>Distress by funding stage</h3><p class="sub">Earlier stages are somewhat riskier.</p><div class="chart-wrap"><canvas id="c-stage" aria-label="Distress rate by stage"></canvas></div></div>
      <div class="chart-card"><h3>Distress by investor tier</h3><p class="sub">Bootstrapped startups are the most exposed; top-tier backing the least.</p><div class="chart-wrap"><canvas id="c-tier" aria-label="Distress rate by investor tier"></canvas></div></div>
    </div>

    <h3 class="section-title">The model</h3>
    <div class="grid-2">
      <div class="chart-card"><h3>Risk levels on unseen startups</h3><p class="sub">High risk startups were distressed 80% of the time. Low risk startups, 2.6%.</p><div class="chart-wrap"><canvas id="c-levels" aria-label="Risk level calibration"></canvas></div></div>
      <div class="chart-card"><h3>What drives distress</h3><p class="sub">Drop in PR-AUC when a feature is shuffled (validation data).</p><div class="chart-wrap"><canvas id="c-drivers" aria-label="Feature importance"></canvas></div></div>
      <div class="chart-card"><h3>Alert rules</h3><p class="sub">The trade-off between catching distress and raising false alarms.</p>
        <div class="table-scroll"><table class="data"><thead><tr><th>Rule</th><th class="num">Startups flagged</th><th class="num">Recall</th><th class="num">Precision</th></tr></thead><tbody>
        ${m.alert_rules.map((r) => `<tr><td>${esc(r.rule)}</td><td class="num">${r.flagged}%</td><td class="num">${r.recall.toFixed(2)}</td><td class="num">${r.precision.toFixed(2)}</td></tr>`).join("")}</tbody></table></div>
        <p class="sub" style="margin-top:14px">Brier score ${m.brier} against ${m.brier_baseline} for always guessing the average. PR-AUC ${m.pr_auc}.</p></div>
      <div class="chart-card"><h3>Model benchmark</h3><p class="sub">Six models, 5-fold cross-validation on the training data.</p>
        <div class="table-scroll"><table class="data"><thead><tr><th>Model</th><th class="num">ROC-AUC</th><th class="num">PR-AUC</th></tr></thead><tbody>
        ${m.benchmark.map((r, i) => `<tr><td>${i === 0 ? "<strong>" : ""}${esc(r.model)}${i === 0 ? " (chosen)</strong>" : ""}</td><td class="num">${r.roc_auc.toFixed(3)}</td><td class="num">${r.pr_auc.toFixed(3)}</td></tr>`).join("")}</tbody></table></div></div>
    </div>`;

  cliffChart(dash.querySelector("#c-cliff"), s.runway_bands, "dark", userBand);
  barH(dash.querySelector("#c-domain"), s.by_domain.map((d) => ({ label: d.label, value: d.distress })), { highlight: (r) => r.label === "Web3/Crypto" });
  outcomesChart(dash.querySelector("#c-outcomes"), s.outcomes);
  barV(dash.querySelector("#c-stage"), s.by_stage.map((d) => ({ label: d.label, value: d.distress })));
  barH(dash.querySelector("#c-tier"), s.by_tier.map((d) => ({ label: d.label.replace(" (e.g. Google Ventures)", "").replace(" (e.g. Sequoia, a16z)", "").replace(" (Mid-size VC)", "").replace(" (Angel/Seed)", ""), value: d.distress })));
  riskLevelsChart(dash.querySelector("#c-levels"), m.risk_levels);
  barH(dash.querySelector("#c-drivers"), m.drivers.map((d) => ({ label: d.feature, value: d.importance })), { suffix: "", color: "#3478f7" });
}
