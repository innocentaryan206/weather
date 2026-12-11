import React, { useEffect, useState } from 'react';
import {
  Check,
  LocateFixed,
  MapPin,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import type { GeoSearchResult, TemperatureUnit, WeatherLocation } from '../types/weather';
import { searchCities } from '../services/weatherApi';
import { useLanguage } from '../contexts/LanguageContext';
import { LocationsManager } from './LocationsManager';

interface LocationsViewProps {
  activeLocation: WeatherLocation | null;
  savedLocations: WeatherLocation[];
  unit: TemperatureUnit;
  isSignedIn: boolean;
  geoState: 'idle' | 'requesting' | 'granted' | 'denied';
  geoError: string | null;
  geoBlocked: boolean;
  onSelectLocation: (loc: WeatherLocation) => void;
  onSaveLocation: (result: GeoSearchResult) => Promise<void>;
  onSetPrimary: (locId: string) => Promise<void>;
  onRemoveLocation: (locId: string) => Promise<void>;
  onRequestDeviceLocation: () => void;
  onOpenManualLocation: () => void;
  onPromptSignIn: () => void;
}

export const LocationsView: React.FC<LocationsViewProps> = ({
  activeLocation,
  savedLocations,
  unit,
  isSignedIn,
  geoState,
  geoError,
  geoBlocked,
  onSelectLocation,
  onSaveLocation,
  onSetPrimary,
  onRemoveLocation,
  onRequestDeviceLocation,
  onOpenManualLocation,
  onPromptSignIn,
}) => {
  const { tx } = useLanguage();
  const [queryText, setQueryText] = useState('');
  const [results, setResults] = useState<GeoSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = queryText.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchError(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const matches = await searchCities(trimmed);
        setResults(matches);
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : 'Search failed.');
      } finally {
        setSearching(false);
      }
    }, 320);

    return () => window.clearTimeout(timer);
  }, [queryText]);

  const handleAddCity = async (item: GeoSearchResult) => {
    setSavingId(item.id);
    try {
      await onSaveLocation(item);
      setQueryText('');
      setResults([]);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Dedicated Strictly Isolated Locations Manager */}
      <LocationsManager unit={unit} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Left Column: Search & GPS Permission */}
        <section className="lg:col-span-5 rounded-3xl glass-panel p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {tx('Locations & GPS', 'लोकेशन और GPS')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {tx(
              'Detect your current position or search cities worldwide to monitor 5-day forecasts.',
              'अपनी वर्तमान स्थिति का पता लगाएं या 5-दिन के मौसम पूर्वानुमान के लिए दुनिया भर के शहर खोजें।'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onRequestDeviceLocation}
          disabled={geoState === 'requesting'}
          className="w-full min-h-[48px] px-4 py-3 rounded-xl btn-soft-red active:scale-[0.98] text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-200 disabled:opacity-60"
        >
          <LocateFixed className={`w-4 h-4 ${geoState === 'requesting' ? 'animate-spin' : ''}`} />
          {geoState === 'requesting'
            ? tx('Locking GPS & resolving street address...', 'सटीक GPS और पता खोजा जा रहा है...')
            : tx('Detect Current GPS Location', 'वर्तमान GPS लोकेशन खोजें')}
        </button>

        {geoState === 'denied' && (
          <div
            role="alert"
            className="text-xs text-amber-900 dark:text-amber-200 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-400/25 px-3.5 py-3 space-y-2 leading-relaxed"
          >
            <p className="font-medium">
              {geoError ||
                tx(
                  'Location permission was not granted. Tap Detect Current GPS Location to allow access, or enter your location manually below.',
                  'लोकेशन की अनुमति नहीं मिली। अनुमति देने के लिए वर्तमान GPS लोकेशन खोजें पर टैप करें, या नीचे अपना पता मैन्युअल रूप से दर्ज करें।'
                )}
            </p>
            <button
              type="button"
              onClick={onOpenManualLocation}
              className="font-semibold underline underline-offset-2 hover:opacity-80"
            >
              {tx('Enter Exact Location Manually', 'सटीक पता मैन्युअल रूप से दर्ज करें')}
            </button>
          </div>
        )}

        {activeLocation?.isCurrentDevice && (
          <div className="rounded-2xl bg-white/90 dark:bg-black/45 border border-slate-200/80 dark:border-white/15 p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-amber-200/90">
                  {tx('Detected Street-Level GPS Address', 'पहचाना गया सटीक GPS पता')}
                </p>
                <p className="text-sm font-semibold text-slate-950 dark:text-white leading-snug">
                  {activeLocation.fullAddress ||
                    [activeLocation.name, activeLocation.region, activeLocation.country]
                      .filter(Boolean)
                      .join(', ')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-600 dark:text-white/75 font-data">
              <span>
                {Math.abs(activeLocation.lat).toFixed(4)}°{activeLocation.lat >= 0 ? 'N' : 'S'},{' '}
                {Math.abs(activeLocation.lon).toFixed(4)}°{activeLocation.lon >= 0 ? 'E' : 'W'}
                {typeof activeLocation.accuracyMeters === 'number'
                  ? ` · ±${activeLocation.accuracyMeters}m`
                  : ''}
              </span>
              <div className="flex items-center gap-3 font-sans">
                <button
                  type="button"
                  onClick={onOpenManualLocation}
                  className="font-semibold text-slate-700 dark:text-amber-200 underline underline-offset-2 hover:opacity-80"
                >
                  {tx('Correct Manually', 'मैन्युअल सुधारें')}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectLocation(activeLocation)}
                  className="font-semibold text-slate-950 dark:text-white underline underline-offset-2 hover:opacity-80"
                >
                  {tx('Open Forecast', 'पूर्वानुमान देखें')}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-3 pt-2 border-t border-rose-900/10 dark:border-rose-200/10">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="city-search-input"
              className="block text-sm font-semibold text-slate-800 dark:text-rose-50"
            >
              {tx('Search street, sector, PIN code, or city', 'गली, सेक्टर, पिन कोड या शहर खोजें')}
            </label>
            <button
              type="button"
              onClick={onOpenManualLocation}
              className="text-xs font-semibold text-rose-700 dark:text-amber-200 underline underline-offset-2 hover:opacity-80 whitespace-nowrap"
            >
              {tx('Custom Address', 'कस्टम पता')}
            </button>
          </div>
          <div className="relative">
            <Search
              className="w-4 h-4 text-rose-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="city-search-input"
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={tx(
                'e.g. Sector 62 Noida 201309, Indiranagar, Tokyo...',
                'जैसे: सेक्टर 62 नोएडा 201309, इंदिरानगर, दिल्ली...'
              )}
              className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl bg-white/90 dark:bg-[#141013]/85 backdrop-blur-md border border-rose-300/70 dark:border-rose-300/25 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-rose-100/45 focus:outline-none focus:ring-2 focus:ring-rose-400/70 transition-shadow"
            />
          </div>

          {searching && (
            <p className="text-xs text-slate-600 dark:text-rose-100/65">
              {tx('Searching exact addresses...', 'सटीक पते खोजे जा रहे हैं...')}
            </p>
          )}
          {searchError && (
            <p className="text-xs text-red-700 dark:text-red-300">{searchError}</p>
          )}

          {results.length > 0 && (
            <ul className="divide-y divide-rose-100 dark:divide-rose-200/15 border border-rose-300/60 dark:border-rose-300/20 rounded-2xl overflow-hidden">
              {results.map((item) => {
                const alreadySaved = savedLocations.some(
                  (s) => Math.abs(s.lat - item.lat) < 0.01 && Math.abs(s.lon - item.lon) < 0.01
                );
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 bg-white/95 dark:bg-[#1c1519]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-rose-100/65 leading-snug mt-0.5">
                        {item.fullAddress || [item.region, item.country].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingId === item.id}
                      onClick={() => void handleAddCity(item)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl btn-soft-red text-xs font-semibold transition-all whitespace-nowrap shrink-0"
                    >
                      {alreadySaved ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          {tx('View', 'देखें')}
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          {tx('Add', 'जोड़ें')}
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Right Column: Saved Locations List */}
      <section className="lg:col-span-7 rounded-3xl glass-panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-rose-900/10 dark:border-rose-200/10">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {tx('Saved Locations', 'सेव की गई लोकेशन')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-rose-100/65 mt-0.5">
              {isSignedIn
                ? tx(
                    'Synced across your devices via Yaaro Ka Yaar Authentication',
                    'Yaaro Ka Yaar Authentication के ज़रिए आपके सभी डिवाइस पर सिंक है'
                  )
                : tx(
                    'Stored locally on this device · Sign in with your email account to sync across devices',
                    'इस डिवाइस पर सेव है · सभी डिवाइस पर सिंक करने के लिए अपने ईमेल खाते से लॉग इन करें'
                  )}
            </p>
          </div>
          {!isSignedIn && (
            <button
              type="button"
              onClick={onPromptSignIn}
              className="min-h-[44px] px-4 py-2 rounded-xl glass-control text-xs font-semibold text-slate-800 dark:text-rose-50 active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
            >
              {tx('Sign In to Sync', 'सिंक के लिए लॉग इन करें')}
            </button>
          )}
        </div>

        {savedLocations.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <MapPin className="w-7 h-7 mx-auto text-rose-400" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-700 dark:text-rose-100">
              {tx('No saved cities yet', 'अभी कोई शहर सेव नहीं है')}
            </p>
            <p className="text-xs text-slate-600 dark:text-rose-100/65">
              {tx(
                'Search a city above or tap Detect Current GPS Location to save your first spot.',
                'अपना पहला स्थान सेव करने के लिए ऊपर शहर खोजें या वर्तमान GPS लोकेशन खोजें।'
              )}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-rose-900/10 dark:divide-rose-200/10">
            {savedLocations.map((loc) => {
              const isSelected = activeLocation ? loc.id === activeLocation.id : false;
              return (
                <div
                  key={loc.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl px-2 -mx-2 hover:bg-rose-100/50 dark:hover:bg-rose-200/5 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectLocation(loc)}
                    className="flex items-start gap-3 text-left min-w-0 flex-1 min-h-[48px] py-1"
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-all ${
                        isSelected
                          ? 'bg-gradient-to-br from-red-300 to-rose-400 text-slate-950 shadow-[0_6px_14px_-4px_rgba(251,113,133,0.48)]'
                          : 'bg-rose-50/90 dark:bg-rose-950/70 text-rose-700 dark:text-rose-200 border border-rose-200/80 dark:border-rose-200/15'
                      }`}
                    >
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                        {loc.name}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-rose-100/65 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {loc.fullAddress ||
                            [loc.region, loc.country].filter(Boolean).join(', ') ||
                            tx('Saved coordinates', 'सेव किए गए निर्देशांक')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-data">
                          {loc.lat.toFixed(2)}°, {loc.lon.toFixed(2)}°
                        </span>
                        {loc.isPrimary && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-700 dark:text-rose-300 font-semibold">
                              {tx('Primary for 6h alerts', '6-घंटे अलर्ट के लिए प्राथमिक')}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0 pl-12 sm:pl-0">
                    {!loc.isPrimary && (
                      <button
                        type="button"
                        onClick={() => void onSetPrimary(loc.id)}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl glass-control text-xs font-medium text-slate-800 dark:text-rose-50 active:scale-[0.97] transition-all whitespace-nowrap"
                      >
                        <Star className="w-3.5 h-3.5 text-amber-500" />
                        {tx('Set Primary', 'प्राथमिक बनाएं')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void onRemoveLocation(loc.id)}
                      aria-label={tx(`Remove ${loc.name}`, `${loc.name} हटाएं`)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-red-700 hover:bg-red-500/12 active:scale-95 transition-all"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </section>
      </div>
    </div>
  );
};
