import type { LedAlert, PredictRequest, PredictResponse } from '../types';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computePrimaryWqi(temp: number, tds: number, ec: number, ph: number): number {
  const wPh = 0.12 / 0.38;
  const wT = 0.1 / 0.38;
  const wTds = 0.08 / 0.38;
  const wEc = 0.08 / 0.38;

  const score =
    wPh * clamp(Math.abs(ph - 7.0) / 1.5, 0, 1) +
    wT * clamp(temp / 40.0, 0, 1) +
    wTds * clamp(tds / 500.0, 0, 1) +
    wEc * clamp(ec / 2000.0, 0, 1);

  return round2(100 * score);
}

/**
 * Deterministic offline simulation used ONLY in Demo Mode.
 * Mirrors the backend 4-parameter Primary WQI and exact 12-tier priority ladder.
 */
export function simulatePrediction(req: PredictRequest): PredictResponse {
  const temp = req.temp;
  const tds = req.tds;
  const ec = req.ec !== null && Number.isFinite(req.ec) ? req.ec : tds / 0.5;
  const ph = req.ph;

  const wqi = computePrimaryWqi(temp, tds, ec, ph);

  // Heuristic demo-only secondary indicators (clearly tagged as Demo Mode in UI)
  const chloride = round2(Math.max(0, ec * 0.15));
  const hardness = round2(clamp(80 + ec * 0.18 + Math.max(0, ph - 7) * 35, 10, 1500));
  const alkalinity = round2(clamp(70 + ec * 0.11 + Math.max(0, ph - 7) * 45, 5, 900));
  const turbidity = round2(clamp(1.2 + (tds / 900) * 3.8 + Math.abs(ph - 7.2) * 0.9, 0.2, 25));
  const dissolvedOxygen = round2(clamp(8.8 - (temp - 20) * 0.19 - Math.max(0, tds - 400) / 1200, 0.5, 14));
  const bioRiskFactor = clamp((temp - 24) / 12 + Math.abs(ph - 7.1) / 3 + tds / 3500, 0, 3);
  const fecalColiform = round2(bioRiskFactor < 0.45 ? 4 : Math.min(25000, Math.pow(10, 1.1 + bioRiskFactor * 1.15)));
  const totalColiform = round2(fecalColiform * 3.2);

  const potabilityScore =
    2.4 - Math.abs(ph - 7.1) * 1.1 - Math.max(0, tds - 300) / 900 - Math.max(0, turbidity - 3) * 0.25;
  const potabilityProb = round2(1 / (1 + Math.exp(-potabilityScore)));

  let acidityProxy = 'Very Low (Alkaline-buffered)';
  if (ph < 6.5) {
    acidityProxy = 'High (Acidic)';
  } else if (ph <= 7.5 && alkalinity < 120) {
    acidityProxy = 'Low-Moderate (Near Neutral)';
  }

  let bestUse = 'UNUSABLE';
  let isUsable = false;
  let ledAlert: LedAlert = 'RED';
  let reason = 'Does not safely satisfy any reuse tier threshold.';

  if (
    ph < 4.5 ||
    ph > 10.5 ||
    ec > 5000 ||
    tds > 3500 ||
    (dissolvedOxygen < 1.5 && fecalColiform > 5000)
  ) {
    bestUse = 'UNUSABLE';
    isUsable = false;
    ledAlert = 'RED';
    reason =
      'Extreme hazard detected (extreme pH, excessive salinity/TDS/EC, or severe anoxic bio-contamination). [Demo Mode estimate]';
  } else if (
    ph >= 6.5 &&
    ph <= 8.5 &&
    tds <= 500 &&
    ec <= 1000 &&
    chloride <= 250 &&
    hardness <= 300 &&
    alkalinity <= 200 &&
    turbidity <= 5 &&
    dissolvedOxygen >= 5 &&
    fecalColiform < 10
  ) {
    bestUse = 'Drinking & Cooking';
    isUsable = true;
    ledAlert = 'GREEN';
    reason =
      'Meets Tier 1 physical and estimated quality limits. Verify with UV/boiling or certified lab testing before consumption. (Chloride is an EC*0.15 proxy.)';
  } else if (ph >= 6.0 && ph <= 9.0 && tds <= 1200 && hardness <= 450 && fecalColiform < 500) {
    bestUse = 'Bathing & Laundry';
    isUsable = true;
    ledAlert = 'YELLOW';
    reason = 'Suitable for non-potable bathing and laundry use; failed stricter Tier 1 potable thresholds.';
  } else if (
    ph >= 6.0 &&
    ph <= 8.5 &&
    ec <= 750 &&
    chloride <= 200 &&
    turbidity <= 10 &&
    fecalColiform < 500
  ) {
    bestUse = 'Kitchen Garden / Drip Irrigation';
    isUsable = true;
    ledAlert = 'YELLOW';
    reason = 'Low-to-moderate salinity suitable for drip irrigation and kitchen gardens (chloride is an EC*0.15 proxy).';
  } else if (
    ph >= 6.0 &&
    ph <= 9.0 &&
    tds <= 1200 &&
    chloride <= 350 &&
    turbidity <= 10 &&
    fecalColiform < 1000
  ) {
    bestUse = 'Vehicle Wash';
    isUsable = true;
    ledAlert = 'YELLOW';
    reason = 'Acceptable mineral and turbidity levels for washing vehicles (chloride is an EC*0.15 proxy).';
  } else if (ph >= 6.0 && ph <= 9.0 && tds <= 1500 && fecalColiform < 500) {
    bestUse = 'Livestock / Poultry';
    isUsable = true;
    ledAlert = 'YELLOW';
    reason = 'Within non-extreme TDS and estimated coliform limits for livestock watering.';
  } else if (
    ph >= 6.5 &&
    ph <= 8.5 &&
    dissolvedOxygen >= 5.0 &&
    temp >= 20 &&
    temp <= 32 &&
    ec <= 1500 &&
    fecalColiform < 1000
  ) {
    bestUse = 'Aquaculture / Fish Farming';
    isUsable = true;
    ledAlert = 'YELLOW';
    reason = 'Adequate estimated DO, temperature window, and salinity for aquaculture.';
  } else if (
    ph >= 5.5 &&
    ph <= 9.0 &&
    ec <= 2250 &&
    tds <= 1600 &&
    chloride <= 600 &&
    fecalColiform < 2000
  ) {
    bestUse = 'Field Agriculture';
    isUsable = true;
    ledAlert = 'YELLOW';
    reason =
      ec <= 1500
        ? 'Suitable for general field crops (EC <= 1500 µS/cm). Chloride is an EC*0.15 proxy.'
        : 'Elevated salinity (EC > 1500 µS/cm): restrict to salt-tolerant crops such as cotton, bajra, or jowar. Chloride is an EC*0.15 proxy.';
  } else if (ph >= 6.0 && ph <= 9.0 && tds <= 2000 && chloride <= 500) {
    bestUse = 'Construction & Concrete Curing';
    isUsable = true;
    ledAlert = 'YELLOW';
    reason = 'Acceptable for concrete mixing/curing under utility thresholds (chloride is an EC*0.15 proxy).';
  } else if (ph >= 6.5 && ph <= 8.5 && tds <= 2000 && chloride <= 500) {
    bestUse = 'Industrial Cooling';
    isUsable = true;
    ledAlert = 'YELLOW';
    reason = 'Meets pH, TDS, and proxy chloride bounds for industrial cooling loops.';
  } else if (ph >= 5.5 && ph <= 9.5 && tds <= 3000 && fecalColiform < 5000) {
    bestUse = 'Toilet Flushing & Floor Wash';
    isUsable = true;
    ledAlert = 'YELLOW';
    reason = 'Restricted to sanitary flushing and non-contact floor washing.';
  } else if (ph >= 5.5 && ph <= 9.5 && tds <= 3500) {
    bestUse = 'Dust Control & Fire Fighting';
    isUsable = true;
    ledAlert = 'YELLOW';
    reason = 'High dissolved solids restrict usage to dust suppression or fire-fighting reserves.';
  }

  return {
    best_suitable_use: bestUse,
    is_usable: isUsable,
    led_alert: ledAlert,
    reason,
    main_measured: {
      temp: round2(temp),
      tds: round2(tds),
      ec: round2(ec),
      ph: round2(ph),
      wqi_primary: wqi,
    },
    secondary_estimated: {
      turbidity,
      hardness,
      alkalinity,
      chloride,
      do: dissolvedOxygen,
      total_coliform: totalColiform,
      fecal_coliform: fecalColiform,
      acidity_proxy: acidityProxy,
      potability_prob: potabilityProb,
    },
  };
}
