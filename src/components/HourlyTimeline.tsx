import { useMemo, useState } from 'react';
import { Droplets, Wind } from 'lucide-react';
import type { TemperatureUnit, WeatherHour } from '../types/weather.ts';
import {
  formatHourLabel,
  formatTemp,
  formatTempValue,
  formatWind,
} from '../utils/weatherFormat.ts';
import { WeatherGlyph } from './WeatherGlyph.tsx';

interface HourlyTimelineProps {
  hours: WeatherHour[];
  unit: TemperatureUnit;
  title: string;
  subtitle?: string;
  currentEpoch?: number;
}

export function HourlyTimeline({
  hours,
  unit,
  title,
  subtitle,
  currentEpoch,
}: HourlyTimelineProps) {
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  const safeIndex = Math.min(selectedIndex, Math.max(0, hours.length - 1));
  const activeHour = hours[safeIndex] ?? hours[0];

  const chartGeometry = useMemo(() => {
    if (hours.length === 0) {
      return { linePath: '', areaPath: '', points: [] as { x: number; y: number }[] };
    }
    const width = 760;
    const height = 132;
    const padX = 24;
    const padTop = 22;
    const padBottom = 18;
    const temps = hours.map((h) => formatTempValue(h.tempC, h.tempF, unit));
    const minT = Math.min(...temps);
    const maxT = Math.max(...temps);
    const range = Math.max(2, maxT - minT);

    const points = temps.map((t, i) => {
      const x =
        hours.length === 1
          ? width / 2
          : padX + (i / (hours.length - 1)) * (width - padX * 2);
      const norm = (t - minT) / range;
      const y = height - padBottom - norm * (height - padTop - padBottom);
      return { x, y };
    });

    let linePath = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1];
      const curr = points[i];
      const cx = ((prev.x + curr.x) / 2).toFixed(1);
      linePath += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }

    const last = points[points.length - 1];
    const areaPath = `${linePath} L ${last.x.toFixed(1)} ${height} L ${points[0].x.toFixed(1)} ${height} Z`;

    return { linePath, areaPath, points };
  }, [hours, unit]);

  if (!activeHour) return null;

  const isNowHour = (hour: WeatherHour, idx: number): boolean => {
    if (currentEpoch === undefined) return false;
    return idx === 0 && Math.abs(hour.timeEpoch - currentEpoch) < 5400;
  };

  return (
    <section className="m3-glass rounded-[28px] p-6 sm:p-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-5 border-b border-white/[0.07]">
        <div>
          <h2 className="text-lg font-medium tracking-tight text-[#E6ECF5]">{title}</h2>
          {subtitle && <p className="text-xs text-[#9BA7B8] mt-1">{subtitle}</p>}
        </div>

        {/* Active inspected hour summary — unboxed clean metadata */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#C4CFE0] font-mono tabular-nums">
          <span className="font-sans font-medium text-[#E6ECF5]">
            {isNowHour(activeHour, safeIndex) ? 'Now' : formatHourLabel(activeHour.time)}
          </span>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <span className="text-[#A8C7FA] font-medium">
            {formatTemp(activeHour.tempC, activeHour.tempF, unit)}
          </span>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <span className="font-sans text-[#9BA7B8]">{activeHour.conditionText}</span>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <span className="inline-flex items-center gap-1">
            <Droplets className="w-3.5 h-3.5 text-[#7FCFFF]" aria-hidden="true" />
            {activeHour.chanceOfRain}%
          </span>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <span className="inline-flex items-center gap-1">
            <Wind className="w-3.5 h-3.5 text-[#9BA7B8]" aria-hidden="true" />
            {formatWind(activeHour.windKph, activeHour.windMph, unit)}
          </span>
        </div>
      </div>

      {/* Smooth SVG Temperature Curve */}
      <div className="mt-5 w-full overflow-hidden">
        <svg
          viewBox="0 0 760 132"
          className="w-full h-[128px] select-none"
          role="img"
          aria-label="Hourly temperature trend curve"
        >
          <defs>
            <linearGradient id="tempCurveFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#A8C7FA" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#A8C7FA" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="tempCurveStroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7FCFFF" />
              <stop offset="50%" stopColor="#A8C7FA" />
              <stop offset="100%" stopColor="#C8DCFD" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal guide lines */}
          <line x1="24" y1="36" x2="736" y2="36" stroke="rgba(255,255,255,0.05)" strokeDasharray="3 5" />
          <line x1="24" y1="84" x2="736" y2="84" stroke="rgba(255,255,255,0.05)" strokeDasharray="3 5" />

          {/* Rain probability whisper bars along baseline */}
          {chartGeometry.points.map((pt, i) => {
            const rain = hours[i]?.chanceOfRain ?? 0;
            if (rain <= 0) return null;
            const barH = Math.max(4, (rain / 100) * 34);
            return (
              <rect
                key={`rain-${hours[i].time}`}
                x={pt.x - 4}
                y={132 - barH}
                width={8}
                height={barH}
                rx={3}
                fill="#7FCFFF"
                fillOpacity={i === safeIndex ? 0.55 : 0.22}
              />
            );
          })}

          <path d={chartGeometry.areaPath} fill="url(#tempCurveFill)" />
          <path
            d={chartGeometry.linePath}
            fill="none"
            stroke="url(#tempCurveStroke)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Interactive indicator on active point */}
          {chartGeometry.points[safeIndex] && (
            <g>
              <line
                x1={chartGeometry.points[safeIndex].x}
                y1={chartGeometry.points[safeIndex].y}
                x2={chartGeometry.points[safeIndex].x}
                y2={132}
                stroke="#A8C7FA"
                strokeOpacity="0.35"
                strokeWidth="1.2"
              />
              <circle
                cx={chartGeometry.points[safeIndex].x}
                cy={chartGeometry.points[safeIndex].y}
                r="8"
                fill="#A8C7FA"
                fillOpacity="0.22"
              />
              <circle
                cx={chartGeometry.points[safeIndex].x}
                cy={chartGeometry.points[safeIndex].y}
                r="4"
                fill="#E6ECF5"
                stroke="#A8C7FA"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
      </div>

      {/* Scrollable Hour Buttons (minimum 44px touch target, no nested card borders) */}
      <div
        className="mt-4 flex items-stretch gap-1 overflow-x-auto no-scrollbar pb-1"
        role="listbox"
        aria-label="Select hour"
      >
        {hours.map((hour, idx) => {
          const isSelected = idx === safeIndex;
          return (
            <button
              key={hour.time}
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => setSelectedIndex(idx)}
              onMouseEnter={() => setSelectedIndex(idx)}
              className={`min-w-[68px] flex-1 flex flex-col items-center justify-between gap-2 py-3 px-2 rounded-[18px] transition-colors duration-150 shrink-0 cursor-pointer ${
                isSelected
                  ? 'bg-[#A8C7FA]/16 text-[#E6ECF5]'
                  : 'text-[#9BA7B8] hover:bg-white/[0.04] hover:text-[#E6ECF5]'
              }`}
            >
              <span className="text-[11px] font-medium whitespace-nowrap">
                {isNowHour(hour, idx) ? 'Now' : formatHourLabel(hour.time)}
              </span>
              <WeatherGlyph
                category={hour.conditionCategory}
                isDay={hour.isDay}
                size={26}
              />
              <span className="font-display text-sm font-medium tabular-nums text-[#E6ECF5]">
                {formatTemp(hour.tempC, hour.tempF, unit)}
              </span>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  hour.chanceOfRain >= 20 ? 'text-[#7FCFFF]' : 'text-[#6A7688]'
                }`}
              >
                {hour.chanceOfRain}%
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
