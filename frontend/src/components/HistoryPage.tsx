import { useMemo, useState } from 'react';
import {
  Download,
  FileJson,
  FileSpreadsheet,
  GitCompareArrows,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { exportHistoryCsv, exportHistoryJson, exportScanJson, exportScanPdf } from '../lib/exports';
import type { LedAlert, ScanRecord } from '../types';

interface HistoryPageProps {
  history: ScanRecord[];
  onDeleteScan: (id: string) => void;
  onClearHistory: () => void;
}

export function HistoryPage({ history, onDeleteScan, onClearHistory }: HistoryPageProps) {
  const [query, setQuery] = useState('');
  const [alertFilter, setAlertFilter] = useState<'ALL' | LedAlert>('ALL');
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((scan) => {
      const matchesAlert = alertFilter === 'ALL' || scan.response.led_alert === alertFilter;
      const matchesQuery =
        !q ||
        scan.label.toLowerCase().includes(q) ||
        scan.response.best_suitable_use.toLowerCase().includes(q) ||
        scan.response.reason.toLowerCase().includes(q);
      return matchesAlert && matchesQuery;
    });
  }, [history, query, alertFilter]);

  const stats = useMemo(() => {
    const total = history.length || 1;
    const green = history.filter((s) => s.response.led_alert === 'GREEN').length;
    const yellow = history.filter((s) => s.response.led_alert === 'YELLOW').length;
    const red = history.filter((s) => s.response.led_alert === 'RED').length;
    const avgWqi =
      history.length > 0
        ? (
            history.reduce((acc, s) => acc + s.response.main_measured.wqi_primary, 0) /
            history.length
          ).toFixed(1)
        : '—';
    return {
      total: history.length,
      green,
      yellow,
      red,
      greenPct: Math.round((green / total) * 100),
      yellowPct: Math.round((yellow / total) * 100),
      redPct: Math.round((red / total) * 100),
      avgWqi,
    };
  }, [history]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const scanA = history.find((s) => s.id === compareIds[0]);
  const scanB = history.find((s) => s.id === compareIds[1]);

  return (
    <div className="animate-fade-up space-y-6">
      {/* Executive summary strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
            Total Scans
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {stats.total}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[10px] font-bold tracking-wider text-emerald-600 uppercase dark:text-emerald-400">
            Safe · GREEN
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-300">
            {stats.green}{' '}
            <span className="text-xs font-medium opacity-70">({stats.greenPct}%)</span>
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[10px] font-bold tracking-wider text-amber-600 uppercase dark:text-amber-400">
            Reuse · YELLOW
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-600 tabular-nums dark:text-amber-300">
            {stats.yellow}{' '}
            <span className="text-xs font-medium opacity-70">({stats.yellowPct}%)</span>
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[10px] font-bold tracking-wider text-rose-600 uppercase dark:text-rose-400">
            Hazard · RED
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-rose-600 tabular-nums dark:text-rose-300">
            {stats.red}{' '}
            <span className="text-xs font-medium opacity-70">({stats.redPct}%)</span>
          </p>
        </div>
        <div className="glass-card col-span-2 rounded-2xl p-4 lg:col-span-1">
          <p className="text-[10px] font-bold tracking-wider text-cyan-600 uppercase dark:text-cyan-400">
            Mean WQI
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-cyan-600 tabular-nums dark:text-cyan-300">
            {stats.avgWqi}
          </p>
        </div>
      </div>

      {/* Distribution bar */}
      {stats.total > 0 ? (
        <div className="glass-card rounded-2xl p-4">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="bg-emerald-500 transition-all" style={{ width: `${stats.greenPct}%` }} />
            <div className="bg-amber-400 transition-all" style={{ width: `${stats.yellowPct}%` }} />
            <div className="bg-rose-500 transition-all" style={{ width: `${stats.redPct}%` }} />
          </div>
        </div>
      ) : null}

      {/* Toolbar */}
      <div className="no-print glass-card flex flex-col justify-between gap-3 rounded-2xl p-4 lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search verdict, label, or reason..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <select
            value={alertFilter}
            onChange={(e) => setAlertFilter(e.target.value as 'ALL' | LedAlert)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="ALL">All Alerts</option>
            <option value="GREEN">GREEN Only</option>
            <option value="YELLOW">YELLOW Only</option>
            <option value="RED">RED Only</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => exportHistoryCsv(filtered)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
            CSV
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => exportHistoryJson(filtered)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileJson className="h-3.5 w-3.5 text-sky-500" />
            JSON All
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
          <button
            type="button"
            disabled={history.length === 0}
            onClick={() => {
              setCompareIds([]);
              onClearHistory();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/12 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear All
          </button>
        </div>
      </div>

      {/* Comparison Matrix */}
      {scanA && scanB ? (
        <div className="glass-card rounded-2xl p-5 ring-2 ring-cyan-500/35">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <GitCompareArrows className="h-4 w-4 text-cyan-500" />
              Side-by-Side Comparison Matrix
            </h3>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400"
            >
              Clear selection
            </button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="border-b border-slate-200 text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Parameter</th>
                  <th className="px-3 py-2">{scanA.label}</th>
                  <th className="px-3 py-2">{scanB.label}</th>
                  <th className="py-2 pl-3">Delta (B − A)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums dark:divide-slate-800/70">
                <tr>
                  <td className="py-2.5 pr-3 font-sans font-semibold">Single-Best-Use</td>
                  <td className="px-3 py-2.5 font-sans font-semibold">{scanA.response.best_suitable_use}</td>
                  <td className="px-3 py-2.5 font-sans font-semibold">{scanB.response.best_suitable_use}</td>
                  <td className="py-2.5 pl-3 font-sans text-cyan-600 dark:text-cyan-300">
                    {scanA.response.led_alert} → {scanB.response.led_alert}
                  </td>
                </tr>
                {(
                  [
                    ['Primary WQI', scanA.response.main_measured.wqi_primary, scanB.response.main_measured.wqi_primary],
                    ['Temp (°C)', scanA.response.main_measured.temp, scanB.response.main_measured.temp],
                    ['TDS (ppm)', scanA.response.main_measured.tds, scanB.response.main_measured.tds],
                    ['EC (µS/cm)', scanA.response.main_measured.ec, scanB.response.main_measured.ec],
                    ['pH', scanA.response.main_measured.ph, scanB.response.main_measured.ph],
                    ['Turbidity (est.)', scanA.response.secondary_estimated.turbidity, scanB.response.secondary_estimated.turbidity],
                    ['Hardness (est.)', scanA.response.secondary_estimated.hardness, scanB.response.secondary_estimated.hardness],
                    ['Alkalinity (est.)', scanA.response.secondary_estimated.alkalinity, scanB.response.secondary_estimated.alkalinity],
                    ['Chloride (proxy)', scanA.response.secondary_estimated.chloride, scanB.response.secondary_estimated.chloride],
                    ['DO (est.)', scanA.response.secondary_estimated.do, scanB.response.secondary_estimated.do],
                    ['Fecal Coliform (est.)', scanA.response.secondary_estimated.fecal_coliform, scanB.response.secondary_estimated.fecal_coliform],
                  ] as [string, number, number][]
                ).map(([label, a, b]) => {
                  const delta = Math.round((b - a) * 100) / 100;
                  return (
                    <tr key={label}>
                      <td className="py-2 pr-3 font-sans text-slate-700 dark:text-slate-300">{label}</td>
                      <td className="px-3 py-2">{a}</td>
                      <td className="px-3 py-2">{b}</td>
                      <td className="py-2 pl-3">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            delta === 0
                              ? 'bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                              : delta > 0
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {delta > 0 ? `+${delta}` : String(delta)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="no-print text-xs text-slate-500 dark:text-slate-400">
          Select checkboxes on any <strong>2 scans</strong> below to launch the side-by-side delta matrix.
        </p>
      )}

      {/* History table */}
      <div className="glass-card rounded-2xl p-5">
        {filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No matching scan records found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-slate-200 text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="no-print w-10 py-2.5 pr-2">Cmp</th>
                  <th className="px-2 py-2.5">Sample</th>
                  <th className="px-2 py-2.5">Source</th>
                  <th className="px-2 py-2.5">Best Suitable Use</th>
                  <th className="px-2 py-2.5">Alert</th>
                  <th className="px-2 py-2.5">Temp / TDS / EC / pH</th>
                  <th className="px-2 py-2.5">WQI</th>
                  <th className="no-print py-2.5 pl-2 text-right">Exports &amp; Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.map((scan) => {
                  const selected = compareIds.includes(scan.id);
                  return (
                    <tr
                      key={scan.id}
                      className={
                        selected
                          ? 'bg-cyan-500/10'
                          : 'transition hover:bg-slate-100/70 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="no-print py-3 pr-2">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleCompare(scan.id)}
                          className="h-4 w-4 rounded accent-cyan-500"
                          aria-label={`Select ${scan.label} for comparison`}
                        />
                      </td>
                      <td className="px-2 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{scan.label}</p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(scan.timestamp).toLocaleString()}
                        </p>
                      </td>
                      <td className="px-2 py-3 font-mono text-[10px] font-bold uppercase text-cyan-600 dark:text-cyan-400">
                        {scan.source}
                      </td>
                      <td className="px-2 py-3 font-semibold text-slate-800 dark:text-slate-200">
                        {scan.response.best_suitable_use}
                      </td>
                      <td className="px-2 py-3">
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
                      <td className="px-2 py-3 font-mono text-slate-600 tabular-nums dark:text-slate-300">
                        {scan.response.main_measured.temp}° / {scan.response.main_measured.tds} /{' '}
                        {scan.response.main_measured.ec} / {scan.response.main_measured.ph}
                      </td>
                      <td className="px-2 py-3 font-mono font-bold text-slate-900 tabular-nums dark:text-white">
                        {scan.response.main_measured.wqi_primary}
                      </td>
                      <td className="no-print py-3 pl-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => exportScanPdf(scan)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <Download className="h-3 w-3" />
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => exportScanJson(scan)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            JSON
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCompareIds((prev) => prev.filter((id) => id !== scan.id));
                              onDeleteScan(scan.id);
                            }}
                            className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/15"
                            aria-label={`Delete ${scan.label}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
