import React, { useEffect, useMemo, useState } from 'react';
import { Sunrise, Sunset } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { WeatherData } from '../types/weather';
import { useLanguage } from '../contexts/LanguageContext';

interface SunCycleCountdownProps {
  hasValidLocation: boolean;
  weather: WeatherData | null;
  onClick?: () => void;
}

interface NextSunEvent {
  phase: 'sunrise' | 'sunset';
  targetMs: number;
  clockLabel: string;
}

function splitCountdownHms(diffMs: number): {
  hours: string;
  minutes: string;
  seconds: string;
  formatted: string;
} {
  const totalSeconds = Math.max(0, Math.floor(diffMs / 1000));
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return {
    hours,
    minutes,
    seconds,
    formatted: `${hours}:${minutes}:${seconds}`,
  };
}

function formatLocationClock(
  timestampMs: number,
  utcOffsetSeconds: number,
  isHindi: boolean
): string {
  const shifted = new Date(timestampMs + utcOffsetSeconds * 1000);
  const hours24 = shifted.getUTCHours();
  const mins = String(shifted.getUTCMinutes()).padStart(2, '0');
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  if (isHindi) {
    const period =
      hours24 >= 4 && hours24 < 12
        ? 'सुबह'
        : hours24 >= 12 && hours24 < 17
          ? 'दोपहर'
          : hours24 >= 17 && hours24 < 20
            ? 'शाम'
            : 'रात';
    return `${period} ${hours12}:${mins}`;
  }
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  return `${hours12}:${mins} ${suffix}`;
}

function resolveNextSunEvent(
  weather: WeatherData | null,
  nowMs: number,
  isHindi: boolean
): NextSunEvent | null {
  if (!weather || !Array.isArray(weather.daily) || weather.daily.length === 0) {
    return null;
  }

  const offset =
    typeof weather.utcOffsetSeconds === 'number'
      ? weather.utcOffsetSeconds
      : -new Date().getTimezoneOffset() * 60;

  const events: Array<{ phase: 'sunrise' | 'sunset'; ts: number }> = [];

  for (const day of weather.daily) {
    if (typeof day.sunriseTimestampMs === 'number' && Number.isFinite(day.sunriseTimestampMs)) {
      events.push({ phase: 'sunrise', ts: day.sunriseTimestampMs });
    }
    if (typeof day.sunsetTimestampMs === 'number' && Number.isFinite(day.sunsetTimestampMs)) {
      events.push({ phase: 'sunset', ts: day.sunsetTimestampMs });
    }
  }

  events.sort((a, b) => a.ts - b.ts);

  // Pick the next upcoming Sunrise or Sunset relative to device's current time:
  // Before sunrise -> counts down to Sunrise; immediately after sunrise -> switches to Sunset;
  // immediately after sunset -> switches to next day's Sunrise.
  const upcoming = events.find((ev) => ev.ts > nowMs);
  if (upcoming) {
    return {
      phase: upcoming.phase,
      targetMs: upcoming.ts,
      clockLabel: formatLocationClock(upcoming.ts, offset, isHindi),
    };
  }

  // Fallback if all cached daily timestamps are slightly in the past
  const firstSunrise = weather.daily[0]?.sunriseTimestampMs;
  if (typeof firstSunrise === 'number' && Number.isFinite(firstSunrise)) {
    let nextTs = firstSunrise;
    while (nextTs <= nowMs) {
      nextTs += 24 * 60 * 60 * 1000;
    }
    return {
      phase: 'sunrise',
      targetMs: nextTs,
      clockLabel: formatLocationClock(nextTs, offset, isHindi),
    };
  }

  return null;
}

export const SunCycleCountdown: React.FC<SunCycleCountdownProps> = ({
  hasValidLocation,
  weather,
  onClick,
}) => {
  const { isHindi, tx } = useLanguage();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Tick every second using the device's live clock so Sunrise -> Sunset transitions happen automatically
  useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [weather?.fetchedAt]);

  const nextEvent = useMemo(
    () => (hasValidLocation ? resolveNextSunEvent(weather, nowMs, isHindi) : null),
    [hasValidLocation, weather, nowMs, isHindi]
  );

  const remainingMs = nextEvent ? Math.max(0, nextEvent.targetMs - nowMs) : 0;
  const parts = nextEvent ? splitCountdownHms(remainingMs) : null;
  const countdownText = parts ? parts.formatted : '--:--:--';
  const isSunrise = !nextEvent || nextEvent.phase === 'sunrise';

  const phaseLabel = !nextEvent
    ? tx('Sunrise / Sunset', 'सूर्योदय / सूर्यास्त')
    : isSunrise
      ? tx('Sunrise in', 'सूर्योदय में')
      : tx('Sunset in', 'सूर्यास्त में');

  const ariaLabel = nextEvent
    ? isSunrise
      ? tx(
          `Time until sunrise: ${countdownText}, at ${nextEvent.clockLabel}`,
          `सूर्योदय में शेष समय: ${countdownText}, ${nextEvent.clockLabel} बजे`
        )
      : tx(
          `Time until sunset: ${countdownText}, at ${nextEvent.clockLabel}`,
          `सूर्यास्त में शेष समय: ${countdownText}, ${nextEvent.clockLabel} बजे`
        )
    : tx('Sunrise and sunset countdown waiting for location', 'सूर्योदय और सूर्यास्त काउंटडाउन');

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      title={
        nextEvent
          ? `${isSunrise ? tx('Sunrise', 'सूर्योदय') : tx('Sunset', 'सूर्यास्त')} · ${nextEvent.clockLabel}`
          : tx('Set location for live sunrise & sunset countdown', 'लाइव काउंटडाउन के लिए लोकेशन सेट करें')
      }
      className={`group relative inline-flex items-center justify-center gap-2 min-h-[44px] px-3 sm:px-3.5 py-1.5 rounded-xl border shadow-[0_8px_22px_-6px_rgba(0,0,0,0.35)] transition-all duration-200 active:scale-[0.98] text-left shrink-0 ${
        !nextEvent
          ? 'bg-white/95 hover:bg-white text-slate-900 border-slate-200/90'
          : isSunrise
            ? 'bg-gradient-to-r from-amber-50 via-white to-amber-50/90 hover:from-amber-100/90 hover:to-white text-slate-950 border-amber-300/90'
            : 'bg-gradient-to-r from-rose-50 via-white to-orange-50/90 hover:from-rose-100/90 hover:to-orange-50 text-slate-950 border-rose-300/90'
      }`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={nextEvent ? nextEvent.phase : 'idle'}
          initial={{ opacity: 0, scale: 0.85, y: 2 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.85, y: -2 }}
          transition={{ duration: 0.2 }}
          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${
            !nextEvent
              ? 'bg-slate-900 text-amber-300'
              : isSunrise
                ? 'bg-amber-500 text-white'
                : 'bg-gradient-to-br from-orange-500 to-rose-600 text-white'
          }`}
        >
          {isSunrise ? (
            <Sunrise className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Sunset className="w-4 h-4" aria-hidden="true" />
          )}
        </motion.span>
      </AnimatePresence>

      <div className="min-w-0 leading-tight">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 whitespace-nowrap">
          <span>{phaseLabel}</span>
          {nextEvent && (
            <span className="hidden md:inline font-data normal-case tracking-normal text-slate-500">
              · {nextEvent.clockLabel}
            </span>
          )}
        </div>
        <div
          className={`inline-flex items-baseline text-xs sm:text-sm font-data font-bold tabular-nums whitespace-nowrap ${
            !nextEvent
              ? 'text-slate-500'
              : isSunrise
                ? 'text-amber-700'
                : 'text-rose-700'
          }`}
        >
          {parts ? (
            <>
              <motion.span
                key={`h-${parts.hours}`}
                initial={{ scale: 1 }}
                animate={{ scale: [1, 1.2, 0.97, 1.1, 1] }}
                transition={{
                  duration: 0.68,
                  times: [0, 0.22, 0.44, 0.68, 1],
                  ease: 'easeInOut',
                }}
                className="inline-block origin-center"
              >
                {parts.hours}
              </motion.span>
              <span className="px-[1px] opacity-70" aria-hidden="true">
                :
              </span>
              <motion.span
                key={`m-${parts.minutes}`}
                initial={{ scale: 1 }}
                animate={{ scale: [1, 1.28, 0.95, 1.16, 1] }}
                transition={{
                  duration: 0.72,
                  times: [0, 0.22, 0.42, 0.66, 1],
                  ease: 'easeInOut',
                }}
                className="inline-block origin-center"
              >
                {parts.minutes}
              </motion.span>
              <motion.span
                key={`sep-${parts.seconds}`}
                initial={{ opacity: 0.9 }}
                animate={{ opacity: [0.95, 0.45, 0.95] }}
                transition={{ duration: 0.6, ease: 'easeInOut' }}
                className="px-[1px]"
                aria-hidden="true"
              >
                :
              </motion.span>
              <motion.span
                key={`s-${parts.seconds}`}
                initial={{ scale: 1 }}
                animate={{ scale: [1, 1.24, 0.96, 1.14, 1] }}
                transition={{
                  duration: 0.62,
                  times: [0, 0.22, 0.42, 0.64, 1],
                  ease: 'easeInOut',
                }}
                className="inline-block origin-center"
              >
                {parts.seconds}
              </motion.span>
            </>
          ) : (
            <span>--:--:--</span>
          )}
        </div>
      </div>
    </button>
  );
};
