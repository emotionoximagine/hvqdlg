> 📊 **free trading signals — daily picks** · [daily picks](https://194-242-56-10.sslip.io/m/gh)

# Deadpool AI

![image alt](https://github.com/MostafaAI10/Deadpool-AI/blob/571ce0c8a0df2f50e0312eb06e0c17772f66ca7d/Banner.png)

DEADPOOL.AI is an intelligent startup analysis and decision-support platform built to help founders understand business performance, assess financial risks, explore strategic scenarios, and make smarter decisions.

- **Website and platform:** landing page, platform with sidebar (Assessment, Scenarios, AI advisor, Dashboard, Method)
- **Back end:** FastAPI. It validates input, runs the calibrated machine learning model, builds scenarios, and calls the AI advisor
- **Model:** HistGradientBoosting (scikit-learn 1.6.1), saved with Joblib, plus K-Means startup profiles from Phase 1
- **AI advisor:** a Groq-hosted language model. It only writes text from figures the model produced
- **Runs in Docker**, so it works the same on every computer

---

## 1. Run it with Docker (Windows, step by step)

### 1.1 Install Docker Desktop (one time)

1. Download **Docker Desktop for Windows** from https://www.docker.com/products/docker-desktop and run the installer.
2. Keep the option **"Use WSL 2 instead of Hyper-V"** ticked. Restart the computer if the installer asks.
3. Start **Docker Desktop** from the Start menu and wait until it says **"Engine running"** (green icon, bottom left).
4. Open a terminal (Start menu, type `cmd`) and check:

   ```
   docker --version
   docker compose version
   ```

   Both should print a version number.

If Docker says that virtualization is disabled, enable **Virtualization** (Intel VT-x or AMD-V / SVM Mode) in the BIOS, then try again.

### 1.2 Start the platform

1. Unzip `deadpool-ai.zip` and open the `deadpool-ai` folder. Check that this file exists:
   `backend\models\deadpool_bundle.joblib` (it is already included).
2. In File Explorer, click the address bar of the `deadpool-ai` folder, type `cmd`, press Enter.
3. Run:

   ```
   docker compose up --build
   ```

   The first run downloads Python and the libraries and takes a few minutes. Later runs start in seconds.
4. When you see `Uvicorn running on http://0.0.0.0:8000`, open **http://localhost:8000** in your browser.

To run in the background use `docker compose up -d --build`. To stop: `docker compose down`.

---

## 2. Turn on the AI advisor (Groq)

The platform works without it. The advisor needs a Groq API key.

1. Create a key at https://console.groq.com (API Keys).
2. In the `deadpool-ai` folder, copy `.env.example` to `.env`:

   ```
   copy .env.example .env
   ```

3. Open `.env` in Notepad and paste your key after `GROQ_API_KEY=` (no spaces, no quotes). Save.
4. Restart so the container reads the file:

   ```
   docker compose up -d --force-recreate
   ```

5. Open http://localhost:8000/app#/advisor. The top bar should say **AI advisor ready**.

Security notes: the key lives only in `.env` on the server side and is never sent to the browser.
Do not share the `.env` file and do not commit it (it is already in `.gitignore`). The default model is
`openai/gpt-oss-120b`; change `GROQ_MODEL` in `.env` if Groq retires it.

---

## 3. Project structure

```
deadpool-ai/
├── README.md
├── Dockerfile                  <- builds the image
├── docker-compose.yml          <- starts the service on port 8000
├── .env.example                <- copy to .env and add the Groq key
├── .dockerignore / .gitignore
├── backend/
│   ├── main.py                 <- FastAPI app and routes
```
│   ├── schemas.py              <- request and response models, validation
│   ├── deadpool_core.py        <- features, rules, scoring (shared with the notebook)
│   ├── scenarios.py            <- what-if and 12-month projection engine
│   ├── advisor.py              <- Groq client, prompts, JSON parsing
│   ├── config.py, security.py  <- settings from .env, rate limiter
│   ├── data/dashboard_stats.json
│   ├── models/deadpool_bundle.joblib
│   ├── tests/test_api.py       <- 20 tests
│   ├── requirements.txt        <- pinned runtime libraries
│   └── requirements-dev.txt
├── frontend/
│   ├── index.html              <- landing page
│   ├── app.html                <- platform shell with sidebar
│   ├── css/ js/ js/views/      <- styles and modules (no build step)
│   ├── assets/ fonts/ vendor/  <- logo files, Syne and Inter fonts, Chart.js (all self-hosted)
└── scripts/
    └── build_dashboard_stats.py <- rebuilds the dashboard numbers from the Kaggle CSV
```

[![Architecture diagram of mostafaai10/deadpool-ai](https://gitdiagram.com/mostafaai10/deadpool-ai/diagram.png)](https://gitdiagram.com/mostafaai10/deadpool-ai?utm_source=readme&utm_medium=picture)

![image alt](https://github.com/MostafaAI10/Deadpool-AI/blob/e78bd6575b7216f379d9e88c9ee115b797124665/deadpool-ai-diagram.png)

## 4. API

Interactive documentation: http://localhost:8000/api/docs

| Endpoint | What it does |
|---|---|
| `POST /api/assess` | Risk assessment: distress and closing probability, risk level, factors, recommendations, profile |
| `POST /api/scenarios` | 12-month projection and what-if table |
| `POST /api/advisor` | AI brief, or an answer when `question` is sent (needs the Groq key) |
| `GET /api/dashboard` | Statistics for the dashboard |
| `GET /api/health` | Status, model version, advisor state |
| `GET /api/options` | Allowed values for the form |

## 5. How it works

- **Target:** severe distress = more than 50% of peak headcount laid off. In the data every such startup ended closed (61%) or in a fire sale (39%).
- **Features:** funding, ARR, burn, runway, seven ratios, company age, stage, investor tier, domain, AI adoption. Layoff data is never used for the score.
- **Calibration:** probabilities match observed rates. Risk levels: Low under 10%, Medium 10% to 50%, High 50% or more.
- **Closing chance:** P(distress) × 61% + (1 − P(distress)) × 15%.
- **Scenarios:** inputs are changed and the startup is re-scored by the same model.
- **Advisor:** the server rebuilds the assessment and scenarios itself, sends only those facts to the language model, and instructs it to quote only those numbers.

Test results (held-out test set, 6,250 startups): ROC-AUC 0.875, PR-AUC 0.644, Brier score 0.065 (0.107 for always guessing the average).

## 6. Development without Docker (optional)

Use Python 3.11, then from `backend/`:

```
python -m venv venv
venv\Scripts\activate
pip install -r requirements-dev.txt
pytest -q
uvicorn main:app --reload
```

On Windows machines with Smart App Control or Application Control policies, Python libraries such as pandas
can be blocked. That is the reason this project is meant to run in Docker.

## 7. Troubleshooting

| Problem | What to do |
|---|---|
| `docker: command not found` | Start Docker Desktop and wait for "Engine running", then open a new terminal |
| Page does not open | Run `docker compose ps`; the status should be `running (healthy)`. Check the logs with `docker compose logs` |
| `port is already allocated` | Change `"8000:8000"` to `"8080:8000"` in `docker-compose.yml` and open http://localhost:8080 |
| Top bar says "AI advisor not configured" | Check `.env` has `GROQ_API_KEY=` followed by your key, then `docker compose up -d --force-recreate` |
| Advisor says the key was rejected | The key is wrong or revoked; create a new one in the Groq console |
| Advisor says the model is not available | Set `GROQ_MODEL` in `.env` to a model from the Groq models page |
| Changed `.env` but nothing changed | Containers read `.env` only at start: `docker compose up -d --force-recreate` |

## 8. Limits

The estimates describe patterns in one dataset of 25,000 startups. Some patterns are unusually clean, which
suggests rules built into the data, so real-world results can differ. The model knows nothing about a startup's
product, team or customers. Recommendations are general guidance, not financial advice.

## Third-party components

Chart.js (MIT), Syne and Inter fonts (SIL Open Font License). Licence files are in `frontend/vendor/` and `frontend/fonts/`.

## Author
 **MOSTAFA ABDELHAMED** | Junior AI & DS Researcher | NVIDIA Gen AI Certified
 [LinkedIn](https://www.linkedin.com/in/mostafa-abdelhamed-88a447286)


---

### 📡 Follow

free trading signals — daily picks → https://194-242-56-10.sslip.io/m/gh
