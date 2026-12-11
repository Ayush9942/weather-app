import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Clock,
  CloudSun,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { AtmosphericInstruments } from './components/AtmosphericInstruments.tsx';
import { ForecastList } from './components/ForecastList.tsx';
import { HourlyTimeline } from './components/HourlyTimeline.tsx';
import { SearchSheet } from './components/SearchSheet.tsx';
import { WeatherGlyph } from './components/WeatherGlyph.tsx';
import { WeatherTools } from './components/WeatherTools.tsx';
import type {
  SavedLocation,
  TemperatureUnit,
  WeatherResponse,
} from './types/weather.ts';
import {
  formatDayLabel,
  formatLocalTime,
  formatTemp,
  formatWind,
  getAmbientGradient,
} from './utils/weatherFormat.ts';

type ActiveSection = 'overview' | 'hourly' | 'tools' | 'locations';

interface PlaceLabelOverride {
  name: string;
  region: string;
  country: string;
}

const STORAGE_UNIT_KEY = 'aether_weather_unit';
const STORAGE_SAVED_KEY = 'aether_saved_locations';
const STORAGE_LAST_QUERY_KEY = 'aether_last_query';

function readStoredUnit(): TemperatureUnit {
  try {
    const val = window.localStorage.getItem(STORAGE_UNIT_KEY);
    return val === 'f' ? 'f' : 'c';
  } catch {
    return 'c';
  }
}

function readSavedLocations(): SavedLocation[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedLocation =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.query === 'string'
    );
  } catch {
    return [];
  }
}

function readLastQuery(): string {
  try {
    return window.localStorage.getItem(STORAGE_LAST_QUERY_KEY) || 'auto:ip';
  } catch {
    return 'auto:ip';
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('overview');
  const [unit, setUnit] = useState<TemperatureUnit>(readStoredUnit);
  const [query, setQuery] = useState<string>(readLastQuery);
  const [labelOverride, setLabelOverride] = useState<PlaceLabelOverride | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(0);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [savedLocations, setSavedLocations] = useState<SavedLocation[]>(readSavedLocations);
  const [savedSnapshots, setSavedSnapshots] = useState<
    Record<string, { tempC: number; tempF: number; conditionText: string; category: WeatherResponse['current']['conditionCategory']; isDay: boolean }>
  >({});

  const fetchWeather = useCallback(
    async (targetQuery: string, isBackgroundRefresh = false) => {
      if (isBackgroundRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await fetch(
          `/api/weather/forecast?q=${encodeURIComponent(targetQuery)}&days=3`
        );
        const body = (await res.json()) as WeatherResponse & { error?: string };
        if (!res.ok) {
          throw new Error(body.error || 'Could not retrieve weather data.');
        }
        setWeather(body);
        setSelectedDayIndex(0);
        try {
          window.localStorage.setItem(STORAGE_LAST_QUERY_KEY, targetQuery);
        } catch {
          // ignore storage errors
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load forecast.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchWeather(query);
  }, [fetchWeather, query]);

  // Persist unit preference
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_UNIT_KEY, unit);
    } catch {
      // ignore storage errors
    }
  }, [unit]);

  // Persist saved locations
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(savedLocations));
    } catch {
      // ignore storage errors
    }
  }, [savedLocations]);

  // Keyboard shortcut: "/" or Cmd/Ctrl+K opens search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load live summaries for saved locations when visiting Locations tab
  useEffect(() => {
    if (activeSection !== 'locations' || savedLocations.length === 0) return;
    let cancelled = false;

    const loadSnapshots = async () => {
      const entries = await Promise.all(
        savedLocations.map(async (loc) => {
          try {
            const res = await fetch(
              `/api/weather/forecast?q=${encodeURIComponent(loc.query)}&days=1`
            );
            if (!res.ok) return null;
            const data = (await res.json()) as WeatherResponse;
            return [
              loc.id,
              {
                tempC: data.current.tempC,
                tempF: data.current.tempF,
                conditionText: data.current.conditionText,
                category: data.current.conditionCategory,
                isDay: data.current.isDay,
              },
            ] as const;
          } catch {
            return null;
          }
        })
      );

      if (cancelled) return;
      const next: typeof savedSnapshots = {};
      for (const entry of entries) {
        if (entry) next[entry[0]] = entry[1];
      }
      setSavedSnapshots((prev) => ({ ...prev, ...next }));
    };

    void loadSnapshots();
    return () => {
      cancelled = true;
    };
  }, [activeSection, savedLocations]);

  const handleSelectLocation = (
    nextQuery: string,
    override?: PlaceLabelOverride
  ) => {
    setLabelOverride(override ?? null);
    setQuery(nextQuery);
    if (activeSection === 'locations') {
      setActiveSection('overview');
    }
  };

  const handleUseGps = () => {
    if (!('geolocation' in navigator)) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const coords = `${pos.coords.latitude.toFixed(4)},${pos.coords.longitude.toFixed(4)}`;
        setLabelOverride(null);
        setQuery(coords);
      },
      () => {
        setGpsLoading(false);
        setError('Location permission denied. Use Search City to pick a place.');
      },
      { timeout: 8000 }
    );
  };

  const displayLocation = useMemo(() => {
    if (!weather) return null;
    if (
      labelOverride &&
      (weather.location.region === 'GPS Coordinates' || weather.provider === 'open-meteo')
    ) {
      return {
        ...weather.location,
        name: labelOverride.name,
        region: labelOverride.region,
        country: labelOverride.country,
      };
    }
    return weather.location;
  }, [weather, labelOverride]);

  const currentLocId = displayLocation
    ? `${displayLocation.lat.toFixed(2)},${displayLocation.lon.toFixed(2)}`
    : '';

  const isSaved = savedLocations.some((item) => item.id === currentLocId);

  const toggleSaveLocation = () => {
    if (!displayLocation) return;
    if (isSaved) {
      setSavedLocations((prev) => prev.filter((item) => item.id !== currentLocId));
    } else {
      const next: SavedLocation = {
        id: currentLocId,
        name: displayLocation.name,
        region: displayLocation.region,
        country: displayLocation.country,
        query: `${displayLocation.lat.toFixed(4)},${displayLocation.lon.toFixed(4)}`,
      };
      setSavedLocations((prev) => [next, ...prev.slice(0, 9)]);
    }
  };

  // Next 24 hours from current time (for Today) or full 24h for selected forecast day
  const hourlySlice = useMemo(() => {
    if (!weather || weather.forecast.length === 0) return [];
    if (selectedDayIndex === 0) {
      const allHours = weather.forecast.flatMap((d) => d.hours);
      const nowEpoch = weather.location.localtimeEpoch;
      const startIdx = allHours.findIndex((h) => h.timeEpoch >= nowEpoch - 3500);
      if (startIdx >= 0) {
        return allHours.slice(startIdx, startIdx + 24);
      }
      return weather.forecast[0].hours;
    }
    return weather.forecast[selectedDayIndex]?.hours ?? [];
  }, [weather, selectedDayIndex]);

  const ambientStyle = useMemo(() => {
    if (!weather) {
      return {
        backgroundImage:
          'radial-gradient(ellipse 80% 55% at 50% -10%, rgba(92, 128, 184, 0.18), transparent 70%)',
      };
    }
    return {
      backgroundImage: getAmbientGradient(
        weather.current.conditionCategory,
        weather.current.isDay
      ),
    };
  }, [weather]);

  const navItems: { id: ActiveSection; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'hourly', label: 'Hourly' },
    { id: 'tools', label: 'Tools' },
    { id: 'locations', label: 'Locations' },
  ];

  const todayForecast = weather?.forecast[0];

  return (
    <div
      className="min-h-dvh bg-[#0B0E14] text-[#E6ECF5] transition-[background-image] duration-500 pb-24 md:pb-14"
      style={ambientStyle}
    >
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#0B0E14]/75 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveSection('overview')}
            className="font-display text-xl font-semibold tracking-tight text-[#E6ECF5] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Aether
          </button>

          {/* Zone 2: 4 Single-line Text Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                    active ? 'text-[#E6ECF5]' : 'text-[#9BA7B8] hover:text-[#E6ECF5]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-[21px] h-[2px] rounded-full bg-[#A8C7FA]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#A8C7FA] hover:bg-[#BED6FC] text-[#062E6F] text-xs font-semibold transition-colors duration-150 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              Search City
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 sm:px-8 pt-6 sm:pt-8 space-y-6">
        {/* Subtle informational notice when WEATHER_API_KEY secret is not yet added */}
        {weather && !weather.apiKeyConfigured && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-5 py-3 rounded-[20px] bg-white/[0.04] border border-white/[0.08] text-xs text-[#C4CFE0]">
            <span>
              Using live fallback weather feed. Add{' '}
              <code className="font-mono text-[#A8C7FA]">WEATHER_API_KEY</code> in AI Studio
              Secrets to connect your WeatherAPI account.
            </span>
            <span className="font-mono text-[#7E8C9F] whitespace-nowrap">
              Server-side secret ready
            </span>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="m3-glass rounded-[24px] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-rose-400/25"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-[#E6ECF5]">Unable to update weather</p>
                <p className="text-xs text-[#9BA7B8] mt-0.5">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void fetchWeather(query)}
              className="min-h-[40px] px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-[#E6ECF5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && !weather && (
          <div className="space-y-6 animate-pulse">
            <div className="m3-glass rounded-[28px] p-8 h-[280px]" />
            <div className="m3-glass rounded-[28px] p-7 h-[240px]" />
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              <div className="m3-glass rounded-[28px] h-[228px]" />
              <div className="m3-glass rounded-[28px] h-[228px]" />
              <div className="m3-glass rounded-[28px] h-[228px]" />
              <div className="m3-glass rounded-[28px] h-[228px]" />
            </div>
          </div>
        )}

        {/* Active Weather Content */}
        {weather && displayLocation && (
          <>
            {/* Workspace Control Strip (Unit Toggle, Locate, Save, Refresh) */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#9BA7B8]">
                <span className="text-sm font-medium text-[#E6ECF5] inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#A8C7FA]" aria-hidden="true" />
                  {displayLocation.name}
                </span>
                {(displayLocation.region || displayLocation.country) && (
                  <>
                    <span aria-hidden="true" className="text-white/25">
                      ·
                    </span>
                    <span>
                      {[displayLocation.region, displayLocation.country]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </>
                )}
                <span aria-hidden="true" className="text-white/25">
                  ·
                </span>
                <span className="font-mono tabular-nums">
                  {formatLocalTime(displayLocation.localtime)}
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Segmented °C / °F Control */}
                <div
                  role="group"
                  aria-label="Temperature unit"
                  className="inline-flex items-center p-1 rounded-full bg-white/[0.06] border border-white/[0.08]"
                >
                  <button
                    type="button"
                    onClick={() => setUnit('c')}
                    aria-pressed={unit === 'c'}
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-colors duration-150 cursor-pointer ${
                      unit === 'c'
                        ? 'bg-[#A8C7FA]/20 text-[#A8C7FA]'
                        : 'text-[#9BA7B8] hover:text-[#E6ECF5]'
                    }`}
                  >
                    °C
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnit('f')}
                    aria-pressed={unit === 'f'}
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-colors duration-150 cursor-pointer ${
                      unit === 'f'
                        ? 'bg-[#A8C7FA]/20 text-[#A8C7FA]'
                        : 'text-[#9BA7B8] hover:text-[#E6ECF5]'
                    }`}
                  >
                    °F
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleUseGps}
                  disabled={gpsLoading}
                  className="min-h-[42px] px-3.5 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-[#C4CFE0] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <LocateFixed className="w-3.5 h-3.5 text-[#A8C7FA]" aria-hidden="true" />
                  {gpsLoading ? 'Locating...' : 'Locate'}
                </button>

                <button
                  type="button"
                  onClick={toggleSaveLocation}
                  className={`min-h-[42px] px-3.5 py-2 rounded-full text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    isSaved
                      ? 'bg-[#A8C7FA]/16 text-[#A8C7FA]'
                      : 'bg-white/[0.05] hover:bg-white/[0.1] text-[#C4CFE0]'
                  }`}
                >
                  {isSaved ? (
                    <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {isSaved ? 'Saved' : 'Save'}
                </button>

                <button
                  type="button"
                  onClick={() => void fetchWeather(query, true)}
                  disabled={refreshing}
                  aria-label="Refresh weather"
                  className="min-h-[42px] min-w-[42px] rounded-full bg-white/[0.05] hover:bg-white/[0.1] text-[#C4CFE0] transition-colors inline-flex items-center justify-center cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${refreshing ? 'animate-spin text-[#A8C7FA]' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {/* Weather Alerts (if active from WeatherAPI) */}
            {weather.alerts.length > 0 && activeSection === 'overview' && (
              <div className="m3-glass rounded-[24px] px-6 py-4 border-amber-400/25 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs leading-relaxed">
                  <span className="font-medium text-amber-200">{weather.alerts[0].event}</span>
                  <span className="text-white/30 mx-2">·</span>
                  <span className="text-[#C4CFE0]">{weather.alerts[0].headline}</span>
                </div>
              </div>
            )}

            {/* OVERVIEW SECTION */}
            {activeSection === 'overview' && (
              <div className="space-y-6">
                {/* Hero Reading (Single Dominant Focal Anchor) */}
                <section className="m3-glass rounded-[32px] p-7 sm:p-10">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    {/* Left: Dominant Temperature & Condition */}
                    <div className="lg:col-span-7 flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-8">
                      <WeatherGlyph
                        category={weather.current.conditionCategory}
                        isDay={weather.current.isDay}
                        size={96}
                        className="shrink-0"
                      />
                      <div>
                        <div className="flex items-start gap-3">
                          <h1 className="font-display text-[clamp(4.25rem,8vw,6.25rem)] font-light leading-none tracking-[-0.04em] tabular-nums text-[#E6ECF5]">
                            {formatTemp(weather.current.tempC, weather.current.tempF, unit)}
                          </h1>
                        </div>
                        <p className="font-display text-xl sm:text-2xl font-normal text-[#E6ECF5] mt-2">
                          {weather.current.conditionText}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#9BA7B8] font-mono tabular-nums">
                          <span>
                            Feels like{' '}
                            <span className="text-[#E6ECF5]">
                              {formatTemp(
                                weather.current.feelsLikeC,
                                weather.current.feelsLikeF,
                                unit
                              )}
                            </span>
                          </span>
                          {todayForecast && (
                            <>
                              <span aria-hidden="true" className="text-white/25">
                                ·
                              </span>
                              <span>
                                High{' '}
                                <span className="text-[#E6ECF5]">
                                  {formatTemp(
                                    todayForecast.maxTempC,
                                    todayForecast.maxTempF,
                                    unit
                                  )}
                                </span>
                              </span>
                              <span aria-hidden="true" className="text-white/25">
                                ·
                              </span>
                              <span>
                                Low{' '}
                                <span className="text-[#E6ECF5]">
                                  {formatTemp(
                                    todayForecast.minTempC,
                                    todayForecast.minTempF,
                                    unit
                                  )}
                                </span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Clean Unboxed Atmospheric Summary List */}
                    <div className="lg:col-span-5 lg:border-l lg:border-white/[0.08] lg:pl-8 divide-y divide-white/[0.06]">
                      <div className="py-3 flex items-baseline justify-between gap-4">
                        <span className="text-xs text-[#9BA7B8]">Precipitation chance</span>
                        <span className="font-mono text-sm tabular-nums text-[#7FCFFF]">
                          {todayForecast?.chanceOfRain ?? 0}%
                        </span>
                      </div>
                      <div className="py-3 flex items-baseline justify-between gap-4">
                        <span className="text-xs text-[#9BA7B8]">Wind & direction</span>
                        <span className="font-mono text-sm tabular-nums text-[#E6ECF5]">
                          {formatWind(weather.current.windKph, weather.current.windMph, unit)} ·{' '}
                          {weather.current.windDir}
                        </span>
                      </div>
                      <div className="py-3 flex items-baseline justify-between gap-4">
                        <span className="text-xs text-[#9BA7B8]">Humidity & dew point</span>
                        <span className="font-mono text-sm tabular-nums text-[#E6ECF5]">
                          {weather.current.humidity}% ·{' '}
                          {formatTemp(
                            weather.current.dewPointC,
                            weather.current.dewPointF,
                            unit
                          )}
                        </span>
                      </div>
                      <div className="py-3 flex items-baseline justify-between gap-4">
                        <span className="text-xs text-[#9BA7B8]">Coordinates</span>
                        <span className="font-mono text-xs tabular-nums text-[#9BA7B8]">
                          {displayLocation.lat.toFixed(2)}°N, {displayLocation.lon.toFixed(2)}°E
                        </span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Hourly Curve for Selected Day */}
                <HourlyTimeline
                  hours={hourlySlice}
                  unit={unit}
                  title={
                    selectedDayIndex === 0
                      ? 'Next 24 Hours'
                      : `${formatDayLabel(
                          weather.forecast[selectedDayIndex]?.date ?? '',
                          selectedDayIndex
                        )} Hourly`
                  }
                  subtitle="Temperature progression and precipitation probability"
                  currentEpoch={selectedDayIndex === 0 ? weather.location.localtimeEpoch : undefined}
                />

                {/* 3-Day Forecast */}
                <ForecastList
                  days={weather.forecast}
                  selectedDayIndex={selectedDayIndex}
                  onSelectDay={setSelectedDayIndex}
                  unit={unit}
                />

                {/* 4 Atmospheric Instruments */}
                <AtmosphericInstruments
                  current={weather.current}
                  today={todayForecast}
                  localtime={displayLocation.localtime}
                  unit={unit}
                />
              </div>
            )}

            {/* HOURLY DEDICATED VIEW */}
            {activeSection === 'hourly' && (
              <div className="space-y-6">
                {/* Day Switcher */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {weather.forecast.map((day, idx) => (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => setSelectedDayIndex(idx)}
                      className={`min-h-[42px] px-5 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedDayIndex === idx
                          ? 'bg-[#A8C7FA] text-[#062E6F]'
                          : 'bg-white/[0.05] text-[#C4CFE0] hover:bg-white/[0.1]'
                      }`}
                    >
                      {formatDayLabel(day.date, idx)}
                    </button>
                  ))}
                </div>

                <HourlyTimeline
                  hours={hourlySlice}
                  unit={unit}
                  title={`${formatDayLabel(
                    weather.forecast[selectedDayIndex]?.date ?? '',
                    selectedDayIndex
                  )} Timeline`}
                  subtitle="Hover or tap any hour to inspect detailed readings"
                  currentEpoch={selectedDayIndex === 0 ? weather.location.localtimeEpoch : undefined}
                />

                {/* Clean Tabular Breakdown of All Hours */}
                <section className="m3-glass rounded-[28px] p-6 sm:p-7">
                  <h2 className="text-lg font-medium tracking-tight text-[#E6ECF5] pb-4 border-b border-white/[0.07]">
                    Hourly Breakdown
                  </h2>
                  <div className="overflow-x-auto mt-2">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="text-xs text-[#7E8C9F] border-b border-white/[0.06]">
                          <th className="py-3 pr-4 font-medium">Time</th>
                          <th className="py-3 px-4 font-medium">Condition</th>
                          <th className="py-3 px-4 font-medium text-right">Temp</th>
                          <th className="py-3 px-4 font-medium text-right">Feels</th>
                          <th className="py-3 px-4 font-medium text-right">Rain</th>
                          <th className="py-3 px-4 font-medium text-right">Humidity</th>
                          <th className="py-3 pl-4 font-medium text-right">Wind</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05] text-sm">
                        {hourlySlice.map((h) => (
                          <tr key={h.time} className="hover:bg-white/[0.03] transition-colors">
                            <td className="py-3 pr-4 font-mono text-xs tabular-nums text-[#C4CFE0] whitespace-nowrap">
                              {h.time.split(' ')[1] ?? h.time}
                            </td>
                            <td className="py-3 px-4">
                              <span className="inline-flex items-center gap-2.5 text-xs text-[#E6ECF5] whitespace-nowrap">
                                <WeatherGlyph
                                  category={h.conditionCategory}
                                  isDay={h.isDay}
                                  size={22}
                                />
                                {h.conditionText}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#E6ECF5]">
                              {formatTemp(h.tempC, h.tempF, unit)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#9BA7B8]">
                              {formatTemp(h.feelsLikeC, h.feelsLikeF, unit)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#7FCFFF]">
                              {h.chanceOfRain}%
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#9BA7B8]">
                              {h.humidity}%
                            </td>
                            <td className="py-3 pl-4 text-right font-mono tabular-nums text-[#9BA7B8] whitespace-nowrap">
                              {formatWind(h.windKph, h.windMph, unit)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {/* TOOLS VIEW */}
            {activeSection === 'tools' && (
              <WeatherTools current={weather.current} unit={unit} />
            )}

            {/* SAVED LOCATIONS VIEW */}
            {activeSection === 'locations' && (
              <section className="m3-glass rounded-[28px] p-6 sm:p-7">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-white/[0.07]">
                  <div>
                    <h2 className="text-lg font-medium tracking-tight text-[#E6ECF5]">
                      Saved Locations
                    </h2>
                    <p className="text-xs text-[#9BA7B8] mt-1">
                      Pin cities to compare conditions and switch instantaneously
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    className="min-h-[42px] px-4 py-2 rounded-full bg-[#A8C7FA]/16 hover:bg-[#A8C7FA]/24 text-xs font-medium text-[#A8C7FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Add City
                  </button>
                </div>

                {savedLocations.length === 0 ? (
                  <div className="py-12 text-center max-w-md mx-auto">
                    <p className="text-sm font-medium text-[#E6ECF5]">No saved places yet</p>
                    <p className="text-xs text-[#9BA7B8] mt-2 leading-relaxed">
                      Click Save on any city&rsquo;s forecast to keep it here for quick comparison.
                    </p>
                    <button
                      type="button"
                      onClick={toggleSaveLocation}
                      className="mt-5 min-h-[42px] px-5 py-2 rounded-full bg-[#A8C7FA] text-[#062E6F] text-xs font-semibold hover:bg-[#BED6FC] transition-colors cursor-pointer"
                    >
                      Save {displayLocation.name}
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 divide-y divide-white/[0.06]">
                    {savedLocations.map((loc) => {
                      const snap = savedSnapshots[loc.id];
                      const active = loc.id === currentLocId;
                      return (
                        <div
                          key={loc.id}
                          className="py-4 flex items-center justify-between gap-4"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectLocation(loc.query, {
                                name: loc.name,
                                region: loc.region,
                                country: loc.country,
                              })
                            }
                            className="flex-1 min-w-0 text-left flex items-center justify-between gap-4 py-1 px-2 -mx-2 rounded-[16px] hover:bg-white/[0.04] transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-base font-medium text-[#E6ECF5] truncate">
                                  {loc.name}
                                </span>
                                {active && (
                                  <span className="text-xs text-[#A8C7FA] font-medium">
                                    Active
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#9BA7B8] truncate mt-0.5">
                                {[loc.region, loc.country].filter(Boolean).join(' · ')}
                              </p>
                            </div>

                            {snap ? (
                              <div className="flex items-center gap-3 shrink-0">
                                <WeatherGlyph
                                  category={snap.category}
                                  isDay={snap.isDay}
                                  size={28}
                                />
                                <div className="text-right">
                                  <p className="font-display text-lg font-medium tabular-nums text-[#E6ECF5]">
                                    {formatTemp(snap.tempC, snap.tempF, unit)}
                                  </p>
                                  <p className="text-[11px] text-[#9BA7B8] hidden sm:block">
                                    {snap.conditionText}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-[#7E8C9F] font-mono">Open</span>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setSavedLocations((prev) =>
                                prev.filter((item) => item.id !== loc.id)
                              )
                            }
                            aria-label={`Remove ${loc.name}`}
                            className="min-h-[42px] min-w-[42px] rounded-full flex items-center justify-center text-[#7E8C9F] hover:text-rose-300 hover:bg-white/[0.06] transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="max-w-6xl mx-auto px-5 sm:px-8 mt-12 pt-6 border-t border-white/[0.06] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#7E8C9F]">
        <span>Aether Weather</span>
        <span>
          {weather?.provider === 'weatherapi'
            ? 'Live forecast via WeatherAPI'
            : 'Live forecast via fallback meteorological feed'}
        </span>
      </footer>

      {/* Mobile Bottom Navigation Bar (Material 3 Thumb Zone, <= 15% mobile viewport cap) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#0E131D]/90 backdrop-blur-xl border-t border-white/[0.08] grid grid-cols-4 items-center px-2"
      >
        {(
          [
            { id: 'overview', label: 'Overview', Icon: CloudSun },
            { id: 'hourly', label: 'Hourly', Icon: Clock },
            { id: 'tools', label: 'Tools', Icon: SlidersHorizontal },
            { id: 'locations', label: 'Places', Icon: MapPin },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                active ? 'text-[#A8C7FA]' : 'text-[#8C99AC]'
              }`}
            >
              <span
                className={`px-4 py-1 rounded-full transition-colors ${
                  active ? 'bg-[#A8C7FA]/16' : ''
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[11px] font-medium leading-none">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Search Sheet Modal */}
      <SearchSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectLocation={handleSelectLocation}
        onUseGps={handleUseGps}
        gpsLoading={gpsLoading}
        savedLocations={savedLocations}
      />
    </div>
  );
}
