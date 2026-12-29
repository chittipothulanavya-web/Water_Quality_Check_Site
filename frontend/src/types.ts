export type LedAlert = 'GREEN' | 'YELLOW' | 'RED';

export type AppRoute = 'overview' | 'model' | 'history' | 'settings';

export type AppMode = 'live' | 'demo';

export interface PredictRequest {
  temp: number;
  tds: number;
  ec: number | null;
  ph: number;
}

export interface MainMeasured {
  temp: number;
  tds: number;
  ec: number;
  ph: number;
  wqi_primary: number;
}

export interface SecondaryEstimated {
  turbidity: number;
  hardness: number;
  alkalinity: number;
  chloride: number;
  do: number;
  total_coliform: number;
  fecal_coliform: number;
  acidity_proxy: string;
  potability_prob: number;
}

export interface PredictResponse {
  best_suitable_use: string;
  is_usable: boolean;
  led_alert: LedAlert;
  reason: string;
  main_measured: MainMeasured;
  secondary_estimated: SecondaryEstimated;
}

export interface HealthResponse {
  status: string;
  models_loaded: string[];
  features: Record<string, string[]>;
  metrics: Record<string, unknown> | null;
  notes?: Record<string, string>;
}

export interface ScanRecord {
  id: string;
  timestamp: string;
  label: string;
  source: AppMode;
  request: PredictRequest;
  response: PredictResponse;
}

export interface UserProfile {
  name: string;
  email: string;
  role: string;
  organization: string;
}

export interface PresetSample {
  id: string;
  name: string;
  description: string;
  input: {
    temp: number;
    tds: number;
    ec: number;
    ph: number;
  };
}

export interface DecisionTier {
  tier: number;
  name: string;
  led: LedAlert;
  rule: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}
