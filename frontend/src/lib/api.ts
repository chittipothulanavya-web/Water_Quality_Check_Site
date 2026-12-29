import type { HealthResponse, LedAlert, PredictRequest, PredictResponse } from '../types';

const REQUEST_TIMEOUT_MS = 10000;

export function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

export function deriveHealthUrl(inputUrl: string): string {
  const cleaned = normalizeBaseUrl(inputUrl || 'http://localhost:8000');
  const base = cleaned.replace(/\/predict\/?$/i, '').replace(/\/health\/?$/i, '');
  return `${base}/health`;
}

export function derivePredictUrl(inputUrl: string): string {
  const cleaned = normalizeBaseUrl(inputUrl || 'http://localhost:8000');
  const base = cleaned.replace(/\/predict\/?$/i, '').replace(/\/health\/?$/i, '');
  return `${base}/predict`;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isLedAlert(value: unknown): value is LedAlert {
  return value === 'GREEN' || value === 'YELLOW' || value === 'RED';
}

export function validatePredictResponse(data: unknown): PredictResponse {
  if (!data || typeof data !== 'object') {
    throw new Error('Backend returned an invalid non-object JSON payload.');
  }
  const obj = data as Record<string, unknown>;

  if (typeof obj.best_suitable_use !== 'string' || !obj.best_suitable_use.trim()) {
    throw new Error('Response missing valid "best_suitable_use" string.');
  }
  if (typeof obj.is_usable !== 'boolean') {
    throw new Error('Response missing valid "is_usable" boolean.');
  }
  if (!isLedAlert(obj.led_alert)) {
    throw new Error('Response missing valid "led_alert" (GREEN | YELLOW | RED).');
  }
  if (typeof obj.reason !== 'string') {
    throw new Error('Response missing valid "reason" string.');
  }

  const mm = obj.main_measured as Record<string, unknown> | undefined;
  const se = obj.secondary_estimated as Record<string, unknown> | undefined;

  if (!mm || typeof mm !== 'object') {
    throw new Error('Response missing "main_measured" object.');
  }
  if (!se || typeof se !== 'object') {
    throw new Error('Response missing "secondary_estimated" object.');
  }

  const mainKeys = ['temp', 'tds', 'ec', 'ph', 'wqi_primary'] as const;
  for (const key of mainKeys) {
    if (!isFiniteNumber(mm[key])) {
      throw new Error(`Invalid or non-finite main_measured.${key} value.`);
    }
  }

  const secondaryNumKeys = [
    'turbidity',
    'hardness',
    'alkalinity',
    'chloride',
    'do',
    'total_coliform',
    'fecal_coliform',
    'potability_prob',
  ] as const;
  for (const key of secondaryNumKeys) {
    if (!isFiniteNumber(se[key])) {
      throw new Error(`Invalid or non-finite secondary_estimated.${key} value.`);
    }
  }
  if (typeof se.acidity_proxy !== 'string') {
    throw new Error('Invalid secondary_estimated.acidity_proxy value.');
  }

  return data as PredictResponse;
}

function formatFetchError(err: unknown, url: string): Error {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return new Error(`Request to ${url} timed out after ${REQUEST_TIMEOUT_MS / 1000}s.`);
  }
  if (err instanceof TypeError) {
    return new Error(
      `Network or CORS error reaching ${url}. Confirm FastAPI is running and ALLOWED_ORIGINS includes this frontend origin.`
    );
  }
  if (err instanceof Error) {
    return err;
  }
  return new Error(`Unexpected error calling ${url}`);
}

export async function testBackendHealth(apiUrl: string): Promise<{
  health: HealthResponse;
  url: string;
  latencyMs: number;
}> {
  const url = deriveHealthUrl(apiUrl);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const started = performance.now();

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - started);

    if (!res.ok) {
      throw new Error(`Health check failed with HTTP ${res.status} (${res.statusText}).`);
    }

    const data = (await res.json()) as Partial<HealthResponse>;
    if (data.status !== 'ok' || !Array.isArray(data.models_loaded)) {
      throw new Error('Unexpected /health payload format (expected { status: "ok", models_loaded: [...] }).');
    }

    return {
      health: {
        status: data.status,
        models_loaded: data.models_loaded,
        features: data.features ?? {},
        metrics: data.metrics ?? null,
        notes: data.notes,
      },
      url,
      latencyMs,
    };
  } catch (err) {
    throw formatFetchError(err, url);
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function requestPrediction(
  apiUrl: string,
  payload: PredictRequest
): Promise<{ response: PredictResponse; url: string; latencyMs: number }> {
  const url = derivePredictUrl(apiUrl);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const started = performance.now();

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - started);

    if (!res.ok) {
      let detail = `${res.status} ${res.statusText}`;
      try {
        const body = (await res.json()) as { detail?: unknown };
        if (body.detail) {
          detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
        }
      } catch {
        // Ignore non-JSON error body
      }
      throw new Error(`Prediction failed: ${detail}`);
    }

    const raw = await res.json();
    const response = validatePredictResponse(raw);
    return { response, url, latencyMs };
  } catch (err) {
    throw formatFetchError(err, url);
  } finally {
    window.clearTimeout(timeout);
  }
}
