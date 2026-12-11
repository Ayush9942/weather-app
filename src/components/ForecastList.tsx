import { Droplets } from 'lucide-react';
import type { TemperatureUnit, WeatherForecastDay } from '../types/weather.ts';
import {
  formatDayLabel,
  formatShortDate,
  formatTemp,
  formatTempValue,
  formatWind,
} from '../utils/weatherFormat.ts';
import { WeatherGlyph } from './WeatherGlyph.tsx';

interface ForecastListProps {
  days: WeatherForecastDay[];
  selectedDayIndex: number;
  onSelectDay: (index: number) => void;
  unit: TemperatureUnit;
}

export function ForecastList({
  days,
  selectedDayIndex,
  onSelectDay,
  unit,
}: ForecastListProps) {
  if (days.length === 0) return null;

  const allMins = days.map((d) => formatTempValue(d.minTempC, d.minTempF, unit));
  const allMaxs = days.map((d) => formatTempValue(d.maxTempC, d.maxTempF, unit));
  const globalMin = Math.min(...allMins);
  const globalMax = Math.max(...allMaxs);
  const span = Math.max(1, globalMax - globalMin);

  return (
    <section className="m3-glass rounded-[28px] p-6 sm:p-7 flex flex-col justify-between">
      <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-white/[0.07]">
        <div>
          <h2 className="text-lg font-medium tracking-tight text-[#E6ECF5]">
            3-Day Forecast
          </h2>
          <p className="text-xs text-[#9BA7B8] mt-1">
            Select a day to inspect its hourly curve
          </p>
        </div>
        <span className="text-xs text-[#9BA7B8] font-mono tabular-nums whitespace-nowrap">
          Low · High
        </span>
      </div>

      <div className="mt-2 divide-y divide-white/[0.06]">
        {days.map((day, index) => {
          const minVal = formatTempValue(day.minTempC, day.minTempF, unit);
          const maxVal = formatTempValue(day.maxTempC, day.maxTempF, unit);
          const leftPct = ((minVal - globalMin) / span) * 100;
          const widthPct = Math.max(10, ((maxVal - minVal) / span) * 100);
          const isSelected = index === selectedDayIndex;

          return (
            <button
              key={day.date}
              type="button"
              onClick={() => onSelectDay(index)}
              aria-pressed={isSelected}
              className={`w-full text-left py-4 px-3 -mx-3 rounded-[18px] transition-colors duration-150 cursor-pointer flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
                isSelected ? 'bg-[#A8C7FA]/12' : 'hover:bg-white/[0.04]'
              }`}
            >
              {/* Day & Condition */}
              <div className="flex items-center gap-3.5 min-w-0 sm:w-[210px] shrink-0">
                <WeatherGlyph category={day.conditionCategory} isDay size={34} className="shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-medium text-[#E6ECF5] whitespace-nowrap">
                      {formatDayLabel(day.date, index)}
                    </span>
                    <span className="text-xs text-[#7E8C9F] whitespace-nowrap">
                      {formatShortDate(day.date)}
                    </span>
                  </div>
                  <p className="text-xs text-[#9BA7B8] truncate mt-0.5">{day.conditionText}</p>
                </div>
              </div>

              {/* Rain & Wind metadata */}
              <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-[#9BA7B8] sm:w-[140px] shrink-0">
                <span className="inline-flex items-center gap-1 text-[#7FCFFF]">
                  <Droplets className="w-3.5 h-3.5" aria-hidden="true" />
                  {day.chanceOfRain}%
                </span>
                <span aria-hidden="true" className="text-white/20">
                  ·
                </span>
                <span>{formatWind(day.maxWindKph, day.maxWindMph, unit)}</span>
              </div>

              {/* Temperature Range Bar */}
              <div className="flex items-center gap-3 flex-1 sm:max-w-[240px]">
                <span className="w-9 text-right text-sm font-mono tabular-nums text-[#9BA7B8]">
                  {formatTemp(day.minTempC, day.minTempF, unit)}
                </span>
                <div className="relative h-1.5 flex-1 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-[#7FCFFF] via-[#A8C7FA] to-[#F5BD52]"
                    style={{
                      left: `${leftPct}%`,
                      width: `${Math.min(100 - leftPct, widthPct)}%`,
                    }}
                  />
                </div>
                <span className="w-9 text-left text-sm font-mono font-medium tabular-nums text-[#E6ECF5]">
                  {formatTemp(day.maxTempC, day.maxTempF, unit)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
