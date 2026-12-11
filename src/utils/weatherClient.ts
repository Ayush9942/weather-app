import type {
  SearchLocationResult,
  WeatherCategory,
  WeatherForecastDay,
  WeatherHour,
  WeatherResponse,
} from '../types/weather.ts';

const OPEN_METEO_FORECAST_BASE = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_GEO_BASE = 'https://geocoding-api.open-meteo.com/v1/search';
const COORD_QUERY_REGEX = /^-?\d{1,2}(?:\.\d+)?,\s*-?\d{1,3}(?:\.\d+)?$/;

export interface ForecastResult extends WeatherResponse {
  staticHostMode?: boolean;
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

interface ResolvedPlace {
  name: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
}

async function resolvePlaceClientSide(query: string): Promise<ResolvedPlace> {
  const trimmed = query.trim().slice(0, 100);

  if (COORD_QUERY_REGEX.test(trimmed)) {
    const [latStr, lonStr] = trimmed.split(',');
    const lat = Number(latStr.trim());
    const lon = Number(lonStr.trim());
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180
    ) {
      return {
        name: `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
        region: 'GPS Coordinates',
        country: '',
        lat,
        lon,
      };
    }
  }

  if (trimmed && trimmed !== 'auto:ip') {
    const geoUrl = new URL(OPEN_METEO_GEO_BASE);
    geoUrl.searchParams.set('name', trimmed);
    geoUrl.searchParams.set('count', '1');
    geoUrl.searchParams.set('language', 'en');
    geoUrl.searchParams.set('format', 'json');
    const geoRes = await fetch(geoUrl.toString());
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
    throw new Error(`No matching location found for "${trimmed}".`);
  }

  try {
    const ipRes = await fetch('https://ipwho.is/');
    if (ipRes.ok) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ipData = (await ipRes.json()) as any;
      if (
        ipData?.success &&
        typeof ipData.latitude === 'number' &&
        typeof ipData.longitude === 'number'
      ) {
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
    // Fall back to default location below
  }

  return {
    name: 'San Francisco',
    region: 'California',
    country: 'United States',
    lat: 37.7749,
    lon: -122.4194,
  };
}

async function fetchForecastDirect(query: string, days: number): Promise<ForecastResult> {
  const place = await resolvePlaceClientSide(query);
  const clampedDays = Math.max(1, Math.min(3, Math.round(days)));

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
  url.searchParams.set('forecast_days', String(clampedDays));

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error('Unable to reach weather service.');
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
        hours.push({
          time: hourlyTimes[i].replace('T', ' '),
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
    staticHostMode: true,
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

export async function fetchForecast(query: string, days = 3): Promise<ForecastResult> {
  try {
    const res = await fetch(
      `/api/weather/forecast?q=${encodeURIComponent(query)}&days=${encodeURIComponent(String(days))}`
    );
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const body = (await res.json()) as ForecastResult & { error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'Could not retrieve weather data.');
      }
      return body;
    }
    // Non-JSON response (e.g. GitHub Pages static 404 HTML) -> fall back to client-side Open-Meteo
  } catch (err) {
    // Re-throw explicit API errors from our backend; otherwise fall back on network/static-host failure
    if (err instanceof Error && err.message !== 'Failed to fetch' && !err.message.includes('JSON')) {
      throw err;
    }
  }

  return fetchForecastDirect(query, days);
}

export async function searchCities(
  query: string,
  signal?: AbortSignal
): Promise<SearchLocationResult[]> {
  const trimmed = query.trim().slice(0, 80);
  if (trimmed.length < 2) return [];

  try {
    const res = await fetch(`/api/weather/search?q=${encodeURIComponent(trimmed)}`, {
      signal,
    });
    const contentType = res.headers.get('content-type') ?? '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { results?: SearchLocationResult[] };
      return data.results ?? [];
    }
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
  }

  // Static host fallback (GitHub Pages): Open-Meteo Geocoding API
  const geoUrl = new URL(OPEN_METEO_GEO_BASE);
  geoUrl.searchParams.set('name', trimmed);
  geoUrl.searchParams.set('count', '6');
  geoUrl.searchParams.set('language', 'en');
  geoUrl.searchParams.set('format', 'json');
  const geoRes = await fetch(geoUrl.toString(), { signal });
  if (!geoRes.ok) return [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const geoData = (await geoRes.json()) as any;
  const results = Array.isArray(geoData.results) ? geoData.results : [];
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
