import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  SearchLocationResult,
  WeatherCategory,
  WeatherForecastDay,
  WeatherHour,
  WeatherResponse,
} from './src/types/weather.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const WEATHERAPI_BASE = 'https://api.weatherapi.com/v1';
const OPEN_METEO_FORECAST_BASE = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_GEO_BASE = 'https://geocoding-api.open-meteo.com/v1/search';
const SAFE_QUERY_REGEX = /^[\p{L}\p{N}\s,.'\-:]+$/u;
const COORD_QUERY_REGEX = /^-?\d{1,2}(?:\.\d+)?,\s*-?\d{1,3}(?:\.\d+)?$/;
const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;

function getConfiguredWeatherApiKey(): string | null {
  const raw = process.env.WEATHER_API_KEY?.trim();
  if (!raw || raw === 'MY_WEATHER_API_KEY') {
    return null;
  }
  return raw;
}

function isPublicIpv4(ip: string): boolean {
  if (!IPV4_REGEX.test(ip)) return false;
  const parts = ip.split('.').map(Number);
  if (parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;
  if (parts[0] === 10) return false;
  if (parts[0] === 127) return false;
  if (parts[0] === 169 && parts[1] === 254) return false;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return false;
  if (parts[0] === 192 && parts[1] === 168) return false;
  if (parts[0] === 0) return false;
  return true;
}

function extractClientIp(req: Request): string | null {
  const xff = req.headers['x-forwarded-for'];
  const candidates: string[] = [];
  if (typeof xff === 'string') {
    candidates.push(...xff.split(',').map((s) => s.trim()));
  } else if (Array.isArray(xff)) {
    for (const entry of xff) {
      candidates.push(...entry.split(',').map((s) => s.trim()));
    }
  }
  if (req.ip) {
    candidates.push(req.ip.replace(/^::ffff:/, ''));
  }
  for (const candidate of candidates) {
    const clean = candidate.replace(/^::ffff:/, '');
    if (isPublicIpv4(clean)) {
      return clean;
    }
  }
  return null;
}

function sanitizeQuery(raw: unknown, fallback = 'auto:ip'): string | null {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed.length > 100) return null;
  if (!SAFE_QUERY_REGEX.test(trimmed)) return null;
  return trimmed;
}

function clampDays(raw: unknown): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 3;
  return Math.max(1, Math.min(3, Math.round(parsed)));
}

function cToF(c: number): number {
  return Number(((c * 9) / 5 + 32).toFixed(1));
}

function kphToMph(kph: number): number {
  return Number((kph * 0.621371).toFixed(1));
}

function mbToInHg(mb: number): number {
  return Number((mb * 0.02953).toFixed(2));
}

function kmToMiles(km: number): number {
  return Number((km * 0.621371).toFixed(1));
}

function computeDewPointC(tempC: number, humidity: number): number {
  const safeHumidity = Math.max(1, Math.min(100, humidity));
  const a = 17.625;
  const b = 243.04;
  const alpha = Math.log(safeHumidity / 100) + (a * tempC) / (b + tempC);
  return Number(((b * alpha) / (a - alpha)).toFixed(1));
}

function degreeToCompass(deg: number): string {
  const dirs = [
    'N',
    'NNE',
    'NE',
    'ENE',
    'E',
    'ESE',
    'SE',
    'SSE',
    'S',
    'SSW',
    'SW',
    'WSW',
    'W',
    'WNW',
    'NW',
    'NNW',
  ];
  const idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
  return dirs[idx];
}

function mapWeatherApiCodeToCategory(code: number, text: string): WeatherCategory {
  if (code === 1000) return 'clear';
  if (code === 1003) return 'partly-cloudy';
  if (code === 1006 || code === 1009) return 'cloudy';
  if (code === 1030 || code === 1135 || code === 1147) return 'fog';
  if (code === 1087 || code >= 1273) return 'storm';
  if (
    code === 1066 ||
    code === 1069 ||
    code === 1072 ||
    code === 1114 ||
    code === 1117 ||
    (code >= 1204 && code <= 1237) ||
    (code >= 1249 && code <= 1264)
  ) {
    return 'snow';
  }
  if (code >= 1150 && code <= 1171) return 'drizzle';
  if (code === 1063 || (code >= 1180 && code <= 1201) || (code >= 1240 && code <= 1246)) {
    return 'rain';
  }
  const lower = text.toLowerCase();
  if (lower.includes('thunder') || lower.includes('storm')) return 'storm';
  if (lower.includes('snow') || lower.includes('sleet') || lower.includes('ice')) return 'snow';
  if (lower.includes('drizzle')) return 'drizzle';
  if (lower.includes('rain') || lower.includes('shower')) return 'rain';
  if (lower.includes('fog') || lower.includes('mist') || lower.includes('haze')) return 'fog';
  if (lower.includes('partly')) return 'partly-cloudy';
  if (lower.includes('cloud') || lower.includes('overcast')) return 'cloudy';
  return 'clear';
}

function mapWmoCode(code: number): { text: string; category: WeatherCategory } {
  if (code === 0) return { text: 'Clear sky', category: 'clear' };
  if (code === 1) return { text: 'Mostly clear', category: 'clear' };
  if (code === 2) return { text: 'Partly cloudy', category: 'partly-cloudy' };
  if (code === 3) return { text: 'Overcast', category: 'cloudy' };
  if (code === 45 || code === 48) return { text: 'Fog', category: 'fog' };
  if (code >= 51 && code <= 57) return { text: 'Light drizzle', category: 'drizzle' };
  if (code === 61 || code === 80) return { text: 'Light rain', category: 'rain' };
  if (code === 63 || code === 81) return { text: 'Moderate rain', category: 'rain' };
  if (code === 65 || code === 66 || code === 67 || code === 82) {
    return { text: 'Heavy rain', category: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { text: 'Snow', category: 'snow' };
  }
  if (code >= 95) return { text: 'Thunderstorm', category: 'storm' };
  return { text: 'Partly cloudy', category: 'partly-cloudy' };
}

function formatClock12h(isoDateTime: string): string {
  const timePart = isoDateTime.split('T')[1];
  if (!timePart) return '--:--';
  const [hStr, mStr] = timePart.split(':');
  const hour24 = Number(hStr);
  const minute = mStr ?? '00';
  if (Number.isNaN(hour24)) return '--:--';
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, '0')}:${minute} ${suffix}`;
}

async function fetchFromWeatherApi(
  apiKey: string,
  query: string,
  days: number
): Promise<WeatherResponse> {
  const url = new URL(`${WEATHERAPI_BASE}/forecast.json`);
  url.searchParams.set('key', apiKey);
  url.searchParams.set('q', query);
  url.searchParams.set('days', String(days));
  url.searchParams.set('aqi', 'yes');
  url.searchParams.set('alerts', 'yes');

  const upstream = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: { Accept: 'application/json' },
  });

  if (!upstream.ok) {
    let errMsg = `Weather service returned status ${upstream.status}`;
    try {
      const errBody = (await upstream.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) {
        errMsg = errBody.error.message;
      }
    } catch {
      // ignore non-JSON body
    }
    throw new Error(errMsg);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = (await upstream.json()) as any;
  const currentDewC =
    typeof data.current.dewpoint_c === 'number'
      ? data.current.dewpoint_c
      : computeDewPointC(data.current.temp_c, data.current.humidity);

  const forecast: WeatherForecastDay[] = (data.forecast?.forecastday ?? []).map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (fd: any): WeatherForecastDay => {
      const hours: WeatherHour[] = (fd.hour ?? []).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (h: any): WeatherHour => ({
          time: String(h.time ?? ''),
          timeEpoch: Number(h.time_epoch ?? 0),
          tempC: Number(h.temp_c ?? 0),
          tempF: Number(h.temp_f ?? cToF(Number(h.temp_c ?? 0))),
          feelsLikeC: Number(h.feelslike_c ?? h.temp_c ?? 0),
          feelsLikeF: Number(h.feelslike_f ?? h.temp_f ?? 0),
          isDay: Boolean(h.is_day),
          conditionText: String(h.condition?.text ?? 'Clear'),
          conditionCategory: mapWeatherApiCodeToCategory(
            Number(h.condition?.code ?? 1000),
            String(h.condition?.text ?? '')
          ),
          windKph: Number(h.wind_kph ?? 0),
          windMph: Number(h.wind_mph ?? 0),
          humidity: Number(h.humidity ?? 0),
          chanceOfRain: Math.max(
            Number(h.chance_of_rain ?? 0),
            Number(h.chance_of_snow ?? 0)
          ),
          precipMm: Number(h.precip_mm ?? 0),
          uv: Number(h.uv ?? 0),
        })
      );

      return {
        date: String(fd.date ?? ''),
        dateEpoch: Number(fd.date_epoch ?? 0),
        maxTempC: Number(fd.day?.maxtemp_c ?? 0),
        maxTempF: Number(fd.day?.maxtemp_f ?? 0),
        minTempC: Number(fd.day?.mintemp_c ?? 0),
        minTempF: Number(fd.day?.mintemp_f ?? 0),
        avgTempC: Number(fd.day?.avgtemp_c ?? 0),
        avgTempF: Number(fd.day?.avgtemp_f ?? 0),
        avgHumidity: Number(fd.day?.avghumidity ?? 0),
        maxWindKph: Number(fd.day?.maxwind_kph ?? 0),
        maxWindMph: Number(fd.day?.maxwind_mph ?? 0),
        totalPrecipMm: Number(fd.day?.totalprecip_mm ?? 0),
        chanceOfRain: Math.max(
          Number(fd.day?.daily_chance_of_rain ?? 0),
          Number(fd.day?.daily_chance_of_snow ?? 0)
        ),
        uv: Number(fd.day?.uv ?? 0),
        conditionText: String(fd.day?.condition?.text ?? 'Clear'),
        conditionCategory: mapWeatherApiCodeToCategory(
          Number(fd.day?.condition?.code ?? 1000),
          String(fd.day?.condition?.text ?? '')
        ),
        sunrise: String(fd.astro?.sunrise ?? '06:30 AM'),
        sunset: String(fd.astro?.sunset ?? '06:30 PM'),
        moonPhase: String(fd.astro?.moon_phase ?? 'Waxing Crescent'),
        hours,
      };
    }
  );

  const rawAlerts = data.alerts?.alert ?? [];
  const alerts = Array.isArray(rawAlerts)
    ? rawAlerts.slice(0, 3).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (a: any) => ({
          headline: String(a.headline ?? a.event ?? 'Weather Advisory'),
          severity: String(a.severity ?? 'Advisory'),
          event: String(a.event ?? 'Advisory'),
          effective: String(a.effective ?? ''),
          expires: String(a.expires ?? ''),
          desc: String(a.desc ?? ''),
        })
      )
    : [];

  return {
    provider: 'weatherapi',
    apiKeyConfigured: true,
    location: {
      name: String(data.location?.name ?? 'Unknown'),
      region: String(data.location?.region ?? ''),
      country: String(data.location?.country ?? ''),
      lat: Number(data.location?.lat ?? 0),
      lon: Number(data.location?.lon ?? 0),
      tzId: String(data.location?.tz_id ?? 'UTC'),
      localtime: String(data.location?.localtime ?? ''),
      localtimeEpoch: Number(data.location?.localtime_epoch ?? Math.floor(Date.now() / 1000)),
    },
    current: {
      tempC: Number(data.current.temp_c),
      tempF: Number(data.current.temp_f),
      feelsLikeC: Number(data.current.feelslike_c),
      feelsLikeF: Number(data.current.feelslike_f),
      dewPointC: currentDewC,
      dewPointF: cToF(currentDewC),
      isDay: Boolean(data.current.is_day),
      conditionText: String(data.current.condition?.text ?? 'Clear'),
      conditionCategory: mapWeatherApiCodeToCategory(
        Number(data.current.condition?.code ?? 1000),
        String(data.current.condition?.text ?? '')
      ),
      windKph: Number(data.current.wind_kph ?? 0),
      windMph: Number(data.current.wind_mph ?? 0),
      gustKph: Number(data.current.gust_kph ?? data.current.wind_kph ?? 0),
      gustMph: Number(data.current.gust_mph ?? data.current.wind_mph ?? 0),
      windDegree: Number(data.current.wind_degree ?? 0),
      windDir: String(data.current.wind_dir ?? 'N'),
      pressureMb: Number(data.current.pressure_mb ?? 1013),
      pressureIn: Number(data.current.pressure_in ?? 29.92),
      precipMm: Number(data.current.precip_mm ?? 0),
      humidity: Number(data.current.humidity ?? 0),
      cloud: Number(data.current.cloud ?? 0),
      visKm: Number(data.current.vis_km ?? 10),
      visMiles: Number(data.current.vis_miles ?? 6.2),
      uv: Number(data.current.uv ?? 0),
      airQualityIndex:
        typeof data.current.air_quality?.['us-epa-index'] === 'number'
          ? data.current.air_quality['us-epa-index']
          : null,
      pm25:
        typeof data.current.air_quality?.pm2_5 === 'number'
          ? Number(data.current.air_quality.pm2_5.toFixed(1))
          : null,
      lastUpdated: String(data.current.last_updated ?? ''),
    },
    forecast,
    alerts,
  };
}

interface ResolvedPlace {
  name: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
}

async function resolveFallbackLocation(query: string, clientIp: string | null): Promise<ResolvedPlace> {
  if (COORD_QUERY_REGEX.test(query)) {
    const [latStr, lonStr] = query.split(',');
    const lat = Number(latStr.trim());
    const lon = Number(lonStr.trim());
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return {
        name: `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
        region: 'GPS Coordinates',
        country: '',
        lat,
        lon,
      };
    }
  }

  if (query !== 'auto:ip' && !IPV4_REGEX.test(query)) {
    const geoUrl = new URL(OPEN_METEO_GEO_BASE);
    geoUrl.searchParams.set('name', query);
    geoUrl.searchParams.set('count', '1');
    geoUrl.searchParams.set('language', 'en');
    geoUrl.searchParams.set('format', 'json');
    const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(6000) });
    if (geoRes.ok) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const geoData = (await geoRes.json()) as any;
      const first = geoData.results?.[0];
      if (first) {
        return {
          name: String(first.name),
          region: String(first.admin1 ?? ''),
          country: String(first.country ?? ''),
          lat: Number(first.latitude),
          lon: Number(first.longitude),
        };
      }
    }
    throw new Error(`No matching location found for "${query}".`);
  }

  // Resolve approximate location via IP if available
  try {
    const ipPath = clientIp && isPublicIpv4(clientIp) ? `/${clientIp}` : '/';
    const ipUrl = new URL(`https://ipwho.is${ipPath}`);
    const ipRes = await fetch(ipUrl, { signal: AbortSignal.timeout(4000) });
    if (ipRes.ok) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ipData = (await ipRes.json()) as any;
      if (ipData?.success && typeof ipData.latitude === 'number' && typeof ipData.longitude === 'number') {
        return {
          name: String(ipData.city || 'San Francisco'),
          region: String(ipData.region || ''),
          country: String(ipData.country || ''),
          lat: ipData.latitude,
          lon: ipData.longitude,
        };
      }
    }
  } catch {
    // fallback below
  }

  return {
    name: 'San Francisco',
    region: 'California',
    country: 'United States',
    lat: 37.7749,
    lon: -122.4194,
  };
}

async function fetchFromOpenMeteoFallback(
  query: string,
  days: number,
  clientIp: string | null
): Promise<WeatherResponse> {
  const place = await resolveFallbackLocation(query, clientIp);

  const url = new URL(OPEN_METEO_FORECAST_BASE);
  url.searchParams.set('latitude', String(place.lat));
  url.searchParams.set('longitude', String(place.lon));
  url.searchParams.set(
    'current',
    [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'precipitation',
      'weather_code',
      'cloud_cover',
      'surface_pressure',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
    ].join(',')
  );
  url.searchParams.set(
    'hourly',
    [
      'temperature_2m',
      'apparent_temperature',
      'relative_humidity_2m',
      'precipitation_probability',
      'precipitation',
      'weather_code',
      'wind_speed_10m',
      'uv_index',
      'visibility',
      'is_day',
    ].join(',')
  );
  url.searchParams.set(
    'daily',
    [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'sunrise',
      'sunset',
      'uv_index_max',
      'precipitation_sum',
      'precipitation_probability_max',
      'wind_speed_10m_max',
    ].join(',')
  );
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', String(days));

  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error('Unable to reach fallback meteorological service.');
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = (await res.json()) as any;
  const cur = data.current;
  const curWmo = mapWmoCode(Number(cur.weather_code ?? 0));
  const tempC = Number(cur.temperature_2m ?? 0);
  const feelsC = Number(cur.apparent_temperature ?? tempC);
  const humidity = Number(cur.relative_humidity_2m ?? 50);
  const dewPointC = computeDewPointC(tempC, humidity);
  const windKph = Number(cur.wind_speed_10m ?? 0);
  const gustKph = Number(cur.wind_gusts_10m ?? windKph);
  const windDegree = Number(cur.wind_direction_10m ?? 0);
  const pressureMb = Number(cur.surface_pressure ?? 1013);

  // Find current hour index for UV & visibility
  const hourlyTimes: string[] = data.hourly?.time ?? [];
  const currentHourPrefix = String(cur.time ?? '').slice(0, 13);
  const curHourIdx = Math.max(
    0,
    hourlyTimes.findIndex((t) => t.startsWith(currentHourPrefix))
  );
  const curVisMeters = Number(data.hourly?.visibility?.[curHourIdx] ?? 10000);
  const curUv = Number(data.hourly?.uv_index?.[curHourIdx] ?? 0);

  const forecast: WeatherForecastDay[] = (data.daily?.time ?? []).map(
    (dateStr: string, dayIdx: number): WeatherForecastDay => {
      const dayWmo = mapWmoCode(Number(data.daily.weather_code?.[dayIdx] ?? 0));
      const hours: WeatherHour[] = [];

      for (let i = 0; i < hourlyTimes.length; i += 1) {
        if (!hourlyTimes[i].startsWith(dateStr)) continue;
        const hWmo = mapWmoCode(Number(data.hourly.weather_code?.[i] ?? 0));
        const hTempC = Number(data.hourly.temperature_2m?.[i] ?? tempC);
        const hFeelsC = Number(data.hourly.apparent_temperature?.[i] ?? hTempC);
        const hWindKph = Number(data.hourly.wind_speed_10m?.[i] ?? 0);
        const formattedTime = hourlyTimes[i].replace('T', ' ');
        hours.push({
          time: formattedTime,
          timeEpoch: Math.floor(new Date(hourlyTimes[i]).getTime() / 1000),
          tempC: hTempC,
          tempF: cToF(hTempC),
          feelsLikeC: hFeelsC,
          feelsLikeF: cToF(hFeelsC),
          isDay: Boolean(data.hourly.is_day?.[i] ?? 1),
          conditionText: hWmo.text,
          conditionCategory: hWmo.category,
          windKph: hWindKph,
          windMph: kphToMph(hWindKph),
          humidity: Number(data.hourly.relative_humidity_2m?.[i] ?? humidity),
          chanceOfRain: Number(data.hourly.precipitation_probability?.[i] ?? 0),
          precipMm: Number(data.hourly.precipitation?.[i] ?? 0),
          uv: Number(data.hourly.uv_index?.[i] ?? 0),
        });
      }

      const maxC = Number(data.daily.temperature_2m_max?.[dayIdx] ?? tempC);
      const minC = Number(data.daily.temperature_2m_min?.[dayIdx] ?? tempC);
      const avgC = Number(((maxC + minC) / 2).toFixed(1));
      const maxWind = Number(data.daily.wind_speed_10m_max?.[dayIdx] ?? windKph);
      const avgHum =
        hours.length > 0
          ? Math.round(hours.reduce((acc, h) => acc + h.humidity, 0) / hours.length)
          : humidity;

      return {
        date: dateStr,
        dateEpoch: Math.floor(new Date(`${dateStr}T12:00:00Z`).getTime() / 1000),
        maxTempC: maxC,
        maxTempF: cToF(maxC),
        minTempC: minC,
        minTempF: cToF(minC),
        avgTempC: avgC,
        avgTempF: cToF(avgC),
        avgHumidity: avgHum,
        maxWindKph: maxWind,
        maxWindMph: kphToMph(maxWind),
        totalPrecipMm: Number(data.daily.precipitation_sum?.[dayIdx] ?? 0),
        chanceOfRain: Number(data.daily.precipitation_probability_max?.[dayIdx] ?? 0),
        uv: Number(data.daily.uv_index_max?.[dayIdx] ?? 0),
        conditionText: dayWmo.text,
        conditionCategory: dayWmo.category,
        sunrise: formatClock12h(String(data.daily.sunrise?.[dayIdx] ?? '')),
        sunset: formatClock12h(String(data.daily.sunset?.[dayIdx] ?? '')),
        moonPhase: 'Lunar cycle',
        hours,
      };
    }
  );

  const localtime = String(cur.time ?? '').replace('T', ' ');
  const visKm = Number((curVisMeters / 1000).toFixed(1));

  return {
    provider: 'open-meteo',
    apiKeyConfigured: false,
    location: {
      name: place.name,
      region: place.region,
      country: place.country,
      lat: place.lat,
      lon: place.lon,
      tzId: String(data.timezone ?? 'UTC'),
      localtime,
      localtimeEpoch: Math.floor(Date.now() / 1000),
    },
    current: {
      tempC,
      tempF: cToF(tempC),
      feelsLikeC: feelsC,
      feelsLikeF: cToF(feelsC),
      dewPointC,
      dewPointF: cToF(dewPointC),
      isDay: Boolean(cur.is_day),
      conditionText: curWmo.text,
      conditionCategory: curWmo.category,
      windKph,
      windMph: kphToMph(windKph),
      gustKph,
      gustMph: kphToMph(gustKph),
      windDegree,
      windDir: degreeToCompass(windDegree),
      pressureMb: Math.round(pressureMb),
      pressureIn: mbToInHg(pressureMb),
      precipMm: Number(cur.precipitation ?? 0),
      humidity,
      cloud: Number(cur.cloud_cover ?? 0),
      visKm,
      visMiles: kmToMiles(visKm),
      uv: Number(curUv.toFixed(1)),
      airQualityIndex: null,
      pm25: null,
      lastUpdated: localtime,
    },
    forecast,
    alerts: [],
  };
}

async function searchLocations(query: string): Promise<SearchLocationResult[]> {
  const apiKey = getConfiguredWeatherApiKey();
  if (apiKey) {
    const url = new URL(`${WEATHERAPI_BASE}/search.json`);
    url.searchParams.set('key', apiKey);
    url.searchParams.set('q', query);
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const list = (await res.json()) as any[];
      if (Array.isArray(list)) {
        return list.slice(0, 6).map((item) => ({
          id: `${item.lat},${item.lon}`,
          name: String(item.name ?? ''),
          region: String(item.region ?? ''),
          country: String(item.country ?? ''),
          lat: Number(item.lat ?? 0),
          lon: Number(item.lon ?? 0),
          query: `${item.lat},${item.lon}`,
        }));
      }
    }
  }

  const geoUrl = new URL(OPEN_METEO_GEO_BASE);
  geoUrl.searchParams.set('name', query);
  geoUrl.searchParams.set('count', '6');
  geoUrl.searchParams.set('language', 'en');
  geoUrl.searchParams.set('format', 'json');
  const res = await fetch(geoUrl, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) return [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = (await res.json()) as any;
  const results = Array.isArray(data.results) ? data.results : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return results.map((item: any) => ({
    id: `${item.latitude},${item.longitude}`,
    name: String(item.name ?? ''),
    region: String(item.admin1 ?? ''),
    country: String(item.country ?? ''),
    lat: Number(item.latitude ?? 0),
    lon: Number(item.longitude ?? 0),
    query: `${item.latitude},${item.longitude}`,
  }));
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.get('/api/weather/forecast', async (req: Request, res: Response) => {
    const q = sanitizeQuery(req.query.q, 'auto:ip');
    if (!q) {
      res.status(400).json({ error: 'Invalid location query.' });
      return;
    }
    const days = clampDays(req.query.days);
    const clientIp = extractClientIp(req);
    const apiKey = getConfiguredWeatherApiKey();

    try {
      let payload: WeatherResponse;
      if (apiKey) {
        const resolvedQuery = q === 'auto:ip' && clientIp ? clientIp : q;
        payload = await fetchFromWeatherApi(apiKey, resolvedQuery, days);
      } else {
        payload = await fetchFromOpenMeteoFallback(q, days, clientIp);
      }
      res.setHeader('Cache-Control', 'private, max-age=180');
      res.json(payload);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message.replace(/key=[^&\s]+/gi, 'key=[redacted]')
          : 'Failed to load forecast.';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/weather/search', async (req: Request, res: Response) => {
    const q = sanitizeQuery(req.query.q, '');
    if (!q || q.length < 2) {
      res.json({ results: [] });
      return;
    }
    try {
      const results = await searchLocations(q);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.json({ results });
    } catch {
      res.status(502).json({ results: [], error: 'Location search temporarily unavailable.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aether Weather server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Server startup failed:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
