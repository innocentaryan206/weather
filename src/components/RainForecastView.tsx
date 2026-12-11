import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  Clock,
  CloudFog,
  CloudRain,
  Droplets,
  Eye,
  LocateFixed,
  MapPin,
  Pencil,
  RefreshCw,
  Sun,
} from 'lucide-react';
import type {
  FogForecastDay,
  RainForecastDay,
  ThirtyDayRainData,
  WeatherLocation,
} from '../types/weather';
import { fetch30DayRainForecast } from '../services/weatherApi';
import { useLanguage } from '../contexts/LanguageContext';

interface RainForecastViewProps {
  activeLocation: WeatherLocation | null;
  geoState: 'idle' | 'requesting' | 'granted' | 'denied';
  onRequestLocation: () => void;
  onOpenManualLocation: () => void;
  onOpenLocations: () => void;
}

type TrackingFilter = 'all' | 'rain' | 'fog';

export const RainForecastView: React.FC<RainForecastViewProps> = ({
  activeLocation,
  geoState,
  onRequestLocation,
  onOpenManualLocation,
  onOpenLocations,
}) => {
  const { isHindi, t, tx, translateCondition, translateDayName } = useLanguage();
  const [forecastData, setForecastData] = useState<ThirtyDayRainData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<TrackingFilter>('all');

  const loadForecast = useCallback(async () => {
    if (!activeLocation) {
      setForecastData(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetch30DayRainForecast(activeLocation);
      setForecastData(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tx(
              'Unable to fetch the 30-day Rain & Fog forecast right now. Please try again.',
              'अभी 30-दिन का Rain & Fog पूर्वानुमान लोड नहीं हो सका। कृपया पुनः प्रयास करें।'
            )
      );
    } finally {
      setLoading(false);
    }
  }, [activeLocation, tx]);

  useEffect(() => {
    void loadForecast();
  }, [loadForecast]);

  const formatRelativeDay = (daysFromNow: number) =>
    daysFromNow === 0
      ? tx('Today', 'आज')
      : daysFromNow === 1
        ? tx('Tomorrow', 'कल')
        : tx(`In ${daysFromNow} days`, `${daysFromNow} दिन बाद`);

  if (!activeLocation) {
    return (
      <div className="rounded-3xl glass-panel px-5 sm:px-6 py-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-black text-sky-300 flex items-center justify-center mx-auto border border-white/15 shadow-sm">
          <MapPin className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            {tx('Location Required for Rain & Fog', 'Rain & Fog के लिए लोकेशन आवश्यक है')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-rose-100/75 leading-relaxed">
            {tx(
              'Enable GPS location or enter your city manually to track 30-day rain and fog events with exact time slots.',
              'अगले 30 दिनों की बारिश और कोहरे के सटीक समय स्लॉट देखने के लिए GPS लोकेशन चालू करें या अपना शहर दर्ज करें।'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={geoState === 'requesting'}
            onClick={onRequestLocation}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-950 border border-slate-200/90 shadow-sm text-xs font-semibold active:scale-[0.97] transition-all disabled:opacity-60"
          >
            <LocateFixed
              className={`w-3.5 h-3.5 ${geoState === 'requesting' ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {geoState === 'requesting'
              ? tx('Requesting...', 'अनुरोध हो रहा है...')
              : tx('Enable Location', 'लोकेशन चालू करें')}
          </button>
          <button
            type="button"
            onClick={onOpenManualLocation}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl btn-soft-red text-xs font-semibold active:scale-[0.97] transition-all"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            {tx('Enter Location Manually', 'मैन्युअल लोकेशन दर्ज करें')}
          </button>
        </div>
      </div>
    );
  }

  const locationDisplay =
    activeLocation.fullAddress ||
    [activeLocation.name, activeLocation.region, activeLocation.country]
      .filter(Boolean)
      .join(', ');

  const rainyDays: RainForecastDay[] = forecastData?.rainyDays ?? [];
  const foggyDays: FogForecastDay[] = forecastData?.foggyDays ?? [];
  const totalEventsCount = rainyDays.length + foggyDays.length;

  const showRainSection = activeFilter === 'all' || activeFilter === 'rain';
  const showFogSection = activeFilter === 'all' || activeFilter === 'fog';

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Header Summary Panel */}
      <div className="rounded-3xl glass-panel px-5 sm:px-6 py-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-black text-sky-300 flex items-center justify-center shrink-0 border border-white/15 shadow-sm">
                <CloudRain className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-lg sm:text-xl font-display font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                  {tx('Rain & Fog', 'Rain & Fog · बारिश और कोहरा')}
                </h1>
                <p className="text-xs text-slate-600 dark:text-rose-100/75">
                  {tx(
                    '30-day separate tracking for Rain (> 50% chance) and Fog with exact day & time slots',
                    'अगले 30 दिनों के लिए बारिश (> 50% संभावना) और कोहरे की अलग-अलग ट्रैकिंग — सटीक दिन व समय स्लॉट सहित'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-1.5 pt-1 text-xs text-slate-700 dark:text-rose-100/85">
              <MapPin
                className="w-3.5 h-3.5 mt-0.5 shrink-0 text-sky-600 dark:text-sky-300"
                aria-hidden="true"
              />
              <span className="leading-snug">{locationDisplay}</span>
            </div>

            {forecastData && (
              <p className="text-[11px] font-medium text-slate-600 dark:text-rose-100/70">
                {tx(
                  `Forecast window: ${forecastData.startDateLabel} – ${forecastData.endDateLabel} (${forecastData.totalDaysChecked} days analyzed)`,
                  `पूर्वानुमान अवधि: ${forecastData.startDateLabel} – ${forecastData.endDateLabel} (${forecastData.totalDaysChecked} दिन जाँचे गए)`
                )}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenLocations}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-950 border border-slate-200/90 shadow-sm text-xs font-semibold active:scale-[0.97] transition-all whitespace-nowrap"
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              {t.common.switchCity}
            </button>
            <button
              type="button"
              onClick={() => void loadForecast()}
              disabled={loading}
              aria-label={tx('Refresh 30-day Rain & Fog forecast', '30-दिन का Rain & Fog पूर्वानुमान रीफ़्रेश करें')}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-black hover:bg-neutral-900 text-white border border-white/20 shadow-sm text-xs font-semibold active:scale-[0.97] transition-all whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {loading ? t.common.loading : t.common.refresh}
            </button>
          </div>
        </div>

        {/* Separate Tracking Filter Switcher */}
        {forecastData && (
          <div
            role="tablist"
            aria-label={tx('Filter Rain and Fog tracking', 'बारिश और कोहरा ट्रैकिंग फ़िल्टर')}
            className="grid grid-cols-3 gap-2 pt-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeFilter === 'all'}
              onClick={() => setActiveFilter('all')}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 border ${
                activeFilter === 'all'
                  ? 'bg-black text-white border-white/25 shadow-sm'
                  : 'bg-white/75 dark:bg-black/40 text-slate-800 dark:text-rose-100/85 border-slate-200/80 dark:border-white/15 hover:bg-white dark:hover:bg-black/60'
              }`}
            >
              <span>{tx('All', 'सभी')}</span>
              <span className="font-data text-[11px] opacity-80">({totalEventsCount})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeFilter === 'rain'}
              onClick={() => setActiveFilter('rain')}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 border ${
                activeFilter === 'rain'
                  ? 'bg-sky-600 text-white border-sky-400/50 shadow-sm'
                  : 'bg-white/75 dark:bg-black/40 text-slate-800 dark:text-rose-100/85 border-slate-200/80 dark:border-white/15 hover:bg-white dark:hover:bg-black/60'
              }`}
            >
              <CloudRain className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{tx('Rain', 'बारिश')}</span>
              <span className="font-data text-[11px] opacity-85">({rainyDays.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeFilter === 'fog'}
              onClick={() => setActiveFilter('fog')}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 border ${
                activeFilter === 'fog'
                  ? 'bg-amber-600 text-white border-amber-400/50 shadow-sm'
                  : 'bg-white/75 dark:bg-black/40 text-slate-800 dark:text-rose-100/85 border-slate-200/80 dark:border-white/15 hover:bg-white dark:hover:bg-black/60'
              }`}
            >
              <CloudFog className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{tx('Fog', 'कोहरा')}</span>
              <span className="font-data text-[11px] opacity-85">({foggyDays.length})</span>
            </button>
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50/95 dark:bg-red-950/65 backdrop-blur-md border border-red-200/80 dark:border-red-900/60 px-5 py-4 text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadForecast()}
            className="min-h-[36px] px-3.5 py-1.5 rounded-lg btn-soft-red text-xs font-semibold transition-all whitespace-nowrap shrink-0"
          >
            {t.common.retry}
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !forecastData ? (
        <div className="space-y-4">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="h-36 rounded-3xl glass-panel animate-pulse" />
          ))}
        </div>
      ) : forecastData && activeFilter === 'all' && rainyDays.length === 0 && foggyDays.length === 0 ? (
        /* Clear Unified Empty State when neither Rain nor Fog is expected */
        <div className="rounded-3xl glass-panel px-6 py-10 sm:py-12 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-black text-amber-300 border border-white/20 flex items-center justify-center shadow-md">
            <Sun className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="space-y-2 max-w-lg mx-auto">
            <h2 className="text-lg sm:text-xl font-display font-bold text-slate-900 dark:text-white leading-snug">
              {tx(
                'No rain or fog expected in the next 30 days',
                'आगामी 30 दिनों में बारिश या कोहरे की कोई संभावना नहीं है'
              )}
            </h2>
            <p className="text-sm text-slate-700 dark:text-rose-100/80 leading-relaxed">
              {isHindi
                ? `${activeLocation.name} में अगले 30 दिनों (${forecastData.startDateLabel} – ${forecastData.endDateLabel}) में न तो 50% से अधिक बारिश और न ही कोहरे के संकेत हैं।`
                : `Neither rain above 50% probability nor fog events are expected over the next 30 days (${forecastData.startDateLabel} – ${forecastData.endDateLabel}) in ${activeLocation.name}.`}
            </p>
          </div>
          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-2xl bg-white/80 dark:bg-black/45 border border-slate-200/80 dark:border-white/15 px-4 py-2.5 text-xs text-slate-700 dark:text-rose-100/80">
            <span>
              {tx('Days checked:', 'जाँचे गए दिन:')}{' '}
              <strong className="font-data text-slate-950 dark:text-white">
                {forecastData.totalDaysChecked}
              </strong>
            </span>
            <span aria-hidden="true">•</span>
            <span>
              {tx('Peak rain chance:', 'अधिकतम बारिश संभावना:')}{' '}
              <strong className="font-data text-slate-950 dark:text-white">
                {forecastData.highestProbabilityOverall}%
              </strong>
            </span>
            <span aria-hidden="true">•</span>
            <span>
              {tx('Peak fog chance:', 'अधिकतम कोहरा संभावना:')}{' '}
              <strong className="font-data text-slate-950 dark:text-white">
                {forecastData.highestFogProbabilityOverall}%
              </strong>
            </span>
          </div>
        </div>
      ) : forecastData ? (
        <div className="space-y-6">
          {/* SECTION 1: RAIN TRACKING */}
          {showRainSection && (
            <section aria-labelledby="rain-tracking-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-sky-600 text-white flex items-center justify-center shadow-sm">
                    <CloudRain className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <h2
                    id="rain-tracking-heading"
                    className="text-sm sm:text-base font-display font-bold text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]"
                  >
                    {isHindi
                      ? `बारिश ट्रैकिंग · ${rainyDays.length} दिन (> 50% संभावना)`
                      : `Rain Tracking · ${rainyDays.length} ${rainyDays.length === 1 ? 'day' : 'days'} (> 50% chance)`}
                  </h2>
                </div>
                <p className="text-xs text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
                  {tx('Peak rain chance:', 'अधिकतम बारिश संभावना:')}{' '}
                  <span className="font-data font-bold">
                    {forecastData.highestProbabilityOverall}%
                  </span>
                </p>
              </div>

              {rainyDays.length === 0 ? (
                <div className="rounded-3xl glass-panel px-5 py-7 text-center space-y-2.5">
                  <div className="w-11 h-11 mx-auto rounded-xl bg-black text-sky-300 border border-white/15 flex items-center justify-center">
                    <Sun className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                    {tx(
                      'No rain expected in the next 30 days',
                      'अगले 30 दिनों में कोई बारिश की संभावना नहीं है'
                    )}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-rose-100/75 max-w-md mx-auto">
                    {isHindi
                      ? `${activeLocation.name} में अगले 30 दिनों में 50% से अधिक बारिश संभावना वाला कोई दिन नहीं है (अधिकतम: ${forecastData.highestProbabilityOverall}%)।`
                      : `No day exceeds 50% rain probability in ${activeLocation.name} over the next 30 days (peak: ${forecastData.highestProbabilityOverall}%).`}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {rainyDays.map((day) => (
                    <article
                      key={`rain-${day.dateIso}`}
                      className="rounded-3xl glass-panel p-5 space-y-4 flex flex-col justify-between"
                    >
                      {/* Top Row: Date + Probability & Expected Rainfall */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 text-base font-display font-bold text-slate-900 dark:text-white">
                              <CalendarDays
                                className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0"
                                aria-hidden="true"
                              />
                              {day.formattedDate}
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-black text-white">
                              {translateDayName(day.dayName)} · {formatRelativeDay(day.daysFromNow)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-700 dark:text-rose-100/80">
                            <span>{translateCondition(day.conditionLabel)}</span>
                            <span aria-hidden="true">•</span>
                            <span className="font-data font-semibold text-sky-700 dark:text-sky-300">
                              {tx('Expected rainfall:', 'अनुमानित वर्षा:')}{' '}
                              {day.totalRainMm > 0 ? `${day.totalRainMm} mm` : '< 0.5 mm'}
                            </span>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="inline-flex items-center gap-1 text-xl sm:text-2xl font-data font-bold text-sky-700 dark:text-sky-300 leading-none">
                            <Droplets className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>{day.maxProbability}%</span>
                          </div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-rose-100/60 mt-1">
                            {tx('Rain Chance', 'बारिश संभावना')}
                          </p>
                        </div>
                      </div>

                      {/* Visual Probability Bar */}
                      <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500 transition-all duration-500"
                          style={{ width: `${Math.min(100, Math.max(0, day.maxProbability))}%` }}
                        />
                      </div>

                      {/* Exact Rain Time Slots */}
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-rose-100/70 flex items-center gap-1.5">
                          <Clock
                            className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300"
                            aria-hidden="true"
                          />
                          {tx('Rain Time Slots', 'बारिश के सटीक समय स्लॉट')}
                        </p>
                        <div className="space-y-1.5">
                          {day.timeSlots.map((slot, sIdx) => (
                            <div
                              key={`rain-${day.dateIso}-${slot.startHour}-${sIdx}`}
                              className="flex items-center justify-between gap-2 rounded-xl bg-white/80 dark:bg-black/45 border border-slate-200/80 dark:border-white/15 px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-data font-semibold text-slate-900 dark:text-white">
                                  {slot.label === 'Expected during the day'
                                    ? tx('Expected during the day', 'दिन के दौरान संभावित')
                                    : slot.label}
                                </p>
                                <p className="text-[11px] text-slate-600 dark:text-rose-100/75 truncate">
                                  {translateCondition(slot.conditionLabel)} ·{' '}
                                  <span className="font-data font-medium text-slate-800 dark:text-sky-200">
                                    {slot.totalRainMm > 0 ? `${slot.totalRainMm} mm` : '< 0.5 mm'}
                                  </span>
                                </p>
                              </div>
                              <span className="font-data font-bold text-sky-700 dark:text-sky-300 shrink-0">
                                {slot.peakProbability}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* SECTION 2: FOG TRACKING */}
          {showFogSection && (
            <section aria-labelledby="fog-tracking-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-amber-600 text-white flex items-center justify-center shadow-sm">
                    <CloudFog className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <h2
                    id="fog-tracking-heading"
                    className="text-sm sm:text-base font-display font-bold text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]"
                  >
                    {isHindi
                      ? `कोहरा ट्रैकिंग · ${foggyDays.length} दिन`
                      : `Fog Tracking · ${foggyDays.length} ${foggyDays.length === 1 ? 'day' : 'days'}`}
                  </h2>
                </div>
                <p className="text-xs text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
                  {tx('Peak fog likelihood:', 'अधिकतम कोहरा संभावना:')}{' '}
                  <span className="font-data font-bold">
                    {forecastData.highestFogProbabilityOverall}%
                  </span>
                </p>
              </div>

              {foggyDays.length === 0 ? (
                <div className="rounded-3xl glass-panel px-5 py-7 text-center space-y-2.5">
                  <div className="w-11 h-11 mx-auto rounded-xl bg-black text-amber-300 border border-white/15 flex items-center justify-center">
                    <Eye className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                    {tx(
                      'No fog expected in the next 30 days',
                      'अगले 30 दिनों में कोहरे की कोई संभावना नहीं है'
                    )}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-rose-100/75 max-w-md mx-auto">
                    {isHindi
                      ? `${activeLocation.name} में अगले 30 दिनों के दौरान स्पष्ट दृश्यता बनी रहने का अनुमान है (अधिकतम कोहरा संभावना: ${forecastData.highestFogProbabilityOverall}%)।`
                      : `Clear visibility is expected in ${activeLocation.name} over the next 30 days with no significant fog slots detected (peak likelihood: ${forecastData.highestFogProbabilityOverall}%).`}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {foggyDays.map((day) => (
                    <article
                      key={`fog-${day.dateIso}`}
                      className="rounded-3xl glass-panel p-5 space-y-4 flex flex-col justify-between"
                    >
                      {/* Top Row: Date + Fog Condition & Visibility */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 text-base font-display font-bold text-slate-900 dark:text-white">
                              <CalendarDays
                                className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0"
                                aria-hidden="true"
                              />
                              {day.formattedDate}
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-black text-white">
                              {translateDayName(day.dayName)} · {formatRelativeDay(day.daysFromNow)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-700 dark:text-rose-100/80">
                            <span className="font-medium">
                              {translateCondition(day.conditionLabel)}
                            </span>
                            {day.minVisibilityKm !== undefined && (
                              <>
                                <span aria-hidden="true">•</span>
                                <span className="inline-flex items-center gap-1 font-data font-semibold text-amber-700 dark:text-amber-300">
                                  <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  {tx('Min visibility:', 'न्यूनतम दृश्यता:')}{' '}
                                  {day.minVisibilityKm} km
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="inline-flex items-center gap-1 text-xl sm:text-2xl font-data font-bold text-amber-700 dark:text-amber-300 leading-none">
                            <CloudFog className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>{day.maxProbability}%</span>
                          </div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-rose-100/60 mt-1">
                            {tx('Fog Chance', 'कोहरा संभावना')}
                          </p>
                        </div>
                      </div>

                      {/* Visual Fog Intensity Bar */}
                      <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-500 to-orange-500 transition-all duration-500"
                          style={{ width: `${Math.min(100, Math.max(0, day.maxProbability))}%` }}
                        />
                      </div>

                      {/* Exact Fog Time Slots */}
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-rose-100/70 flex items-center gap-1.5">
                          <Clock
                            className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300"
                            aria-hidden="true"
                          />
                          {tx('Fog Time Slots', 'कोहरे के सटीक समय स्लॉट')}
                        </p>
                        <div className="space-y-1.5">
                          {day.timeSlots.map((slot, sIdx) => (
                            <div
                              key={`fog-${day.dateIso}-${slot.startHour}-${sIdx}`}
                              className="flex items-center justify-between gap-2 rounded-xl bg-white/80 dark:bg-black/45 border border-slate-200/80 dark:border-white/15 px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-data font-semibold text-slate-900 dark:text-white">
                                  {slot.label}
                                </p>
                                <p className="text-[11px] text-slate-600 dark:text-rose-100/75 truncate">
                                  {translateCondition(slot.conditionLabel)}
                                  {slot.minVisibilityKm !== undefined && (
                                    <>
                                      {' '}
                                      ·{' '}
                                      <span className="font-data font-medium text-amber-800 dark:text-amber-200">
                                        {tx('Visibility', 'दृश्यता')} {slot.minVisibilityKm} km
                                      </span>
                                    </>
                                  )}
                                </p>
                              </div>
                              <span className="font-data font-bold text-amber-700 dark:text-amber-300 shrink-0">
                                {slot.peakProbability}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      ) : null}
    </div>
  );
};
