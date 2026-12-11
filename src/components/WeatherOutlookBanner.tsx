import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  CloudSun,
  RefreshCw,
  Sun,
  Sunrise,
} from 'lucide-react';
import { motion } from 'motion/react';
import type {
  LiveWeatherChangeAlert,
  TemperatureUnit,
  WeatherCategory,
  WeatherData,
} from '../types/weather';
import { formatTemperature } from '../services/weatherApi';
import { useLanguage, type AppLanguage } from '../contexts/LanguageContext';
import { WeatherIcon } from './WeatherIcon';

interface WeatherOutlookBannerProps {
  weather: WeatherData;
  liveAlert: LiveWeatherChangeAlert | null;
  unit: TemperatureUnit;
  loading: boolean;
  nextRefreshAt: number;
  onRefresh: () => void;
}

interface ClearingSummary {
  eyebrow: string;
  countdownLabel: string;
  minutesLabel: string | null;
  detail: string;
  isSunOutNow: boolean;
}

interface TransitionAlert {
  id: string;
  timestampMs: number;
  fromCategory: WeatherCategory;
  toCategory: WeatherCategory;
  toWeatherCode: number;
  toConditionLabel: string;
  toIsDay: boolean;
  fromName: string;
  toName: string;
  minutesLeft: number;
  timeText: string;
  dayAndClock: string;
  precipProbability?: number;
  isSevere: boolean;
  isClearTransition: boolean;
  isStableClear: boolean;
}

interface StableClearOutlook {
  status: 'already-stable' | 'returns-clear' | 'no-clear-in-window';
  label: string;
  dayAndClock?: string;
  timeText?: string;
  hadPriorShift?: boolean;
}

function categoryShortName(category: WeatherCategory, lang: AppLanguage = 'en'): string {
  if (lang === 'hi') {
    switch (category) {
      case 'sunshine':
        return 'साफ़ आसमान';
      case 'cloudy':
        return 'बादल';
      case 'rain':
        return 'बारिश';
      case 'storm':
        return 'आंधी-तूफ़ान';
      case 'snow':
        return 'बर्फबारी';
    }
  }
  switch (category) {
    case 'sunshine':
      return 'Clear Sky';
    case 'cloudy':
      return 'Clouds';
    case 'rain':
      return 'Rain';
    case 'storm':
      return 'Storm';
    case 'snow':
      return 'Snow';
  }
}

function formatDuration(
  diffMs: number,
  lang: AppLanguage = 'en'
): { totalMinutes: number; readable: string } {
  const totalMinutes = Math.max(1, Math.round(diffMs / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (lang === 'hi') {
    if (hours === 0) return { totalMinutes, readable: `${mins} मिनट` };
    if (mins === 0) return { totalMinutes, readable: `${hours} घंटे` };
    return { totalMinutes, readable: `${hours} घं ${mins} मि` };
  }
  if (hours === 0) {
    return { totalMinutes, readable: `${mins}m` };
  }
  if (mins === 0) {
    return { totalMinutes, readable: `${hours}h` };
  }
  return { totalMinutes, readable: `${hours}h ${mins}m` };
}

function formatCityClock(
  timestampMs: number,
  utcOffsetSeconds: number,
  lang: AppLanguage = 'en'
): string {
  const shifted = new Date(timestampMs + utcOffsetSeconds * 1000);
  const hours24 = shifted.getUTCHours();
  const mins = String(shifted.getUTCMinutes()).padStart(2, '0');
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  if (lang === 'hi') {
    const period =
      hours24 >= 4 && hours24 < 12
        ? 'सुबह'
        : hours24 >= 12 && hours24 < 17
          ? 'दोपहर'
          : hours24 >= 17 && hours24 < 20
            ? 'शाम'
            : 'रात';
    return `${period} ${hours12}:${mins} बजे`;
  }
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  return `${hours12}:${mins} ${suffix}`;
}

function formatDayDate(
  timestampMs: number,
  utcOffsetSeconds: number,
  lang: AppLanguage = 'en'
): string {
  const shifted = new Date(timestampMs + utcOffsetSeconds * 1000);
  if (lang === 'hi') {
    return shifted.toLocaleDateString('hi-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });
  }
  return shifted.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

interface ResolvedSchedule {
  remainingMs: number;
  totalMinutes: number;
  durationReadable: string;
  targetMs: number;
  dayDate: string;
  clock: string;
}

function resolveTargetSchedule(
  rawTargetMs: number,
  baseNowMs: number,
  utcOffsetSeconds: number,
  lang: AppLanguage
): ResolvedSchedule {
  const remainingMs = Math.max(60_000, rawTargetMs - baseNowMs);
  const dur = formatDuration(remainingMs, lang);
  // Derive the displayed target timestamp directly from baseNowMs + total remaining minutes
  // so the calendar day/date and clock ALWAYS align mathematically with the displayed countdown.
  const alignedTargetMs = baseNowMs + dur.totalMinutes * 60_000;
  return {
    remainingMs,
    totalMinutes: dur.totalMinutes,
    durationReadable: dur.readable,
    targetMs: alignedTargetMs,
    dayDate: formatDayDate(alignedTargetMs, utcOffsetSeconds, lang),
    clock: formatCityClock(alignedTargetMs, utcOffsetSeconds, lang),
  };
}

function formatDayAndClock(
  timestampMs: number,
  baseNowMs: number,
  utcOffsetSeconds: number,
  lang: AppLanguage = 'en'
): string {
  const shiftedPt = new Date(timestampMs + utcOffsetSeconds * 1000);
  const shiftedNow = new Date(baseNowMs + utcOffsetSeconds * 1000);
  const ptDayKey = Date.UTC(
    shiftedPt.getUTCFullYear(),
    shiftedPt.getUTCMonth(),
    shiftedPt.getUTCDate()
  );
  const nowDayKey = Date.UTC(
    shiftedNow.getUTCFullYear(),
    shiftedNow.getUTCMonth(),
    shiftedNow.getUTCDate()
  );
  const dayDiff = Math.round((ptDayKey - nowDayKey) / (24 * 60 * 60 * 1000));
  const clock = formatCityClock(timestampMs, utcOffsetSeconds, lang);
  const fullDayDate = formatDayDate(timestampMs, utcOffsetSeconds, lang);
  if (lang === 'hi') {
    if (dayDiff <= 0) return `आज ${clock}`;
    if (dayDiff === 1) return `कल ${clock}`;
    return `${fullDayDate}, ${clock}`;
  }
  if (dayDiff <= 0) return `Today at ${clock}`;
  if (dayDiff === 1) return `Tomorrow at ${clock}`;
  return `${fullDayDate} at ${clock}`;
}

function formatRefreshCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function computeClearingSummary(
  weather: WeatherData,
  nowMs: number,
  lang: AppLanguage
): ClearingSummary {
  const isHi = lang === 'hi';
  // Floor to the current minute so (baseNowMs + totalMinutes) lands on exact forecast timestamps
  const baseNowMs = Math.floor(nowMs / 60_000) * 60_000;
  const futurePoints = [...(weather.timeline || [])]
    .filter((p) => p.timestampMs > baseNowMs + 60_000)
    .sort((a, b) => a.timestampMs - b.timestampMs);
  const offset =
    typeof weather.utcOffsetSeconds === 'number'
      ? weather.utcOffsetSeconds
      : -new Date().getTimezoneOffset() * 60;
  const { category, isDay } = weather.current;

  const nextSunrise = weather.daily
    .map((d) => d.sunriseTimestampMs)
    .find((ts): ts is number => typeof ts === 'number' && ts > baseNowMs + 60_000);

  const nextSunset = weather.daily
    .map((d) => d.sunsetTimestampMs)
    .find((ts): ts is number => typeof ts === 'number' && ts > baseNowMs + 60_000);

  // Case 1: Already clear & sunny during daytime
  if (category === 'sunshine' && isDay) {
    const sunsetSchedule = nextSunset
      ? resolveTargetSchedule(nextSunset, baseNowMs, offset, lang)
      : null;
    const sunsetInfo = sunsetSchedule
      ? isHi
        ? `सूर्यास्त ${sunsetSchedule.durationReadable} में (${sunsetSchedule.clock})`
        : `Sunset in ${sunsetSchedule.durationReadable} (${sunsetSchedule.clock})`
      : isHi
        ? 'दिन में मौसम साफ़ है'
        : 'Clear daytime conditions';
    return {
      eyebrow: isHi ? 'सूर्य और आसमान की स्थिति' : 'Sun & Sky Status',
      countdownLabel: isHi ? 'अभी धूप निकली हुई है' : 'Sun is out now',
      minutesLabel: null,
      detail: sunsetInfo,
      isSunOutNow: true,
    };
  }

  // Case 2: Clear sky at night — calculate exact countdown to sunrise / daytime sun
  if (category === 'sunshine' && !isDay) {
    const firstSunnyDayPoint = futurePoints.find((p) => p.category === 'sunshine' && p.isDay);
    // Only treat nextSunrise as sunshine when the forecast stays clear at/around sunrise
    const isClearAtNextSunrise =
      typeof nextSunrise === 'number' &&
      (!firstSunnyDayPoint ||
        Math.abs(firstSunnyDayPoint.timestampMs - nextSunrise) <= 90 * 60_000);

    if (nextSunrise && isClearAtNextSunrise) {
      const sunriseSchedule = resolveTargetSchedule(nextSunrise, baseNowMs, offset, lang);
      return {
        eyebrow: isHi ? 'सूरज निकलने में शेष समय' : 'Time Until Sun Comes Out',
        countdownLabel: sunriseSchedule.durationReadable,
        minutesLabel: isHi
          ? `${sunriseSchedule.totalMinutes} मिनट`
          : `${sunriseSchedule.totalMinutes} min`,
        detail: isHi
          ? `साफ़ रात · ${sunriseSchedule.dayDate}, ${sunriseSchedule.clock} धूप निकलने की संभावना`
          : `Clear night · Sunshine expected on ${sunriseSchedule.dayDate} at ${sunriseSchedule.clock}`,
        isSunOutNow: false,
      };
    }

    if (firstSunnyDayPoint) {
      const sunSchedule = resolveTargetSchedule(
        firstSunnyDayPoint.timestampMs,
        baseNowMs,
        offset,
        lang
      );
      const sunriseNote = nextSunrise
        ? isHi
          ? `सूर्योदय ${formatCityClock(nextSunrise, offset, lang)} · `
          : `Sunrise ${formatCityClock(nextSunrise, offset, lang)} · `
        : '';
      return {
        eyebrow: isHi ? 'सूरज निकलने में शेष समय' : 'Time Until Sun Comes Out',
        countdownLabel: sunSchedule.durationReadable,
        minutesLabel: isHi
          ? `${sunSchedule.totalMinutes} मिनट`
          : `${sunSchedule.totalMinutes} min`,
        detail: isHi
          ? `${sunriseNote}${sunSchedule.dayDate}, ${sunSchedule.clock} धूप निकलने की संभावना`
          : `${sunriseNote}Sunshine expected on ${sunSchedule.dayDate} at ${sunSchedule.clock}`,
        isSunOutNow: false,
      };
    }
  }

  // Case 3: Currently Rain, Storm, or Snow — check when precipitation clears & when sun returns
  if (category === 'rain' || category === 'storm' || category === 'snow') {
    const nextDry = futurePoints.find(
      (p) => p.category !== 'rain' && p.category !== 'storm' && p.category !== 'snow'
    );
    const nextSun = futurePoints.find((p) => p.category === 'sunshine' && p.isDay);

    if (nextSun && (!nextDry || nextSun.timestampMs <= nextDry.timestampMs + 30 * 60_000)) {
      const sunSchedule = resolveTargetSchedule(nextSun.timestampMs, baseNowMs, offset, lang);
      return {
        eyebrow: isHi ? 'सूरज निकलने में शेष समय' : 'Time Until Sun Comes Out',
        countdownLabel: sunSchedule.durationReadable,
        minutesLabel: isHi
          ? `${sunSchedule.totalMinutes} मिनट`
          : `${sunSchedule.totalMinutes} min`,
        detail: isHi
          ? `${sunSchedule.dayDate}, ${sunSchedule.clock} मौसम साफ़ होकर धूप निकलने की संभावना`
          : `Sunshine expected on ${sunSchedule.dayDate} at ${sunSchedule.clock}`,
        isSunOutNow: false,
      };
    }

    if (nextDry) {
      const drySchedule = resolveTargetSchedule(nextDry.timestampMs, baseNowMs, offset, lang);
      const sunSchedule = nextSun
        ? resolveTargetSchedule(nextSun.timestampMs, baseNowMs, offset, lang)
        : null;
      const sunFollowup = sunSchedule
        ? isHi
          ? ` · ${sunSchedule.dayDate}, ${sunSchedule.clock} धूप निकलने की संभावना`
          : ` · Sunshine expected on ${sunSchedule.dayDate} at ${sunSchedule.clock}`
        : '';
      return {
        eyebrow: isHi
          ? `${categoryShortName(category, lang)} थमने में शेष समय`
          : `Time Until ${categoryShortName(category, lang)} Clears`,
        countdownLabel: drySchedule.durationReadable,
        minutesLabel: isHi
          ? `${drySchedule.totalMinutes} मिनट`
          : `${drySchedule.totalMinutes} min`,
        detail: isHi
          ? `${drySchedule.dayDate}, ${drySchedule.clock} के आसपास थमेगी${sunFollowup}`
          : `Clears on ${drySchedule.dayDate} around ${drySchedule.clock}${sunFollowup}`,
        isSunOutNow: false,
      };
    }

    return {
      eyebrow: isHi ? 'मौसम साफ़ होने का अनुमान' : 'Sky Clearing Outlook',
      countdownLabel: isHi ? '72 घं से अधिक' : 'Over 72h',
      minutesLabel: null,
      detail: isHi
        ? `अगले 72 घंटों तक ${categoryShortName(category, lang)} जारी रहने की संभावना`
        : `Persistent ${categoryShortName(category, lang).toLowerCase()} across the next 72 hours`,
      isSunOutNow: false,
    };
  }

  // Case 4: Currently Cloudy / Fog — connect sky-clearing day/date and daytime sunshine directly to remaining time
  const nextClearAny = futurePoints.find((p) => p.category === 'sunshine');
  const nextSun = futurePoints.find(
    (p) =>
      p.category === 'sunshine' &&
      p.isDay &&
      (!nextClearAny || p.timestampMs >= nextClearAny.timestampMs)
  );

  if (nextSun) {
    const sunSchedule = resolveTargetSchedule(nextSun.timestampMs, baseNowMs, offset, lang);
    const hasEarlierClear =
      nextClearAny && nextClearAny.timestampMs < nextSun.timestampMs - 45 * 60_000;
    const clearSchedule = hasEarlierClear
      ? resolveTargetSchedule(nextClearAny.timestampMs, baseNowMs, offset, lang)
      : null;

    const earlierClear = clearSchedule
      ? isHi
        ? `${clearSchedule.dayDate}, ${clearSchedule.clock} आसमान साफ़ होगा (${clearSchedule.durationReadable} में) · `
        : `Skies clear on ${clearSchedule.dayDate} at ${clearSchedule.clock} (in ${clearSchedule.durationReadable}) · `
      : '';

    return {
      eyebrow: isHi ? 'सूरज निकलने में शेष समय' : 'Time Until Sun Comes Out',
      countdownLabel: sunSchedule.durationReadable,
      minutesLabel: isHi
        ? `${sunSchedule.totalMinutes} मिनट`
        : `${sunSchedule.totalMinutes} min`,
      detail: isHi
        ? `${earlierClear}${sunSchedule.dayDate}, ${sunSchedule.clock} धूप निकलने की संभावना`
        : `${earlierClear}Sunshine expected on ${sunSchedule.dayDate} at ${sunSchedule.clock}`,
      isSunOutNow: false,
    };
  }

  if (nextClearAny) {
    const clearSchedule = resolveTargetSchedule(
      nextClearAny.timestampMs,
      baseNowMs,
      offset,
      lang
    );
    return {
      eyebrow: isHi ? 'मौसम साफ़ होने में शेष समय' : 'Time Until Weather Clears',
      countdownLabel: clearSchedule.durationReadable,
      minutesLabel: isHi
        ? `${clearSchedule.totalMinutes} मिनट`
        : `${clearSchedule.totalMinutes} min`,
      detail: isHi
        ? `${clearSchedule.dayDate}, ${clearSchedule.clock} के आसपास बादल छंटेंगे`
        : `Cloud cover clears on ${clearSchedule.dayDate} around ${clearSchedule.clock}`,
      isSunOutNow: false,
    };
  }

  return {
    eyebrow: isHi ? 'मौसम साफ़ होने का अनुमान' : 'Sky Clearing Outlook',
    countdownLabel: isHi ? '72 घं से अधिक' : 'Over 72h',
    minutesLabel: null,
    detail: isHi
      ? 'अगले 72 घंटों तक बादल छाए रहने की संभावना है'
      : 'Cloud cover expected to persist across the next 72 hours',
    isSunOutNow: false,
  };
}

function computeChronologicalTransitions(
  weather: WeatherData,
  nowMs: number,
  lang: AppLanguage,
  translateCondition: (label: string) => string
): { transitions: TransitionAlert[]; stableClear: StableClearOutlook } {
  const baseNowMs = Math.floor(nowMs / 60_000) * 60_000;
  const futurePoints = [...(weather.timeline || [])]
    .filter((p) => p.timestampMs > baseNowMs + 60_000 && p.timestampMs <= baseNowMs + 96 * 60 * 60 * 1000)
    .sort((a, b) => a.timestampMs - b.timestampMs);

  const offset =
    typeof weather.utcOffsetSeconds === 'number'
      ? weather.utcOffsetSeconds
      : -new Date().getTimezoneOffset() * 60;
  const alerts: TransitionAlert[] = [];

  let prevCategory: WeatherCategory = weather.current.category;
  let prevLabel: string =
    translateCondition(weather.current.conditionLabel) || categoryShortName(prevCategory, lang);

  for (let i = 0; i < futurePoints.length; i++) {
    const pt = futurePoints[i];
    const nextLabel = translateCondition(pt.conditionLabel) || categoryShortName(pt.category, lang);

    if (nextLabel !== prevLabel || pt.category !== prevCategory) {
      // Check if this transition enters Clear Sky / normal clear conditions and remains stable
      const isClearTransition = pt.category === 'sunshine';
      let isStableClear = false;
      if (isClearTransition) {
        const nextPt = futurePoints[i + 1];
        const nextNextPt = futurePoints[i + 2];
        // Stable if it stays clear across at least 2 consecutive timeline points (or reaches end of forecast)
        isStableClear =
          !nextPt ||
          (nextPt.category === 'sunshine' && (!nextNextPt || nextNextPt.category === 'sunshine'));
      }

      const schedule = resolveTargetSchedule(pt.timestampMs, baseNowMs, offset, lang);
      const isSevere =
        pt.category === 'storm' || pt.category === 'rain' || pt.category === 'snow';

      alerts.push({
        id: `${prevLabel}_${nextLabel}_${pt.timestampMs}`,
        timestampMs: schedule.targetMs,
        fromCategory: prevCategory,
        toCategory: pt.category,
        toWeatherCode: pt.weatherCode,
        toConditionLabel: pt.conditionLabel,
        toIsDay: pt.isDay,
        fromName: prevLabel,
        toName: nextLabel,
        minutesLeft: schedule.totalMinutes,
        timeText:
          schedule.totalMinutes >= 60
            ? schedule.durationReadable
            : lang === 'hi'
              ? `${schedule.totalMinutes} मिनट`
              : `${schedule.totalMinutes} min`,
        dayAndClock: formatDayAndClock(schedule.targetMs, baseNowMs, offset, lang),
        precipProbability: pt.precipProbability,
        isSevere,
        isClearTransition,
        isStableClear,
      });

      prevCategory = pt.category;
      prevLabel = nextLabel;
    }
  }

  // Determine stable clear outlook for explicit summary banner
  const firstStableClearAlert =
    alerts.find((a) => a.isStableClear) || alerts.find((a) => a.isClearTransition);

  let stableClear: StableClearOutlook;
  if (weather.current.category === 'sunshine' && alerts.length === 0) {
    stableClear = {
      status: 'already-stable',
      label: translateCondition(weather.current.conditionLabel) || categoryShortName('sunshine', lang),
    };
  } else if (firstStableClearAlert) {
    stableClear = {
      status: 'returns-clear',
      label: firstStableClearAlert.toName,
      dayAndClock: firstStableClearAlert.dayAndClock,
      timeText: firstStableClearAlert.timeText,
      hadPriorShift: weather.current.category === 'sunshine',
    };
  } else if (weather.current.category === 'sunshine') {
    stableClear = {
      status: 'already-stable',
      label: translateCondition(weather.current.conditionLabel) || categoryShortName('sunshine', lang),
    };
  } else {
    stableClear = {
      status: 'no-clear-in-window',
      label: translateCondition(weather.current.conditionLabel),
    };
  }

  // Keep chronological list focused (up to 6 shifts) while guaranteeing the stable clear return is visible
  let visibleTransitions = alerts;
  if (alerts.length > 6) {
    const firstSix = alerts.slice(0, 6);
    if (
      firstStableClearAlert &&
      !firstSix.some((item) => item.id === firstStableClearAlert.id)
    ) {
      visibleTransitions = [...alerts.slice(0, 5), firstStableClearAlert];
    } else {
      visibleTransitions = firstSix;
    }
  }

  return { transitions: visibleTransitions, stableClear };
}

export const WeatherOutlookBanner: React.FC<WeatherOutlookBannerProps> = ({
  weather,
  liveAlert,
  unit,
  loading,
  nextRefreshAt,
  onRefresh,
}) => {
  const { lang, isHindi, tx, translateCondition } = useLanguage();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Immediately sync clock & recompute alerts the instant fresh live weather data arrives
  useEffect(() => {
    setNowMs(Date.now());
  }, [weather.fetchedAt, liveAlert?.checkedAtMs]);

  // Recompute weather outlook immediately on every live refresh, language toggle, or 15-second tick
  const minuteBucket = Math.floor(nowMs / 15_000);
  const clearing = useMemo(
    () => computeClearingSummary(weather, nowMs, lang),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [weather, weather.fetchedAt, minuteBucket, lang]
  );

  const { transitions, stableClear } = useMemo(
    () => computeChronologicalTransitions(weather, nowMs, lang, translateCondition),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [weather, weather.fetchedAt, minuteBucket, lang, translateCondition]
  );

  const refreshRemainingMs = Math.max(0, nextRefreshAt - nowMs);
  const refreshCountdown = formatRefreshCountdown(refreshRemainingMs);
  const refreshProgress = Math.max(
    0,
    Math.min(1, 1 - refreshRemainingMs / (5 * 60 * 1000))
  );

  const liveCheckedAtMs = liveAlert?.checkedAtMs ?? weather.fetchedAt;
  const liveCheckedClock = new Date(liveCheckedAtMs).toLocaleTimeString(
    isHindi ? 'hi-IN' : 'en-US',
    {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
    }
  );

  const liveConditionName = translateCondition(
    liveAlert?.currentCondition ?? weather.current.conditionLabel
  );
  const prevConditionName = liveAlert?.previousCondition
    ? translateCondition(liveAlert.previousCondition)
    : null;
  const liveTempDisplay = formatTemperature(
    liveAlert?.currentTempC ?? weather.current.temperatureC,
    unit
  );

  const liveBannerTone =
    liveAlert?.severity === 'alert'
      ? 'bg-rose-500/20 border-rose-300/50 text-white'
      : liveAlert?.severity === 'change'
        ? 'bg-amber-400/20 border-amber-300/50 text-white'
        : 'bg-emerald-500/15 border-emerald-300/40 text-white';

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Sun clearing countdown and live weather change alerts"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch"
    >
      {/* Left Card: Transparent Glowing Highlight for Exact Time Left Until Sun Comes Out */}
      <div className="lg:col-span-5 relative overflow-hidden rounded-3xl p-5 sm:p-6 bg-slate-950/28 border-2 border-amber-300/75 shadow-[0_0_32px_-4px_rgba(251,191,36,0.42),0_16px_38px_-12px_rgba(0,0,0,0.45)] flex flex-col justify-center">
        {/* Subtle sunlit ambient highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -left-12 w-40 h-40 rounded-full bg-amber-300/20 blur-2xl animate-sun-glow"
        />

        <div className="relative z-10 space-y-2.5">
          <p className="text-xs font-semibold text-amber-100 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] flex items-center gap-2">
            <span className="w-7 h-7 rounded-xl bg-amber-400/25 ring-1 ring-amber-300/70 shadow-[0_0_14px_rgba(251,191,36,0.5)] flex items-center justify-center shrink-0">
              {clearing.isSunOutNow ? (
                <Sun className="w-4 h-4 text-amber-200 animate-sun-spin" aria-hidden="true" />
              ) : (
                <Sunrise className="w-4 h-4 text-amber-200" aria-hidden="true" />
              )}
            </span>
            <span>{clearing.eyebrow}</span>
          </p>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-2xl sm:text-3xl font-display font-bold tracking-tight font-data text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              {clearing.countdownLabel}
            </span>
            {clearing.minutesLabel && (
              <span className="text-xs font-data font-bold text-amber-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                {clearing.minutesLabel} {tx('left', 'शेष')}
              </span>
            )}
          </div>

          <p className="text-xs sm:text-sm font-medium text-white/95 drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)] leading-relaxed">
            {clearing.detail}
          </p>
        </div>
      </div>

      {/* Right Card: Live-Data-Bound Weather Change Alerts */}
      <div className="lg:col-span-7 rounded-3xl bg-slate-950/28 text-white border border-white/25 shadow-[0_16px_38px_-12px_rgba(0,0,0,0.45)] p-5 sm:p-6 flex flex-col justify-between space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] flex items-center gap-1.5">
            <CloudSun className="w-4 h-4 text-amber-200 shrink-0" aria-hidden="true" />
            <span>{tx('Weather Change Alerts', 'मौसम बदलाव अलर्ट')}</span>
            <span className="text-emerald-200 font-semibold">
              · {tx('Live Now', 'लाइव अपडेट')}
            </span>
          </h2>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-[11px] font-semibold text-white transition-colors active:scale-[0.97] disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{loading ? tx('Checking...', 'जाँच जारी...') : tx('Check Live', 'लाइव जाँच')}</span>
            </button>
            <div className="hidden sm:flex flex-col items-end gap-1">
              <span className="text-[11px] text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] font-data inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-amber-200 shrink-0" aria-hidden="true" />
                {tx(`Next auto ${refreshCountdown}`, `अगला ${refreshCountdown}`)}
              </span>
              <div
                aria-hidden="true"
                className="w-24 h-1 rounded-full bg-white/20 overflow-hidden"
              >
                <div
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-amber-300 via-rose-300 to-white transition-transform duration-700 ease-out"
                  style={{ transform: `scaleX(${refreshProgress})` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Immediate Live Current-Time Alert Strip (updates immediately on every refresh) */}
        <motion.div
          key={liveCheckedAtMs}
          initial={{ opacity: 0.55, y: -3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className={`rounded-2xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${liveBannerTone}`}
        >
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-black/40 border border-white/20 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
              <WeatherIcon
                category={liveAlert?.currentCategory ?? weather.current.category}
                weatherCode={liveAlert?.currentWeatherCode ?? weather.current.weatherCode}
                conditionLabel={liveAlert?.currentCondition ?? weather.current.conditionLabel}
                isDay={liveAlert?.currentIsDay ?? weather.current.isDay}
                className="w-4 h-4"
              />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs sm:text-sm font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
                {liveAlert?.statusType === 'condition-changed' && prevConditionName ? (
                  <span className="inline-flex items-center gap-1.5 flex-wrap">
                    <span>{tx('Live Shift:', 'अभी बदला:')}</span>
                    <span className="text-white/85">{prevConditionName}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-amber-200 shrink-0" aria-hidden="true" />
                    <span className="text-amber-200">{liveConditionName}</span>
                  </span>
                ) : liveAlert?.statusType === 'temp-shifted' ? (
                  <span>{isHindi ? liveAlert.titleHi : liveAlert.titleEn}</span>
                ) : liveAlert?.statusType === 'active-weather' ? (
                  <span>
                    {tx('Active Right Now:', 'अभी सक्रिय मौसम:')}{' '}
                    <span className="text-amber-200">{liveConditionName}</span>
                  </span>
                ) : (
                  <span>
                    {tx('Live Now:', 'अभी का मौसम:')}{' '}
                    <span className="text-emerald-200">{liveConditionName}</span>
                  </span>
                )}
                <span className="font-data text-white/95">· {liveTempDisplay}</span>
              </div>
              <p className="text-[11px] text-white/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                {liveAlert?.statusType === 'active-weather' || liveAlert?.statusType === 'condition-changed'
                  ? isHindi
                    ? `${weather.current.precipitationMm > 0 ? `वर्षा ${weather.current.precipitationMm} मिमी · ` : ''}नमी ${weather.current.humidity}% · हवा ${weather.current.windSpeedKmh} किमी/घं`
                    : `${weather.current.precipitationMm > 0 ? `Precip ${weather.current.precipitationMm} mm · ` : ''}Humidity ${weather.current.humidity}% · Wind ${weather.current.windSpeedKmh} km/h`
                  : isHindi
                    ? `नमी ${weather.current.humidity}% · हवा ${weather.current.windSpeedKmh} किमी/घं · लाइव डेटा के अनुसार अपडेट किया गया`
                    : `Humidity ${weather.current.humidity}% · Wind ${weather.current.windSpeedKmh} km/h · Synced directly with live conditions`}
              </p>
            </div>
          </div>

          <span className="text-[11px] font-data font-semibold text-white/90 whitespace-nowrap shrink-0 pl-10 sm:pl-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
            {tx('Checked', 'जाँच')} {liveCheckedClock}
          </span>
        </motion.div>

        {transitions.length === 0 ? (
          <p className="text-sm text-white/95 drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)]">
            {tx(
              'No upcoming weather shifts expected in the next 72 hours · Holding steady at',
              'अगले 72 घंटों में मौसम में कोई बदलाव संभावित नहीं · मौसम स्थिर है:'
            )}{' '}
            <span className="font-bold text-white">
              {translateCondition(weather.current.conditionLabel)}
            </span>
            .
          </p>
        ) : (
          <ol className="divide-y divide-white/15 max-h-[190px] overflow-y-auto pr-1 no-scrollbar">
            {transitions.map((alert, idx) => (
              <li
                key={alert.id}
                className="py-2 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-[11px] font-data font-bold text-white/70 w-4 shrink-0 text-right drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                    {idx + 1}.
                  </span>
                  {alert.isSevere ? (
                    <AlertTriangle
                      className="w-4 h-4 text-amber-300 shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]"
                      aria-hidden="true"
                    />
                  ) : alert.isClearTransition ? (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-300 shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <WeatherIcon
                      category={alert.toCategory}
                      weatherCode={alert.toWeatherCode}
                      conditionLabel={alert.toConditionLabel}
                      isDay={alert.toIsDay}
                      className="w-4 h-4 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-bold text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)] inline-flex items-center gap-1.5">
                      <span>{alert.fromName}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-white/70 shrink-0" aria-hidden="true" />
                      <span className={alert.isClearTransition ? 'text-emerald-200' : 'text-white'}>
                        {alert.toName}
                      </span>
                    </span>
                    <span className="text-xs text-white/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
                      {alert.dayAndClock}
                      {typeof alert.precipProbability === 'number' && alert.precipProbability >= 20
                        ? ` · ${alert.precipProbability}% ${tx('precip', 'बारिश')}`
                        : ''}
                      {alert.isStableClear ? ` · ${tx('Stable clear', 'स्थिर साफ़ मौसम')}` : ''}
                    </span>
                  </div>
                </div>

                <span
                  className={`text-xs sm:text-sm font-data font-bold drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)] whitespace-nowrap shrink-0 pl-6 sm:pl-0 ${
                    alert.isSevere
                      ? 'text-amber-200'
                      : alert.isClearTransition
                        ? 'text-emerald-200'
                        : 'text-white'
                  }`}
                >
                  {isHindi ? `${alert.timeText} में` : `in ${alert.timeText}`}
                </span>
              </li>
            ))}
          </ol>
        )}

        {/* Explicit Return-to-Clear / Stable Normal State Summary */}
        <div className="pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs">
          {stableClear.status === 'returns-clear' ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isHindi
                    ? `मौसम फिर से स्थिर ${stableClear.label} में लौटेगा`
                    : stableClear.hadPriorShift
                      ? `Returns to stable ${stableClear.label} after shifts`
                      : `Returns to stable ${stableClear.label}`}
                </span>
              </span>
              <span className="font-data font-semibold text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                {stableClear.dayAndClock} · {isHindi ? `${stableClear.timeText} में` : `in ${stableClear.timeText}`}
              </span>
            </>
          ) : stableClear.status === 'already-stable' ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {isHindi
                  ? `आगामी पूर्वानुमान में मौसम स्थिर और साफ़ (${stableClear.label}) बना रहेगा।`
                  : `Currently in a stable, clear state (${stableClear.label}) across the upcoming forecast.`}
              </span>
            </span>
          ) : (
            <span className="text-white/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              {tx(
                'Clear Sky return not yet expected within the next 72 hours.',
                'अगले 72 घंटों में आसमान पूरी तरह साफ़ होने की संभावना अभी नहीं है।'
              )}
            </span>
          )}
        </div>
      </div>
    </motion.section>
  );
};
