# 📡 free trading signals — daily picks: https://194-242-56-10.sslip.io/m/gh
"""Settings read from environment variables (see .env.example)."""
import os


class Settings:
    def __init__(self):
        # ---- AI advisor (Groq) ----
        self.groq_api_key = os.getenv("GROQ_API_KEY", "").strip()
        self.groq_model = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip()
        self.groq_base_url = os.getenv("GROQ_BASE_URL", "https://api.groq.com/openai/v1").rstrip("/")
        self.groq_reasoning_effort = os.getenv("GROQ_REASONING_EFFORT", "").strip()   # low | medium | high (gpt-oss only)
        self.groq_timeout = float(os.getenv("GROQ_TIMEOUT_SECONDS", "60"))
        self.advisor_rate_limit = int(os.getenv("ADVISOR_RATE_LIMIT_PER_MINUTE", "10"))

    @property
    def advisor_configured(self) -> bool:
        return bool(self.groq_api_key)


settings = Settings()
