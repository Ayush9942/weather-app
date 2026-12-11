import type {
  TemperatureUnit,
  WeatherCurrent,
  WeatherForecastDay,
} from '../types/weather.ts';
import {
  formatPressure,
  formatTemp,
  formatVisibility,
  formatWind,
  getAqiLabel,
  getHumidityComfort,
  getLocalMinutes,
  getPressureTrendLabel,
  getUvRating,
  parseClockMinutes,
} from '../utils/weatherFormat.ts';

interface AtmosphericInstrumentsProps {
  current: WeatherCurrent;
  today?: WeatherForecastDay;
  localtime: string;
  unit: TemperatureUnit;
}

export function AtmosphericInstruments({
  current,
  today,
  localtime,
  unit,
}: AtmosphericInstrumentsProps) {
  const uvMeta = getUvRating(current.uv);
  const humidityMeta = getHumidityComfort(current.dewPointC);
  const aqiMeta = getAqiLabel(current.airQualityIndex);

  // Solar arc progress (0 to 1 between sunrise and sunset)
  const sunriseStr = today?.sunrise ?? '06:30 AM';
  const sunsetStr = today?.sunset ?? '06:30 PM';
  const sunriseMin = parseClockMinutes(sunriseStr);
  const sunsetMin = parseClockMinutes(sunsetStr);
  const nowMin = getLocalMinutes(localtime);
  const daylightSpan = Math.max(60, sunsetMin - sunriseMin);
  const daylightHours = Math.floor(daylightSpan / 60);
  const daylightMins = daylightSpan % 60;
  const rawProgress = (nowMin - sunriseMin) / daylightSpan;
  const sunProgress = Math.max(0, Math.min(1, rawProgress));
  const isSunUp = rawProgress >= 0 && rawProgress <= 1;

  // Point on semi-circle arc (center 96, 86, radius 68, angle PI -> 0)
  const angle = Math.PI * (1 - sunProgress);
  const sunX = 96 + 68 * Math.cos(angle);
  const sunY = 86 - 68 * Math.sin(angle);

  // UV progress width (0..11)
  const uvPercent = Math.min(100, Math.max(4, (current.uv / 11) * 100));

  return (
    <section
      aria-label="Atmospheric instruments"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5"
    >
      {/* 1. Wind Compass */}
      <article className="m3-glass rounded-[28px] p-6 flex flex-col justify-between min-h-[228px]">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-medium text-[#9BA7B8]">Wind</h3>
          <span className="font-mono text-xs tabular-nums text-[#C4CFE0]">
            {current.windDir} · {current.windDegree}°
          </span>
        </div>

        <div className="my-3 flex items-center justify-between gap-4">
          <div>
            <p className="font-display text-3xl font-medium tracking-tight tabular-nums text-[#E6ECF5]">
              {formatWind(current.windKph, current.windMph, unit)}
            </p>
            <p className="text-xs text-[#9BA7B8] mt-1.5 font-mono tabular-nums">
              Gusts {formatWind(current.gustKph, current.gustMph, unit)}
            </p>
          </div>

          {/* Minimal Compass Dial */}
          <svg
            width="84"
            height="84"
            viewBox="0 0 84 84"
            aria-label={`Wind blowing from ${current.windDir} at ${current.windDegree} degrees`}
            className="shrink-0"
          >
            <circle
              cx="42"
              cy="42"
              r="34"
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="1.5"
              strokeDasharray="2 4"
            />
            <text x="42" y="15" textAnchor="middle" fill="#9BA7B8" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
              N
            </text>
            <text x="42" y="75" textAnchor="middle" fill="#6A7688" fontSize="8" fontFamily="JetBrains Mono, monospace">
              S
            </text>
            <text x="72" y="45" textAnchor="middle" fill="#6A7688" fontSize="8" fontFamily="JetBrains Mono, monospace">
              E
            </text>
            <text x="12" y="45" textAnchor="middle" fill="#6A7688" fontSize="8" fontFamily="JetBrains Mono, monospace">
              W
            </text>
            <g transform={`rotate(${current.windDegree} 42 42)`}>
              <line
                x1="42"
                y1="60"
                x2="42"
                y2="24"
                stroke="#A8C7FA"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <polygon points="42,19 37.5,28 46.5,28" fill="#A8C7FA" />
              <circle cx="42" cy="42" r="3.5" fill="#0B0E14" stroke="#A8C7FA" strokeWidth="1.8" />
            </g>
          </svg>
        </div>

        <p className="text-xs text-[#9BA7B8] pt-3 border-t border-white/[0.07]">
          {current.windKph < 12
            ? 'Calm breeze outdoors.'
            : current.windKph < 28
              ? 'Moderate steady airflow.'
              : 'Brisk gusts expected.'}
        </p>
      </article>

      {/* 2. Solar Arc & UV Index */}
      <article className="m3-glass rounded-[28px] p-6 flex flex-col justify-between min-h-[228px]">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-medium text-[#9BA7B8]">Daylight & UV</h3>
          <span className={`text-xs font-medium ${uvMeta.tone}`}>
            UV {current.uv.toFixed(1)} · {uvMeta.label}
          </span>
        </div>

        <div className="my-2 flex flex-col items-center">
          <svg
            viewBox="0 0 192 98"
            className="w-full max-w-[200px] h-[92px]"
            aria-label={`Sunrise ${sunriseStr}, sunset ${sunsetStr}`}
          >
            {/* Horizon */}
            <line x1="16" y1="86" x2="176" y2="86" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
            {/* Full dashed arc */}
            <path
              d="M 28 86 A 68 68 0 0 1 164 86"
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="2"
              strokeDasharray="3 4"
            />
            {/* Sun dot */}
            {isSunUp && (
              <>
                <circle cx={sunX} cy={sunY} r="9" fill="#F5BD52" fillOpacity="0.24" />
                <circle cx={sunX} cy={sunY} r="4.5" fill="#FFE08A" />
              </>
            )}
          </svg>

          <div className="w-full flex items-center justify-between text-[11px] font-mono tabular-nums text-[#C4CFE0] -mt-1">
            <span>Rise {sunriseStr}</span>
            <span>Set {sunsetStr}</span>
          </div>
        </div>

        <div className="pt-3 border-t border-white/[0.07] space-y-2">
          <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-300 via-amber-300 to-rose-400"
              style={{ width: `${uvPercent}%` }}
            />
          </div>
          <p className="text-xs text-[#9BA7B8]">
            {daylightHours}h {daylightMins}m daylight · {uvMeta.advice}
          </p>
        </div>
      </article>

      {/* 3. Humidity & Dew Point */}
      <article className="m3-glass rounded-[28px] p-6 flex flex-col justify-between min-h-[228px]">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-medium text-[#9BA7B8]">Humidity</h3>
          <span className="text-xs text-[#C4CFE0]">{humidityMeta.label}</span>
        </div>

        <div className="my-3">
          <p className="font-display text-4xl font-medium tracking-tight tabular-nums text-[#E6ECF5]">
            {current.humidity}
            <span className="text-xl text-[#9BA7B8] ml-0.5">%</span>
          </p>

          <div className="mt-4 h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#7FCFFF]"
              style={{ width: `${Math.min(100, Math.max(4, current.humidity))}%` }}
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-[#9BA7B8] font-mono tabular-nums">
            <span>Dew point {formatTemp(current.dewPointC, current.dewPointF, unit)}</span>
            <span>Cloud {current.cloud}%</span>
          </div>
        </div>

        <p className="text-xs text-[#9BA7B8] pt-3 border-t border-white/[0.07]">
          {humidityMeta.detail}
        </p>
      </article>

      {/* 4. Pressure, Visibility & Air Quality */}
      <article className="m3-glass rounded-[28px] p-6 flex flex-col justify-between min-h-[228px]">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-medium text-[#9BA7B8]">Atmosphere</h3>
          {current.airQualityIndex !== null && (
            <span className={`text-xs font-medium ${aqiMeta.tone}`}>
              AQI {aqiMeta.label}
            </span>
          )}
        </div>

        <div className="my-2 divide-y divide-white/[0.06]">
          <div className="py-2 flex items-baseline justify-between gap-3">
            <span className="text-xs text-[#9BA7B8]">Pressure</span>
            <span className="font-mono text-sm tabular-nums text-[#E6ECF5]">
              {formatPressure(current.pressureMb, current.pressureIn, unit)}
            </span>
          </div>
          <div className="py-2 flex items-baseline justify-between gap-3">
            <span className="text-xs text-[#9BA7B8]">Visibility</span>
            <span className="font-mono text-sm tabular-nums text-[#E6ECF5]">
              {formatVisibility(current.visKm, current.visMiles, unit)}
            </span>
          </div>
          <div className="py-2 flex items-baseline justify-between gap-3">
            <span className="text-xs text-[#9BA7B8]">
              {current.pm25 !== null ? 'PM2.5' : 'Precipitation'}
            </span>
            <span className="font-mono text-sm tabular-nums text-[#E6ECF5]">
              {current.pm25 !== null ? `${current.pm25} µg/m³` : `${current.precipMm.toFixed(1)} mm`}
            </span>
          </div>
        </div>

        <p className="text-xs text-[#9BA7B8] pt-3 border-t border-white/[0.07]">
          {getPressureTrendLabel(current.pressureMb)}
        </p>
      </article>
    </section>
  );
}
