import React, { useState } from 'react';
import type { TrafficPoint } from '../types/noc';

interface LiveTrafficChartProps {
  data: TrafficPoint[];
  capacityMbps: number;
  height?: number;
}

export const LiveTrafficChart: React.FC<LiveTrafficChartProps> = ({
  data,
  capacityMbps,
  height = 240,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data || data.length < 2) {
    return (
      <div
        className="flex items-center justify-center text-sm text-slate-500 dark:text-slate-400"
        style={{ height }}
      >
        Menunggu sampel trafik interface...
      </div>
    );
  }

  const width = 760;
  const padLeft = 44;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const peakData = Math.max(...data.map((d) => Math.max(d.rxMbps, d.txMbps)), 10);
  const maxVal = Math.max(Math.ceil((peakData * 1.25) / 10) * 10, 20);

  const getX = (i: number) => padLeft + (i / (data.length - 1)) * plotW;
  const getY = (val: number) => padTop + plotH - (Math.min(val, maxVal) / maxVal) * plotH;

  const rxPoints = data.map((d, i) => `${getX(i)},${getY(d.rxMbps)}`).join(' ');
  const txPoints = data.map((d, i) => `${getX(i)},${getY(d.txMbps)}`).join(' ');

  const rxArea = `${padLeft},${padTop + plotH} ${rxPoints} ${getX(data.length - 1)},${padTop + plotH}`;
  const txArea = `${padLeft},${padTop + plotH} ${txPoints} ${getX(data.length - 1)},${padTop + plotH}`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxVal * t));
  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="rxGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0284c7" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="txGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#059669" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#059669" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines */}
        {yTicks.map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {tick}M
              </text>
            </g>
          );
        })}

        {/* Area fills */}
        <polygon points={rxArea} fill="url(#rxGrad)" />
        <polygon points={txArea} fill="url(#txGrad)" />

        {/* Lines */}
        <polyline
          fill="none"
          stroke="#0284c7"
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={rxPoints}
        />
        <polyline
          fill="none"
          stroke="#059669"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={txPoints}
        />

        {/* X-axis timestamps */}
        {data.map((d, i) => {
          if (i % 6 !== 0 && i !== data.length - 1) return null;
          return (
            <text
              key={`${d.time}-${i}`}
              x={getX(i)}
              y={height - 6}
              textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}
              className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
            >
              {d.time.slice(0, 5)}
            </text>
          );
        })}

        {/* Hover columns */}
        {data.map((d, i) => {
          const x = getX(i);
          const colW = plotW / data.length;
          return (
            <rect
              key={`hit-${i}`}
              x={x - colW / 2}
              y={padTop}
              width={colW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          );
        })}

        {/* Active hover indicator */}
        {hoverIdx !== null && hovered && (
          <g pointerEvents="none">
            <line
              x1={getX(hoverIdx)}
              y1={padTop}
              x2={getX(hoverIdx)}
              y2={padTop + plotH}
              className="stroke-slate-400 dark:stroke-slate-500"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            <circle cx={getX(hoverIdx)} cy={getY(hovered.rxMbps)} r="4" fill="#0284c7" />
            <circle cx={getX(hoverIdx)} cy={getY(hovered.txMbps)} r="3.5" fill="#059669" />
          </g>
        )}
      </svg>

      {/* Legend + Hover readout */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-5">
          <span className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-xs bg-sky-600 inline-block" />
            Download (Rx):{' '}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {(hovered ?? data[data.length - 1]).rxMbps.toFixed(1)} Mbps
            </strong>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600 inline-block" />
            Upload (Tx):{' '}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {(hovered ?? data[data.length - 1]).txMbps.toFixed(1)} Mbps
            </strong>
          </span>
        </div>
        <span className="font-mono tabular-nums">
          {(hovered ?? data[data.length - 1]).time} · Kapasitas {capacityMbps} Mbps
        </span>
      </div>
    </div>
  );
};
