"""Request and response models for the Deadpool AI API."""
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, model_validator

import deadpool_core as dc

FundingStage = Literal[tuple(dc.CATEGORIES["Funding_Stage"])]
InvestorTier = Literal[tuple(dc.CATEGORIES["Investor_Tier"])]
Domain = Literal[tuple(dc.CATEGORIES["Domain"])]
AIAdoption = Literal[tuple(dc.CATEGORIES["AI_Adoption_Level"])]


class StartupInput(BaseModel):
    """What the user enters about a startup (money in USD millions)."""

    funding_usd_m: float = Field(ge=0, le=100_000, description="Total funding raised, USD millions")
    arr_usd_m: float = Field(ge=0, le=100_000, description="Annual recurring revenue, USD millions")
    monthly_burn_usd_m: float = Field(gt=0, le=10_000, description="Monthly burn rate, USD millions")
    runway_months: float = Field(ge=0, le=240, description="Months of cash left")
    peak_headcount: int = Field(gt=0, le=1_000_000, description="Peak number of employees (2023)")
    layoffs: int = Field(ge=0, le=1_000_000, description="Employees laid off in 2024-2025")
    founding_year: int = Field(ge=1990, le=2026)
    funding_stage: FundingStage
    investor_tier: InvestorTier
    domain: Domain
    ai_adoption: AIAdoption

    @model_validator(mode="after")
    def layoffs_not_above_headcount(self):
        if self.layoffs > self.peak_headcount:
            raise ValueError("Layoffs cannot be larger than the peak headcount")
        return self

    def to_core(self) -> dict:
        """Map the friendly field names to the dataset column names used by the model."""
        return {
            "Total_Funding_USD_Millions": self.funding_usd_m,
            "Revenue_ARR_Millions": self.arr_usd_m,
            "Monthly_Burn_Rate_Millions": self.monthly_burn_usd_m,
            "Runway_Months_2024": self.runway_months,
            "Peak_Headcount_2023": self.peak_headcount,
            "Layoffs_2024_2025": self.layoffs,
            "Founding_Year": self.founding_year,
            "Funding_Stage": self.funding_stage,
            "Investor_Tier": self.investor_tier,
            "Domain": self.domain,
            "AI_Adoption_Level": self.ai_adoption,
        }


class Assessment(BaseModel):
    distress_probability: float
    risk_level: Literal["Low", "Medium", "High"]
    closure_probability: float
    profile: str
    already_in_distress: bool
    alert_message: Optional[str]
    risk_factors: List[str]
    recommendations: List[str]


# ---------- scenarios ----------
class WhatIfRow(BaseModel):
    id: str
    label: str
    description: str
    applicable: bool
    runway_months: Optional[float] = None
    monthly_burn_usd_m: Optional[float] = None
    distress_probability: Optional[float] = None
    risk_level: Optional[str] = None
    change: Optional[float] = None


class ProjectionLine(BaseModel):
    id: str
    label: str
    series: List[float]


class Scenarios(BaseModel):
    baseline: dict
    months: List[int]
    projection: List[ProjectionLine]
    what_if: List[WhatIfRow]
    key_dates: dict
    notes: List[str]


# ---------- AI advisor ----------
class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=1500)


class AdvisorRequest(BaseModel):
    startup: StartupInput
    question: Optional[str] = Field(default=None, max_length=500)
    history: List[ChatMessage] = Field(default_factory=list, max_length=8)


class Priority(BaseModel):
    action: str = ""
    why: str = ""
    expected_effect: str = ""


class Outlook(BaseModel):
    next_3_months: str = ""
    next_6_to_12_months: str = ""


class AdvisorBrief(BaseModel):
    headline: str = ""
    summary: str = ""
    priorities: List[Priority] = Field(default_factory=list)
    outlook: Outlook = Field(default_factory=Outlook)
    watch_for: List[str] = Field(default_factory=list)


class AdvisorResponse(BaseModel):
    mode: Literal["brief", "answer"]
    model: str
    brief: Optional[AdvisorBrief] = None
    answer: Optional[str] = None
