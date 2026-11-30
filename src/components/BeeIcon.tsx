import React from 'react';

interface BeeIconProps {
  className?: string;
  animatedWings?: boolean;
}

export const BeeIcon: React.FC<BeeIconProps> = ({
  className = 'w-5 h-5',
  animatedWings = false,
}) => {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Translucent Wings */}
      <g className={animatedWings ? 'animate-bee-wing' : undefined}>
        <ellipse
          cx="15"
          cy="10.5"
          rx="5.5"
          ry="4"
          transform="rotate(-22 15 10.5)"
          className="fill-sky-200/80 dark:fill-sky-300/70 stroke-sky-500/70 dark:stroke-sky-300"
          strokeWidth="1.2"
        />
        <ellipse
          cx="22"
          cy="11"
          rx="5"
          ry="3.6"
          transform="rotate(20 22 11)"
          className="fill-sky-100/90 dark:fill-sky-200/75 stroke-sky-500/70 dark:stroke-sky-300"
          strokeWidth="1.2"
        />
      </g>

      {/* Stinger */}
      <path d="M5 20.5L8.5 19V22L5 20.5Z" className="fill-slate-800 dark:fill-slate-200" />

      {/* Body (Amber Gold) */}
      <ellipse
        cx="17.5"
        cy="20.5"
        rx="9.5"
        ry="6.5"
        fill="#f59e0b"
        stroke="#78350f"
        strokeWidth="1.3"
      />

      {/* Honey Bee Dark Stripes */}
      <path d="M13 14.8V26.2" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M17.5 14.2V26.8" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M22 15V26" stroke="#1e293b" strokeWidth="2.1" strokeLinecap="round" />

      {/* Head */}
      <circle cx="27" cy="19.5" r="4.2" fill="#1e293b" />
      <circle cx="28.3" cy="18.6" r="1.1" fill="#fef3c7" />

      {/* Antennae */}
      <path
        d="M28 15.6C29 13 31 12.2 32.5 12.5"
        stroke="#78350f"
        className="dark:stroke-amber-300"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M26.2 15.5C26.4 13 27.6 11.4 29 11"
        stroke="#78350f"
        className="dark:stroke-amber-300"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const GoldenHoneycombCluster: React.FC<{ className?: string }> = ({
  className = 'w-44 h-44',
}) => {
  const hexPoints = (cx: number, cy: number, r = 22) => {
    const pts: string[] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      pts.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const cells = [
    { cx: 52, cy: 48, fill: 'url(#gold-cell-bright)' },
    { cx: 92, cy: 48, fill: 'url(#gold-cell-mid)' },
    { cx: 72, cy: 82, fill: 'url(#gold-cell-rich)' },
    { cx: 112, cy: 82, fill: 'url(#gold-cell-bright)' },
    { cx: 32, cy: 82, fill: 'url(#gold-cell-mid)' },
    { cx: 52, cy: 116, fill: 'url(#gold-cell-bright)' },
    { cx: 92, cy: 116, fill: 'url(#gold-cell-mid)' },
    { cx: 132, cy: 116, fill: 'url(#gold-cell-rich)' },
    { cx: 72, cy: 150, fill: 'url(#gold-cell-mid)' },
  ];

  return (
    <svg
      viewBox="0 0 175 185"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="gold-cell-bright" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0.92" />
          <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#b45309" stopOpacity="0.88" />
        </linearGradient>
        <linearGradient id="gold-cell-mid" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fcd34d" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#d97706" stopOpacity="0.65" />
        </linearGradient>
        <linearGradient id="gold-cell-rich" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#92400e" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id="gold-stroke" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
      </defs>
      {cells.map((c, idx) => (
        <g key={idx}>
          <polygon
            points={hexPoints(c.cx, c.cy, 21)}
            fill={c.fill}
            stroke="url(#gold-stroke)"
            strokeWidth="2.4"
          />
          <polygon
            points={hexPoints(c.cx, c.cy, 15)}
            fill="none"
            stroke="#fef3c7"
            strokeOpacity="0.45"
            strokeWidth="1"
          />
        </g>
      ))}
    </svg>
  );
};

export const FlyingBeesBackdrop: React.FC = () => {
  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Sarang Lebah Emas Penuh (Golden Honeycomb Lattice Pattern) */}
      <svg className="absolute inset-0 w-full h-full opacity-[0.18] dark:opacity-[0.20]">
        <defs>
          <linearGradient id="hachinet-gold-lattice" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fbbf24" />
            <stop offset="50%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
          <pattern
            id="hachinet-honeycomb"
            width="56"
            height="97"
            patternUnits="userSpaceOnUse"
            patternTransform="scale(1.15)"
          >
            <path
              d="M28 66L0 50V16L28 0L56 16V50L28 66ZM28 100L0 84V50M56 50V84L28 100"
              fill="#f59e0b"
              fillOpacity="0.12"
              stroke="url(#hachinet-gold-lattice)"
              strokeWidth="1.6"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#hachinet-honeycomb)" />
      </svg>

      {/* Klaster Sarang Lebah Berwarna Emas */}
      <div className="absolute -top-6 -left-6 opacity-80 dark:opacity-70">
        <GoldenHoneycombCluster className="w-56 h-56 sm:w-72 sm:h-72 drop-shadow-md" />
      </div>
      <div className="absolute -bottom-8 -right-6 opacity-80 dark:opacity-70 rotate-12">
        <GoldenHoneycombCluster className="w-56 h-56 sm:w-72 sm:h-72 drop-shadow-md" />
      </div>
      <div className="hidden lg:block absolute top-[18%] right-[12%] opacity-60 dark:opacity-50 -rotate-12">
        <GoldenHoneycombCluster className="w-44 h-44 drop-shadow-sm" />
      </div>

      {/* Soft Warm Golden Honey Glow */}
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[680px] h-[360px] rounded-full bg-amber-400/25 dark:bg-amber-500/15 blur-3xl" />
      <div className="absolute -bottom-32 left-1/4 w-[520px] h-[300px] rounded-full bg-yellow-400/20 dark:bg-amber-600/15 blur-3xl" />

      {/* Flying Bee 1 (Top sweep left to right) */}
      <div className="absolute top-0 left-0 animate-bee-flight-1">
        <div className="relative">
          <span className="absolute -left-8 top-4 w-7 h-0.5 border-b border-dashed border-amber-500/60" />
          <BeeIcon className="w-9 h-9 drop-shadow-sm" animatedWings />
        </div>
      </div>

      {/* Flying Bee 2 (Lower sweep right to left) */}
      <div className="absolute top-0 left-0 animate-bee-flight-2">
        <div className="relative">
          <BeeIcon className="w-8 h-8 drop-shadow-sm" animatedWings />
        </div>
      </div>

      {/* Flying Bee 3 (Diagonal glide bottom-left to top-right) */}
      <div className="absolute top-0 left-0 animate-bee-flight-3">
        <div className="relative">
          <BeeIcon className="w-7 h-7 opacity-90 drop-shadow-sm" animatedWings />
        </div>
      </div>

      {/* Hovering Companion Bees near golden honeycomb */}
      <div className="hidden md:block absolute top-[22%] left-[18%] animate-bee-bob">
        <BeeIcon className="w-10 h-10 drop-shadow-md" animatedWings />
      </div>
      <div
        className="hidden md:block absolute bottom-[22%] right-[18%] animate-bee-bob"
        style={{ animationDelay: '1.3s' }}
      >
        <div className="-scale-x-100">
          <BeeIcon className="w-9 h-9 drop-shadow-md" animatedWings />
        </div>
      </div>
    </div>
  );
};
