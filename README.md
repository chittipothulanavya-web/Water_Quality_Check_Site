# AquaSense AI

Real-Time IoT & Deep Learning Water Quality Monitoring and **Single-Best-Use** Estimation Platform.

AquaSense AI combines 4 primary water parameters (`temp`, `tds`, `ec`, `ph`) measured by edge sensors with three trained PyTorch MLP models to estimate secondary risk indicators (`turbidity`, `hardness`, `alkalinity`, `do`, `total_coliform`, `fecal_coliform`, `potability_prob`) and classify each sample into **strictly one** winning reuse category using a deterministic 12-tier safety priority ladder.

---

## System Architecture

```text
+-----------------------+       JSON (POST /predict)       +-------------------------------+
|  Sourya 2.0 / Arduino |  ----------------------------->  |   FastAPI + PyTorch Backend   |
|  - DS18B20  (Temp D2) |     { temp, tds, ec, ph }        |   - bio_model.pt              |
|  - pH Probe (A0)      |                                  |   - groundwater_model.pt      |
|  - TDS Probe (A1)     |  <-----------------------------  |   - potability_model.pt       |
|  - LEDs D3/D4/D5      |     { best_suitable_use,         |   - 4-Param Primary WQI       |
|  - Buzzer D6          |       led_alert, is_usable, ... }|   - 12-Tier Priority Ladder   |
|  - Relay D7           |                                  +---------------+---------------+
+-----------------------+                                                  |
                                                                HTTP / CORS| (GET /health, POST /predict)
                                                                           v
                                                           +-------------------------------+
                                                           |  React + TS + Vite Frontend   |
                                                           |  - Overview & WQI Gauge       |
                                                           |  - Model Dashboard & Presets  |
                                                           |  - 12-Tier Winner Ladder      |
                                                           |  - History, Compare, PDF/CSV  |
                                                           +-------------------------------+
```

---

## Hardware Pinout Summary (Sourya 2.0)

| Component | Pin | Function |
|---|---|---|
| DS18B20 Temperature Probe | `D2` | 1-Wire digital temperature (°C) |
| Analog pH Sensor | `A0` | pH reading (0–14) |
| Analog TDS Sensor | `A1` | TDS (ppm); EC derived as `TDS / 0.5` if omitted |
| Green LED | `D3` | Tier 1 (`Drinking & Cooking`) |
| Yellow LED | `D4` | Tiers 2–11 (non-potable reuse caution) |
| Red LED | `D5` | `UNUSABLE` hazard lock |
| Piezo Buzzer | `D6` | Audible alarm on `RED` hazard |
| Relay Module | `D7` | Cutoff valve / pump actuation |

---

## Repository Structure

```text
.
├── .gitignore
├── README.md
├── start-dev.ps1
├── backend/
│   ├── .env.example
│   ├── main.py
│   ├── requirements.txt
│   └── models/
│       ├── bio_model.pt
│       ├── bio_prep.pkl
│       ├── groundwater_model.pt
│       ├── groundwater_prep.pkl
│       ├── potability_model.pt
│       └── potability_prep.pkl
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── tsconfig.node.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── index.css
        ├── types.ts
        ├── lib/
        │   ├── api.ts
        │   ├── constants.ts
        │   ├── demoEngine.ts
        │   └── exports.ts
        └── components/
            ├── AuthScreen.tsx
            ├── HardwareMirror.tsx
            ├── HistoryPage.tsx
            ├── ModelPage.tsx
            ├── OverviewPage.tsx
            ├── SettingsPage.tsx
            ├── ToastContainer.tsx
            └── WqiGauge.tsx
```

---

## Local Setup & Run

### Windows PowerShell

```powershell
# 1. Backend setup
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install torch --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# 2. Frontend setup (note: use npm.cmd if PowerShell blocks npm.ps1)
cd frontend
npm.cmd install
cd ..

# 3. Launch both services (or run separately)
.\start-dev.ps1
```

Manual run in two terminals:

```powershell
# Terminal 1 (Backend)
cd backend
..\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload

# Terminal 2 (Frontend)
cd frontend
npm.cmd run dev
```

### macOS / Linux

```bash
# 1. Backend setup
python3 -m venv .venv
source .venv/bin/activate
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r backend/requirements.txt

# 2. Run backend
cd backend && uvicorn main:app --host 0.0.0.0 --port 8000 --reload

# 3. Run frontend (new terminal)
cd frontend && npm install && npm run dev
```

---

## API Contract

### `GET /health`
Returns service readiness, loaded model files, expected feature names, and optional verified test metrics from `backend/metrics.json` (or `null` if absent).

```json
{
  "status": "ok",
  "models_loaded": [
    "bio_model.pt",
    "groundwater_model.pt",
    "potability_model.pt"
  ],
  "features": {
    "bio_model.pt": ["temp", "ph", "ec"],
    "groundwater_model.pt": ["Potential of Hydrogen (pH)", "Electric Conductivity (μS/cm)"],
    "potability_model.pt": ["ph", "Solids", "Chloramines", "Sulfate", "Conductivity", "Organic_carbon", "Trihalomethanes"]
  },
  "metrics": null
}
```

### `POST /predict`

**Request:**
```json
{
  "temp": 26,
  "tds": 60,
  "ec": 120,
  "ph": 7.0
}
```
(`ec` is optional — if omitted or `null`, the backend derives `ec = tds / 0.5`.)

**Response:**
```json
{
  "best_suitable_use": "Drinking & Cooking",
  "is_usable": true,
  "led_alert": "GREEN",
  "reason": "...",
  "main_measured": {
    "temp": 26.0,
    "tds": 60.0,
    "ec": 120.0,
    "ph": 7.0,
    "wqi_primary": 11.16
  },
  "secondary_estimated": {
    "turbidity": 0.0,
    "hardness": 0.0,
    "alkalinity": 0.0,
    "chloride": 18.0,
    "do": 0.0,
    "total_coliform": 0.0,
    "fecal_coliform": 0.0,
    "acidity_proxy": "Low-Moderate (Near Neutral)",
    "potability_prob": 0.0
  }
}
```

> **Windows PyTorch Note:** If `import torch` reports a missing `msvcp140.dll` / Visual C++ Redistributable error, install the latest **Microsoft Visual C++ Redistributable (x64)** from Microsoft (`vc_redist.x64.exe`).

---

## Datasets & Important Disclaimers

- **Kaggle Water Potability Dataset** (`potability_model.pt` — 7 features; `Chloramines`, `Sulfate`, `Organic_carbon`, and `Trihalomethanes` are imputed from training statistics via `x_imputer` when only sensor values are available).
- **Indian Water Quality Data** (`bio_model.pt` — `temp`, `ph`, `ec` → `do`, `total_coliform`, `fecal_coliform`).
- **CGWB Groundwater Chemical CSVs** (`groundwater_model.pt` — `pH`, `EC` → `Total Alkalinity`, `Total Hardness`).

> **Disclaimer:** Secondary AI-estimated parameters (especially turbidity, coliforms, DO, potability probability, and acidity proxy) are **risk indicators**, not lab-certified measurements. Furthermore, the saved `groundwater_model.pt` artifact predicts only Total Alkalinity and Total Hardness, so **chloride is approximated via an explicit empirical proxy (`chloride = EC × 0.15 mg/L`)** rather than a neural prediction. Always verify drinking water safety with certified laboratory testing and boiling/UV filtration.

---

## Verified Colab Evaluation Metrics

*Not loaded yet.* Export verified test metrics (R² / RMSE / F1) from your Colab training notebook into `backend/metrics.json` — the backend `/health` endpoint and frontend Settings page will automatically display them without inventing numbers.
