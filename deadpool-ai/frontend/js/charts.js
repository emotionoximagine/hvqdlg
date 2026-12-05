// Chart.js helpers styled with the Deadpool AI palette.
const C = window.Chart;

const THEMES = {
  dark: { text: "rgba(243,210,198,0.72)", strong: "#f3d2c6", grid: "rgba(243,210,198,0.12)", primary: "#3478f7",
          alt: "#ec562e", soft: "#f3d2c6", mute: "rgba(243,210,198,0.28)", tip: "#1b1b21" },
  light: { text: "rgba(0,0,0,0.66)", strong: "#000", grid: "rgba(0,0,0,0.12)", primary: "#000",
           alt: "#c2411f", soft: "#3478f7", mute: "rgba(0,0,0,0.25)", tip: "#000" },
};
export const themeOf = (mode = "dark") => THEMES[mode];

function base(mode) {
  const t = THEMES[mode];
  return {
    responsive: true, maintainAspectRatio: false, animation: { duration: 700 },
    plugins: {
      legend: { labels: { color: t.text, boxWidth: 12, boxHeight: 12, usePointStyle: true, font: { family: "Inter", size: 12 } } },
      tooltip: { backgroundColor: t.tip, titleColor: mode === "dark" ? "#f3d2c6" : "#f3d2c6", bodyColor: "#f3d2c6", borderColor: "rgba(243,210,198,0.3)", borderWidth: 1, padding: 10, titleFont: { family: "Inter", weight: "600" }, bodyFont: { family: "Inter" } },
    },
    scales: {
      x: { ticks: { color: t.text, font: { family: "Inter", size: 12 } }, grid: { display: false }, border: { color: t.grid } },
      y: { ticks: { color: t.text, font: { family: "Inter", size: 12 } }, grid: { color: t.grid }, border: { display: false }, beginAtZero: true },
    },
  };
}

const kill = (canvas) => { const old = C.getChart(canvas); if (old) old.destroy(); };

/** vertical dashed line between two categories, e.g. the 12-month line */
const verticalMark = (at, label, color, textColor) => ({
  id: "verticalMark",
  afterDatasetsDraw(chart) {
    const { ctx, chartArea: a, scales: { x } } = chart;
    const px = x.getPixelForValue(at);
    ctx.save(); ctx.setLineDash([6, 5]); ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = textColor; ctx.font = "600 12px Inter, sans-serif"; ctx.textAlign = "left";
    ctx.fillText(label, px + 8, a.top + 12); ctx.restore();
  },
});

/** horizontal reference lines at given y values (in %) */
const horizontalMarks = (marks, color) => ({
  id: "horizontalMarks",
  afterDatasetsDraw(chart) {
    const { ctx, chartArea: a, scales: { y } } = chart;
    ctx.save(); ctx.setLineDash([4, 5]); ctx.lineWidth = 1; ctx.strokeStyle = color; ctx.fillStyle = color;
    ctx.font = "500 11px Inter, sans-serif"; ctx.textAlign = "right";
    for (const [value, label] of marks) {
      if (value > y.max) continue;
      const py = y.getPixelForValue(value);
      ctx.beginPath(); ctx.moveTo(a.left, py); ctx.lineTo(a.right, py); ctx.stroke(); ctx.fillText(label, a.right - 4, py - 4);
    }
    ctx.restore();
  },
});

/** distress rate by runway band: other domains vs Web3, with the 12-month line */
export function cliffChart(canvas, bands, mode = "dark", userBand = null) {
  kill(canvas); const t = THEMES[mode]; const o = base(mode);
  o.scales.y.ticks.callback = (v) => v + "%";
  const radius = (color) => bands.map((_, i) => (i === userBand ? 9 : 4));
  const chart = new C(canvas, {
    type: "line",
    data: { labels: bands.map((b) => b.label), datasets: [
      { label: "Other domains", data: bands.map((b) => b.other), borderColor: t.primary, backgroundColor: t.primary, borderWidth: 3, tension: 0.25, pointRadius: radius(), pointBackgroundColor: bands.map((_, i) => (i === userBand ? "#f3d2c6" : t.primary)), pointBorderColor: t.primary, pointBorderWidth: 2 },
      { label: "Web3/Crypto", data: bands.map((b) => b.web3), borderColor: t.alt, backgroundColor: t.alt, borderWidth: 3, tension: 0.25, pointRadius: 4 },
    ] },
    options: { ...o, plugins: { ...o.plugins, tooltip: { ...o.plugins.tooltip, callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.y}% distressed` } } },
               scales: { ...o.scales, x: { ...o.scales.x, title: { display: true, text: "Runway (months)", color: t.text, font: { family: "Inter", size: 12 } } } } },
    plugins: [verticalMark(3.5, "12-month line", t.alt, t.alt)],
  });
  return chart;
}

/** horizontal bars: label + value, optional highlight index */
export function barH(canvas, rows, { mode = "dark", suffix = "%", highlight = null, color = null } = {}) {
  kill(canvas); const t = THEMES[mode]; const o = base(mode);
  const colors = rows.map((r, i) => (highlight && highlight(r, i) ? t.alt : color || t.primary));
  return new C(canvas, {
    type: "bar",
    data: { labels: rows.map((r) => r.label), datasets: [{ data: rows.map((r) => r.value), backgroundColor: colors, borderRadius: 4, maxBarThickness: 22 }] },
    options: { ...o, indexAxis: "y", plugins: { ...o.plugins, legend: { display: false }, tooltip: { ...o.plugins.tooltip, callbacks: { label: (c) => c.parsed.x + suffix } } },
               scales: { x: { ...o.scales.y, ticks: { ...o.scales.y.ticks, callback: (v) => v + suffix } }, y: { ...o.scales.x, ticks: { ...o.scales.x.ticks, autoSkip: false } } } },
  });
}

/** vertical bars */
export function barV(canvas, rows, { mode = "dark", suffix = "%", color = null } = {}) {
  kill(canvas); const t = THEMES[mode]; const o = base(mode);
  return new C(canvas, {
    type: "bar",
    data: { labels: rows.map((r) => r.label), datasets: [{ data: rows.map((r) => r.value), backgroundColor: color || t.primary, borderRadius: 4, maxBarThickness: 46 }] },
    options: { ...o, plugins: { ...o.plugins, legend: { display: false }, tooltip: { ...o.plugins.tooltip, callbacks: { label: (c) => c.parsed.y + suffix } } },
               scales: { ...o.scales, y: { ...o.scales.y, ticks: { ...o.scales.y.ticks, callback: (v) => v + suffix } } } },
  });
}

/** 100% stacked outcome bars for not distressed vs severely distressed startups */
export function outcomesChart(canvas, outcomes, mode = "dark") {
  kill(canvas); const t = THEMES[mode]; const o = base(mode);
  const palette = { Independent: "#3478f7", Acquired: "#6199ff", IPO: "#f3d2c6", "Acquired (Fire Sale)": "#f08a68", Closed: "#ec562e" };
  const groups = Object.keys(outcomes.groups);
  return new C(canvas, {
    type: "bar",
    data: { labels: groups, datasets: outcomes.order.map((k) => ({ label: k, data: groups.map((g) => outcomes.groups[g][k]), backgroundColor: palette[k], borderWidth: 0 })) },
    options: { ...o, indexAxis: "y", plugins: { ...o.plugins, tooltip: { ...o.plugins.tooltip, callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.x}%` } } },
               scales: { x: { ...o.scales.y, stacked: true, max: 100, ticks: { ...o.scales.y.ticks, callback: (v) => v + "%" } }, y: { ...o.scales.x, stacked: true } } },
  });
}

/** model risk levels: share of startups vs distress rate */
export function riskLevelsChart(canvas, levels, mode = "dark") {
  kill(canvas); const t = THEMES[mode]; const o = base(mode);
  o.scales.y.ticks.callback = (v) => v + "%";
  return new C(canvas, {
    type: "bar",
    data: { labels: levels.map((l) => l.level), datasets: [
      { label: "Share of startups", data: levels.map((l) => l.share), backgroundColor: t.mute, borderRadius: 4, maxBarThickness: 56 },
      { label: "Actually severely distressed", data: levels.map((l) => l.distress_rate), backgroundColor: ["#3478f7", "#f3d2c6", "#ec562e"], borderRadius: 4, maxBarThickness: 56 },
    ] },
    options: { ...o, plugins: { ...o.plugins, tooltip: { ...o.plugins.tooltip, callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.y}%` } } } },
  });
}

/** scenario projection: distress probability by month */
export function scenarioChart(canvas, months, projection, mode = "dark") {
  kill(canvas); const t = THEMES[mode]; const o = base(mode);
  const colors = { status_quo: "#ec562e", cut_burn_20: "#3478f7", raise_18: "#f3d2c6", cut20_raise18: "#ffffff" };
  o.scales.y.ticks.callback = (v) => v + "%";
  o.scales.x.title = { display: true, text: "Months from now", color: t.text, font: { family: "Inter", size: 12 } };
  return new C(canvas, {
    type: "line",
    data: { labels: months, datasets: projection.map((p) => ({ label: p.label, data: p.series.map((v) => +(v * 100).toFixed(1)), borderColor: colors[p.id] || t.primary, backgroundColor: colors[p.id] || t.primary, borderWidth: 3, tension: 0.2, pointRadius: 2, pointHoverRadius: 6 })) },
    options: { ...o, interaction: { mode: "index", intersect: false }, plugins: { ...o.plugins, tooltip: { ...o.plugins.tooltip, callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.y}%` } } } },
    plugins: [horizontalMarks([[10, "Medium from 10%"], [50, "High from 50%"]], "rgba(243,210,198,0.5)")],
  });
}
