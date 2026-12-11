import React, { useEffect, useState } from 'react';
import { Clock, MapPin, Sun, Sunrise, Sunset, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { WeatherData, WeatherLocation } from '../types/weather';
import { useLanguage } from '../contexts/LanguageContext';

interface SunDetailsModalProps {
  open: boolean;
  weather: WeatherData | null;
  activeLocation: WeatherLocation | null;
  onClose: () => void;
}

function formatCityClock(timestampMs: number | undefined, utcOffsetSeconds: number, fallback: string): string {
  if (typeof timestampMs !== 'number' || !Number.isFinite(timestampMs)) {
    return fallback;
  }
  const shifted = new Date(timestampMs + utcOffsetSeconds * 1000);
  const hours24 = shifted.getUTCHours();
  const mins = shifted.getUTCMinutes();
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

function formatDurationReadable(diffMs: number): string {
  const totalMinutes = Math.max(0, Math.round(Math.abs(diffMs) / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export const SunDetailsModal: React.FC<SunDetailsModalProps> = ({
  open,
  weather,
  activeLocation,
  onClose,
}) => {
  const { isHindi, tx, translateDayName } = useLanguage();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!open) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [open]);

  const offset = weather?.utcOffsetSeconds ?? 0;
  const today = weather?.daily?.[0];
  const sunriseMs = today?.sunriseTimestampMs;
  const sunsetMs = today?.sunsetTimestampMs;

  const sunriseLabel = today
    ? formatCityClock(sunriseMs, offset, today.sunrise)
    : '--:--';
  const sunsetLabel = today
    ? formatCityClock(sunsetMs, offset, today.sunset)
    : '--:--';

  const hasExactTimestamps =
    typeof sunriseMs === 'number' &&
    typeof sunsetMs === 'number' &&
    sunsetMs > sunriseMs;

  const daylightDuration = hasExactTimestamps
    ? formatDurationReadable(sunsetMs - sunriseMs)
    : null;

  const progressRatio = hasExactTimestamps
    ? Math.max(0, Math.min(1, (nowMs - sunriseMs) / (sunsetMs - sunriseMs)))
    : 0.5;

  const sunriseRelative = hasExactTimestamps
    ? nowMs < sunriseMs
      ? isHindi
        ? `${formatDurationReadable(sunriseMs - nowMs)} में`
        : `in ${formatDurationReadable(sunriseMs - nowMs)}`
      : isHindi
        ? `${formatDurationReadable(nowMs - sunriseMs)} पहले`
        : `${formatDurationReadable(nowMs - sunriseMs)} ago`
    : null;

  const sunsetRelative = hasExactTimestamps
    ? nowMs < sunsetMs
      ? isHindi
        ? `${formatDurationReadable(sunsetMs - nowMs)} में`
        : `in ${formatDurationReadable(sunsetMs - nowMs)}`
      : isHindi
        ? `${formatDurationReadable(nowMs - sunsetMs)} पहले`
        : `${formatDurationReadable(nowMs - sunsetMs)} ago`
    : null;

  const isDaytimeNow = hasExactTimestamps
    ? nowMs >= sunriseMs && nowMs < sunsetMs
    : Boolean(weather?.current.isDay);

  const locationTitle =
    weather?.location.name ||
    activeLocation?.name ||
    tx('No Location Set', 'कोई लोकेशन सेट नहीं है');
  const locationSubtitle =
    weather?.location.fullAddress ||
    activeLocation?.fullAddress ||
    [activeLocation?.region, activeLocation?.country].filter(Boolean).join(', ');

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sun-details-modal-title"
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
            className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white text-slate-950 border border-slate-200/90 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.65)] p-6 space-y-5 pb-safe"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto sm:hidden" />

            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-11 h-11 rounded-2xl bg-black text-amber-300 flex items-center justify-center shrink-0 shadow-sm">
                  <Sun className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="sun-details-modal-title"
                    className="text-lg font-bold tracking-tight text-slate-950 leading-snug"
                  >
                    {tx('Sun Details', 'सूर्य विवरण')}
                  </h2>
                  <p className="text-xs text-slate-600 flex items-center gap-1 mt-0.5 truncate">
                    <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                    <span className="truncate">{locationTitle}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={tx('Close sun details', 'सूर्य विवरण बंद करें')}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-950 hover:bg-slate-100 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {locationSubtitle && locationSubtitle !== locationTitle && (
              <p className="text-xs text-slate-600 leading-relaxed -mt-2">
                {locationSubtitle}
              </p>
            )}

            {!activeLocation ? (
              <div className="py-10 text-center text-sm text-slate-600">
                {tx(
                  'Enable your GPS location or enter a city manually to view sunrise and sunset details.',
                  'सूर्योदय और सूर्यास्त का विवरण देखने के लिए GPS लोकेशन चालू करें या अपना शहर मैन्युअल रूप से दर्ज करें।'
                )}
              </div>
            ) : !today ? (
              <div className="py-10 text-center text-sm text-slate-600">
                {isHindi
                  ? `${locationTitle} के लिए सूर्योदय और सूर्यास्त का समय लोड हो रहा है...`
                  : `Loading sunrise and sunset times for ${locationTitle}...`}
              </div>
            ) : (
              <>
                {/* Exact Sunrise & Sunset Primary Readout Cards */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-amber-50/90 border border-amber-200/90 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                      <Sunrise className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                      <span>{tx('Sunrise', 'सूर्योदय')}</span>
                    </div>
                    <p className="text-2xl sm:text-3xl font-bold font-data tracking-tight text-slate-950">
                      {sunriseLabel}
                    </p>
                    {sunriseRelative && (
                      <p className="text-xs font-data text-amber-900/80">
                        {sunriseRelative}
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl bg-orange-50/90 border border-orange-200/90 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-orange-900">
                      <Sunset className="w-4 h-4 text-orange-600 shrink-0" aria-hidden="true" />
                      <span>{tx('Sunset', 'सूर्यास्त')}</span>
                    </div>
                    <p className="text-2xl sm:text-3xl font-bold font-data tracking-tight text-slate-950">
                      {sunsetLabel}
                    </p>
                    {sunsetRelative && (
                      <p className="text-xs font-data text-orange-900/80">
                        {sunsetRelative}
                      </p>
                    )}
                  </div>
                </div>

                {/* Daylight Progress & Duration */}
                <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                      {isDaytimeNow
                        ? tx('Daylight in progress', 'अभी दिन का समय है')
                        : tx('Currently nighttime', 'अभी रात का समय है')}
                    </span>
                    {daylightDuration && (
                      <span className="font-data font-semibold text-slate-700">
                        {daylightDuration} {tx('total daylight', 'कुल दिन की अवधि')}
                      </span>
                    )}
                  </div>

                  <div className="relative h-2.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 transition-all duration-500"
                      style={{ width: `${Math.round(progressRatio * 100)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-data text-slate-600">
                    <span>
                      {tx('Sunrise', 'सूर्योदय')} {sunriseLabel}
                    </span>
                    <span>
                      {tx('Sunset', 'सूर्यास्त')} {sunsetLabel}
                    </span>
                  </div>
                </div>

                {/* Upcoming Days Sunrise & Sunset Schedule */}
                {weather && weather.daily.length > 1 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {tx('Upcoming Sun Schedule', 'आगामी दिनों का सूर्य समय')}
                    </h3>
                    <div className="divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 overflow-hidden">
                      {weather.daily.slice(0, 5).map((day) => (
                        <div
                          key={day.dateIso}
                          className="px-3.5 py-2.5 bg-white flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="font-semibold text-slate-900 min-w-[92px]">
                            {translateDayName(day.dayName)}{' '}
                            <span className="font-normal text-slate-500 font-data">
                              {day.shortDate}
                            </span>
                          </div>
                          <div className="flex items-center gap-4 font-data text-slate-800">
                            <span className="inline-flex items-center gap-1">
                              <Sunrise className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                              {formatCityClock(day.sunriseTimestampMs, offset, day.sunrise)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Sunset className="w-3.5 h-3.5 text-orange-500" aria-hidden="true" />
                              {formatCityClock(day.sunsetTimestampMs, offset, day.sunset)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
