import React, { useEffect, useState } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { TemperatureUnit, WeatherCategory } from '../types/weather';
import { decodeWmoWeather, formatTemperature } from '../services/weatherApi';
import { WeatherIcon } from './WeatherIcon';

interface ManagedCityWeather {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  temperatureC: number;
  weatherCode: number;
  conditionLabel: string;
  category: WeatherCategory;
  isDay?: boolean;
  updatedAt: number;
}

interface LocationsManagerProps {
  unit: TemperatureUnit;
}

const STORAGE_KEY = 'yky_locations_manager_v1';

function loadManagedCities(): ManagedCityWeather[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ManagedCityWeather[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function fetchStandaloneCityCurrent(
  lat: number,
  lon: number
): Promise<{
  temperatureC: number;
  weatherCode: number;
  conditionLabel: string;
  category: WeatherCategory;
  isDay: boolean;
}> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
    lat
  )}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,weather_code,is_day&timezone=auto`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Could not fetch current weather for this city.');
  }
  const data = await res.json();
  const code = Number(data?.current?.weather_code ?? 0);
  const decoded = decodeWmoWeather(code);
  return {
    temperatureC: Number(data?.current?.temperature_2m ?? 0),
    weatherCode: code,
    conditionLabel: decoded.label,
    category: decoded.category,
    isDay: data?.current?.is_day !== 0,
  };
}

async function resolveCityCoordinates(cityName: string): Promise<{
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
}> {
  const res = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      cityName
    )}&count=1&language=en&format=json`
  );
  if (!res.ok) {
    throw new Error('City lookup is temporarily unavailable.');
  }
  const data = await res.json();
  const match = Array.isArray(data.results) ? data.results[0] : null;
  if (!match) {
    throw new Error(`No city found matching "${cityName}".`);
  }
  return {
    id: `mgr_${match.id ?? `${Math.round(match.latitude * 100)}_${Math.round(match.longitude * 100)}`}`,
    name: String(match.name || cityName),
    country: String(match.country || ''),
    lat: Number(match.latitude),
    lon: Number(match.longitude),
  };
}

/**
 * Strictly isolated Locations Manager component.
 * Displays current weather for user-added cities without interacting with
 * or modifying the main forecast state.
 */
export const LocationsManager: React.FC<LocationsManagerProps> = ({ unit }) => {
  const [cityInput, setCityInput] = useState('');
  const [cities, setCities] = useState<ManagedCityWeather[]>(() => loadManagedCities());
  const [adding, setAdding] = useState(false);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cities));
    } catch {
      // Ignore storage quota errors
    }
  }, [cities]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = cityInput.trim();
    if (!trimmed || adding) return;

    setAdding(true);
    setErrorMsg(null);
    try {
      const geo = await resolveCityCoordinates(trimmed);
      const current = await fetchStandaloneCityCurrent(geo.lat, geo.lon);
      const entry: ManagedCityWeather = {
        ...geo,
        ...current,
        updatedAt: Date.now(),
      };

      setCities((prev) => {
        const existsIdx = prev.findIndex(
          (item) =>
            item.id === entry.id ||
            (Math.abs(item.lat - entry.lat) < 0.05 && Math.abs(item.lon - entry.lon) < 0.05)
        );
        if (existsIdx >= 0) {
          const updated = [...prev];
          updated[existsIdx] = entry;
          return updated;
        }
        return [...prev, entry];
      });
      setCityInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add city.');
    } finally {
      setAdding(false);
    }
  };

  const handleRefreshAll = async () => {
    if (cities.length === 0 || refreshingAll) return;
    setRefreshingAll(true);
    setErrorMsg(null);
    try {
      const updated = await Promise.all(
        cities.map(async (city) => {
          try {
            const current = await fetchStandaloneCityCurrent(city.lat, city.lon);
            return { ...city, ...current, updatedAt: Date.now() };
          } catch {
            return city;
          }
        })
      );
      setCities(updated);
    } finally {
      setRefreshingAll(false);
    }
  };

  const handleRemove = (id: string) => {
    setCities((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <section
      aria-label="Locations Manager"
      className="relative overflow-hidden rounded-3xl glass-panel p-5 sm:p-6 space-y-5"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full bg-gradient-to-br from-rose-300/30 via-red-200/20 to-transparent blur-3xl"
      />

      <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            Locations Manager
          </h2>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-rose-100/75">
            Track current weather snapshots for extra cities independently of your main forecast.
          </p>
        </div>

        {cities.length > 0 && (
          <button
            type="button"
            onClick={() => void handleRefreshAll()}
            disabled={refreshingAll}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl glass-control text-xs font-semibold text-slate-800 dark:text-rose-50 active:scale-[0.97] transition-all whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingAll ? 'animate-spin text-rose-600 dark:text-rose-300' : ''}`} />
            Refresh List
          </button>
        )}
      </div>

      {/* Add City Form */}
      <form onSubmit={(e) => void handleSubmit(e)} className="relative z-10 flex flex-col sm:flex-row gap-2.5">
        <label htmlFor="locations-manager-city-input" className="sr-only">
          City name
        </label>
        <input
          id="locations-manager-city-input"
          type="text"
          value={cityInput}
          onChange={(e) => {
            setCityInput(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder="Enter city name (e.g. Delhi, Paris, New York)..."
          disabled={adding}
          className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-white/90 dark:bg-[#141013]/85 backdrop-blur-md border border-rose-300/70 dark:border-rose-300/25 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-rose-100/45 focus:outline-none focus:ring-2 focus:ring-rose-400/70 transition-shadow disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={adding || cityInput.trim().length === 0}
          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 rounded-xl btn-soft-red active:scale-[0.97] text-sm font-semibold transition-all duration-200 whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <Plus className="w-4 h-4 shrink-0" />
          {adding ? 'Adding...' : 'Add'}
        </button>
      </form>

      {errorMsg && (
        <p role="alert" className="relative z-10 text-xs font-medium text-red-700 dark:text-red-300">
          {errorMsg}
        </p>
      )}

      {/* Managed Cities Current Weather List */}
      {cities.length === 0 ? (
        <div className="relative z-10 py-6 text-center border-t border-rose-900/10 dark:border-rose-200/10">
          <p className="text-sm text-slate-700 dark:text-rose-100/75">
            No cities added yet. Enter a city name above and tap Add to check its live temperature.
          </p>
        </div>
      ) : (
        <ol className="relative z-10 divide-y divide-rose-900/10 dark:divide-rose-200/10 border-t border-rose-900/10 dark:border-rose-200/10">
          <AnimatePresence initial={false}>
            {cities.map((city, index) => (
              <motion.li
                key={city.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="py-3.5 flex items-center justify-between gap-3 rounded-xl px-2 -mx-2 hover:bg-rose-100/50 dark:hover:bg-rose-200/5 transition-colors"
              >
                {/* Sequence Number + City Name */}
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="w-7 text-sm font-data font-semibold text-rose-700 dark:text-rose-300 shrink-0 text-right">
                    {index + 1}.
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                      {city.name}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-rose-100/65 truncate">
                      {[city.country, city.conditionLabel].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>

                {/* Current Temperature + Corresponding Weather Icon + Remove */}
                <div className="flex items-center gap-3 shrink-0">
                  <div className="flex items-center gap-2">
                    <WeatherIcon
                      category={city.category}
                      weatherCode={city.weatherCode}
                      conditionLabel={city.conditionLabel}
                      isDay={city.isDay ?? true}
                      className="w-5 h-5 shrink-0"
                    />
                    <span className="text-base sm:text-lg font-bold font-data text-slate-900 dark:text-white whitespace-nowrap">
                      {formatTemperature(city.temperatureC, unit)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemove(city.id)}
                    aria-label={`Remove ${city.name} from Locations Manager`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-red-700 hover:bg-red-500/12 active:scale-95 transition-all shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      )}
    </section>
  );
};
