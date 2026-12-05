# 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
"""Deadpool AI core: feature engineering, risk rules and scoring.

The notebook, the API and the dashboard all import this file,
so the same logic is used everywhere.
"""
import numpy as np
import pandas as pd

# ---------- settings ----------
CATEGORIES = {
    "Funding_Stage": ["Seed", "Series A", "Series B", "Series C+", "Pre-IPO", "Post-IPO"],
    "Investor_Tier": ["Bootstrapped", "Tier 3 (Angel/Seed)", "Tier 2 (Mid-size VC)",
                      "Corporate VC (e.g. Google Ventures)", "Tier 1 (e.g. Sequoia, a16z)"],
    "Domain": ["Generative AI", "HealthTech", "FinTech", "ClimateTech", "Robotics", "Cybersecurity",
               "Web3/Crypto", "SpaceTech", "Autonomous Vehicles", "EdTech"],
    "AI_Adoption_Level": ["Low", "Medium", "High", "Unknown"],
}
CAT_FEATURES = list(CATEGORIES)

MONEY = ["Total_Funding_USD_Millions", "Revenue_ARR_Millions", "Monthly_Burn_Rate_Millions"]
RATIOS = ["Burn_Funding_Ratio", "Revenue_to_Burn", "Funding_Efficiency", "Funding_to_Burn",
          "ARR_per_Employee", "Funding_per_Employee", "Burn_per_Employee"]
NUM_FEATURES = ["Runway_Months_2024", "Monthly_Burn_Rate_Millions", "Total_Funding_USD_Millions",
                "Revenue_ARR_Millions", "Company_Age"] + RATIOS
PROFILE_COLUMNS = ["Runway_Months_2024", "Total_Funding_USD_Millions", "Burn_Funding_Ratio",
                   "Revenue_to_Burn", "Layoff_Ratio"]
INPUT_COLUMNS = ["Total_Funding_USD_Millions", "Revenue_ARR_Millions", "Monthly_Burn_Rate_Millions",
                 "Runway_Months_2024", "Peak_Headcount_2023", "Layoffs_2024_2025", "Founding_Year"] + CAT_FEATURES

LOW_CUTOFF = 0.10      # below this: Low risk
HIGH_CUTOFF = 0.50     # from this: High risk
RUNWAY_LIMIT = 12      # months
BURN_LIMIT = 2.0       # million USD per month
ALERT_LAYOFF_RATIO = 0.5


# ---------- features ----------
def make_features(raw, caps=None):
    """Raw startup columns -> model features. caps = 99th percentile limits learned on training data."""
    d = raw.copy()
    d["AI_Adoption_Level"] = d["AI_Adoption_Level"].fillna("Unknown")
    caps = caps or {}

    for c in MONEY:                                   # cap the money columns first
        if c in caps:
            d[c] = d[c].clip(upper=caps[c])

    d["Layoff_Ratio"] = d["Layoffs_2024_2025"] / d["Peak_Headcount_2023"]
    d["Company_Age"] = 2026 - d["Founding_Year"]
    d["Burn_Funding_Ratio"] = d["Monthly_Burn_Rate_Millions"] / (d["Total_Funding_USD_Millions"] + 1)
    d["Revenue_to_Burn"] = d["Revenue_ARR_Millions"] / (d["Monthly_Burn_Rate_Millions"] * 12)
    d["Funding_Efficiency"] = d["Revenue_ARR_Millions"] / (d["Total_Funding_USD_Millions"] + 1)
    d["Funding_to_Burn"] = d["Total_Funding_USD_Millions"] / d["Monthly_Burn_Rate_Millions"]
    d["ARR_per_Employee"] = d["Revenue_ARR_Millions"] / d["Peak_Headcount_2023"]
    d["Funding_per_Employee"] = d["Total_Funding_USD_Millions"] / d["Peak_Headcount_2023"]
    d["Burn_per_Employee"] = d["Monthly_Burn_Rate_Millions"] / d["Peak_Headcount_2023"]

    for c in RATIOS:                                  # then cap the ratios
        if c in caps:
            d[c] = d[c].clip(upper=caps[c])
    return d


def fit_caps(raw_train):
    """Learn the 99th percentile limits from the training rows only."""
    caps = {c: raw_train[c].quantile(0.99) for c in MONEY}
    feats = make_features(raw_train, caps)
    for c in RATIOS:
        caps[c] = feats[c].quantile(0.99)
    return caps


# ---------- risk level and rules ----------
def risk_level(p):
    if p >= HIGH_CUTOFF:
        return "High"
    if p >= LOW_CUTOFF:
        return "Medium"
    return "Low"


def explain(row):
    """Rule-based risk factors and recommendations (thresholds come from the training data)."""
    factors, advice = [], []
    short = row["Runway_Months_2024"] < RUNWAY_LIMIT

    if row["Domain"] == "Web3/Crypto":
        factors.append("Web3/Crypto domain: most startups in this sector were distressed in the training data")
        advice.append("Build a larger cash buffer and keep fixed costs low while the sector is under pressure.")
    if short:
        factors.append(f"Short runway ({row['Runway_Months_2024']:.0f} months, under {RUNWAY_LIMIT})")
        advice.append(f"Extend runway beyond {RUNWAY_LIMIT} months by reducing monthly burn or raising capital.")
    if short and row["Monthly_Burn_Rate_Millions"] > BURN_LIMIT:
        factors.append(f"High monthly burn (above {BURN_LIMIT}M USD) together with a short runway")
        advice.append("Cut non-essential spending first: burn is high compared with your remaining runway.")
    if not factors:
        factors.append("No major risk factor found")
        advice.append(f"Keep runway above {RUNWAY_LIMIT} months and review the numbers regularly.")
    return factors, advice


# ---------- scoring ----------
def validate(startup):
    missing = [c for c in INPUT_COLUMNS if c not in startup]
    if missing:
        raise ValueError(f"Missing fields: {missing}")
    for c in ["Monthly_Burn_Rate_Millions", "Peak_Headcount_2023"]:
        if startup[c] <= 0:
            raise ValueError(f"{c} must be greater than 0")
    if startup["Layoffs_2024_2025"] > startup["Peak_Headcount_2023"]:
        raise ValueError("Layoffs cannot be larger than the peak headcount")
    for c, allowed in CATEGORIES.items():
        if startup[c] not in allowed:
            raise ValueError(f"{c} must be one of {allowed}")


def distress_probabilities(bundle, startups):
    """Distress probability for a list of startup dicts (used by the what-if engine)."""
    raw = pd.DataFrame(startups)
    feats = make_features(raw, bundle["caps"])
    return bundle["model"].predict_proba(feats[CAT_FEATURES + NUM_FEATURES])[:, 1]


def score_startup(bundle, startup):
    """startup = dict of raw fields (dataset column names). Returns the full risk assessment."""
    validate(startup)
    raw = pd.DataFrame([startup])
    feats = make_features(raw, bundle["caps"])

    p = float(bundle["model"].predict_proba(feats[CAT_FEATURES + NUM_FEATURES])[0, 1])
    closure = p * bundle["closure_rate_if_distressed"] + (1 - p) * bundle["closure_rate_if_not"]

    scaled = bundle["profile_scaler"].transform(feats[PROFILE_COLUMNS])
    profile = bundle["profile_names"][int(bundle["kmeans"].predict(scaled)[0])]

    row = feats.iloc[0]
    factors, advice = explain(row)
    already = bool(row["Layoff_Ratio"] > ALERT_LAYOFF_RATIO)

    return {
        "distress_probability": round(p, 3),
        "risk_level": risk_level(p),
        "closure_probability": round(closure, 3),
        "profile": profile,
        "already_in_distress": already,
        "alert_message": ("More than 50% of staff already laid off: in the training data, every such startup "
                          f"ended as Closed ({bundle['closure_rate_if_distressed']:.0%}) or a fire sale."
                          if already else None),
        "risk_factors": factors,
        "recommendations": advice,
    }
