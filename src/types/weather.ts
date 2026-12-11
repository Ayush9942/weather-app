export type TemperatureUnit = 'c' | 'f';

export type WeatherCategory =
  | 'clear'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'storm'
  | 'snow';

export interface WeatherLocation {
  name: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  tzId: string;
  localtime: string;
  localtimeEpoch: number;
}

export interface WeatherCurrent {
  tempC: number;
  tempF: number;
  feelsLikeC: number;
  feelsLikeF: number;
  dewPointC: number;
  dewPointF: number;
  isDay: boolean;
  conditionText: string;
  conditionCategory: WeatherCategory;
  windKph: number;
  windMph: number;
  gustKph: number;
  gustMph: number;
  windDegree: number;
  windDir: string;
  pressureMb: number;
  pressureIn: number;
  precipMm: number;
  humidity: number;
  cloud: number;
  visKm: number;
  visMiles: number;
  uv: number;
  airQualityIndex: number | null;
  pm25: number | null;
  lastUpdated: string;
}

export interface WeatherHour {
  time: string;
  timeEpoch: number;
  tempC: number;
  tempF: number;
  feelsLikeC: number;
  feelsLikeF: number;
  isDay: boolean;
  conditionText: string;
  conditionCategory: WeatherCategory;
  windKph: number;
  windMph: number;
  humidity: number;
  chanceOfRain: number;
  precipMm: number;
  uv: number;
}

export interface WeatherForecastDay {
  date: string;
  dateEpoch: number;
  maxTempC: number;
  maxTempF: number;
  minTempC: number;
  minTempF: number;
  avgTempC: number;
  avgTempF: number;
  avgHumidity: number;
  maxWindKph: number;
  maxWindMph: number;
  totalPrecipMm: number;
  chanceOfRain: number;
  uv: number;
  conditionText: string;
  conditionCategory: WeatherCategory;
  sunrise: string;
  sunset: string;
  moonPhase: string;
  hours: WeatherHour[];
}

export interface WeatherAlert {
  headline: string;
  severity: string;
  event: string;
  effective: string;
  expires: string;
  desc: string;
}

export interface WeatherResponse {
  provider: 'weatherapi' | 'open-meteo';
  apiKeyConfigured: boolean;
  location: WeatherLocation;
  current: WeatherCurrent;
  forecast: WeatherForecastDay[];
  alerts: WeatherAlert[];
}

export interface SearchLocationResult {
  id: string;
  name: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  query: string;
}

export interface SavedLocation {
  id: string;
  name: string;
  region: string;
  country: string;
  query: string;
}
