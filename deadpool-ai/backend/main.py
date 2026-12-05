"""Deadpool AI back end: a FastAPI service that scores startups and serves the web platform.

Run locally:    uvicorn main:app --reload
In Docker:      docker compose up --build
"""
import json
from pathlib import Path

import joblib
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

import advisor
import deadpool_core as dc
import scenarios as scen
from config import settings
from schemas import (AdvisorBrief, AdvisorRequest, AdvisorResponse, Assessment, Scenarios, StartupInput)
from security import SlidingWindowLimiter

BASE = Path(__file__).resolve().parent
BUNDLE_PATH = BASE / "models" / "deadpool_bundle.joblib"
STATS_PATH = BASE / "data" / "dashboard_stats.json"
FRONTEND = BASE.parent / "frontend"

if not BUNDLE_PATH.exists():
    raise RuntimeError(f"Model file not found: {BUNDLE_PATH}\nCopy deadpool_bundle.joblib into backend/models/.")
bundle = joblib.load(BUNDLE_PATH)
dashboard_stats = json.loads(STATS_PATH.read_text())
limiter = SlidingWindowLimiter(settings.advisor_rate_limit)

app = FastAPI(title="Deadpool AI", description="Early warning for severe startup distress.",
              version="2.0.0", docs_url="/api/docs", openapi_url="/api/openapi.json")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if not request.url.path.startswith("/api/docs"):
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
            "script-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'")
    return response


# ---------- API ----------
@app.get("/api/health")
def health():
    return {"status": "ok", "model_version": bundle.get("version", "unknown"),
            "advisor_configured": settings.advisor_configured, "advisor_model": settings.groq_model}


@app.get("/api/options")
def options():
    return {"categories": dc.CATEGORIES,
            "rules": {"low_cutoff": dc.LOW_CUTOFF, "high_cutoff": dc.HIGH_CUTOFF,
                      "runway_limit_months": dc.RUNWAY_LIMIT, "alert_layoff_ratio": dc.ALERT_LAYOFF_RATIO}}


@app.get("/api/dashboard")
def dashboard():
    return dashboard_stats


@app.post("/api/assess", response_model=Assessment)
def assess(startup: StartupInput):
    return dc.score_startup(bundle, startup.to_core())


@app.post("/api/scenarios", response_model=Scenarios)
def scenarios_endpoint(startup: StartupInput):
    return scen.build_scenarios(bundle, startup.to_core())


@app.post("/api/advisor", response_model=AdvisorResponse)
async def advisor_endpoint(body: AdvisorRequest, request: Request):
    if not settings.advisor_configured:
        raise HTTPException(503, detail={"code": "advisor_not_configured",
                                         "message": "The AI advisor needs a Groq API key. Add GROQ_API_KEY to the .env file and restart."})
    client = request.client.host if request.client else "unknown"
    if not limiter.allow(client):
        raise HTTPException(429, detail={"code": "rate_limited", "message": "Too many advisor requests. Wait a minute and try again."})

    core = body.startup.to_core()
    assessment = dc.score_startup(bundle, core)           # recomputed here: the client's numbers are never trusted
    scenario_data = scen.build_scenarios(bundle, core)
    try:
        if body.question:
            history = [m.model_dump() for m in body.history]
            text = await advisor.answer_question(core, assessment, scenario_data, body.question, history)
            return AdvisorResponse(mode="answer", model=settings.groq_model, answer=text)
        brief = await advisor.generate_brief(core, assessment, scenario_data)
        return AdvisorResponse(mode="brief", model=settings.groq_model, brief=AdvisorBrief(**brief))
    except advisor.AdvisorError as e:
        raise HTTPException(e.status, detail={"code": "advisor_error", "message": e.message})


# ---------- web platform ----------
@app.get("/app", include_in_schema=False)
def platform():
    return FileResponse(FRONTEND / "app.html")


app.mount("/", StaticFiles(directory=FRONTEND, html=True), name="frontend")
