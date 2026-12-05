# 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
"""AI advisor: turns the model's numbers into plain-language advice with a Groq-hosted LLM.

The LLM never scores anything. It receives validated facts (the assessment, the what-if table and the
projection from the Deadpool AI model) and is told to use only those numbers.
"""
import json
import re

import httpx

from config import settings


class AdvisorNotConfigured(Exception):
    """No GROQ_API_KEY is set."""


class AdvisorError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


SYSTEM_BRIEF = """You are the Deadpool AI advisor, a calm and practical advisor for startup founders.

Rules:
- Use ONLY the facts in the context. Never invent numbers, benchmarks, companies or statistics.
- Every number you write must appear in the context. Percentages in the context are already final: copy them.
- Forecasts and what-if figures are model estimates from a dataset of 25,000 startups. Call them estimates, never certainties.
- Give operational advice only (runway, burn, headcount, fundraising timing, focus). No legal, tax or investment advice.
- Write plain English in short sentences. Be specific to this startup.

Return ONLY one JSON object, with no text before or after it, in exactly this shape:
{
  "headline": "max 14 words",
  "summary": "2 to 3 sentences on where the startup stands",
  "priorities": [
    {"action": "what to do", "why": "why it matters here", "expected_effect": "effect, quoting a scenario figure from the context when one applies"}
  ],
  "outlook": {
    "next_3_months": "what the projection and the runway imply",
    "next_6_to_12_months": "what the projection and the runway imply"
  },
  "watch_for": ["2 to 3 short warning signs to monitor"]
}
Give exactly 3 priorities, ordered by importance."""

SYSTEM_CHAT = """You are the Deadpool AI advisor, a calm and practical advisor for startup founders.

Rules:
- Use ONLY the facts in the context. Never invent numbers, benchmarks, companies or statistics.
- Every number you write must appear in the context.
- Forecasts and what-if figures are model estimates, not certainties.
- Answer only questions about this startup's risk, runway, burn, team size, fundraising timing, or how Deadpool AI works.
  For anything else, say you can only help with those topics.
- No legal, tax or investment advice.
- Answer in plain text, at most 120 words, with no markdown headings."""

DATASET_FACTS = """DATASET FACTS YOU MAY USE
- Outside Web3/Crypto, startups with under 12 months of runway were severely distressed 10.7% of the time; with 12 months or more, 0.1%.
- Web3/Crypto startups were severely distressed 73% of the time.
- Severe distress means more than 50% of peak staff laid off. In the data, every such startup ended as Closed (61%) or in a fire sale (39%).
- Risk levels: Low is under 10%, Medium is 10% to 50%, High is 50% or more.
- The model was tested on 6,250 startups it had never seen: ROC-AUC 0.875."""


def _pct(p) -> str:
    return f"{p * 100:.1f}%"


def build_context(startup: dict, assessment: dict, scenarios: dict) -> str:
    s = startup
    ratio = s["Layoffs_2024_2025"] / s["Peak_Headcount_2023"]
    lines = [
        "STARTUP (money in USD millions)",
        f"- Domain: {s['Domain']}; funding stage: {s['Funding_Stage']}; investor tier: {s['Investor_Tier']}; "
        f"founded {s['Founding_Year']}; AI adoption: {s['AI_Adoption_Level']}",
        f"- Funding raised: {s['Total_Funding_USD_Millions']}; ARR: {s['Revenue_ARR_Millions']}; "
        f"monthly burn: {s['Monthly_Burn_Rate_Millions']}; runway: {s['Runway_Months_2024']} months",
        f"- Peak headcount: {s['Peak_Headcount_2023']}; layoffs: {s['Layoffs_2024_2025']} ({ratio:.0%} of peak)",
        "",
        "DEADPOOL AI ASSESSMENT",
        f"- Estimated chance of severe distress: {_pct(assessment['distress_probability'])} ({assessment['risk_level']} risk)",
        f"- Estimated chance of closing: {_pct(assessment['closure_probability'])}",
        f"- Startup profile: {assessment['profile']}",
        f"- Already in distress (more than 50% layoffs): {'yes' if assessment['already_in_distress'] else 'no'}",
        "- Risk factors: " + "; ".join(assessment["risk_factors"]),
        "- Rule-based recommendations: " + "; ".join(assessment["recommendations"]),
        "",
        "WHAT-IF SCENARIOS (estimated chance of severe distress after the change, today)",
    ]
    for row in scenarios["what_if"]:
        if row["applicable"]:
            lines.append(f"- {row['label']}: {_pct(row['distress_probability'])} ({row['risk_level']}), "
                         f"runway {row['runway_months']} months, burn {row['monthly_burn_usd_m']}")
    status = next(p for p in scenarios["projection"] if p["id"] == "status_quo")["series"]
    points = ", ".join(f"month {m}: {_pct(status[m])}" for m in (0, 3, 6, 9, 12))
    kd = scenarios["key_dates"]
    lines += [
        "",
        f"STATUS QUO PROJECTION (if nothing changes): {points}",
        f"- Cash runs out in about {kd['cash_out_months']} months at the current burn",
        f"- Months until the runway falls under 12: {kd['crosses_12_month_line_in']}",
        "",
        DATASET_FACTS,
    ]
    return "\n".join(lines)


def extract_json(text: str) -> dict:
    """Parse the JSON object in an LLM reply, even when it is wrapped in code fences or extra text."""
    text = re.sub(r"```(?:json)?", "", text).strip()
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        raise ValueError("no JSON object found")
    return json.loads(text[start:end + 1])


def _explain_http_error(resp: httpx.Response) -> AdvisorError:
    code = resp.status_code
    try:
        detail = resp.json().get("error", {}).get("message", "")
    except Exception:
        detail = ""
    if code == 401:
        return AdvisorError(502, "The Groq API key was rejected. Check GROQ_API_KEY in your .env file.")
    if code == 429:
        return AdvisorError(429, "The Groq rate limit was reached. Wait a moment and try again.")
    if code in (400, 404) and ("model" in detail.lower() or code == 404):
        return AdvisorError(502, f"The model '{settings.groq_model}' is not available. Set GROQ_MODEL in your .env file. ({detail})")
    return AdvisorError(502, f"The AI service returned an error ({code}). {detail}".strip())


async def call_groq(messages: list, max_tokens: int = 2000, temperature: float = 0.3, transport=None) -> str:
    """Send a chat completion request to Groq and return the reply text."""
    if not settings.advisor_configured:
        raise AdvisorNotConfigured()

    payload = {"model": settings.groq_model, "messages": messages,
               "temperature": temperature, "max_completion_tokens": max_tokens}
    optional = {}
    if settings.groq_reasoning_effort:
        optional["reasoning_effort"] = settings.groq_reasoning_effort
    headers = {"Authorization": f"Bearer {settings.groq_api_key}", "Content-Type": "application/json"}
    url = f"{settings.groq_base_url}/chat/completions"

    try:
        async with httpx.AsyncClient(timeout=settings.groq_timeout, transport=transport) as client:
            resp = await client.post(url, headers=headers, json={**payload, **optional})
            if resp.status_code == 400 and optional:          # the model may not accept the optional settings
                resp = await client.post(url, headers=headers, json=payload)
    except httpx.TimeoutException:
        raise AdvisorError(504, "The AI service took too long to answer. Try again.")
    except httpx.HTTPError:
        raise AdvisorError(502, "Could not reach the AI service. Check the internet connection of the container.")

    if resp.status_code != 200:
        raise _explain_http_error(resp)
    try:
        return resp.json()["choices"][0]["message"]["content"] or ""
    except (KeyError, IndexError, ValueError):
        raise AdvisorError(502, "The AI service returned an unexpected response.")


async def generate_brief(startup: dict, assessment: dict, scenarios: dict) -> dict:
    context = build_context(startup, assessment, scenarios)
    messages = [{"role": "system", "content": SYSTEM_BRIEF},
                {"role": "user", "content": context + "\n\nWrite the advisor brief now."}]
    for attempt in range(2):
        reply = await call_groq(messages, max_tokens=2200)
        try:
            return extract_json(reply)
        except ValueError:
            messages.append({"role": "assistant", "content": reply})
            messages.append({"role": "user", "content": "That was not valid JSON. Reply again with ONLY the JSON object."})
    raise AdvisorError(502, "The advisor returned an answer in an unexpected format. Try again.")


async def answer_question(startup: dict, assessment: dict, scenarios: dict, question: str, history: list) -> str:
    context = build_context(startup, assessment, scenarios)
    messages = [{"role": "system", "content": SYSTEM_CHAT},
                {"role": "user", "content": "CONTEXT\n" + context}]
    messages += [{"role": m["role"], "content": m["content"]} for m in history[-6:]]
    messages.append({"role": "user", "content": question})
    reply = await call_groq(messages, max_tokens=900)
    return reply.strip() or "I could not produce an answer. Try rephrasing the question."
