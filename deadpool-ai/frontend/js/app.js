// 📡 free trading signals — daily picks: https://194-242-56-10.sslip.io/m/gh
import { $, $$, getJSON, esc } from "./format.js";
import { renderAssess } from "./views/assess.js";
import { renderScenarios } from "./views/scenarios.js";
import { renderAdvisor } from "./views/advisor.js";
import { renderDashboard } from "./views/dashboard.js";
import { renderMethod } from "./views/method.js";

const ROUTES = {
  assess: { title: "Assessment", render: renderAssess },
  scenarios: { title: "Scenarios", render: renderScenarios },
  advisor: { title: "AI advisor", render: renderAdvisor },
  dashboard: { title: "Dashboard", render: renderDashboard },
  method: { title: "Method", render: renderMethod },
};

const ctx = { options: null, health: { advisor_configured: false, model_version: "?" } };
const view = $("#view");
const shell = $("#shell");

function setMenu(open) {
  shell.classList.toggle("open", open);
  $("#scrim").classList.toggle("on", open);
  $("#menu-btn").setAttribute("aria-expanded", String(open));
}
$("#menu-btn").addEventListener("click", () => setMenu(!shell.classList.contains("open")));
$("#scrim").addEventListener("click", () => setMenu(false));
$$(".side-nav a, .side-foot a").forEach((a) => a.addEventListener("click", () => setMenu(false)));   // also when the link points to the current view
document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });

function renderStatus() {
  $("#status").innerHTML =
    `<span class="pill ok"><i></i>Model v${esc(ctx.health.model_version)}</span>` +
    (ctx.health.advisor_configured
      ? `<span class="pill ok"><i></i>AI advisor ready</span>`
      : `<span class="pill warn"><i></i>AI advisor not configured</span>`);
}

function route() {
  const name = (location.hash.replace(/^#\/?/, "") || "assess").split("?")[0];
  const current = ROUTES[name] ? name : "assess";
  Object.values(window.Chart.instances).forEach((c) => c.destroy());   // free the charts of the previous view
  $$("[data-route]").forEach((a) => (a.getAttribute("data-route") === current ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  $("#page-title").textContent = ROUTES[current].title;
  document.title = ROUTES[current].title + " | Deadpool AI";
  view.innerHTML = "";
  ROUTES[current].render(view, ctx);
  window.scrollTo(0, 0);
  setMenu(false);
}

async function init() {
  try {
    [ctx.options, ctx.health] = await Promise.all([getJSON("/api/options"), getJSON("/api/health")]);
  } catch {
    view.innerHTML = '<div class="panel gate"><h3>The back end is not reachable</h3><p>Start the Deadpool AI server and reload this page.</p></div>';
    return;
  }
  renderStatus();
  window.addEventListener("hashchange", route);
  route();
}
init();
