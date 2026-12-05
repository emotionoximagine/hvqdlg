# 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
"""What-if and 12-month projection engine.

Every number comes from re-scoring the startup with the trained model after changing its inputs,
so the scenarios use the same model as the main assessment.
"""
import math

import deadpool_core as dc

MONTHS = list(range(0, 13))

# id, label, description, burn factor, target runway (months) or None
SCENARIOS = [
    ("status_quo", "If nothing changes", "Burn stays the same and the runway shrinks by one month each month.", 1.0, None),
    ("cut_burn_10", "Cut burn by 10%", "Same cash, 10% lower monthly burn, so the runway gets longer.", 0.9, None),
    ("cut_burn_20", "Cut burn by 20%", "Same cash, 20% lower monthly burn.", 0.8, None),
    ("cut_burn_30", "Cut burn by 30%", "Same cash, 30% lower monthly burn.", 0.7, None),
    ("raise_12", "Raise capital to reach 12 months", "New funding extends the runway to 12 months at the current burn.", 1.0, 12),
    ("raise_18", "Raise capital to reach 18 months", "New funding extends the runway to 18 months at the current burn.", 1.0, 18),
    ("cut20_raise18", "Cut burn by 20% and reach 18 months", "Lower burn first, then raise only what is needed for 18 months.", 0.8, 18),
]
PROJECTED = ["status_quo", "cut_burn_20", "raise_18", "cut20_raise18"]


def apply_scenario(startup: dict, burn_factor: float = 1.0, target_runway=None, months: int = 0) -> dict:
    """Return a copy of the startup after the change and after `months` months have passed."""
    s = dict(startup)
    burn = s["Monthly_Burn_Rate_Millions"] * burn_factor
    runway = s["Runway_Months_2024"] / burn_factor            # same cash, lower burn: longer runway
    if target_runway is not None and runway < target_runway:
        s["Total_Funding_USD_Millions"] += (target_runway - runway) * burn   # new capital raised
        runway = target_runway
    s["Monthly_Burn_Rate_Millions"] = burn
    s["Runway_Months_2024"] = max(runway - months, 0.0)
    return s


def _applicable(startup, burn_factor, target_runway) -> bool:
    runway = startup["Runway_Months_2024"] / burn_factor
    return target_runway is None or runway < target_runway


def build_scenarios(bundle: dict, startup: dict) -> dict:
    """startup = dict with dataset column names (as used by deadpool_core)."""
    # one model call for everything: every scenario at every month
    rows, index = [], []
    for sid, _, _, factor, target in SCENARIOS:
        if not _applicable(startup, factor, target):
            continue
        for m in MONTHS:
            rows.append(apply_scenario(startup, factor, target, m))
            index.append((sid, m))
    probs = dc.distress_probabilities(bundle, rows)
    table = {key: float(p) for key, p in zip(index, probs)}

    baseline = table[("status_quo", 0)]
    what_if, projection = [], []
    for sid, label, description, factor, target in SCENARIOS:
        if (sid, 0) not in table:
            what_if.append({"id": sid, "label": label, "description": description, "applicable": False})
            continue
        after = apply_scenario(startup, factor, target, 0)
        p0 = table[(sid, 0)]
        what_if.append({
            "id": sid, "label": label, "description": description, "applicable": True,
            "runway_months": round(after["Runway_Months_2024"], 1),
            "monthly_burn_usd_m": round(after["Monthly_Burn_Rate_Millions"], 3),
            "distress_probability": round(p0, 3), "risk_level": dc.risk_level(p0),
            "change": round(p0 - baseline, 3),
        })
        if sid in PROJECTED:
            projection.append({"id": sid, "label": label,
                               "series": [round(table[(sid, m)], 4) for m in MONTHS]})

    status = [table[("status_quo", m)] for m in MONTHS]
    runway = startup["Runway_Months_2024"]
    first = lambda series, cutoff: next((m for m, p in zip(MONTHS, series) if p >= cutoff), None)
    key_dates = {
        "cash_out_months": math.ceil(runway) if runway > 0 else 0,
        "crosses_12_month_line_in": 0 if runway < dc.RUNWAY_LIMIT else math.floor(runway - dc.RUNWAY_LIMIT) + 1,
        "first_medium_month": first(status, dc.LOW_CUTOFF),
        "first_high_month": first(status, dc.HIGH_CUTOFF),
    }
    return {
        "baseline": {"distress_probability": round(baseline, 3), "risk_level": dc.risk_level(baseline),
                     "runway_months": runway, "monthly_burn_usd_m": startup["Monthly_Burn_Rate_Millions"]},
        "months": MONTHS,
        "projection": projection,
        "what_if": what_if,
        "key_dates": key_dates,
        "notes": [
            "Projections are illustrative: the model scores the same startup again as its runway shrinks.",
            "Raising capital adds the cash needed for the target runway to total funding.",
        ],
    }
