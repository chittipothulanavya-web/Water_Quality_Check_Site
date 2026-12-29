import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  FlaskConical,
  Loader2,
  Play,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
} from 'lucide-react';
import { DECISION_LADDER, WATER_PRESETS } from '../lib/constants';
import { exportScanJson, exportScanPdf } from '../lib/exports';
import type { AppMode, PredictRequest, ScanRecord } from '../types';

interface ModelPageProps {
  mode: AppMode;
  apiUrl: string;
  latestScan: ScanRecord | null;
  isPredicting: boolean;
  onRunPrediction: (payload: PredictRequest, label: string) => Promise<void>;
  onCopySuccess: (label: string) => void;
}

function clampPct(val: number, max: number): number {
  return Math.max(0, Math.min(100, (val / max) * 100));
}

export function ModelPage({
  mode,
  apiUrl,
  latestScan,
  isPredicting,
  onRunPrediction,
  onCopySuccess,
}: ModelPageProps) {
  const [label, setLabel] = useState('RO Drinking Water');
  const [temp, setTemp] = useState('26');
  const [tds, setTds] = useState('60');
  const [ec, setEc] = useState('120');
  const [ph, setPh] = useState('7.0');
  const [autoCalcEc, setAutoCalcEc] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [polling, setPolling] = useState(false);

  const handleTdsChange = (val: string) => {
    setTds(val);
    if (autoCalcEc) {
      const n = Number(val);
      if (Number.isFinite(n) && n >= 0) {
        setEc(String(Math.round((n / 0.5) * 100) / 100));
      }
    }
  };

  const applyPreset = (presetId: string) => {
    const preset = WATER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setLabel(preset.name);
    setTemp(String(preset.input.temp));
    setTds(String(preset.input.tds));
    setEc(String(preset.input.ec));
    setPh(String(preset.input.ph));
    setAutoCalcEc(false);
    setFormError(null);
  };

  const buildPayload = (): PredictRequest | null => {
    const tempNum = Number(temp);
    const tdsNum = Number(tds);
    const phNum = Number(ph);
    const ecTrim = ec.trim();
    const ecNum = ecTrim === '' ? null : Number(ecTrim);

    if (!Number.isFinite(tempNum) || tempNum < -5 || tempNum > 100) {
      setFormError('Temperature must be between -5 and 100 °C.');
      return null;
    }
    if (!Number.isFinite(tdsNum) || tdsNum < 0) {
      setFormError('TDS must be 0 or greater (ppm).');
      return null;
    }
    if (!Number.isFinite(phNum) || phNum < 0 || phNum > 14) {
      setFormError('pH must be between 0 and 14.');
      return null;
    }
    if (ecNum !== null && (!Number.isFinite(ecNum) || ecNum < 0)) {
      setFormError('EC must be 0 or greater (µS/cm), or left blank to auto-derive TDS / 0.5.');
      return null;
    }
    setFormError(null);

    return {
      temp: tempNum,
      tds: tdsNum,
      ec: autoCalcEc ? tdsNum / 0.5 : ecNum,
      ph: phNum,
    };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const payload = buildPayload();
    if (!payload) return;
    await onRunPrediction(payload, label.trim() || 'Manual Sample');
  };

  useEffect(() => {
    if (!polling) return;
    const id = window.setInterval(() => {
      const payload = buildPayload();
      if (payload) {
        void onRunPrediction(payload, `${label.trim() || 'Live Poll'} (auto)`);
      }
    }, 5000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polling, temp, tds, ec, ph, autoCalcEc, label, mode, apiUrl]);

  const winningTierIndex = (() => {
    if (!latestScan) return -1;
    const { best_suitable_use, is_usable, main_measured, secondary_estimated } = latestScan.response;
    if (!is_usable || best_suitable_use === 'UNUSABLE') {
      const isExtreme =
        main_measured.ph < 4.5 ||
        main_measured.ph > 10.5 ||
        main_measured.ec > 5000 ||
        main_measured.tds > 3500 ||
        (secondary_estimated.do < 1.5 && secondary_estimated.fecal_coliform > 5000);
      return isExtreme ? 0 : 12;
    }
    return DECISION_LADDER.findIndex((t) => t.name === best_suitable_use);
  })();

  const secondaryCards = latestScan
    ? [
        {
          label: 'Turbidity',
          value: `${latestScan.response.secondary_estimated.turbidity} NTU`,
          tag: 'AI Estimate · potability_model.pt',
          pct: clampPct(latestScan.response.secondary_estimated.turbidity, 10),
          limit: 'Tier 1 ≤ 5 NTU',
        },
        {
          label: 'Total Hardness',
          value: `${latestScan.response.secondary_estimated.hardness} mg/L`,
          tag: 'AI Estimate · groundwater_model.pt',
          pct: clampPct(latestScan.response.secondary_estimated.hardness, 600),
          limit: 'Tier 1 ≤ 300 mg/L',
        },
        {
          label: 'Total Alkalinity',
          value: `${latestScan.response.secondary_estimated.alkalinity} mg/L`,
          tag: 'AI Estimate · groundwater_model.pt',
          pct: clampPct(latestScan.response.secondary_estimated.alkalinity, 400),
          limit: 'Tier 1 ≤ 200 mg/L',
        },
        {
          label: 'Chloride (Cl⁻)',
          value: `${latestScan.response.secondary_estimated.chloride} mg/L`,
          tag: 'Empirical Proxy · EC × 0.15',
          pct: clampPct(latestScan.response.secondary_estimated.chloride, 600),
          limit: 'Tier 1 ≤ 250 mg/L',
          highlight: true,
        },
        {
          label: 'Dissolved Oxygen (DO)',
          value: `${latestScan.response.secondary_estimated.do} mg/L`,
          tag: 'AI Estimate · bio_model.pt',
          pct: clampPct(latestScan.response.secondary_estimated.do, 10),
          limit: 'Tier 1 ≥ 5.0 mg/L',
        },
        {
          label: 'Total Coliform',
          value: `${latestScan.response.secondary_estimated.total_coliform}`,
          tag: 'Risk Indicator · bio_model.pt (MPN)',
          pct: clampPct(latestScan.response.secondary_estimated.total_coliform, 2000),
          limit: 'Lower is safer',
        },
        {
          label: 'Fecal Coliform',
          value: `${latestScan.response.secondary_estimated.fecal_coliform}`,
          tag: 'Risk Indicator · bio_model.pt (MPN)',
          pct: clampPct(latestScan.response.secondary_estimated.fecal_coliform, 1000),
          limit: 'Tier 1 < 10 MPN',
        },
        {
          label: 'Acidity Proxy',
          value: latestScan.response.secondary_estimated.acidity_proxy,
          tag: 'Rule Proxy · pH & Alkalinity',
          pct: latestScan.response.secondary_estimated.acidity_proxy.includes('High') ? 90 : 35,
          limit: 'Qualitative band',
        },
        {
          label: 'Potability Probability',
          value: `${(latestScan.response.secondary_estimated.potability_prob * 100).toFixed(1)}%`,
          tag: 'AI Estimate · potability_model.pt',
          pct: latestScan.response.secondary_estimated.potability_prob * 100,
          limit: 'Sigmoid cls_head',
        },
      ]
    : [];

  return (
    <div className="animate-fade-up space-y-6">
      {/* Studio photographic banner + live pipeline flow */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 p-6 text-white shadow-2xl">
        <img
          src="/images/water-sensor-iot.jpg"
          alt="IoT water quality probes submerged in clear turquoise water"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-45"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/82 to-cyan-950/60" />

        <div className="relative z-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-3 py-1 text-[10px] font-bold tracking-wider text-cyan-200 uppercase backdrop-blur-md">
              <Cpu className="h-3.5 w-3.5" />
              3-Model PyTorch Inference Pipeline
            </span>
            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Multi-Stage Water Quality Estimator
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-300">
              Adjust live probe sliders or load presets to watch inputs propagate through the three
              saved neural networks and the 12-tier single-best-use ladder.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            {[
              { title: '4 Sensors', sub: 'Temp · pH · TDS · EC' },
              { title: 'bio_model.pt', sub: 'DO & Coliforms' },
              { title: 'groundwater.pt', sub: 'Alk & Hardness' },
              { title: 'potability.pt', sub: 'Turbidity & Prob' },
            ].map((node, i, arr) => (
              <div key={node.title} className="flex items-center gap-2">
                <div className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 backdrop-blur-md">
                  <p className="font-mono text-[11px] font-bold text-cyan-300">{node.title}</p>
                  <p className="text-[10px] text-slate-400">{node.sub}</p>
                </div>
                {i < arr.length - 1 ? <ArrowRight className="h-3.5 w-3.5 text-cyan-400/70" /> : null}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Input Form + Presets + JSON */}
        <div className="space-y-5 xl:col-span-5">
          <div className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="rounded-xl bg-teal-500/12 p-2 text-teal-600 dark:text-cyan-300">
                  <FlaskConical className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Probe Input Controls
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Sliders synced with validated numeric fields
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase ${
                  mode === 'live'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                }`}
              >
                {mode === 'live' ? 'Live FastAPI' : 'Demo Mode'}
              </span>
            </div>

            {/* Preset cards */}
            <div className="mt-4">
              <p className="mb-2 text-[10px] font-bold tracking-[0.14em] text-slate-500 uppercase dark:text-slate-400">
                5 Calibration Presets
              </p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {WATER_PRESETS.map((preset) => {
                  const selected = label === preset.name;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className={`rounded-xl border px-3 py-2 text-left transition ${
                        selected
                          ? 'border-cyan-500/60 bg-cyan-500/12 text-cyan-800 shadow-sm dark:text-cyan-200'
                          : 'border-slate-200/80 bg-slate-50/70 text-slate-700 hover:border-cyan-400/50 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300'
                      }`}
                    >
                      <p className="text-[11px] font-bold">{preset.name}</p>
                      <p className="mt-0.5 font-mono text-[10px] opacity-70">
                        pH {preset.input.ph} · TDS {preset.input.tds}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Sample Label
                </label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-3">
                {/* Temp */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Temperature (°C)</span>
                    <input
                      type="number"
                      step="0.1"
                      min="-5"
                      max="100"
                      value={temp}
                      onChange={(e) => setTemp(e.target.value)}
                      className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <input
                    type="range"
                    min="-5"
                    max="60"
                    step="0.5"
                    value={Number.isFinite(Number(temp)) ? Math.min(60, Math.max(-5, Number(temp))) : 25}
                    onChange={(e) => setTemp(e.target.value)}
                    className="mt-2 h-1.5 w-full cursor-pointer accent-orange-500"
                  />
                </div>

                {/* pH */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>pH Level (0–14)</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="14"
                      value={ph}
                      onChange={(e) => setPh(e.target.value)}
                      className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="14"
                    step="0.1"
                    value={Number.isFinite(Number(ph)) ? Math.min(14, Math.max(0, Number(ph))) : 7}
                    onChange={(e) => setPh(e.target.value)}
                    className="mt-2 h-1.5 w-full cursor-pointer accent-teal-500"
                  />
                </div>

                {/* TDS */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>TDS (ppm)</span>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={tds}
                      onChange={(e) => handleTdsChange(e.target.value)}
                      className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="5000"
                    step="10"
                    value={Number.isFinite(Number(tds)) ? Math.min(5000, Math.max(0, Number(tds))) : 0}
                    onChange={(e) => handleTdsChange(e.target.value)}
                    className="mt-2 h-1.5 w-full cursor-pointer accent-cyan-500"
                  />
                </div>

                {/* EC */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>EC (µS/cm)</span>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      disabled={autoCalcEc}
                      value={ec}
                      onChange={(e) => setEc(e.target.value)}
                      className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={autoCalcEc}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAutoCalcEc(checked);
                        if (checked) {
                          const n = Number(tds);
                          if (Number.isFinite(n) && n >= 0) {
                            setEc(String(Math.round((n / 0.5) * 100) / 100));
                          }
                        }
                      }}
                      className="h-3.5 w-3.5 rounded accent-cyan-500"
                    />
                    Auto-derive <code className="font-mono font-semibold">EC = TDS / 0.5</code>
                  </label>
                </div>
              </div>

              {formError ? (
                <div className="rounded-xl border border-rose-400/40 bg-rose-500/12 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                  {formError}
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={isPredicting}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-teal-500 to-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-60"
                >
                  {isPredicting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  <span>{isPredicting ? 'Inferring…' : 'Estimate Single-Best-Use'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPolling((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-3 text-xs font-bold transition ${
                    polling
                      ? 'border-rose-400/50 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                      : 'border-slate-300 bg-white/70 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  {polling ? <Square className="h-3.5 w-3.5" /> : <Radio className="h-3.5 w-3.5" />}
                  {polling ? 'Stop' : 'Poll 5s'}
                </button>
              </div>
            </form>
          </div>

          {latestScan ? (
            <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-slate-100 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
                <span className="font-mono text-[11px] font-semibold text-cyan-300">
                  {latestScan.source === 'live' ? 'POST /predict · JSON' : 'Demo Payload · JSON'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(JSON.stringify(latestScan.response, null, 2));
                    onCopySuccess('JSON copied');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <Copy className="h-3 w-3" />
                  Copy
                </button>
              </div>
              <pre className="max-h-72 overflow-auto p-4 font-mono text-[11px] leading-relaxed text-emerald-300">
                {JSON.stringify(latestScan.response, null, 2)}
              </pre>
            </div>
          ) : null}
        </div>

        {/* Right: Verdict + Secondary + 12-Tier Ladder */}
        <div className="space-y-5 xl:col-span-7">
          {latestScan ? (
            <>
              <div
                className={`glass-card relative overflow-hidden rounded-2xl p-6 ${
                  latestScan.response.led_alert === 'GREEN'
                    ? 'ring-2 ring-emerald-500/40'
                    : latestScan.response.led_alert === 'YELLOW'
                      ? 'ring-2 ring-amber-500/40'
                      : 'ring-2 ring-rose-500/50'
                }`}
              >
                <div
                  className={`absolute inset-x-0 top-0 h-1.5 ${
                    latestScan.response.led_alert === 'GREEN'
                      ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
                      : latestScan.response.led_alert === 'YELLOW'
                        ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                        : 'bg-gradient-to-r from-rose-500 to-red-600'
                  }`}
                />
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                          latestScan.response.led_alert === 'GREEN'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : latestScan.response.led_alert === 'YELLOW'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {latestScan.response.is_usable ? (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        ) : (
                          <ShieldAlert className="h-3.5 w-3.5" />
                        )}
                        {latestScan.response.led_alert} · WQI {latestScan.response.main_measured.wqi_primary}
                      </span>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {latestScan.label}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                      {latestScan.response.best_suitable_use}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {latestScan.response.reason}
                    </p>
                  </div>

                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => exportScanPdf(latestScan)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Download className="h-3.5 w-3.5" />
                      PDF Report
                    </button>
                    <button
                      type="button"
                      onClick={() => exportScanJson(latestScan)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Download className="h-3.5 w-3.5" />
                      JSON
                    </button>
                  </div>
                </div>
              </div>

              {/* Secondary AI Estimate Cards with threshold bars */}
              <div className="glass-card rounded-2xl p-5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Sparkles className="h-4 w-4 text-cyan-500" />
                  Secondary Parameters (AI Estimates &amp; Risk Indicators)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Inferred indicators — NOT certified lab results. Chloride uses empirical proxy{' '}
                  <code className="font-mono font-semibold text-amber-600 dark:text-amber-300">
                    EC × 0.15
                  </code>
                  .
                </p>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {secondaryCards.map((item) => (
                    <div
                      key={item.label}
                      className={`rounded-xl border p-3.5 transition ${
                        item.highlight
                          ? 'border-amber-400/40 bg-amber-500/8 dark:bg-amber-950/25'
                          : 'border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          {item.label}
                        </p>
                        <span className="text-[9px] font-semibold text-slate-400">
                          {item.limit}
                        </span>
                      </div>
                      <p className="mt-1.5 font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                        {item.value}
                      </p>
                      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            item.highlight
                              ? 'bg-amber-500'
                              : 'bg-gradient-to-r from-cyan-500 to-teal-500'
                          }`}
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        {item.tag}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}

          {/* 12-Tier Timeline Ladder */}
          <div className="glass-card rounded-2xl p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              12-Tier Single-Best-Use Priority Ladder
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Evaluated top-to-bottom — strictly one winning tier is illuminated.
            </p>

            <div className="relative mt-4 space-y-2 pl-5">
              <div className="absolute top-3 bottom-3 left-[7px] w-0.5 bg-gradient-to-b from-rose-500/40 via-teal-500/40 to-rose-500/40" />

              {DECISION_LADDER.map((tier, idx) => {
                const isWinner = idx === winningTierIndex;
                const dotColor =
                  tier.led === 'GREEN'
                    ? 'bg-emerald-400'
                    : tier.led === 'YELLOW'
                      ? 'bg-amber-400'
                      : 'bg-rose-500';
                const badgeClass =
                  tier.led === 'GREEN'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : tier.led === 'YELLOW'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300';

                return (
                  <div key={`${tier.tier}-${tier.name}`} className="relative">
                    <span
                      className={`absolute top-3.5 -left-[18px] h-3 w-3 rounded-full border-2 border-white dark:border-slate-950 ${dotColor} ${
                        isWinner ? 'scale-125 shadow-[0_0_12px_currentColor]' : 'opacity-45'
                      }`}
                    />
                    <div
                      className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition ${
                        isWinner
                          ? tier.led === 'GREEN'
                            ? 'border-emerald-400/70 bg-emerald-500/12 ring-1 ring-emerald-400/40'
                            : tier.led === 'YELLOW'
                              ? 'border-amber-400/70 bg-amber-500/12 ring-1 ring-amber-400/40'
                              : 'border-rose-400/70 bg-rose-500/15 ring-1 ring-rose-400/40'
                          : 'border-slate-200/70 bg-slate-50/40 opacity-65 dark:border-slate-800/80 dark:bg-slate-900/30'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            {tier.tier === 0 ? 'HAZARD' : `T${tier.tier}`}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {tier.name}
                          </span>
                          {isWinner ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-[9px] font-bold tracking-wider text-white dark:bg-cyan-400 dark:text-slate-950">
                              <CheckCircle2 className="h-3 w-3" />
                              WINNER
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {tier.rule}
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}>
                        {tier.led}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
