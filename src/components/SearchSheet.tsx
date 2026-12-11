import { useEffect, useRef, useState } from 'react';
import { Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import type { SavedLocation, SearchLocationResult } from '../types/weather.ts';

interface SearchSheetProps {
  open: boolean;
  onClose: () => void;
  onSelectLocation: (query: string, label?: { name: string; region: string; country: string }) => void;
  onUseGps: () => void;
  gpsLoading: boolean;
  savedLocations: SavedLocation[];
}

const QUICK_CITIES: SavedLocation[] = [
  { id: 'london', name: 'London', region: 'Greater London', country: 'United Kingdom', query: 'London' },
  { id: 'tokyo', name: 'Tokyo', region: 'Tokyo', country: 'Japan', query: 'Tokyo' },
  { id: 'new-york', name: 'New York', region: 'New York', country: 'United States', query: 'New York' },
  { id: 'bengaluru', name: 'Bengaluru', region: 'Karnataka', country: 'India', query: 'Bengaluru' },
  { id: 'reykjavik', name: 'Reykjavik', region: 'Capital Region', country: 'Iceland', query: 'Reykjavik' },
];

export function SearchSheet({
  open,
  onClose,
  onSelectLocation,
  onUseGps,
  gpsLoading,
  savedLocations,
}: SearchSheetProps) {
  const [input, setInput] = useState('');
  const [results, setResults] = useState<SearchLocationResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setInput('');
      setResults([]);
      setSearchError(null);
      return;
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = input.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await fetch(`/api/weather/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          results?: SearchLocationResult[];
          error?: string;
        };
        if (!res.ok) {
          setSearchError(data.error ?? 'Search unavailable.');
          setResults([]);
        } else {
          setResults(data.results ?? []);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchError('Could not complete search.');
        }
      } finally {
        setSearching(false);
      }
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [input, open]);

  if (!open) return null;

  const handleDirectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    if (results.length > 0) {
      const first = results[0];
      onSelectLocation(first.query, {
        name: first.name,
        region: first.region,
        country: first.country,
      });
    } else {
      onSelectLocation(trimmed);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:pt-20 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Search city"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="m3-glass-sheet w-full max-w-xl rounded-[28px] overflow-hidden">
        {/* Search Input Row */}
        <form onSubmit={handleDirectSubmit} className="flex items-center gap-3 px-5 py-4 border-b border-white/[0.08]">
          <Search className="w-5 h-5 text-[#9BA7B8] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search city, postal code, or coordinates..."
            className="flex-1 bg-transparent text-base text-[#E6ECF5] placeholder:text-[#7E8C9F] focus:outline-none"
            autoComplete="off"
          />
          {searching && <Loader2 className="w-4 h-4 text-[#A8C7FA] animate-spin shrink-0" aria-hidden="true" />}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[#9BA7B8] hover:text-[#E6ECF5] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </form>

        <div className="p-4 max-h-[68vh] overflow-y-auto space-y-5">
          {/* Current Location Action */}
          <button
            type="button"
            onClick={() => {
              onUseGps();
              onClose();
            }}
            disabled={gpsLoading}
            className="w-full min-h-[48px] px-4 py-3 rounded-[18px] bg-[#A8C7FA]/12 hover:bg-[#A8C7FA]/18 text-[#A8C7FA] transition-colors flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
          >
            <span className="inline-flex items-center gap-3 text-sm font-medium">
              <LocateFixed className="w-4 h-4 shrink-0" aria-hidden="true" />
              Use current GPS location
            </span>
            <span className="text-xs text-[#9BA7B8]">Browser geolocation</span>
          </button>

          {/* Live Search Results */}
          {input.trim().length >= 2 && (
            <div>
              <p className="px-2 text-xs text-[#9BA7B8] mb-2">Matching places</p>
              {searchError && (
                <p className="px-3 py-2 text-xs text-rose-300">{searchError}</p>
              )}
              {!searching && !searchError && results.length === 0 && (
                <p className="px-3 py-3 text-sm text-[#9BA7B8]">
                  No exact match yet. Press Enter to query &ldquo;{input.trim()}&rdquo; directly.
                </p>
              )}
              <div className="divide-y divide-white/[0.06]">
                {results.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectLocation(item.query, {
                        name: item.name,
                        region: item.region,
                        country: item.country,
                      });
                      onClose();
                    }}
                    className="w-full min-h-[52px] px-3 py-3 rounded-[14px] hover:bg-white/[0.05] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <MapPin className="w-4 h-4 text-[#9BA7B8] shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#E6ECF5] truncate">{item.name}</p>
                        <p className="text-xs text-[#9BA7B8] truncate">
                          {[item.region, item.country].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#7E8C9F] shrink-0">
                      {item.lat.toFixed(2)}, {item.lon.toFixed(2)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Saved Locations */}
          {input.trim().length < 2 && savedLocations.length > 0 && (
            <div>
              <p className="px-2 text-xs text-[#9BA7B8] mb-2">Saved places</p>
              <div className="divide-y divide-white/[0.06]">
                {savedLocations.map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => {
                      onSelectLocation(loc.query, {
                        name: loc.name,
                        region: loc.region,
                        country: loc.country,
                      });
                      onClose();
                    }}
                    className="w-full min-h-[48px] px-3 py-2.5 rounded-[14px] hover:bg-white/[0.05] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <span className="text-sm font-medium text-[#E6ECF5] truncate">{loc.name}</span>
                    <span className="text-xs text-[#9BA7B8] truncate">
                      {[loc.region, loc.country].filter(Boolean).join(' · ')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Global Cities */}
          {input.trim().length < 2 && (
            <div>
              <p className="px-2 text-xs text-[#9BA7B8] mb-2">Quick jump</p>
              <div className="flex flex-wrap gap-2 px-1">
                {QUICK_CITIES.map((city) => (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => {
                      onSelectLocation(city.query, {
                        name: city.name,
                        region: city.region,
                        country: city.country,
                      });
                      onClose();
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-full text-xs font-medium text-[#C4CFE0] bg-white/[0.05] hover:bg-white/[0.1] hover:text-[#E6ECF5] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {city.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
