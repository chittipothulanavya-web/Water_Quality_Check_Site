import { Cpu, Power, Volume2, VolumeX, Wifi } from 'lucide-react';
import type { LedAlert } from '../types';

interface HardwareMirrorProps {
  ledAlert: LedAlert;
  isUsable: boolean;
}

export function HardwareMirror({ ledAlert, isUsable }: HardwareMirrorProps) {
  const isGreen = ledAlert === 'GREEN';
  const isYellow = ledAlert === 'YELLOW';
  const isRed = ledAlert === 'RED';

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-5 text-white shadow-xl">
      {/* Subtle PCB circuit trace dots */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(rgba(34,211,238,0.35) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 shadow-inner">
            <Cpu className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold tracking-tight text-white">
              Sourya 2.0 Actuator Mirror
            </h3>
            <p className="text-xs text-slate-400">
              Live digital pin state · D3–D7 telemetry bus
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-1 font-mono text-[10px] font-semibold text-cyan-300">
            <Wifi className="h-3 w-3" />
            SYNCED
          </span>
          <span
            className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider ${
              isGreen
                ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                : isYellow
                  ? 'border border-amber-500/40 bg-amber-500/20 text-amber-300'
                  : 'border border-rose-500/40 bg-rose-500/20 text-rose-300'
            }`}
          >
            {ledAlert}
          </span>
        </div>
      </div>

      {/* Pins row */}
      <div className="relative z-10 mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {/* D3 Green LED */}
        <div
          className={`flex flex-col items-center rounded-xl border p-3.5 text-center transition ${
            isGreen
              ? 'border-emerald-400/60 bg-emerald-500/15 shadow-[0_0_24px_-6px_rgba(16,185,129,0.55)]'
              : 'border-slate-800 bg-slate-900/60 opacity-45'
          }`}
        >
          <span
            className={`h-5 w-5 rounded-full border-2 ${
              isGreen
                ? 'pulse-green border-emerald-200 bg-emerald-400 shadow-[0_0_18px_rgba(16,185,129,0.95)]'
                : 'border-slate-600 bg-slate-800'
            }`}
          />
          <span className="mt-2.5 font-mono text-[11px] font-bold text-slate-200">PIN D3</span>
          <span className="text-[11px] text-slate-400">Green LED</span>
          <span
            className={`mt-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider ${
              isGreen ? 'bg-emerald-500/30 text-emerald-200' : 'bg-slate-800 text-slate-500'
            }`}
          >
            {isGreen ? 'HIGH · ON' : 'LOW · OFF'}
          </span>
        </div>

        {/* D4 Yellow LED */}
        <div
          className={`flex flex-col items-center rounded-xl border p-3.5 text-center transition ${
            isYellow
              ? 'border-amber-400/60 bg-amber-500/15 shadow-[0_0_24px_-6px_rgba(245,158,11,0.5)]'
              : 'border-slate-800 bg-slate-900/60 opacity-45'
          }`}
        >
          <span
            className={`h-5 w-5 rounded-full border-2 ${
              isYellow
                ? 'border-amber-200 bg-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.95)]'
                : 'border-slate-600 bg-slate-800'
            }`}
          />
          <span className="mt-2.5 font-mono text-[11px] font-bold text-slate-200">PIN D4</span>
          <span className="text-[11px] text-slate-400">Yellow LED</span>
          <span
            className={`mt-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider ${
              isYellow ? 'bg-amber-500/30 text-amber-200' : 'bg-slate-800 text-slate-500'
            }`}
          >
            {isYellow ? 'HIGH · ON' : 'LOW · OFF'}
          </span>
        </div>

        {/* D5 Red LED */}
        <div
          className={`flex flex-col items-center rounded-xl border p-3.5 text-center transition ${
            isRed
              ? 'border-rose-400/60 bg-rose-500/15 shadow-[0_0_24px_-6px_rgba(239,68,68,0.6)]'
              : 'border-slate-800 bg-slate-900/60 opacity-45'
          }`}
        >
          <span
            className={`h-5 w-5 rounded-full border-2 ${
              isRed
                ? 'pulse-red border-rose-200 bg-rose-500 shadow-[0_0_18px_rgba(239,68,68,0.95)]'
                : 'border-slate-600 bg-slate-800'
            }`}
          />
          <span className="mt-2.5 font-mono text-[11px] font-bold text-slate-200">PIN D5</span>
          <span className="text-[11px] text-slate-400">Red LED</span>
          <span
            className={`mt-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider ${
              isRed ? 'bg-rose-500/30 text-rose-200' : 'bg-slate-800 text-slate-500'
            }`}
          >
            {isRed ? 'HIGH · ON' : 'LOW · OFF'}
          </span>
        </div>

        {/* D6 Buzzer */}
        <div
          className={`flex flex-col items-center rounded-xl border p-3.5 text-center transition ${
            isRed
              ? 'border-rose-400/60 bg-rose-500/15 text-rose-300 shadow-[0_0_24px_-6px_rgba(239,68,68,0.5)]'
              : 'border-slate-800 bg-slate-900/60 text-slate-500 opacity-60'
          }`}
        >
          {isRed ? <Volume2 className="h-5 w-5 animate-pulse" /> : <VolumeX className="h-5 w-5" />}
          <span className="mt-2.5 font-mono text-[11px] font-bold text-slate-200">PIN D6</span>
          <span className="text-[11px] text-slate-400">Piezo Buzzer</span>
          <span
            className={`mt-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider ${
              isRed ? 'bg-rose-500/30 text-rose-200' : 'bg-slate-800 text-slate-500'
            }`}
          >
            {isRed ? 'ALARM' : 'SILENT'}
          </span>
        </div>

        {/* D7 Relay */}
        <div
          className={`col-span-2 flex flex-col items-center rounded-xl border p-3.5 text-center transition sm:col-span-1 ${
            isUsable
              ? 'border-cyan-400/50 bg-cyan-500/10 text-cyan-300 shadow-[0_0_20px_-6px_rgba(6,182,212,0.5)]'
              : 'border-rose-400/60 bg-rose-500/15 text-rose-300 shadow-[0_0_20px_-6px_rgba(239,68,68,0.5)]'
          }`}
        >
          <Power className="h-5 w-5" />
          <span className="mt-2.5 font-mono text-[11px] font-bold text-slate-200">PIN D7</span>
          <span className="text-[11px] text-slate-400">Valve Relay</span>
          <span
            className={`mt-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider ${
              isUsable ? 'bg-cyan-500/25 text-cyan-200' : 'bg-rose-500/30 text-rose-200'
            }`}
          >
            {isUsable ? 'FLOW OPEN' : 'CUTOFF'}
          </span>
        </div>
      </div>
    </div>
  );
}
