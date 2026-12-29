interface WqiGaugeProps {
  value: number;
}

export function WqiGauge({ value }: WqiGaugeProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = 66;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  // Angle for indicator needle tip on top semicircle (180deg left -> 0deg right)
  const angleRad = Math.PI * (1 - clamped / 100);
  const cx = 90 + radius * Math.cos(angleRad);
  const cy = 92 - radius * Math.sin(angleRad);

  let accent = '#10b981';
  let band = 'Optimal';
  let bandClasses = 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25';

  if (clamped >= 70) {
    accent = '#ef4444';
    band = 'Critical';
    bandClasses = 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25';
  } else if (clamped >= 45) {
    accent = '#f59e0b';
    band = 'Elevated';
    bandClasses = 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25';
  } else if (clamped >= 25) {
    accent = '#0ea5e9';
    band = 'Moderate';
    bandClasses = 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25';
  }

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex w-full max-w-[260px] justify-center">
        <svg
          viewBox="0 0 180 112"
          className="h-44 w-full overflow-visible"
          aria-label={`Primary WQI ${clamped}`}
        >
          <defs>
            <linearGradient id="wqiTrackGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="35%" stopColor="#0ea5e9" />
              <stop offset="68%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
            <filter id="wqiGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.5" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle outer tick marks */}
          {[0, 25, 50, 75, 100].map((tick) => {
            const rad = Math.PI * (1 - tick / 100);
            const x1 = 90 + 78 * Math.cos(rad);
            const y1 = 92 - 78 * Math.sin(rad);
            const x2 = 90 + 83 * Math.cos(rad);
            const y2 = 92 - 83 * Math.sin(rad);
            return (
              <line
                key={tick}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                className="text-slate-300 dark:text-slate-700"
              />
            );
          })}

          {/* Track */}
          <path
            d="M 24 92 A 66 66 0 0 1 156 92"
            fill="none"
            stroke="currentColor"
            strokeWidth="13"
            strokeLinecap="round"
            className="text-slate-200/80 dark:text-slate-800"
          />

          {/* Faint full spectrum reference */}
          <path
            d="M 24 92 A 66 66 0 0 1 156 92"
            fill="none"
            stroke="url(#wqiTrackGrad)"
            strokeWidth="13"
            strokeLinecap="round"
            opacity="0.16"
          />

          {/* Active arc */}
          <path
            d="M 24 92 A 66 66 0 0 1 156 92"
            fill="none"
            stroke="url(#wqiTrackGrad)"
            strokeWidth="13"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            filter="url(#wqiGlow)"
            style={{ transition: 'stroke-dashoffset 0.65s cubic-bezier(0.22,1,0.36,1)' }}
          />

          {/* Indicator orb */}
          <circle
            cx={cx}
            cy={cy}
            r="6.5"
            fill="#ffffff"
            stroke={accent}
            strokeWidth="3.5"
            style={{ transition: 'cx 0.65s cubic-bezier(0.22,1,0.36,1), cy 0.65s cubic-bezier(0.22,1,0.36,1)' }}
          />

          {/* Center readout */}
          <text
            x="90"
            y="72"
            textAnchor="middle"
            className="fill-slate-900 font-mono text-[30px] font-bold tabular-nums dark:fill-white"
          >
            {clamped.toFixed(1)}
          </text>
          <text
            x="90"
            y="89"
            textAnchor="middle"
            className="fill-slate-500 text-[9px] font-bold tracking-[0.14em] uppercase dark:fill-slate-400"
          >
            Primary WQI
          </text>
        </svg>
      </div>

      <div className="mt-1 flex w-full max-w-[230px] items-center justify-between text-[11px]">
        <span className="font-mono font-medium text-emerald-600 dark:text-emerald-400">0 Best</span>
        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${bandClasses}`}>
          {band}
        </span>
        <span className="font-mono font-medium text-rose-600 dark:text-rose-400">100 Worst</span>
      </div>
    </div>
  );
}
