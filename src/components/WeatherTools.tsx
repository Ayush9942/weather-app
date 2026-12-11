import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { TemperatureUnit, WeatherCurrent } from '../types/weather.ts';
import { computeFeelsLikeC, getHumidityComfort } from '../utils/weatherFormat.ts';

interface WeatherToolsProps {
  current: WeatherCurrent;
  unit: TemperatureUnit;
}

export function WeatherTools({ current, unit }: WeatherToolsProps) {
  // 1. Feels-Like & Comfort Calculator state (always stored in metric internally)
  const [simTempC, setSimTempC] = useState<number>(Math.round(current.tempC));
  const [simHumidity, setSimHumidity] = useState<number>(Math.round(current.humidity));
  const [simWindKph, setSimWindKph] = useState<number>(Math.round(current.windKph));

  // 2. Unit Converter state
  const [convTempC, setConvTempC] = useState<string>(current.tempC.toFixed(1));
  const [convWindKph, setConvWindKph] = useState<string>(current.windKph.toFixed(1));
  const [convPressureMb, setConvPressureMb] = useState<string>(String(Math.round(current.pressureMb)));

  // Sync defaults when user switches cities
  useEffect(() => {
    setSimTempC(Math.round(current.tempC));
    setSimHumidity(Math.round(current.humidity));
    setSimWindKph(Math.round(current.windKph));
    setConvTempC(current.tempC.toFixed(1));
    setConvWindKph(current.windKph.toFixed(1));
    setConvPressureMb(String(Math.round(current.pressureMb)));
  }, [current.tempC, current.humidity, current.windKph, current.pressureMb]);

  const feelsC = computeFeelsLikeC(simTempC, simHumidity, simWindKph);
  const feelsF = (feelsC * 9) / 5 + 32;
  const safeRh = Math.max(1, Math.min(100, simHumidity));
  const alpha = Math.log(safeRh / 100) + (17.625 * simTempC) / (243.04 + simTempC);
  const dewPointC = (243.04 * alpha) / (17.625 - alpha);
  const dewPointF = (dewPointC * 9) / 5 + 32;
  const comfort = getHumidityComfort(dewPointC);

  const getOutdoorGuidance = (apparentC: number, windKph: number): string => {
    if (apparentC <= 0) return 'Freezing wind chill. Wear insulated layers and windproof outerwear.';
    if (apparentC <= 10) return 'Crisp and cool. A light insulated jacket or fleece is recommended.';
    if (apparentC <= 22) {
      return windKph > 25
        ? 'Mild temperatures with noticeable gusts. A light windbreaker helps.'
        : 'Comfortable range for walking or outdoor work in light layers.';
    }
    if (apparentC <= 30) return 'Warm conditions. Breathable fabrics and regular hydration advised.';
    return 'High heat load. Limit strenuous midday activity and stay hydrated.';
  };

  // Converter parsed values
  const parsedTempC = Number(convTempC);
  const validTemp = Number.isFinite(parsedTempC);
  const tempFOut = validTemp ? ((parsedTempC * 9) / 5 + 32).toFixed(1) : '--';
  const tempKOut = validTemp ? (parsedTempC + 273.15).toFixed(1) : '--';

  const parsedWindKph = Number(convWindKph);
  const validWind = Number.isFinite(parsedWindKph) && parsedWindKph >= 0;
  const windMphOut = validWind ? (parsedWindKph * 0.621371).toFixed(1) : '--';
  const windMsOut = validWind ? (parsedWindKph / 3.6).toFixed(1) : '--';
  const windKnotsOut = validWind ? (parsedWindKph * 0.539957).toFixed(1) : '--';

  const parsedPressureMb = Number(convPressureMb);
  const validPressure = Number.isFinite(parsedPressureMb) && parsedPressureMb > 0;
  const pressureInHgOut = validPressure ? (parsedPressureMb * 0.02953).toFixed(2) : '--';
  const pressureMmHgOut = validPressure ? (parsedPressureMb * 0.750062).toFixed(1) : '--';

  const resetToLive = () => {
    setSimTempC(Math.round(current.tempC));
    setSimHumidity(Math.round(current.humidity));
    setSimWindKph(Math.round(current.windKph));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
      {/* Tool 1: Feels-Like & Comfort Simulator */}
      <section className="m3-glass rounded-[28px] p-6 sm:p-7 flex flex-col justify-between gap-6">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-white/[0.07]">
          <div>
            <h2 className="text-lg font-medium tracking-tight text-[#E6ECF5]">
              Feels-Like Calculator
            </h2>
            <p className="text-xs text-[#9BA7B8] mt-1">
              Test wind chill, heat index, and dew point from live conditions
            </p>
          </div>
          <button
            type="button"
            onClick={resetToLive}
            className="min-h-[40px] px-3.5 py-2 rounded-full text-xs font-medium text-[#A8C7FA] bg-[#A8C7FA]/12 hover:bg-[#A8C7FA]/20 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Sync Live
          </button>
        </div>

        {/* Computed Output */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs text-[#9BA7B8]">Apparent temperature</span>
            <p className="font-display text-5xl font-medium tracking-tight tabular-nums text-[#E6ECF5] mt-1">
              {unit === 'c' ? `${feelsC.toFixed(1)}°C` : `${feelsF.toFixed(1)}°F`}
            </p>
          </div>
          <div className="text-left sm:text-right font-mono tabular-nums text-xs text-[#C4CFE0] space-y-1">
            <div>
              Dew point{' '}
              <span className="text-[#A8C7FA]">
                {unit === 'c' ? `${dewPointC.toFixed(1)}°C` : `${dewPointF.toFixed(1)}°F`}
              </span>
            </div>
            <div className="font-sans text-[#9BA7B8]">{comfort.label}</div>
          </div>
        </div>

        {/* Interactive Sliders */}
        <div className="space-y-5 pt-2">
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <label htmlFor="sim-temp" className="text-[#C4CFE0]">
                Air Temperature
              </label>
              <span className="font-mono tabular-nums text-[#E6ECF5]">
                {unit === 'c'
                  ? `${simTempC}°C`
                  : `${Math.round((simTempC * 9) / 5 + 32)}°F`}
              </span>
            </div>
            <input
              id="sim-temp"
              type="range"
              min={-25}
              max={45}
              step={1}
              value={simTempC}
              onChange={(e) => setSimTempC(Number(e.target.value))}
              className="m3-slider w-full"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <label htmlFor="sim-humidity" className="text-[#C4CFE0]">
                Relative Humidity
              </label>
              <span className="font-mono tabular-nums text-[#E6ECF5]">{simHumidity}%</span>
            </div>
            <input
              id="sim-humidity"
              type="range"
              min={5}
              max={100}
              step={1}
              value={simHumidity}
              onChange={(e) => setSimHumidity(Number(e.target.value))}
              className="m3-slider w-full"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <label htmlFor="sim-wind" className="text-[#C4CFE0]">
                Wind Speed
              </label>
              <span className="font-mono tabular-nums text-[#E6ECF5]">
                {unit === 'c'
                  ? `${simWindKph} km/h`
                  : `${Math.round(simWindKph * 0.621371)} mph`}
              </span>
            </div>
            <input
              id="sim-wind"
              type="range"
              min={0}
              max={90}
              step={1}
              value={simWindKph}
              onChange={(e) => setSimWindKph(Number(e.target.value))}
              className="m3-slider w-full"
            />
          </div>
        </div>

        <p className="text-xs text-[#9BA7B8] pt-4 border-t border-white/[0.07] leading-relaxed">
          {getOutdoorGuidance(feelsC, simWindKph)}
        </p>
      </section>

      {/* Tool 2: Atmospheric Unit Converter */}
      <section className="m3-glass rounded-[28px] p-6 sm:p-7 flex flex-col justify-between gap-6">
        <div className="pb-5 border-b border-white/[0.07]">
          <h2 className="text-lg font-medium tracking-tight text-[#E6ECF5]">
            Unit Converter
          </h2>
          <p className="text-xs text-[#9BA7B8] mt-1">
            Convert temperature, wind speed, and barometric pressure instantly
          </p>
        </div>

        <div className="divide-y divide-white/[0.07]">
          {/* Temperature Conversion */}
          <div className="pb-5">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="conv-temp" className="text-xs font-medium text-[#9BA7B8]">
                Temperature (°C)
              </label>
              <input
                id="conv-temp"
                type="number"
                step="0.5"
                value={convTempC}
                onChange={(e) => setConvTempC(e.target.value)}
                className="w-28 px-3 py-2 rounded-[14px] bg-white/[0.06] border border-white/[0.1] text-right font-mono text-sm tabular-nums text-[#E6ECF5] focus:border-[#A8C7FA] focus:outline-none"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono tabular-nums text-[#C4CFE0]">
              <span>
                <span className="text-[#7E8C9F] mr-1.5">Fahrenheit</span>
                {tempFOut} °F
              </span>
              <span aria-hidden="true" className="text-white/20">
                ·
              </span>
              <span>
                <span className="text-[#7E8C9F] mr-1.5">Kelvin</span>
                {tempKOut} K
              </span>
            </div>
          </div>

          {/* Wind Speed Conversion */}
          <div className="py-5">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="conv-wind" className="text-xs font-medium text-[#9BA7B8]">
                Wind Speed (km/h)
              </label>
              <input
                id="conv-wind"
                type="number"
                min="0"
                step="1"
                value={convWindKph}
                onChange={(e) => setConvWindKph(e.target.value)}
                className="w-28 px-3 py-2 rounded-[14px] bg-white/[0.06] border border-white/[0.1] text-right font-mono text-sm tabular-nums text-[#E6ECF5] focus:border-[#A8C7FA] focus:outline-none"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono tabular-nums text-[#C4CFE0]">
              <span>
                <span className="text-[#7E8C9F] mr-1.5">mph</span>
                {windMphOut}
              </span>
              <span aria-hidden="true" className="text-white/20">
                ·
              </span>
              <span>
                <span className="text-[#7E8C9F] mr-1.5">m/s</span>
                {windMsOut}
              </span>
              <span aria-hidden="true" className="text-white/20">
                ·
              </span>
              <span>
                <span className="text-[#7E8C9F] mr-1.5">knots</span>
                {windKnotsOut}
              </span>
            </div>
          </div>

          {/* Pressure Conversion */}
          <div className="pt-5">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="conv-pressure" className="text-xs font-medium text-[#9BA7B8]">
                Pressure (hPa / mb)
              </label>
              <input
                id="conv-pressure"
                type="number"
                min="800"
                max="1100"
                step="1"
                value={convPressureMb}
                onChange={(e) => setConvPressureMb(e.target.value)}
                className="w-28 px-3 py-2 rounded-[14px] bg-white/[0.06] border border-white/[0.1] text-right font-mono text-sm tabular-nums text-[#E6ECF5] focus:border-[#A8C7FA] focus:outline-none"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono tabular-nums text-[#C4CFE0]">
              <span>
                <span className="text-[#7E8C9F] mr-1.5">Inches Hg</span>
                {pressureInHgOut} inHg
              </span>
              <span aria-hidden="true" className="text-white/20">
                ·
              </span>
              <span>
                <span className="text-[#7E8C9F] mr-1.5">mmHg</span>
                {pressureMmHgOut} Torr
              </span>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#9BA7B8] pt-4 border-t border-white/[0.07]">
          Pre-filled with live readings from the active location.
        </p>
      </section>
    </div>
  );
}
