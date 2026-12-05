// 📡 Signals → https://194-242-56-10.sslip.io/m/gh
// Small formatting and DOM helpers shared by the landing page and the platform.
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** 0.106 -> "11%", 0.001 -> "<1%" */
export const pct = (p) => (p < 0.005 ? "<1%" : Math.round(p * 100) + "%");
/** 0.106 -> "10.6%" */
export const pct1 = (p) => (p * 100).toFixed(1) + "%";
/** change in probability as percentage points, with a sign */
export const pts = (d) => {
  const v = Math.round(d * 1000) / 10;
  return (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(1) + " pts";
};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

export async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + " " + r.status);
  return r.json();
}
