"""AquaSense AI — FastAPI + PyTorch inference server.

Loads the three trained PyTorch MLP checkpoints and scikit-learn preprocessors
from backend/models/ (relative to this file) using dynamic state_dict shape
inspection and metadata from the corresponding .pkl bundles.
"""

from __future__ import annotations

import logging
import math
import os
import pathlib
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np
import sys

if sys.platform == "win32" and hasattr(os, "add_dll_directory"):
    for _dll_dir in (pathlib.Path(sys.prefix) / "Scripts", pathlib.Path(sys.prefix)):
        if _dll_dir.is_dir():
            os.add_dll_directory(str(_dll_dir))

import torch
import torch.nn as nn
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

logger = logging.getLogger("aquasense")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

BASE_DIR = pathlib.Path(__file__).resolve().parent
MODEL_DIR = pathlib.Path(os.getenv("MODEL_DIR", str(BASE_DIR / "models"))).resolve()
METRICS_PATH = pathlib.Path(os.getenv("METRICS_PATH", str(BASE_DIR / "metrics.json"))).resolve()

DEFAULT_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

# When ALLOWED_ORIGINS env var is unset, also allow local LAN dev URLs and Vercel app previews
# so a local developer testing their Vercel frontend against localhost:8000 does not hit CORS 400.
DEFAULT_ORIGIN_REGEX = (
    r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3})(:\d+)?$"
    r"|^https://[a-zA-Z0-9-]+\.vercel\.app$"
)


def _parse_allowed_origins() -> Tuple[List[str], Optional[str], bool]:
    raw = os.getenv("ALLOWED_ORIGINS", "").strip()
    if not raw:
        return DEFAULT_ORIGINS, DEFAULT_ORIGIN_REGEX, True
    origins = [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
    if "*" in origins:
        logger.warning(
            "ALLOWED_ORIGINS includes '*'. This allows any origin and should only be used "
            "for temporary local debugging."
        )
        return ["*"], None, False
    return origins, None, True


class ShallowRegressorMLP(nn.Module):
    def __init__(self, in_dim: int, h1: int, h2: int, out_dim: int) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(in_dim, h1),
            nn.BatchNorm1d(h1),
            nn.ReLU(),
            nn.Dropout(0.2),
            nn.Linear(h1, h2),
            nn.BatchNorm1d(h2),
            nn.ReLU(),
            nn.Dropout(0.2),
            nn.Linear(h2, out_dim),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


class MultiTaskPotabilityMLP(nn.Module):
    def __init__(self, in_dim: int, h1: int, h2: int, reg_out_dim: int) -> None:
        super().__init__()
        self.backbone = nn.Sequential(
            nn.Linear(in_dim, h1),
            nn.BatchNorm1d(h1),
            nn.ReLU(),
            nn.Dropout(0.2),
            nn.Linear(h1, h2),
            nn.BatchNorm1d(h2),
            nn.ReLU(),
            nn.Dropout(0.2),
        )
        self.reg_head = nn.Linear(h2, reg_out_dim)
        self.cls_head = nn.Linear(h2, 1)

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        z = self.backbone(x)
        return self.reg_head(z), self.cls_head(z)


class ModelBundle:
    """Container holding all loaded PyTorch models, preprocessors, and metadata."""

    def __init__(self) -> None:
        self.bio_model: ShallowRegressorMLP
        self.bio_prep: Dict[str, Any]
        self.gw_model: ShallowRegressorMLP
        self.gw_prep: Dict[str, Any]
        self.pot_model: MultiTaskPotabilityMLP
        self.pot_prep: Dict[str, Any]
        self.models_loaded: List[str] = []
        self.features: Dict[str, List[str]] = {}
        self.metrics: Optional[Dict[str, Any]] = None

    @staticmethod
    def _require_file(filename: str) -> pathlib.Path:
        path = MODEL_DIR / filename
        if not path.is_file():
            raise FileNotFoundError(
                f"Required model artifact missing: {path}. "
                f"Expected all .pt/.pkl files in {MODEL_DIR}."
            )
        return path

    @staticmethod
    def _load_shallow_regressor(pt_path: pathlib.Path, pkl_path: pathlib.Path) -> Tuple[ShallowRegressorMLP, Dict[str, Any]]:
        prep = joblib.load(pkl_path)
        state = torch.load(pt_path, map_location="cpu", weights_only=True)
        h1, in_dim = state["net.0.weight"].shape
        h2, _ = state["net.4.weight"].shape
        out_dim, _ = state["net.8.weight"].shape

        model = ShallowRegressorMLP(in_dim=in_dim, h1=h1, h2=h2, out_dim=out_dim)
        model.load_state_dict(state, strict=True)
        model.eval()
        return model, prep

    @staticmethod
    def _load_potability_model(pt_path: pathlib.Path, pkl_path: pathlib.Path) -> Tuple[MultiTaskPotabilityMLP, Dict[str, Any]]:
        prep = joblib.load(pkl_path)
        state = torch.load(pt_path, map_location="cpu", weights_only=True)
        h1, in_dim = state["backbone.0.weight"].shape
        h2, _ = state["backbone.4.weight"].shape
        reg_out_dim, _ = state["reg_head.weight"].shape

        model = MultiTaskPotabilityMLP(in_dim=in_dim, h1=h1, h2=h2, reg_out_dim=reg_out_dim)
        model.load_state_dict(state, strict=True)
        model.eval()
        return model, prep

    def load_all(self) -> None:
        bio_pt = self._require_file("bio_model.pt")
        bio_pkl = self._require_file("bio_prep.pkl")
        gw_pt = self._require_file("groundwater_model.pt")
        gw_pkl = self._require_file("groundwater_prep.pkl")
        pot_pt = self._require_file("potability_model.pt")
        pot_pkl = self._require_file("potability_prep.pkl")

        self.bio_model, self.bio_prep = self._load_shallow_regressor(bio_pt, bio_pkl)
        self.gw_model, self.gw_prep = self._load_shallow_regressor(gw_pt, gw_pkl)
        self.pot_model, self.pot_prep = self._load_potability_model(pot_pt, pot_pkl)

        self.models_loaded = [
            "bio_model.pt",
            "groundwater_model.pt",
            "potability_model.pt",
        ]
        self.features = {
            "bio_model.pt": list(self.bio_prep.get("feature_cols", [])),
            "groundwater_model.pt": list(self.gw_prep.get("feature_cols", [])),
            "potability_model.pt": list(self.pot_prep.get("feature_cols", [])),
        }

        if METRICS_PATH.is_file():
            import json

            with METRICS_PATH.open("r", encoding="utf-8") as fh:
                loaded_metrics = json.load(fh)
            if isinstance(loaded_metrics, dict):
                self.metrics = loaded_metrics
            else:
                self.metrics = {"raw": loaded_metrics}
            logger.info("Loaded verified metrics from %s", METRICS_PATH)
        else:
            self.metrics = None

        logger.info("Successfully loaded models from %s: %s", MODEL_DIR, self.models_loaded)


bundle = ModelBundle()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    bundle.load_all()
    yield


app = FastAPI(
    title="AquaSense AI Inference API",
    description=(
        "Real-Time IoT & PyTorch Water Quality Monitoring and Single-Best-Use Estimation API. "
        "Note: secondary parameters are AI estimates/risk indicators, and chloride is approximated "
        "empirically as EC * 0.15 because groundwater_model.pt outputs Alkalinity and Hardness only."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

allowed_origins, allowed_origin_regex, allow_credentials = _parse_allowed_origins()
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=allowed_origin_regex,
    allow_credentials=allow_credentials,
    allow_private_network=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PredictRequest(BaseModel):
    temp: float = Field(..., ge=-5, le=100, description="Water temperature in Celsius (-5..100).")
    tds: float = Field(..., ge=0, description="Total Dissolved Solids in ppm (>= 0).")
    ec: Optional[float] = Field(
        default=None,
        ge=0,
        description="Electrical Conductivity in uS/cm (>= 0). Derived as tds / 0.5 when omitted.",
    )
    ph: float = Field(..., ge=0, le=14, description="Water pH (0..14).")


class MainMeasured(BaseModel):
    temp: float
    tds: float
    ec: float
    ph: float
    wqi_primary: float


class SecondaryEstimated(BaseModel):
    turbidity: float
    hardness: float
    alkalinity: float
    chloride: float
    do: float
    total_coliform: float
    fecal_coliform: float
    acidity_proxy: str
    potability_prob: float


class PredictResponse(BaseModel):
    best_suitable_use: str
    is_usable: bool
    led_alert: str
    reason: str
    main_measured: MainMeasured
    secondary_estimated: SecondaryEstimated


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _safe_float(value: Any, fallback: float = 0.0, low: Optional[float] = None, high: Optional[float] = None) -> float:
    try:
        num = float(value)
    except (TypeError, ValueError):
        num = fallback
    if not math.isfinite(num):
        num = fallback
    if low is not None:
        num = max(low, num)
    if high is not None:
        num = min(high, num)
    return round(num, 2)


def _match_sensor_feature(col_name: str, temp: float, tds: float, ec: float, ph: float) -> float:
    lower = col_name.lower()
    if "temp" in lower:
        return temp
    if lower == "ph" or "(ph)" in lower or "hydrogen" in lower:
        return ph
    if "tds" in lower or "solids" in lower:
        return tds
    if lower == "ec" or "conductivity" in lower or "μs" in lower or "us/cm" in lower:
        return ec
    return float("nan")


def _build_input_tensor(prep: Dict[str, Any], temp: float, tds: float, ec: float, ph: float) -> torch.Tensor:
    feature_cols: List[str] = list(prep.get("feature_cols", []))
    raw_row = np.array(
        [[_match_sensor_feature(col, temp=temp, tds=tds, ec=ec, ph=ph) for col in feature_cols]],
        dtype=np.float64,
    )
    x_imp = prep["x_imputer"].transform(raw_row)
    x_scaled = prep["x_scaler"].transform(x_imp)
    x_scaled = np.nan_to_num(x_scaled, nan=0.0, posinf=0.0, neginf=0.0)
    return torch.tensor(x_scaled, dtype=torch.float32)


def _inverse_targets(prep: Dict[str, Any], y_scaled: np.ndarray, target_key: str, scaler_key: str) -> Dict[str, float]:
    target_cols: List[str] = list(prep.get(target_key, []))
    log_cols = set(prep.get("log_cols", []))
    y_raw = prep[scaler_key].inverse_transform(y_scaled.reshape(1, -1))[0]

    outputs: Dict[str, float] = {}
    for col, val in zip(target_cols, y_raw):
        num = float(val)
        if not math.isfinite(num):
            num = 0.0
        if col in log_cols:
            # Guard expm1 against overflow on extreme out-of-distribution inputs
            num = math.expm1(_clamp(num, -20.0, 14.0))
        outputs[col] = num
    return outputs


def _compute_wqi_primary(temp: float, tds: float, ec: float, ph: float) -> float:
    w_ph = 0.12 / 0.38
    w_t = 0.10 / 0.38
    w_tds = 0.08 / 0.38
    w_ec = 0.08 / 0.38
    score = (
        w_ph * _clamp(abs(ph - 7.0) / 1.5, 0.0, 1.0)
        + w_t * _clamp(temp / 40.0, 0.0, 1.0)
        + w_tds * _clamp(tds / 500.0, 0.0, 1.0)
        + w_ec * _clamp(ec / 2000.0, 0.0, 1.0)
    )
    return round(100.0 * score, 2)


def _compute_acidity_proxy(ph: float, alkalinity: float) -> str:
    if ph < 6.5:
        return "High (Acidic)"
    if ph <= 7.5 and alkalinity < 120:
        return "Low-Moderate (Near Neutral)"
    return "Very Low (Alkaline-buffered)"


def _classify_single_best_use(
    temp: float,
    tds: float,
    ec: float,
    ph: float,
    turbidity: float,
    hardness: float,
    alkalinity: float,
    chloride: float,
    dissolved_oxygen: float,
    fecal_coliform: float,
) -> Tuple[str, bool, str, str]:
    proxy_note = " (Note: chloride is an empirical EC*0.15 proxy, not a model prediction.)"

    # Extreme hazard check FIRST
    if (
        ph < 4.5
        or ph > 10.5
        or ec > 5000
        or tds > 3500
        or (dissolved_oxygen < 1.5 and fecal_coliform > 5000)
    ):
        return (
            "UNUSABLE",
            False,
            "RED",
            "Extreme hazard detected (pH < 4.5 or > 10.5, EC > 5000, TDS > 3500, or severe anoxic fecal contamination).",
        )

    # 1. Drinking & Cooking
    if (
        6.5 <= ph <= 8.5
        and tds <= 500
        and ec <= 1000
        and chloride <= 250
        and hardness <= 300
        and alkalinity <= 200
        and turbidity <= 5
        and dissolved_oxygen >= 5
        and fecal_coliform < 10
    ):
        return (
            "Drinking & Cooking",
            True,
            "GREEN",
            "Satisfies Tier 1 potable thresholds. Verify safety with UV/boiling or certified lab testing before consumption."
            + proxy_note,
        )

    # 2. Bathing & Laundry
    if 6.0 <= ph <= 9.0 and tds <= 1200 and hardness <= 450 and fecal_coliform < 500:
        return (
            "Bathing & Laundry",
            True,
            "YELLOW",
            "Suitable for non-potable bathing and laundry; exceeds one or more Tier 1 drinking limits.",
        )

    # 3. Kitchen Garden / Drip Irrigation
    if 6.0 <= ph <= 8.5 and ec <= 750 and chloride <= 200 and turbidity <= 10 and fecal_coliform < 500:
        return (
            "Kitchen Garden / Drip Irrigation",
            True,
            "YELLOW",
            "Suitable for kitchen gardens and drip irrigation under moderate salinity limits." + proxy_note,
        )

    # 4. Vehicle Wash
    if 6.0 <= ph <= 9.0 and tds <= 1200 and chloride <= 350 and turbidity <= 10 and fecal_coliform < 1000:
        return (
            "Vehicle Wash",
            True,
            "YELLOW",
            "Acceptable mineral, turbidity, and estimated bio-load limits for vehicle washing." + proxy_note,
        )

    # 5. Livestock / Poultry
    if 6.0 <= ph <= 9.0 and tds <= 1500 and fecal_coliform < 500:
        return (
            "Livestock / Poultry",
            True,
            "YELLOW",
            "Within TDS and estimated coliform bounds suitable for livestock and poultry watering.",
        )

    # 6. Aquaculture / Fish Farming
    if (
        6.5 <= ph <= 8.5
        and dissolved_oxygen >= 5.0
        and 20 <= temp <= 32
        and ec <= 1500
        and fecal_coliform < 1000
    ):
        return (
            "Aquaculture / Fish Farming",
            True,
            "YELLOW",
            "Adequate estimated DO, temperature range (20–32 °C), and salinity for aquaculture.",
        )

    # 7. Field Agriculture
    if 5.5 <= ph <= 9.0 and ec <= 2250 and tds <= 1600 and chloride <= 600 and fecal_coliform < 2000:
        if ec <= 1500:
            return (
                "Field Agriculture",
                True,
                "YELLOW",
                "Suitable for general field crops (EC <= 1500 uS/cm)." + proxy_note,
            )
        return (
            "Field Agriculture",
            True,
            "YELLOW",
            "Elevated salinity (EC > 1500 uS/cm): restrict to salt-tolerant crops (e.g., cotton, bajra, jowar)."
            + proxy_note,
        )

    # 8. Construction & Concrete Curing
    if 6.0 <= ph <= 9.0 and tds <= 2000 and chloride <= 500:
        return (
            "Construction & Concrete Curing",
            True,
            "YELLOW",
            "Meets non-potable construction and concrete curing bounds." + proxy_note,
        )

    # 9. Industrial Cooling
    if 6.5 <= ph <= 8.5 and tds <= 2000 and chloride <= 500:
        return (
            "Industrial Cooling",
            True,
            "YELLOW",
            "Acceptable pH, TDS, and proxy chloride levels for industrial cooling systems." + proxy_note,
        )

    # 10. Toilet Flushing & Floor Wash
    if 5.5 <= ph <= 9.5 and tds <= 3000 and fecal_coliform < 5000:
        return (
            "Toilet Flushing & Floor Wash",
            True,
            "YELLOW",
            "Restricted to toilet flushing and non-contact floor washing.",
        )

    # 11. Dust Control & Fire Fighting
    if 5.5 <= ph <= 9.5 and tds <= 3500:
        return (
            "Dust Control & Fire Fighting",
            True,
            "YELLOW",
            "High dissolved solids restrict use to dust suppression and fire-fighting reserves.",
        )

    # 12. Fallback
    return (
        "UNUSABLE",
        False,
        "RED",
        "Fallback lock: sample does not safely satisfy any reuse tier threshold.",
    )


@app.get("/")
def root() -> Dict[str, Any]:
    return {
        "service": "AquaSense AI Inference API",
        "status": "running",
        "endpoints": {
            "health": "/health",
            "predict": "/predict",
            "docs": "/docs",
        },
        "notes": {
            "chloride_proxy": "groundwater_model.pt predicts Alkalinity and Hardness only; chloride is approximated empirically as EC * 0.15.",
        },
    }


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "models_loaded": bundle.models_loaded,
        "features": bundle.features,
        "metrics": bundle.metrics,
        "notes": {
            "chloride_proxy": "Empirical proxy: chloride = max(0, ec * 0.15) mg/L (not predicted by groundwater_model.pt).",
            "potability_missing_inputs": "Non-sensor features (Chloramines, Sulfate, Organic_carbon, Trihalomethanes) are imputed via potability_prep.pkl x_imputer.",
        },
    }


@app.post("/predict", response_model=PredictResponse)
def predict(req: PredictRequest) -> PredictResponse:
    if not bundle.models_loaded:
        raise HTTPException(status_code=503, detail="Models are not loaded yet.")

    temp = float(req.temp)
    tds = float(req.tds)
    ph = float(req.ph)
    ec = float(req.ec) if req.ec is not None else float(tds / 0.5)

    with torch.inference_mode():
        # 1. Bio model: temp, ph, ec -> do, total_coliform, fecal_coliform
        x_bio = _build_input_tensor(bundle.bio_prep, temp=temp, tds=tds, ec=ec, ph=ph)
        bio_scaled = bundle.bio_model(x_bio).cpu().numpy()
        bio_out = _inverse_targets(bundle.bio_prep, bio_scaled, target_key="target_cols", scaler_key="y_scaler")

        # 2. Groundwater model: pH, EC -> Total Alkalinity, Total Hardness
        x_gw = _build_input_tensor(bundle.gw_prep, temp=temp, tds=tds, ec=ec, ph=ph)
        gw_scaled = bundle.gw_model(x_gw).cpu().numpy()
        gw_out = _inverse_targets(bundle.gw_prep, gw_scaled, target_key="target_cols", scaler_key="y_scaler")

        # 3. Potability multi-task model: 7 features (4 imputed) -> Hardness, Turbidity + potability logit
        x_pot = _build_input_tensor(bundle.pot_prep, temp=temp, tds=tds, ec=ec, ph=ph)
        pot_reg_scaled, pot_logit = bundle.pot_model(x_pot)
        reg_key = "target_reg_cols" if "target_reg_cols" in bundle.pot_prep else "reg_target_cols"
        pot_out = _inverse_targets(
            bundle.pot_prep,
            pot_reg_scaled.cpu().numpy(),
            target_key=reg_key,
            scaler_key="y_reg_scaler",
        )
        potability_prob = _safe_float(torch.sigmoid(pot_logit).item(), fallback=0.0, low=0.0, high=1.0)

    dissolved_oxygen = _safe_float(bio_out.get("do", 0.0), low=0.0, high=20.0)
    total_coliform = _safe_float(bio_out.get("total_coliform", 0.0), low=0.0)
    fecal_coliform = _safe_float(bio_out.get("fecal_coliform", 0.0), low=0.0)

    # Dynamic key lookup handles exact CGWB column names in groundwater_prep.pkl
    alkalinity_raw = next((v for k, v in gw_out.items() if "alkalinity" in k.lower()), 0.0)
    hardness_raw = next((v for k, v in gw_out.items() if "hardness" in k.lower()), pot_out.get("Hardness", 0.0))
    chloride_raw = next((v for k, v in gw_out.items() if "chloride" in k.lower()), ec * 0.15)
    turbidity_raw = next((v for k, v in pot_out.items() if "turbidity" in k.lower()), 0.0)

    alkalinity = _safe_float(alkalinity_raw, low=0.0)
    hardness = _safe_float(hardness_raw, low=0.0)
    chloride = _safe_float(chloride_raw, low=0.0)
    turbidity = _safe_float(turbidity_raw, low=0.0)

    wqi_primary = _compute_wqi_primary(temp=temp, tds=tds, ec=ec, ph=ph)
    acidity_proxy = _compute_acidity_proxy(ph=ph, alkalinity=alkalinity)

    best_use, is_usable, led_alert, reason = _classify_single_best_use(
        temp=temp,
        tds=tds,
        ec=ec,
        ph=ph,
        turbidity=turbidity,
        hardness=hardness,
        alkalinity=alkalinity,
        chloride=chloride,
        dissolved_oxygen=dissolved_oxygen,
        fecal_coliform=fecal_coliform,
    )

    return PredictResponse(
        best_suitable_use=best_use,
        is_usable=is_usable,
        led_alert=led_alert,
        reason=reason,
        main_measured=MainMeasured(
            temp=_safe_float(temp),
            tds=_safe_float(tds, low=0.0),
            ec=_safe_float(ec, low=0.0),
            ph=_safe_float(ph, low=0.0, high=14.0),
            wqi_primary=wqi_primary,
        ),
        secondary_estimated=SecondaryEstimated(
            turbidity=turbidity,
            hardness=hardness,
            alkalinity=alkalinity,
            chloride=chloride,
            do=dissolved_oxygen,
            total_coliform=total_coliform,
            fecal_coliform=fecal_coliform,
            acidity_proxy=acidity_proxy,
            potability_prob=potability_prob,
        ),
    )
