# 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
"""API tests. Run from the backend folder:  pytest -q"""
import json

import pytest
from fastapi.testclient import TestClient

import advisor
from config import settings
from main import app, limiter

client = TestClient(app)

HEALTHY = {
    "funding_usd_m": 40, "arr_usd_m": 12, "monthly_burn_usd_m": 1.0, "runway_months": 26,
    "peak_headcount": 120, "layoffs": 0, "founding_year": 2018, "funding_stage": "Series B",
    "investor_tier": "Tier 1 (e.g. Sequoia, a16z)", "domain": "Generative AI", "ai_adoption": "High",
}
WEB3 = {**HEALTHY, "domain": "Web3/Crypto", "runway_months": 5, "peak_headcount": 60, "layoffs": 38}
SHORT = {**HEALTHY, "funding_usd_m": 5.2, "arr_usd_m": 1.8, "monthly_burn_usd_m": 0.4, "runway_months": 7,
         "peak_headcount": 50, "layoffs": 8, "domain": "FinTech"}

BRIEF = {"headline": "Extend your runway first", "summary": "You are at medium risk.",
         "priorities": [{"action": "Cut burn", "why": "Runway is short", "expected_effect": "Risk falls"}] * 3,
         "outlook": {"next_3_months": "Stable", "next_6_to_12_months": "Risk rises"}, "watch_for": ["Burn"]}


def test_health_reports_model_and_advisor_state():
    body = client.get("/api/health").json()
    assert body["status"] == "ok" and "advisor_configured" in body


def test_options_lists_all_domains():
    assert "Web3/Crypto" in client.get("/api/options").json()["categories"]["Domain"]


def test_dashboard_stats_present():
    body = client.get("/api/dashboard").json()
    assert body["kpis"]["startups"] == 24999 and len(body["runway_bands"]) == 7


def test_healthy_startup_is_low_risk():
    body = client.post("/api/assess", json=HEALTHY).json()
    assert body["risk_level"] == "Low" and not body["already_in_distress"]


def test_web3_with_heavy_layoffs_raises_alert():
    body = client.post("/api/assess", json=WEB3).json()
    assert body["risk_level"] == "High" and body["already_in_distress"]


def test_invalid_input_is_rejected():
    assert client.post("/api/assess", json={**HEALTHY, "domain": "Banking"}).status_code == 422
    assert client.post("/api/assess", json={**HEALTHY, "layoffs": 500}).status_code == 422


def test_scenarios_shape_and_logic():
    r = client.post("/api/scenarios", json=SHORT)
    body = r.json()
    assert r.status_code == 200 and body["months"] == list(range(13))
    status = next(p for p in body["projection"] if p["id"] == "status_quo")["series"]
    assert len(status) == 13 and status[0] == pytest.approx(body["baseline"]["distress_probability"], abs=1e-3)
    rows = {w["id"]: w for w in body["what_if"]}
    assert rows["raise_12"]["applicable"] and rows["raise_12"]["distress_probability"] < status[0]
    assert rows["raise_12"]["runway_months"] == 12


def test_scenarios_skip_raise_when_runway_is_long():
    rows = {w["id"]: w for w in client.post("/api/scenarios", json=HEALTHY).json()["what_if"]}
    assert not rows["raise_12"]["applicable"] and not rows["raise_18"]["applicable"]


def test_healthy_runway_crossing_date():
    body = client.post("/api/scenarios", json={**HEALTHY, "runway_months": 14}).json()
    assert body["key_dates"]["crosses_12_month_line_in"] == 3


# ---------- advisor ----------
def test_advisor_without_key_returns_503(monkeypatch):
    monkeypatch.setattr(settings, "groq_api_key", "")
    r = client.post("/api/advisor", json={"startup": SHORT})
    assert r.status_code == 503 and r.json()["detail"]["code"] == "advisor_not_configured"


def test_advisor_brief_with_fake_llm(monkeypatch):
    monkeypatch.setattr(settings, "groq_api_key", "test-key")
    limiter.calls.clear()
    seen = {}

    async def fake(messages, **kw):
        seen["messages"] = messages
        return "```json\n" + json.dumps(BRIEF) + "\n```"

    monkeypatch.setattr(advisor, "call_groq", fake)
    r = client.post("/api/advisor", json={"startup": SHORT})
    body = r.json()
    assert r.status_code == 200 and body["mode"] == "brief" and len(body["brief"]["priorities"]) == 3
    context = seen["messages"][1]["content"]
    assert "Estimated chance of severe distress" in context and "If nothing changes" in context


def test_advisor_followup_answer(monkeypatch):
    monkeypatch.setattr(settings, "groq_api_key", "test-key")
    limiter.calls.clear()

    async def fake(messages, **kw):
        assert messages[-1]["content"] == "Should I raise money?"
        return "Raise only what you need."

    monkeypatch.setattr(advisor, "call_groq", fake)
    r = client.post("/api/advisor", json={"startup": SHORT, "question": "Should I raise money?",
                                          "history": [{"role": "assistant", "content": "Hello"}]})
    assert r.json()["mode"] == "answer" and r.json()["answer"] == "Raise only what you need."


def test_advisor_retries_when_json_is_bad(monkeypatch):
    monkeypatch.setattr(settings, "groq_api_key", "test-key")
    limiter.calls.clear()
    replies = iter(["Sorry, here is some text.", json.dumps(BRIEF)])

    async def fake(messages, **kw):
        return next(replies)

    monkeypatch.setattr(advisor, "call_groq", fake)
    assert client.post("/api/advisor", json={"startup": SHORT}).status_code == 200


def test_advisor_error_is_reported(monkeypatch):
    monkeypatch.setattr(settings, "groq_api_key", "test-key")
    limiter.calls.clear()

    async def fake(messages, **kw):
        raise advisor.AdvisorError(429, "Rate limit")

    monkeypatch.setattr(advisor, "call_groq", fake)
    r = client.post("/api/advisor", json={"startup": SHORT})
    assert r.status_code == 429 and r.json()["detail"]["message"] == "Rate limit"


def test_advisor_rate_limit(monkeypatch):
    monkeypatch.setattr(settings, "groq_api_key", "test-key")
    limiter.calls.clear()
    monkeypatch.setattr(limiter, "limit", 2)

    async def fake(messages, **kw):
        return json.dumps(BRIEF)

    monkeypatch.setattr(advisor, "call_groq", fake)
    codes = [client.post("/api/advisor", json={"startup": SHORT}).status_code for _ in range(3)]
    assert codes == [200, 200, 429]


def test_question_too_long_is_rejected(monkeypatch):
    monkeypatch.setattr(settings, "groq_api_key", "test-key")
    assert client.post("/api/advisor", json={"startup": SHORT, "question": "x" * 501}).status_code == 422


@pytest.mark.parametrize("text", ['{"a": 1}', 'Here: {"a": 1} thanks', '```json\n{"a": 1}\n```'])
def test_extract_json_variants(text):
    assert advisor.extract_json(text) == {"a": 1}


def test_security_headers_present():
    assert client.get("/api/health").headers["x-content-type-options"] == "nosniff"
