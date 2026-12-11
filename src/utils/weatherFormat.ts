import type { TemperatureUnit, WeatherCategory } from '../types/weather.ts';

export function formatTemp(tempC: number, tempF: number, unit: TemperatureUnit): string {
  const val = unit === 'c' ? tempC : tempF;
  return `${Math.round(val)}°`;
}

export function formatTempValue(tempC: number, tempF: number, unit: TemperatureUnit): number {
  return unit === 'c' ? tempC : tempF;
}

export function formatWind(kph: number, mph: number, unit: TemperatureUnit): string {
  return unit === 'c' ? `${Math.round(kph)} km/h` : `${Math.round(mph)} mph`;
}

export function formatVisibility(km: number, miles: number, unit: TemperatureUnit): string {
  return unit === 'c' ? `${km.toFixed(km >= 10 ? 0 : 1)} km` : `${miles.toFixed(miles >= 10 ? 0 : 1)} mi`;
}

export function formatPressure(mb: number, inHg: number, unit: TemperatureUnit): string {
  return unit === 'c' ? `${Math.round(mb)} hPa` : `${inHg.toFixed(2)} inHg`;
}

export function formatDayLabel(dateStr: string, index: number): string {
  if (index === 0) return 'Today';
  if (index === 1) return 'Tomorrow';
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', { weekday: 'long' });
}

export function formatShortDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatHourLabel(timeStr: string): string {
  const timePart = timeStr.split(' ')[1] ?? timeStr.split('T')[1] ?? '';
  const hour24 = Number(timePart.split(':')[0]);
  if (Number.isNaN(hour24)) return timePart;
  if (hour24 === 0) return '12 AM';
  if (hour24 === 12) return '12 PM';
  return hour24 > 12 ? `${hour24 - 12} PM` : `${hour24} AM`;
}

export function formatLocalTime(localtime: string): string {
  const parts = localtime.split(' ');
  if (parts.length < 2) return localtime;
  const [datePart, timePart] = parts;
  const parsed = new Date(`${datePart}T${timePart}:00`);
  if (Number.isNaN(parsed.getTime())) return localtime;
  return parsed.toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function parseClockMinutes(clockStr: string): number {
  const match = clockStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return 0;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3].toUpperCase();
  if (meridiem === 'PM' && hours !== 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

export function getLocalMinutes(localtime: string): number {
  const timePart = localtime.split(' ')[1] ?? localtime.split('T')[1] ?? '12:00';
  const [hStr, mStr] = timePart.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 720;
  return h * 60 + m;
}

export function getUvRating(uv: number): { label: string; advice: string; tone: string } {
  if (uv < 3) {
    return { label: 'Low', advice: 'Minimal sun protection needed.', tone: 'text-emerald-300' };
  }
  if (uv < 6) {
    return { label: 'Moderate', advice: 'Wear sunglasses near midday.', tone: 'text-amber-300' };
  }
  if (uv < 8) {
    return { label: 'High', advice: 'Use SPF 30+ and seek shade.', tone: 'text-orange-300' };
  }
  if (uv < 11) {
    return { label: 'Very High', advice: 'Limit direct midday exposure.', tone: 'text-rose-300' };
  }
  return { label: 'Extreme', advice: 'Avoid direct sun exposure.', tone: 'text-rose-400' };
}

export function getHumidityComfort(dewPointC: number): { label: string; detail: string } {
  if (dewPointC < 10) return { label: 'Crisp & dry', detail: 'Low moisture in the air.' };
  if (dewPointC < 16) return { label: 'Comfortable', detail: 'Balanced outdoor comfort.' };
  if (dewPointC < 20) return { label: 'Noticeably humid', detail: 'Slightly muggy conditions.' };
  return { label: 'Oppressive', detail: 'High atmospheric moisture.' };
}

export function getPressureTrendLabel(mb: number): string {
  if (mb >= 1020) return 'High pressure · Fair & stable';
  if (mb <= 1005) return 'Low pressure · Unsettled air';
  return 'Normal pressure · Steady';
}

export function getAqiLabel(epaIndex: number | null): { label: string; tone: string } {
  switch (epaIndex) {
    case 1:
      return { label: 'Good', tone: 'text-emerald-300' };
    case 2:
      return { label: 'Moderate', tone: 'text-amber-300' };
    case 3:
      return { label: 'Sensitive', tone: 'text-orange-300' };
    case 4:
      return { label: 'Unhealthy', tone: 'text-rose-300' };
    case 5:
      return { label: 'Very Unhealthy', tone: 'text-rose-400' };
    case 6:
      return { label: 'Hazardous', tone: 'text-red-400' };
    default:
      return { label: 'Unavailable', tone: 'text-[#9BA7B8]' };
  }
}

export function getAmbientGradient(category: WeatherCategory, isDay: boolean): string {
  if (!isDay) {
    if (category === 'rain' || category === 'storm') {
      return 'radial-gradient(ellipse 80% 55% at 50% -10%, rgba(56, 98, 138, 0.24), transparent 70%), radial-gradient(ellipse 60% 45% at 85% 20%, rgba(44, 66, 96, 0.16), transparent 70%)';
    }
    return 'radial-gradient(ellipse 80% 55% at 50% -10%, rgba(72, 108, 168, 0.22), transparent 70%), radial-gradient(ellipse 55% 40% at 15% 15%, rgba(48, 72, 118, 0.14), transparent 70%)';
  }
  switch (category) {
    case 'clear':
      return 'radial-gradient(ellipse 80% 55% at 50% -10%, rgba(120, 170, 232, 0.22), transparent 70%), radial-gradient(ellipse 50% 40% at 85% 10%, rgba(212, 168, 108, 0.12), transparent 65%)';
    case 'partly-cloudy':
      return 'radial-gradient(ellipse 80% 55% at 50% -10%, rgba(112, 152, 206, 0.20), transparent 70%), radial-gradient(ellipse 55% 40% at 20% 15%, rgba(92, 118, 154, 0.14), transparent 70%)';
    case 'rain':
    case 'drizzle':
    case 'storm':
      return 'radial-gradient(ellipse 80% 55% at 50% -10%, rgba(76, 128, 166, 0.22), transparent 70%), radial-gradient(ellipse 55% 40% at 80% 25%, rgba(54, 86, 118, 0.15), transparent 70%)';
    case 'snow':
      return 'radial-gradient(ellipse 80% 55% at 50% -10%, rgba(168, 199, 250, 0.20), transparent 70%), radial-gradient(ellipse 50% 40% at 20% 20%, rgba(140, 174, 212, 0.14), transparent 70%)';
    default:
      return 'radial-gradient(ellipse 80% 55% at 50% -10%, rgba(102, 126, 158, 0.20), transparent 70%)';
  }
}

/**
 * Computes apparent temperature (Wind Chill below 10°C, Heat Index above 26.7°C,
 * Steadman apparent temp in between) for the interactive Comfort Tool.
 */
export function computeFeelsLikeC(tempC: number, humidity: number, windKph: number): number {
  const rh = Math.max(0, Math.min(100, humidity));
  const v = Math.max(0, windKph);

  if (tempC <= 10 && v > 4.8) {
    const wc =
      13.12 +
      0.6215 * tempC -
      11.37 * Math.pow(v, 0.16) +
      0.3965 * tempC * Math.pow(v, 0.16);
    return Number(wc.toFixed(1));
  }

  if (tempC >= 26.7 && rh >= 40) {
    const tf = (tempC * 9) / 5 + 32;
    const hiF =
      -42.379 +
      2.04901523 * tf +
      10.14333127 * rh -
      0.22475541 * tf * rh -
      0.00683783 * tf * tf -
      0.05481717 * rh * rh +
      0.00122874 * tf * tf * rh +
      0.00085282 * tf * rh * rh -
      0.00000199 * tf * tf * rh * rh;
    return Number((((hiF - 32) * 5) / 9).toFixed(1));
  }

  const wsMs = v / 3.6;
  const e = (rh / 100) * 6.105 * Math.exp((17.27 * tempC) / (237.7 + tempC));
  const at = tempC + 0.33 * e - 0.7 * wsMs - 4.0;
  return Number((tempC * 0.4 + at * 0.6).toFixed(1));
}
