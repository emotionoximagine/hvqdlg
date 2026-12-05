# 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
"""Build backend/data/dashboard_stats.json from the raw Kaggle CSV.

Usage (from the project root):
    python scripts/build_dashboard_stats.py path/to/global_tech_startups_2026.csv

The model numbers at the bottom come from the final test evaluation in the notebook (Step 7).
"""
import json
import sys
from pathlib import Path

import pandas as pd

csv_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("global_tech_startups_2026.csv")
out_path = Path(__file__).resolve().parent.parent / "backend" / "data" / "dashboard_stats.json"

df = pd.read_csv(csv_path)
df = df.drop_duplicates(subset="Company_ID", keep="first").reset_index(drop=True)
df["distress"] = (df["Layoffs_2024_2025"] / df["Peak_Headcount_2023"] > 0.5).astype(int)
df["closed"] = (df["Acquisition_Status"] == "Closed").astype(int)
web3 = df["Domain"] == "Web3/Crypto"


def rate(mask_or_series):
    return round(float(mask_or_series.mean() * 100), 1)


def by(col, order=None):
    g = df.groupby(col).agg(startups=("distress", "size"), distress=("distress", "mean"), closed=("closed", "mean"))
    g["distress"] = (g["distress"] * 100).round(1)
    g["closed"] = (g["closed"] * 100).round(1)
    g = g.loc[order] if order else g.sort_values("distress", ascending=False)
    return [{"label": i, "startups": int(r.startups), "distress": r.distress, "closed": r.closed} for i, r in g.iterrows()]


bands = [(0, 3), (3, 6), (6, 9), (9, 12), (12, 15), (15, 20), (20, 200)]
labels = ["0-3", "3-6", "6-9", "9-12", "12-15", "15-20", "20+"]
runway = []
for (lo, hi), label in zip(bands, labels):
    m = (df["Runway_Months_2024"] >= lo) & (df["Runway_Months_2024"] < hi)
    runway.append({"label": label,
                   "other": rate(df.loc[m & ~web3, "distress"]),
                   "web3": rate(df.loc[m & web3, "distress"])})

outcome_order = ["Independent", "Acquired", "IPO", "Acquired (Fire Sale)", "Closed"]
outcomes = {}
for name, mask in {"Not distressed": df["distress"] == 0, "Severely distressed": df["distress"] == 1}.items():
    shares = df.loc[mask, "Acquisition_Status"].value_counts(normalize=True) * 100
    outcomes[name] = {o: round(float(shares.get(o, 0)), 1) for o in outcome_order}

stats = {
    "kpis": {
        "startups": int(len(df)),
        "distress_rate": rate(df["distress"]),
        "closure_rate": rate(df["closed"]),
        "fire_sale_rate": rate(df["Acquisition_Status"] == "Acquired (Fire Sale)"),
        "median_runway": round(float(df["Runway_Months_2024"].median()), 1),
        "web3_distress_rate": rate(df.loc[web3, "distress"]),
    },
    "by_domain": by("Domain"),
    "by_stage": by("Funding_Stage", ["Seed", "Series A", "Series B", "Series C+", "Pre-IPO", "Post-IPO"]),
    "by_tier": by("Investor_Tier"),
    "runway_bands": runway,
    "outcomes": {"order": outcome_order, "groups": outcomes},
    # ---- model results from the notebook (final test set, 6,250 startups) ----
    "model": {
        "test_startups": 6250,
        "pr_auc": 0.644, "roc_auc": 0.875, "brier": 0.065, "brier_baseline": 0.107,
        "risk_levels": [
            {"level": "Low", "share": 56.0, "distress_rate": 2.6, "share_of_distress": 12.0, "closure_rate": 15.8},
            {"level": "Medium", "share": 36.7, "distress_rate": 13.3, "share_of_distress": 40.1, "closure_rate": 22.2},
            {"level": "High", "share": 7.3, "distress_rate": 80.3, "share_of_distress": 47.9, "closure_rate": 46.1},
        ],
        "alert_rules": [
            {"rule": "Medium + High", "flagged": 44.0, "recall": 0.880, "precision": 0.244},
            {"rule": "High only", "flagged": 7.3, "recall": 0.479, "precision": 0.803},
        ],
        "benchmark": [
            {"model": "HistGradientBoosting", "roc_auc": 0.880, "pr_auc": 0.633},
            {"model": "LightGBM", "roc_auc": 0.878, "pr_auc": 0.628},
            {"model": "XGBoost", "roc_auc": 0.877, "pr_auc": 0.628},
            {"model": "Random Forest", "roc_auc": 0.875, "pr_auc": 0.619},
            {"model": "Decision Tree", "roc_auc": 0.874, "pr_auc": 0.574},
            {"model": "Logistic Regression", "roc_auc": 0.859, "pr_auc": 0.588},
        ],
        "drivers": [
            {"feature": "Web3/Crypto domain", "importance": 0.50},
            {"feature": "Runway (months)", "importance": 0.071},
            {"feature": "Monthly burn", "importance": 0.024},
            {"feature": "Funding per employee", "importance": 0.013},
            {"feature": "Company age", "importance": 0.006},
        ],
    },
}
out_path.parent.mkdir(parents=True, exist_ok=True)
out_path.write_text(json.dumps(stats, indent=2))
print("written", out_path)
print(json.dumps(stats["kpis"], indent=2))
