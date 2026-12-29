import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Droplet,
  FlaskConical,
  Gauge,
  Radar as RadarIcon,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AppRoute, ScanRecord } from '../types';
import { HardwareMirror } from './HardwareMirror';
import { WqiGauge } from './WqiGauge';

interface OverviewPageProps {
  latestScan: ScanRecord | null;
  history: ScanRecord[];
  onNavigate: (route: AppRoute) => void;
  onSelectScan: (scan: ScanRecord) => void;
}

function clampPct(val: number, max: number): number {
  return Math.max(0, Math.min(100, (val / max) * 100));
}

export function OverviewPage({
  latestScan,
  history,
  onNavigate,
  onSelectScan,
}: OverviewPageProps) {
  const chartData = [...history]
    .slice(0, 12)
    .reverse()
    .map((scan, idx) => ({
      name: scan.label ? scan.label.slice(0, 10) : `#${idx + 1}`,
      wqi: scan.response.main_measured.wqi_primary,
      tds: scan.response.main_measured.tds,
      ec: scan.response.main_measured.ec,
      doVal: scan.response.secondary_estimated.do,
      turbidity: scan.response.secondary_estimated.turbidity,
    }));

  const alertCounts = [
    {
      name: 'GREEN',
      count: history.filter((s) => s.response.led_alert === 'GREEN').length,
      color: '#10b981',
    },
    {
      name: 'YELLOW',
      count: history.filter((s) => s.response.led_alert === 'YELLOW').length,
      color: '#f59e0b',
    },
    {
      name: 'RED',
      count: history.filter((s) => s.response.led_alert === 'RED').length,
      color: '#ef4444',
    },
  ];

  // Normalized quality radar (100 = ideal safe Tier 1 target, 0 = far beyond limit)
  const radarData = latestScan
    ? [
        {
          metric: 'pH Balance',
          score: Math.round(
            Math.max(0, 100 - (Math.abs(latestScan.response.main_measured.ph - 7.0) / 3.5) * 100)
          ),
        },
        {
          metric: 'Low TDS',
          score: Math.round(
            Math.max(0, 100 - (latestScan.response.main_measured.tds / 2000) * 100)
          ),
        },
        {
          metric: 'Low EC',
          score: Math.round(
            Math.max(0, 100 - (latestScan.response.main_measured.ec / 3500) * 100)
          ),
        },
        {
          metric: 'DO Health',
          score: Math.round(clampPct(latestScan.response.secondary_estimated.do, 10)),
        },
        {
          metric: 'Clarity',
          score: Math.round(
            Math.max(0, 100 - (latestScan.response.secondary_estimated.turbidity / 12) * 100)
          ),
        },
        {
          metric: 'Potability',
          score: Math.round(latestScan.response.secondary_estimated.potability_prob * 100),
        },
      ]
    : [];

  const avgWqi =
    history.length > 0
      ? Math.round(
          (history.reduce((acc, s) => acc + s.response.main_measured.wqi_primary, 0) /
            history.length) *
            10
        ) / 10
      : 0;

  return (
    <div className="animate-fade-up space-y-6">
      {/* Cinematic hero verdict banner */}
      {latestScan ? (
        <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 text-white shadow-2xl">
          <img
            src="/images/water-surface-macro.jpg"
            alt="Crystal-clear deep ocean water ripples"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-50"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/80 to-cyan-950/55" />

          <div className="relative z-10 flex flex-col justify-between gap-6 p-6 sm:p-8 lg:flex-row lg:items-center">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold tracking-wide backdrop-blur-md ${
                    latestScan.response.led_alert === 'GREEN'
                      ? 'pulse-green border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                      : latestScan.response.led_alert === 'YELLOW'
                        ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                        : 'pulse-red border-rose-400/50 bg-rose-500/25 text-rose-200'
                  }`}
                >
                  {latestScan.response.is_usable ? (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5" />
                  )}
                  LED {latestScan.response.led_alert} ·{' '}
                  {latestScan.response.is_usable ? 'USABLE' : 'HAZARD LOCK'}
                </span>
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-cyan-200 uppercase backdrop-blur-md">
                  {latestScan.source === 'live' ? 'Live PyTorch MLP' : 'Demo Simulation'}
                </span>
                <span className="text-xs text-slate-300">
                  {new Date(latestScan.timestamp).toLocaleString()}
                </span>
              </div>

              <div>
                <p className="text-[11px] font-bold tracking-[0.16em] text-cyan-300 uppercase">
                  Single-Best-Use Verdict · {latestScan.label}
                </p>
                <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                  {latestScan.response.best_suitable_use}
                </h2>
              </div>

              <p className="max-w-2xl text-sm leading-relaxed text-slate-200/90">
                {latestScan.response.reason}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('model')}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-teal-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/25 transition hover:brightness-110"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Run Live Inference</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
                >
                  <span>Full Reports ({history.length})</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Right summary stats glass pod */}
            <div className="grid shrink-0 grid-cols-2 gap-3 rounded-2xl border border-white/15 bg-slate-950/60 p-4 backdrop-blur-xl sm:min-w-[270px]">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Primary WQI
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-cyan-300 tabular-nums">
                  {latestScan.response.main_measured.wqi_primary}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Potability Prob.
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-300 tabular-nums">
                  {(latestScan.response.secondary_estimated.potability_prob * 100).toFixed(0)}%
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Avg WQI ({history.length})
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums">{avgWqi}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Acidity Proxy
                </p>
                <p className="mt-1 truncate text-xs font-bold text-amber-200">
                  {latestScan.response.secondary_estimated.acidity_proxy.split(' ')[0]}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-card rounded-3xl p-10 text-center">
          <FlaskConical className="mx-auto h-12 w-12 text-teal-500" />
          <h2 className="mt-4 text-2xl font-extrabold text-slate-900 dark:text-white">
            Ready for First Telemetry Scan
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Launch the Model Dashboard to run PyTorch inference on sensor readings or test any of
            the 5 water presets.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('model')}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-md"
          >
            Open Model Dashboard
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Sensor Cards with Safe-Range Bars */}
      {latestScan ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: 'Temperature',
              value: latestScan.response.main_measured.temp,
              unit: '°C',
              note: 'DS18B20 probe · Pin D2',
              icon: Thermometer,
              color: 'from-orange-500 to-amber-400',
              iconBg: 'bg-orange-500/12 text-orange-600 dark:text-orange-400',
              pct: clampPct(latestScan.response.main_measured.temp, 50),
              targetLabel: 'Ideal 20–32 °C',
            },
            {
              label: 'Total Dissolved Solids',
              value: latestScan.response.main_measured.tds,
              unit: 'ppm',
              note: 'Analog TDS probe · Pin A1',
              icon: Droplet,
              color: 'from-cyan-500 to-sky-400',
              iconBg: 'bg-cyan-500/12 text-cyan-600 dark:text-cyan-400',
              pct: clampPct(latestScan.response.main_measured.tds, 3500),
              targetLabel: 'Tier 1 ≤ 500 ppm',
            },
            {
              label: 'Conductivity (EC)',
              value: latestScan.response.main_measured.ec,
              unit: 'µS/cm',
              note: latestScan.request.ec === null ? 'Derived: TDS / 0.5' : 'Measured / provided',
              icon: Zap,
              color: 'from-amber-500 to-yellow-400',
              iconBg: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
              pct: clampPct(latestScan.response.main_measured.ec, 5000),
              targetLabel: 'Tier 1 ≤ 1000 µS/cm',
            },
            {
              label: 'pH Acidity / Alkalinity',
              value: latestScan.response.main_measured.ph,
              unit: 'pH',
              note: 'Analog pH probe · Pin A0',
              icon: Gauge,
              color: 'from-teal-500 to-emerald-400',
              iconBg: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
              pct: clampPct(latestScan.response.main_measured.ph, 14),
              targetLabel: 'Tier 1: 6.5–8.5',
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="glass-card card-hover relative overflow-hidden rounded-2xl p-5"
              >
                <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${kpi.color}`} />
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                      {kpi.label}
                    </p>
                    <p className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
                      {kpi.value}
                      <span className="ml-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {kpi.unit}
                      </span>
                    </p>
                  </div>
                  <div className={`rounded-xl p-2.5 ${kpi.iconBg}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-4">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    <span>{kpi.note}</span>
                    <span>{kpi.targetLabel}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${kpi.color} transition-all duration-500`}
                      style={{ width: `${kpi.pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Gauge + Radar + Hardware */}
      {latestScan ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="glass-card rounded-2xl p-5 lg:col-span-4">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-teal-500/12 p-2 text-teal-600 dark:text-teal-400">
                <Activity className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Primary WQI Index
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  4-parameter renormalized score
                </p>
              </div>
            </div>
            <div className="mt-3">
              <WqiGauge value={latestScan.response.main_measured.wqi_primary} />
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5 lg:col-span-4">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-cyan-500/12 p-2 text-cyan-600 dark:text-cyan-400">
                <RadarIcon className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Quality Envelope Radar
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Normalized safety score (outer = better)
                </p>
              </div>
            </div>
            <div className="mt-2 h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#94a3b8" strokeOpacity={0.28} />
                  <PolarAngleAxis dataKey="metric" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar
                    name="Score"
                    dataKey="score"
                    stroke="#06b6d4"
                    fill="#06b6d4"
                    fillOpacity={0.28}
                    strokeWidth={2}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5 lg:col-span-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Alert Tier Distribution
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Across {history.length} total recorded scans
            </p>
            <div className="mt-3 h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={alertCounts} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#64748b" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#64748b" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                    {alertCounts.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : null}

      {/* Full-width hardware PCB mirror */}
      {latestScan ? (
        <HardwareMirror
          ledAlert={latestScan.response.led_alert}
          isUsable={latestScan.response.is_usable}
        />
      ) : null}

      {/* Trend charts */}
      {chartData.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="glass-card rounded-2xl p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Primary WQI &amp; Turbidity Trend
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Lower WQI score indicates cleaner water
            </p>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="wqiAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0d9488" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#64748b" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#64748b" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="wqi"
                    name="WQI Primary"
                    stroke="#0d9488"
                    fill="url(#wqiAreaFill)"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              TDS &amp; EC Salinity Progression
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Measured solids (ppm) vs conductivity (µS/cm)
            </p>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="ecFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="tdsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#64748b" />
                  <YAxis tick={{ fontSize: 11 }} stroke="#64748b" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="ec"
                    name="EC (µS/cm)"
                    stroke="#f59e0b"
                    fill="url(#ecFill)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="tds"
                    name="TDS (ppm)"
                    stroke="#0284c7"
                    fill="url(#tdsFill)"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : null}

      {/* Recent scans table */}
      {history.length > 0 ? (
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Recent Telemetry Scans
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest {Math.min(history.length, 5)} recorded predictions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="rounded-lg border border-teal-500/30 bg-teal-500/10 px-3 py-1.5 text-xs font-bold text-teal-700 transition hover:bg-teal-500/20 dark:text-teal-300"
            >
              View All Reports →
            </button>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[660px] text-left text-xs">
              <thead className="border-b border-slate-200 text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3">Sample</th>
                  <th className="px-3 py-2.5">Single-Best-Use Verdict</th>
                  <th className="px-3 py-2.5">Alert</th>
                  <th className="px-3 py-2.5">pH / TDS / EC</th>
                  <th className="px-3 py-2.5">WQI</th>
                  <th className="py-2.5 pl-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {history.slice(0, 5).map((scan) => (
                  <tr
                    key={scan.id}
                    className="transition hover:bg-slate-100/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{scan.label}</p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(scan.timestamp).toLocaleTimeString()}
                      </p>
                    </td>
                    <td className="px-3 py-3 font-semibold text-slate-800 dark:text-slate-200">
                      {scan.response.best_suitable_use}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          scan.response.led_alert === 'GREEN'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : scan.response.led_alert === 'YELLOW'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {scan.response.led_alert}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-600 tabular-nums dark:text-slate-300">
                      {scan.response.main_measured.ph} / {scan.response.main_measured.tds} /{' '}
                      {scan.response.main_measured.ec}
                    </td>
                    <td className="px-3 py-3 font-mono font-bold text-slate-900 tabular-nums dark:text-white">
                      {scan.response.main_measured.wqi_primary}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectScan(scan)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-teal-700 transition hover:bg-teal-500 hover:text-white dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-teal-600 dark:hover:text-white"
                      >
                        Open
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
