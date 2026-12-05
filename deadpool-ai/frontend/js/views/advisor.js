// 📡 free trading signals — daily picks: https://194-242-56-10.sslip.io/m/gh
import { esc } from "../format.js";
import { advisor as callAdvisor, messageOf } from "../api.js";
import { store } from "../store.js";
import { gate } from "./scenarios.js";

const SUGGESTED = ["What should I do first?", "How long do I have to act?", "Is raising capital or cutting burn the better move?"];

export function renderAdvisor(root, ctx) {
  const input = store.getInput();
  if (!input) return gate(root, "No startup yet", "The advisor works from your assessment. Enter your numbers first.");

  root.innerHTML = `<div class="view-head"><h2>AI advisor</h2>
    <p>A language model turns your numbers, the scenarios and the dataset facts into a prioritised plan and an outlook. It never scores anything and may only use figures produced by the Deadpool AI model.</p></div>
    <div id="body"></div>`;
  const body = root.querySelector("#body");

  if (!ctx.health.advisor_configured) {
    body.innerHTML = `<div class="panel setup"><h3>Connect the AI advisor</h3>
      <p class="sub">The advisor uses a Groq-hosted language model. It needs an API key, which stays on the server and is never sent to the browser.</p>
      <ol>
        <li>Create a key in the Groq console (console.groq.com).</li>
        <li>In the project folder, copy <strong>.env.example</strong> to <strong>.env</strong> and paste the key:<code>GROQ_API_KEY=your-key-here</code></li>
        <li>Restart the platform:<code>docker compose up -d --force-recreate</code></li>
      </ol></div>`;
    return;
  }

  const history = [];
  body.innerHTML = `<div class="advisor-grid">
    <div class="panel brief" id="brief"><div id="brief-body"></div></div>
    <aside class="panel" id="chat-panel"><h3>Ask a follow-up</h3><p class="sub">Answers use only your numbers and the scenarios.</p>
      <div class="suggest" id="suggest" style="margin-top:14px">${SUGGESTED.map((s) => `<button type="button">${esc(s)}</button>`).join("")}</div>
      <div class="chat" id="chat" aria-live="polite"></div>
      <form class="chat-form" id="chat-form"><input id="q" maxlength="500" placeholder="Type your question" aria-label="Your question" autocomplete="off"><button class="btn btn-primary" type="submit">Ask</button></form></aside></div>`;

  const briefBody = root.querySelector("#brief-body"), chat = root.querySelector("#chat");
  const thinking = '<span class="thinking"><i></i><i></i><i></i>&nbsp;Thinking</span>';

  const showBrief = (b, model) => {
    briefBody.innerHTML = `<div class="brief">
      <h3 class="headline">${esc(b.headline)}</h3><p class="summary">${esc(b.summary)}</p>
      <section><h4>Priorities</h4><ol class="priorities">${b.priorities.map((p) => `<li><strong>${esc(p.action)}</strong><span class="why">${esc(p.why)}</span>${p.expected_effect ? `<span class="effect">${esc(p.expected_effect)}</span>` : ""}</li>`).join("")}</ol></section>
      <section><h4>Outlook</h4><div class="outlook"><div><h5>Next 3 months</h5><p>${esc(b.outlook.next_3_months)}</p></div><div><h5>Next 6 to 12 months</h5><p>${esc(b.outlook.next_6_to_12_months)}</p></div></div></section>
      ${b.watch_for.length ? `<section><h4>Watch for</h4><ul class="plain">${b.watch_for.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></section>` : ""}
      <p class="disclaimer" style="margin-top:22px">Written by ${esc(model)} on Groq from your numbers and the Deadpool AI model. Estimates, not financial advice.</p>
      <button class="btn btn-ghost" id="again" style="margin-top:14px" type="button">Generate again</button></div>`;
    briefBody.querySelector("#again").addEventListener("click", generate);
  };

  const showError = (el, err) => { el.innerHTML = `<div class="form-error" role="alert">${esc(messageOf(err))}</div><button class="btn btn-ghost" type="button" id="retry">Try again</button>`; el.querySelector("#retry").addEventListener("click", generate); };

  async function generate() {
    briefBody.innerHTML = `<h3>Writing your brief</h3><p class="sub" style="margin-bottom:18px">This takes a few seconds.</p>${thinking}`;
    try {
      const data = await callAdvisor({ startup: input });
      store.setBrief(data); showBrief(data.brief, data.model);
    } catch (err) { showError(briefBody, err); }
  }

  const saved = store.getBrief();
  if (saved) showBrief(saved.brief, saved.model);
  else {
    briefBody.innerHTML = `<h3>Get your advisor brief</h3><p class="sub" style="margin:8px 0 22px;max-width:56ch">A short plan with three priorities, what the next 12 months look like, and what to watch for.</p>
      <button class="btn btn-primary" id="go" type="button">Generate advisor brief</button>`;
    briefBody.querySelector("#go").addEventListener("click", generate);
  }

  // follow-up questions
  const add = (role, text) => { const d = document.createElement("div"); d.className = "msg " + role; d.textContent = text; chat.appendChild(d); chat.scrollTop = chat.scrollHeight; return d; };
  async function ask(question) {
    if (!question) return;
    add("user", question);
    const wait = add("assistant", "Thinking...");
    try {
      const data = await callAdvisor({ startup: input, question, history: history.slice(-6) });
      wait.textContent = data.answer; history.push({ role: "user", content: question }, { role: "assistant", content: data.answer });
    } catch (err) { wait.textContent = messageOf(err); }
  }
  root.querySelectorAll("#suggest button").forEach((b) => b.addEventListener("click", () => ask(b.textContent)));
  root.querySelector("#chat-form").addEventListener("submit", (e) => { e.preventDefault(); const q = root.querySelector("#q"); const v = q.value.trim(); q.value = ""; ask(v); });
}
