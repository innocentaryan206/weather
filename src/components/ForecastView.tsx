import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Droplets,
  Gauge,
  LocateFixed,
  MapPin,
  Moon,
  Pencil,
  RefreshCw,
  Sun,
  Sunrise,
  Sunset,
  Wind,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { LiveWeatherChangeAlert, TemperatureUnit, WeatherData } from '../types/weather';
import {
  formatTemperature,
  WEATHER_CLEAR_NIGHT_BACKDROP,
  WEATHER_HERO_BACKDROPS,
  windDirectionLabel,
} from '../services/weatherApi';
import { useLanguage } from '../contexts/LanguageContext';
import { WeatherIcon } from './WeatherIcon';
import { PWAInstallButton } from './PWAInstallButton';
import { WeatherOutlookBanner } from './WeatherOutlookBanner';
import { SunCycleCountdown } from './SunCycleCountdown';

interface ForecastViewProps {
  hasValidLocation: boolean;
  weather: WeatherData | null;
  liveAlert: LiveWeatherChangeAlert | null;
  loading: boolean;
  error: string | null;
  geoState: 'idle' | 'requesting' | 'granted' | 'denied';
  geoError: string | null;
  geoBlocked: boolean;
  geoAttemptCount: number;
  unit: TemperatureUnit;
  darkMode: boolean;
  nextRefreshAt: number;
  onChangeUnit: (unit: TemperatureUnit) => void;
  onToggleDarkMode: () => void;
  onRequestLocation: () => void;
  onRefresh: () => void;
  onOpenLocations: () => void;
  onOpenManualLocation: () => void;
  onOpenSunDetails: () => void;
}

function getThermalBarGradient(minC: number, maxC: number): string {
  const avg = (minC + maxC) / 2;
  if (avg >= 27) return 'from-amber-400 via-orange-500 to-rose-500';
  if (avg >= 18) return 'from-sky-400 via-amber-400 to-orange-500';
  if (avg >= 10) return 'from-cyan-400 via-sky-500 to-blue-600';
  return 'from-indigo-400 via-sky-400 to-cyan-300';
}

export const ForecastView: React.FC<ForecastViewProps> = ({
  hasValidLocation,
  weather,
  liveAlert,
  loading,
  error,
  geoState,
  geoError,
  geoBlocked,
  geoAttemptCount,
  unit,
  darkMode,
  nextRefreshAt,
  onChangeUnit,
  onToggleDarkMode,
  onRequestLocation,
  onRefresh,
  onOpenLocations,
  onOpenManualLocation,
  onOpenSunDetails,
}) => {
  const { t, tx, translateCondition, translateDayName, translateWindDir } = useLanguage();
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [failedHeroSrcs, setFailedHeroSrcs] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Re-evaluate live day/night transitions every 30 seconds so icons switch automatically at sunrise/sunset
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const handleEnableLocationClick = () => {
    onRequestLocation();
  };

  const todaySun = weather?.daily?.[0];
  const isCurrentlyDay = weather
    ? typeof todaySun?.sunriseTimestampMs === 'number' &&
      typeof todaySun?.sunsetTimestampMs === 'number' &&
      todaySun.sunsetTimestampMs > todaySun.sunriseTimestampMs
      ? nowMs >= todaySun.sunriseTimestampMs && nowMs < todaySun.sunsetTimestampMs
      : weather.current.isDay
    : true;

  const heroBackdrop = weather
    ? weather.current.category === 'sunshine' && !isCurrentlyDay
      ? WEATHER_CLEAR_NIGHT_BACKDROP
      : WEATHER_HERO_BACKDROPS[weather.current.category]
    : WEATHER_HERO_BACKDROPS.sunshine;
  const heroImgFailed = Boolean(failedHeroSrcs[heroBackdrop]);

  // Compute global min/max across the 5-day range for proportional temperature bars
  const allMins = weather?.daily.map((d) => d.tempMinC) ?? [0];
  const allMaxs = weather?.daily.map((d) => d.tempMaxC) ?? [30];
  const spanMin = Math.min(...allMins);
  const spanMax = Math.max(...allMaxs);
  const spanRange = Math.max(1, spanMax - spanMin);

  const updatedTimeLabel = weather
    ? new Date(weather.fetchedAt).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      })
    : '';

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Mobile-First Utility Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onRequestLocation}
            disabled={geoState === 'requesting'}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[44px] px-2.5 sm:px-4 py-2 rounded-xl bg-white hover:bg-slate-50 active:scale-[0.97] text-slate-950 border border-slate-200/90 shadow-[0_8px_22px_-6px_rgba(0,0,0,0.35)] text-xs sm:text-sm font-semibold transition-all duration-200 whitespace-nowrap disabled:opacity-60"
          >
            <LocateFixed
              className={`w-4 h-4 text-slate-950 shrink-0 ${
                geoState === 'requesting' ? 'animate-spin' : ''
              }`}
            />
            <span className="truncate">
              {geoState === 'requesting' ? t.common.locating : t.common.myLocation}
            </span>
          </button>

          {/* Dynamic Live Sunrise -> Sunset Countdown Module */}
          <SunCycleCountdown
            hasValidLocation={hasValidLocation}
            weather={weather}
            onClick={onOpenSunDetails}
          />

          <button
            type="button"
            onClick={onOpenLocations}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[44px] px-2.5 sm:px-4 py-2 rounded-xl bg-white hover:bg-slate-50 active:scale-[0.97] text-slate-950 border border-slate-200/90 shadow-[0_8px_22px_-6px_rgba(0,0,0,0.35)] text-xs sm:text-sm font-semibold transition-all duration-200 whitespace-nowrap"
          >
            <MapPin className="w-4 h-4 text-slate-950 shrink-0" />
            <span>{t.common.switchCity}</span>
          </button>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2">
          <PWAInstallButton />

          <div className="flex items-center gap-2 ml-auto sm:ml-0">
            {/* °C / °F Segmented Control with Solid White Active Toggle (44px touch height) */}
            <div
              role="group"
              aria-label="Temperature unit"
              className="inline-flex items-center p-1 rounded-xl bg-slate-200/95 dark:bg-black/75 border border-slate-300/90 dark:border-white/20 shadow-[0_8px_22px_-6px_rgba(0,0,0,0.35)]"
            >
              {(['C', 'F'] as const).map((u) => {
                const selected = unit === u;
                return (
                  <button
                    key={u}
                    type="button"
                    onClick={() => onChangeUnit(u)}
                    className={`relative min-h-[36px] min-w-[44px] px-3 rounded-lg text-xs font-semibold font-data transition-colors whitespace-nowrap ${
                      selected
                        ? 'text-slate-950 font-bold'
                        : 'text-slate-700 dark:text-white/80 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="unit-pill-active"
                        transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-white shadow-sm ring-1 ring-slate-200/80"
                      />
                    )}
                    <span className="relative z-10">°{u}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="group min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl glass-control text-rose-700 dark:text-amber-300 active:scale-[0.95] transition-all duration-200 shrink-0"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 transition-transform duration-300 group-hover:rotate-45" />
              ) : (
                <Moon className="w-4 h-4 transition-transform duration-300 group-hover:-rotate-12" />
              )}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading || !hasValidLocation}
              aria-label="Refresh weather forecast"
              className="group min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl glass-control text-slate-700 dark:text-rose-100 active:scale-[0.95] transition-all duration-200 shrink-0 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 transition-transform duration-300 ${
                  loading ? 'animate-spin text-rose-600 dark:text-rose-300' : 'group-hover:rotate-90'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Location Required / Detecting / Blocked Notice (Weather stays hidden until a valid location is provided) */}
      {(!hasValidLocation || geoState === 'denied' || (geoBlocked && geoState === 'requesting')) && (
        <div
          role="alert"
          className="rounded-2xl glass-panel px-5 py-4 space-y-3.5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {geoState === 'requesting' && !hasValidLocation
                  ? tx('Detecting your current location...', 'आपकी वर्तमान लोकेशन खोजी जा रही है...')
                  : geoBlocked
                    ? tx(
                        'Location access is blocked by your browser',
                        'आपके ब्राउज़र द्वारा लोकेशन एक्सेस ब्लॉक किया गया है'
                      )
                    : !hasValidLocation
                      ? tx(
                          'Set your location to view live weather',
                          'लाइव मौसम देखने के लिए अपनी लोकेशन सेट करें'
                        )
                      : tx('Location permission not granted', 'लोकेशन अनुमति नहीं मिली')}
              </p>
              <p className="text-xs text-slate-700 dark:text-rose-100/80 leading-relaxed">
                {geoState === 'requesting' && !hasValidLocation
                  ? tx(
                      'Waiting for your GPS location to load live weather data. You can also enter your location manually right now.',
                      'लाइव मौसम डेटा लोड करने के लिए आपकी GPS लोकेशन प्राप्त की जा रही है। आप चाहें तो अभी मैन्युअल रूप से भी अपनी लोकेशन दर्ज कर सकते हैं।'
                    )
                  : geoError ||
                    tx(
                      'Weather details stay hidden until your location is detected automatically or entered manually.',
                      'जब तक आपकी लोकेशन ऑटोमैटिकली न मिल जाए या मैन्युअल रूप से दर्ज न की जाए, तब तक मौसम की जानकारी नहीं दिखाई जाएगी।'
                    )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                id="enable-location-btn"
                type="button"
                disabled={geoState === 'requesting'}
                onClick={handleEnableLocationClick}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-950 border border-slate-200/90 shadow-sm text-xs font-semibold active:scale-[0.97] transition-all whitespace-nowrap disabled:opacity-65"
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
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl btn-soft-red text-xs font-semibold active:scale-[0.97] transition-all whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                {tx('Enter Location Manually', 'मैन्युअल लोकेशन दर्ज करें')}
              </button>
            </div>
          </div>
        </div>
      )}

      {hasValidLocation && error && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50/90 dark:bg-red-950/60 backdrop-blur-md border border-red-200/80 dark:border-red-900/60 px-5 py-4 text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[36px] px-3.5 py-1.5 rounded-lg btn-soft-red text-xs font-semibold transition-all whitespace-nowrap shrink-0"
          >
            {t.common.retry}
          </button>
        </div>
      )}

      {/* Weather Section: strictly hidden when no valid location is set */}
      {!hasValidLocation ? null : !weather && loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-[400px] rounded-3xl glass-panel animate-pulse" />
          <div className="lg:col-span-5 h-[400px] rounded-3xl glass-panel animate-pulse" />
        </div>
      ) : weather ? (
        <>
          {/* Sun / Clearing Countdown & Live Weather Change Alerts */}
          <WeatherOutlookBanner
            weather={weather}
            liveAlert={liveAlert}
            unit={unit}
            loading={loading}
            nextRefreshAt={nextRefreshAt}
            onRefresh={onRefresh}
          />

          {/* Single-Column Mobile Stack -> 2-Column Desktop Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
            {/* Hero Current Weather Card */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              aria-label="Current weather conditions"
              className="lg:col-span-7 relative overflow-hidden rounded-3xl min-h-[360px] sm:min-h-[410px] flex flex-col justify-between bg-gradient-to-b from-[#3f4a57] via-[#272f38] to-[#171b21] text-white ring-1 ring-white/20 shadow-[0_24px_54px_-14px_rgba(0,0,0,0.65)]"
            >
              {!heroImgFailed && (
                <img
                  src={heroBackdrop}
                  alt={`${weather.current.conditionLabel} atmospheric sky`}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedHeroSrcs((prev) => ({ ...prev, [heroBackdrop]: true }))
                  }
                  className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
                />
              )}
              {/* Balanced bottom contrast scrim preserving photographic sky clarity */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/82 via-slate-950/32 to-slate-950/12"
              />
              {/* Subtle light-red specular glass top edge */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-rose-200/55 to-transparent"
              />

              <div className="relative z-10 p-5 sm:p-8 flex flex-col justify-between h-full gap-6 sm:gap-8">
                {/* Location Header & Full Precise Address */}
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-white drop-shadow-sm">
                      {weather.location.name}
                    </h1>
                    {weather.location.fullAddress ? (
                      <p className="text-xs sm:text-sm font-medium text-white/95 flex items-start gap-1.5 leading-snug drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]">
                        <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-200 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{weather.location.fullAddress}</span>
                      </p>
                    ) : null}
                    <p className="text-xs sm:text-sm text-rose-100/90 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {!weather.location.fullAddress && weather.location.region && (
                        <span>{weather.location.region}</span>
                      )}
                      {!weather.location.fullAddress &&
                        weather.location.region &&
                        weather.location.country && <span aria-hidden="true">·</span>}
                      {!weather.location.fullAddress && weather.location.country && (
                        <span>{weather.location.country}</span>
                      )}
                      {!weather.location.fullAddress &&
                        (weather.location.region || weather.location.country) && (
                          <span aria-hidden="true">·</span>
                        )}
                      <span className="font-data">
                        {tx('Updated', 'अपडेट समय')} {updatedTimeLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Yaaro Ka Yaar Weather</span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={onOpenManualLocation}
                        className="inline-flex items-center gap-1 text-amber-200 hover:text-white underline underline-offset-2 font-medium transition-colors"
                      >
                        <Pencil className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>
                          {weather.location.isCurrentDevice &&
                          ((typeof weather.location.accuracyMeters === 'number' &&
                            weather.location.accuracyMeters > 150) ||
                            !weather.location.locality)
                            ? tx(
                                'Approximate GPS · Set exact address',
                                'अनुमानित GPS · सटीक पता सेट करें'
                              )
                            : tx('Edit location manually', 'लोकेशन बदलें')}
                        </span>
                      </button>
                    </p>
                  </div>
                  <div className="shrink-0 text-right font-data text-xs text-rose-100/85 hidden sm:block space-y-0.5">
                    <div>
                      {Math.abs(weather.location.lat).toFixed(4)}°{weather.location.lat >= 0 ? 'N' : 'S'},{' '}
                      {Math.abs(weather.location.lon).toFixed(4)}°{weather.location.lon >= 0 ? 'E' : 'W'}
                    </div>
                    {typeof weather.location.accuracyMeters === 'number' && (
                      <div className="text-[11px] text-amber-200/95">
                        GPS ±{weather.location.accuracyMeters}m
                      </div>
                    )}
                  </div>
                </div>

                {/* Dominant Temperature Anchor + Prominent Condition & Wind Readout */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6">
                  <div className="flex items-center gap-4 sm:gap-5">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/12 backdrop-blur-md border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] flex items-center justify-center shrink-0">
                      <WeatherIcon
                        category={weather.current.category}
                        weatherCode={weather.current.weatherCode}
                        conditionLabel={weather.current.conditionLabel}
                        isDay={isCurrentlyDay}
                        className="w-8 h-8 sm:w-9 sm:h-9"
                        animated
                      />
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-baseline gap-3">
                        <span className="text-5xl sm:text-7xl font-bold tracking-tight font-data leading-none drop-shadow-[0_6px_20px_rgba(0,0,0,0.4)]">
                          {formatTemperature(weather.current.temperatureC, unit)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <p className="text-lg sm:text-2xl font-bold text-white tracking-tight">
                          {translateCondition(weather.current.conditionLabel)}
                        </p>
                        <span aria-hidden="true" className="text-rose-200/60 font-semibold">
                          ·
                        </span>
                        <p className="inline-flex items-center gap-1.5 text-base sm:text-lg font-semibold font-data text-rose-100 whitespace-nowrap">
                          <Wind className="w-4 h-4 sm:w-5 sm:h-5 text-rose-200 shrink-0" aria-hidden="true" />
                          <span>
                            {weather.current.windSpeedKmh} {tx('km/h wind', 'किमी/घंटा हवा')}
                          </span>
                        </p>
                      </div>
                      <p className="text-xs sm:text-sm text-rose-100/90 font-data">
                        {tx('Feels like', 'महसूस तापमान')}{' '}
                        {formatTemperature(weather.current.feelsLikeC, unit)}
                        {weather.daily[0] && (
                          <>
                            {' '}
                            · {tx('H', 'अधिकतम')} {formatTemperature(weather.daily[0].tempMaxC, unit)} /{' '}
                            {tx('L', 'न्यूनतम')} {formatTemperature(weather.daily[0].tempMinC, unit)}
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Glassmorphic Atmospheric Metrics Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-1">
                  <div className="rounded-2xl bg-[#1a1317]/65 hover:bg-[#261a20]/75 backdrop-blur-md border border-rose-200/20 px-3.5 py-3 transition-colors duration-200">
                    <p className="text-xs text-rose-100/80 flex items-center gap-1.5">
                      <Droplets className="w-3.5 h-3.5 text-rose-300 shrink-0" aria-hidden="true" />
                      {tx('Humidity', 'नमी')}
                    </p>
                    <p className="mt-1 text-lg font-semibold font-data text-white">
                      {weather.current.humidity}%
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#1a1317]/65 hover:bg-[#261a20]/75 backdrop-blur-md border border-rose-200/20 px-3.5 py-3 transition-colors duration-200">
                    <p className="text-xs text-rose-100/80 flex items-center gap-1.5">
                      <Wind className="w-3.5 h-3.5 text-rose-300 shrink-0" aria-hidden="true" />
                      {tx('Wind', 'हवा')}
                    </p>
                    <p className="mt-1 text-lg font-semibold font-data text-white whitespace-nowrap">
                      {weather.current.windSpeedKmh}{' '}
                      <span className="text-xs font-normal text-rose-100/80">
                        {t.common.kmh} {translateWindDir(windDirectionLabel(weather.current.windDirectionDeg))}
                      </span>
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#1a1317]/65 hover:bg-[#261a20]/75 backdrop-blur-md border border-rose-200/20 px-3.5 py-3 transition-colors duration-200">
                    <p className="text-xs text-rose-100/80 flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5 text-rose-300 shrink-0" aria-hidden="true" />
                      {tx('Pressure', 'वायु दाब')}
                    </p>
                    <p className="mt-1 text-lg font-semibold font-data text-white whitespace-nowrap">
                      {weather.current.pressureHpa}{' '}
                      <span className="text-xs font-normal text-rose-100/80">hPa</span>
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#1a1317]/65 hover:bg-[#261a20]/75 backdrop-blur-md border border-rose-200/20 px-3.5 py-3 transition-colors duration-200">
                    <p className="text-xs text-rose-100/80 flex items-center gap-1.5">
                      <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                      {tx('UV Index', 'यूवी इंडेक्स')}
                    </p>
                    <p className="mt-1 text-lg font-semibold font-data text-white">
                      {weather.current.uvIndex}
                    </p>
                  </div>
                </div>
              </div>
            </motion.section>

            {/* 5-Day Forecast Panel */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
              aria-label={tx('5-day weather forecast', '5-दिन का मौसम पूर्वानुमान')}
              className="lg:col-span-5 rounded-3xl glass-panel p-5 sm:p-6 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-baseline justify-between pb-3.5 border-b border-rose-900/10 dark:border-rose-200/10">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {tx('5-Day Forecast', '5-दिन का पूर्वानुमान')}
                  </h2>
                  <span className="text-xs text-rose-950/60 dark:text-rose-100/60">
                    {tx('Tap any day', 'विवरण के लिए दिन चुनें')}
                  </span>
                </div>

                <div className="divide-y divide-rose-900/8 dark:divide-rose-200/8">
                  {weather.daily.map((day, idx) => {
                    const isExpanded = expandedDay === day.dateIso;
                    const leftPct = ((day.tempMinC - spanMin) / spanRange) * 100;
                    const widthPct = Math.max(
                      12,
                      ((day.tempMaxC - day.tempMinC) / spanRange) * 100
                    );
                    const barGradient = getThermalBarGradient(day.tempMinC, day.tempMaxC);

                    return (
                      <div key={day.dateIso} className="py-1">
                        <button
                          type="button"
                          onClick={() => setExpandedDay(isExpanded ? null : day.dateIso)}
                          aria-expanded={isExpanded}
                          className={`w-full min-h-[56px] py-2.5 flex items-center justify-between gap-2.5 sm:gap-3 text-left rounded-xl px-2.5 -mx-2.5 transition-all duration-200 ${
                            isExpanded
                              ? 'bg-rose-100/70 dark:bg-rose-200/10'
                              : 'hover:bg-rose-100/50 active:bg-rose-100/80 dark:hover:bg-rose-200/5 dark:active:bg-rose-200/10'
                          }`}
                        >
                          <div className="w-[78px] sm:w-24 shrink-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {translateDayName(day.dayName)}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-rose-100/65 font-data">
                              {day.shortDate}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 w-16 sm:w-28 shrink-0">
                            <WeatherIcon
                              category={day.category}
                              weatherCode={day.weatherCode}
                              conditionLabel={day.conditionLabel}
                              isDay={true}
                              className="w-5 h-5 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="hidden sm:block text-xs font-medium text-slate-700 dark:text-rose-50/90 truncate">
                                {translateCondition(day.conditionLabel)}
                              </p>
                              {day.precipProbabilityMax > 0 ? (
                                <p className="text-[11px] font-data font-medium text-rose-700 dark:text-rose-300 whitespace-nowrap">
                                  {day.precipProbabilityMax}%
                                </p>
                              ) : (
                                <p className="sm:hidden text-[11px] text-slate-600 dark:text-rose-100/65 truncate">
                                  {translateCondition(day.conditionLabel).split(' ')[0]}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0 max-w-[144px]">
                            <span className="text-xs font-data text-slate-600 dark:text-rose-100/65 w-7 text-right shrink-0">
                              {formatTemperature(day.tempMinC, unit)}
                            </span>
                            <div className="flex-1 h-2 rounded-full bg-rose-900/10 dark:bg-rose-100/15 relative overflow-hidden">
                              <motion.div
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: 1 }}
                                transition={{
                                  duration: 0.45,
                                  delay: idx * 0.05,
                                  ease: [0.16, 1, 0.3, 1],
                                }}
                                className={`origin-left absolute top-0 bottom-0 rounded-full bg-gradient-to-r ${barGradient}`}
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${Math.min(100 - leftPct, widthPct)}%`,
                                }}
                              />
                            </div>
                            <span className="text-xs font-semibold font-data text-slate-900 dark:text-white w-7 shrink-0">
                              {formatTemperature(day.tempMaxC, unit)}
                            </span>
                          </div>

                          <span className="text-rose-400 shrink-0" aria-hidden="true">
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-rose-600 dark:text-rose-300" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </span>
                        </button>

                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <motion.div
                              initial={{ opacity: 0, y: -4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -4 }}
                              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                              className="px-2 pb-3 pt-2 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs text-slate-600 dark:text-slate-300"
                            >
                              <div className="col-span-2 sm:hidden font-medium text-slate-800 dark:text-slate-200">
                                {translateCondition(day.conditionLabel)}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Sunrise className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                <span className="font-data">{day.sunrise}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Sunset className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                                <span className="font-data">{day.sunset}</span>
                              </div>
                              <div>
                                {tx('Wind', 'हवा')}{' '}
                                <span className="font-data font-medium">
                                  {day.windSpeedMaxKmh} {t.common.kmh}
                                </span>
                              </div>
                              <div>
                                {tx('Rain', 'बारिश')}{' '}
                                <span className="font-data font-medium">{day.precipSumMm} mm</span> ·{' '}
                                {tx('UV', 'यूवी')}{' '}
                                <span className="font-data font-medium">{day.uvIndexMax}</span>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.section>
          </div>

          {/* 24-Hour Horizontal Touch-Snap Timeline */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            aria-label={tx('Hourly weather breakdown', 'घंटेवार मौसम विवरण')}
            className="rounded-3xl bg-slate-50/86 backdrop-blur-xl text-slate-900 border border-white/80 shadow-[0_18px_42px_-16px_rgba(15,23,42,0.28)] p-5 sm:p-6"
          >
            <div className="flex items-baseline justify-between mb-4 sm:mb-5 gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                {tx('Next 24 Hours', 'अगले 24 घंटे')}
              </h2>
              <span className="text-xs text-slate-500">
                {tx('Swipe · 2-hour steps', 'स्वाइप करें · हर 2 घंटे')}
              </span>
            </div>

            <div className="flex gap-2.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar py-1 -mx-1 px-1">
              {weather.hourly.map((slot, index) => {
                const isFirst = index === 0;
                return (
                  <div
                    key={slot.timeIso}
                    className={`snap-start min-w-[88px] sm:min-w-[96px] flex-1 rounded-2xl px-3 py-3.5 sm:px-3.5 sm:py-4 flex flex-col items-center gap-2 text-center transition-all duration-200 hover:-translate-y-1 ${
                      isFirst
                        ? 'bg-gradient-to-b from-white/95 to-sky-50/90 border-2 border-sky-300 ring-2 ring-sky-200/50 shadow-[0_8px_22px_-8px_rgba(56,189,248,0.28)]'
                        : 'bg-white/70 hover:bg-white/90 border border-slate-200/75 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)] hover:border-slate-300/80 hover:shadow-md'
                    }`}
                  >
                    <span
                      className={`text-xs font-data whitespace-nowrap ${
                        isFirst ? 'font-bold text-sky-700' : 'font-medium text-slate-600'
                      }`}
                    >
                      {slot.hourLabel === 'Now' ? tx('Now', 'अभी') : slot.hourLabel}
                    </span>
                    <WeatherIcon
                      category={slot.category}
                      weatherCode={slot.weatherCode}
                      conditionLabel={slot.conditionLabel}
                      isDay={isFirst ? isCurrentlyDay : (slot.isDay ?? true)}
                      surface="light"
                      className="w-6 h-6"
                    />
                    <span className="text-base font-bold font-data text-slate-900">
                      {formatTemperature(slot.temperatureC, unit)}
                    </span>
                    <span className="text-[11px] font-data font-medium text-sky-700/90 whitespace-nowrap">
                      {slot.precipProbability}% {tx('rain', 'बारिश')}
                    </span>
                    <span className="text-[11px] font-data text-slate-500 whitespace-nowrap">
                      {slot.windSpeedKmh} {t.common.kmh}
                    </span>
                  </div>
                );
              })}
            </div>
          </motion.section>
        </>
      ) : null}
    </div>
  );
};
