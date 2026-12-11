import React, { useEffect, useState } from 'react';
import { Check, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { GeoSearchResult, WeatherLocation } from '../types/weather';
import { searchPreciseLocations } from '../services/weatherApi';
import { useLanguage } from '../contexts/LanguageContext';

interface ManualLocationModalProps {
  open: boolean;
  currentLocation: WeatherLocation | null;
  geoState: 'idle' | 'requesting' | 'granted' | 'denied';
  onClose: () => void;
  onSelectResult: (result: GeoSearchResult) => Promise<void>;
  onSaveCustomAddress: (custom: {
    areaOrStreet: string;
    city: string;
    state: string;
    postalCode: string;
  }) => Promise<void>;
  onRetryGps: () => void;
}

export const ManualLocationModal: React.FC<ManualLocationModalProps> = ({
  open,
  currentLocation,
  geoState,
  onClose,
  onSelectResult,
  onSaveCustomAddress,
  onRetryGps,
}) => {
  const { tx, t } = useLanguage();
  const [queryText, setQueryText] = useState('');
  const [results, setResults] = useState<GeoSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectingId, setSelectingId] = useState<string | null>(null);

  // Manual custom exact address form (used when GPS is approximate or user wants to type exact area/PIN)
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [areaOrStreet, setAreaOrStreet] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  // Pre-fill custom fields with current location details when modal opens
  useEffect(() => {
    if (!open) return;
    setAreaOrStreet(currentLocation?.locality || '');
    setCity(currentLocation?.city || currentLocation?.name || '');
    const regionClean = (currentLocation?.region || '')
      .replace(currentLocation?.postalCode || '', '')
      .trim();
    setStateName(regionClean);
    setPostalCode(currentLocation?.postalCode || '');
    setSearchError(null);
  }, [open, currentLocation]);

  useEffect(() => {
    if (!open) return;
    const trimmed = queryText.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchError(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const matches = await searchPreciseLocations(trimmed);
        if (!cancelled) {
          setResults(matches);
        }
      } catch (err) {
        if (!cancelled) {
          setSearchError(
            err instanceof Error
              ? err.message
              : tx('Unable to search addresses right now.', 'अभी पते खोजने में समस्या आ रही है।')
          );
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, queryText, tx]);

  const handlePickResult = async (item: GeoSearchResult) => {
    setSelectingId(item.id);
    try {
      await onSelectResult(item);
      setQueryText('');
      setResults([]);
      onClose();
    } finally {
      setSelectingId(null);
    }
  };

  const handleCustomSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!areaOrStreet.trim() && !city.trim()) return;
    setSavingCustom(true);
    setSearchError(null);
    try {
      await onSaveCustomAddress({
        areaOrStreet: areaOrStreet.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
      });
      setShowCustomForm(false);
      onClose();
    } catch (err) {
      setSearchError(
        err instanceof Error
          ? err.message
          : tx(
              'Unable to resolve this address. Please check the city or postal code.',
              'यह पता नहीं मिल सका। कृपया शहर या पिन कोड दोबारा जांचें।'
            )
      );
    } finally {
      setSavingCustom(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="manual-location-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white text-slate-950 border border-slate-200/90 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.65)] p-6 space-y-4 pb-safe"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-black text-white flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="manual-location-title"
                    className="text-lg font-bold tracking-tight text-slate-950 leading-snug"
                  >
                    {tx('Set Exact Location Manually', 'सटीक लोकेशन मैन्युअल सेट करें')}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {tx(
                      'Search your street, sector, local area, PIN code, or city',
                      'अपनी गली, सेक्टर, इलाका, पिन कोड या शहर खोजें'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={tx('Close manual location dialog', 'मैन्युअल लोकेशन विंडो बंद करें')}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-950 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search exact address / sector / PIN code */}
            <div className="space-y-2.5">
              <label
                htmlFor="manual-address-search"
                className="block text-xs font-semibold text-slate-700"
              >
                {tx(
                  'Search street, sector, locality, or PIN code',
                  'गली, सेक्टर, इलाका या पिन कोड खोजें'
                )}
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="manual-address-search"
                  type="text"
                  autoFocus
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder={tx(
                    'e.g. Sector 62 Noida 201309, Indiranagar Bengaluru...',
                    'जैसे: सेक्टर 62 नोएडा 201309, इंदिरानगर बेंगलुरु...'
                  )}
                  className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-black/80"
                />
              </div>

              {searching && (
                <p className="text-xs text-slate-500">
                  {tx('Searching exact addresses...', 'सटीक पते खोजे जा रहे हैं...')}
                </p>
              )}
              {searchError && (
                <p role="alert" className="text-xs text-red-700">
                  {searchError}
                </p>
              )}

              {results.length > 0 && (
                <ul className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden max-h-60 overflow-y-auto">
                  {results.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-3 bg-white hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-950 leading-snug">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-600 leading-snug mt-0.5">
                          {item.fullAddress ||
                            [item.region, item.country].filter(Boolean).join(', ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={selectingId === item.id}
                        onClick={() => void handlePickResult(item)}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold shrink-0 transition-colors disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        {t.common.select}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {!searching && queryText.trim().length >= 2 && results.length === 0 && !searchError && (
                <p className="text-xs text-slate-600">
                  {tx(
                    'No direct match found. Try a nearby sector/PIN code or enter your exact address below.',
                    'कोई सीधा मिलान नहीं मिला। नज़दीकी सेक्टर/पिन कोड आज़माएँ या नीचे अपना पूरा पता दर्ज करें।'
                  )}
                </p>
              )}
            </div>

            {/* Toggle for custom exact address entry */}
            <div className="pt-2 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomForm((prev) => !prev)}
                  className="text-xs font-semibold text-slate-900 underline underline-offset-2 hover:opacity-75"
                >
                  {showCustomForm
                    ? tx('Hide custom address form', 'कस्टम पता फ़ॉर्म छिपाएँ')
                    : tx(
                        'Or type your exact sector / street / PIN manually',
                        'या अपना सटीक सेक्टर / गली / पिन मैन्युअल लिखें'
                      )}
                </button>

                <button
                  type="button"
                  disabled={geoState === 'requesting'}
                  onClick={() => {
                    onRetryGps();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-black disabled:opacity-60"
                >
                  <LocateFixed
                    className={`w-3.5 h-3.5 ${geoState === 'requesting' ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {tx('Retry High-Accuracy GPS', 'हाई-एक्यूरेसी GPS फिर आज़माएँ')}
                </button>
              </div>

              {showCustomForm && (
                <form
                  onSubmit={(e) => void handleCustomSubmit(e)}
                  className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3"
                >
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {tx(
                      'Enter your exact local area, city, state, and PIN code. We will geocode it for accurate local weather (or keep your current GPS coordinates if nearby).',
                      'अपना सटीक स्थानीय क्षेत्र, शहर, राज्य और पिन कोड दर्ज करें। सटीक स्थानीय मौसम के लिए हम इसे जियोकोड करेंगे।'
                    )}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="custom-area-input"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        {tx('Street / Sector / Local Area', 'गली / सेक्टर / स्थानीय क्षेत्र')}
                      </label>
                      <input
                        id="custom-area-input"
                        type="text"
                        value={areaOrStreet}
                        onChange={(e) => setAreaOrStreet(e.target.value)}
                        placeholder={tx('e.g. Block B, Sector 62', 'जैसे: ब्लॉक B, सेक्टर 62')}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-black/80"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="custom-city-input"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        {tx('City *', 'शहर *')}
                      </label>
                      <input
                        id="custom-city-input"
                        type="text"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder={tx('e.g. Noida', 'जैसे: नोएडा')}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-black/80"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="custom-pin-input"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        {tx('PIN / Postal Code', 'पिन / पोस्टल कोड')}
                      </label>
                      <input
                        id="custom-pin-input"
                        type="text"
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value)}
                        placeholder={tx('e.g. 201309', 'जैसे: 201309')}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-black/80"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="custom-state-input"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        {tx('State / Region', 'राज्य / क्षेत्र')}
                      </label>
                      <input
                        id="custom-state-input"
                        type="text"
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        placeholder={tx('e.g. Uttar Pradesh', 'जैसे: उत्तर प्रदेश')}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-black/80"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={savingCustom || !city.trim()}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-semibold transition-colors disabled:opacity-50"
                  >
                    {savingCustom
                      ? tx('Saving Exact Location...', 'सटीक लोकेशन सेव हो रही है...')
                      : tx('Save Exact Location', 'सटीक लोकेशन सेव करें')}
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
