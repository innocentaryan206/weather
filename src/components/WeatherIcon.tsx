import React from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudMoonRain,
  CloudRain,
  CloudRainWind,
  CloudSnow,
  CloudSun,
  CloudSunRain,
  MoonStar,
  Sun,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { WeatherCategory } from '../types/weather';

export type WeatherIconKind =
  | 'sunny-day'
  | 'clear-night'
  | 'partly-cloudy-day'
  | 'partly-cloudy-night'
  | 'cloudy-day'
  | 'cloudy-night'
  | 'fog-day'
  | 'fog-night'
  | 'drizzle'
  | 'rain-day'
  | 'rain-night'
  | 'heavy-rain'
  | 'thunderstorm'
  | 'snow';

interface WeatherIconProps {
  category: WeatherCategory;
  weatherCode?: number;
  conditionLabel?: string;
  isDay?: boolean;
  className?: string;
  animated?: boolean;
  surface?: 'auto' | 'light';
}

export function resolveWeatherIconKind({
  category,
  weatherCode,
  conditionLabel,
  isDay = true,
}: {
  category: WeatherCategory;
  weatherCode?: number;
  conditionLabel?: string;
  isDay?: boolean;
}): WeatherIconKind {
  const label = (conditionLabel || '').toLowerCase();
  const code = typeof weatherCode === 'number' ? weatherCode : undefined;

  // 1. Thunderstorm (WMO 95, 96, 99 | OWM 200-299 | storm category)
  if (
    category === 'storm' ||
    code === 95 ||
    code === 96 ||
    code === 99 ||
    (code !== undefined && code >= 200 && code < 300) ||
    label.includes('thunder') ||
    label.includes('storm')
  ) {
    return 'thunderstorm';
  }

  // 2. Fog / Mist / Haze (WMO 45, 48 | OWM 700-799 | label fallback)
  if (
    code === 45 ||
    code === 48 ||
    (code !== undefined && code >= 700 && code < 800) ||
    label.includes('fog') ||
    label.includes('mist') ||
    label.includes('haze')
  ) {
    return isDay ? 'fog-day' : 'fog-night';
  }

  // 3. Snow (WMO 71-77, 85-86 | OWM 600-699 | snow category)
  if (
    category === 'snow' ||
    (code !== undefined && ((code >= 71 && code <= 77) || code === 85 || code === 86)) ||
    (code !== undefined && code >= 600 && code < 700) ||
    label.includes('snow')
  ) {
    return 'snow';
  }

  // 4. Rain & Drizzle (WMO 51-67, 80-82 | OWM 300-599 | rain category)
  if (
    category === 'rain' ||
    (code !== undefined && ((code >= 51 && code <= 67) || (code >= 80 && code <= 82))) ||
    (code !== undefined && code >= 300 && code < 600) ||
    label.includes('rain') ||
    label.includes('drizzle') ||
    label.includes('shower')
  ) {
    if (
      code === 65 ||
      code === 67 ||
      code === 82 ||
      code === 502 ||
      code === 503 ||
      code === 504 ||
      code === 522 ||
      label.includes('heavy')
    ) {
      return 'heavy-rain';
    }
    if (
      (code !== undefined && code >= 51 && code <= 57) ||
      (code !== undefined && code >= 300 && code < 400) ||
      label.includes('drizzle')
    ) {
      return 'drizzle';
    }
    return isDay ? 'rain-day' : 'rain-night';
  }

  // 5. Clear / Sunny (WMO 0, 1 | OWM 800 | sunshine category)
  if (
    category === 'sunshine' ||
    code === 0 ||
    code === 1 ||
    code === 800 ||
    label.includes('clear') ||
    label.includes('sun')
  ) {
    return isDay ? 'sunny-day' : 'clear-night';
  }

  // 6. Partly Cloudy (WMO 2 | OWM 801, 802 | label fallback)
  if (code === 2 || code === 801 || code === 802 || label.includes('partly')) {
    return isDay ? 'partly-cloudy-day' : 'partly-cloudy-night';
  }

  // 7. Overcast / Cloudy fallback
  return isDay ? 'cloudy-day' : 'cloudy-night';
}

export const WeatherIcon: React.FC<WeatherIconProps> = ({
  category,
  weatherCode,
  conditionLabel,
  isDay = true,
  className = 'w-5 h-5',
  animated = false,
  surface = 'auto',
}) => {
  const isLight = surface === 'light';
  const kind = resolveWeatherIconKind({ category, weatherCode, conditionLabel, isDay });

  const renderGlyph = () => {
    switch (kind) {
      case 'thunderstorm':
        return (
          <CloudLightning
            className={`${className} ${
              isLight
                ? 'text-indigo-600'
                : isDay
                  ? 'text-indigo-500 dark:text-amber-300'
                  : 'text-amber-300 dark:text-amber-300'
            } drop-shadow-[0_2px_8px_rgba(245,158,11,0.42)] ${
              animated ? 'animate-icon-float' : ''
            }`}
            aria-hidden="true"
          />
        );

      case 'fog-day':
      case 'fog-night':
        return (
          <CloudFog
            className={`${className} ${
              isLight
                ? 'text-slate-600'
                : kind === 'fog-night'
                  ? 'text-slate-300 dark:text-slate-300'
                  : 'text-slate-500 dark:text-slate-200'
            } drop-shadow-[0_2px_6px_rgba(148,163,184,0.35)] ${
              animated ? 'animate-icon-float' : ''
            }`}
            aria-hidden="true"
          />
        );

      case 'snow':
        return (
          <CloudSnow
            className={`${className} ${
              isLight ? 'text-sky-600' : 'text-sky-500 dark:text-sky-200'
            } drop-shadow-[0_2px_6px_rgba(56,189,248,0.4)] ${
              animated ? 'animate-icon-float' : ''
            }`}
            aria-hidden="true"
          />
        );

      case 'heavy-rain':
        return (
          <CloudRainWind
            className={`${className} ${
              isLight ? 'text-blue-700' : 'text-blue-600 dark:text-sky-300'
            } drop-shadow-[0_2px_8px_rgba(37,99,235,0.42)] ${
              animated ? 'animate-icon-float' : ''
            }`}
            aria-hidden="true"
          />
        );

      case 'drizzle':
        return (
          <CloudDrizzle
            className={`${className} ${
              isLight ? 'text-sky-600' : 'text-sky-500 dark:text-sky-300'
            } drop-shadow-[0_2px_6px_rgba(14,165,233,0.35)] ${
              animated ? 'animate-icon-float' : ''
            }`}
            aria-hidden="true"
          />
        );

      case 'rain-night':
        return (
          <CloudMoonRain
            className={`${className} ${
              isLight ? 'text-indigo-700' : 'text-sky-400 dark:text-sky-300'
            } drop-shadow-[0_2px_8px_rgba(56,189,248,0.4)] ${
              animated ? 'animate-icon-float' : ''
            }`}
            aria-hidden="true"
          />
        );

      case 'rain-day': {
        const isShowers =
          weatherCode === 80 ||
          weatherCode === 81 ||
          weatherCode === 520 ||
          weatherCode === 521 ||
          (conditionLabel || '').toLowerCase().includes('shower');
        if (isShowers) {
          return (
            <CloudSunRain
              className={`${className} ${
                isLight ? 'text-blue-600' : 'text-sky-500 dark:text-sky-300'
              } drop-shadow-[0_2px_6px_rgba(37,99,235,0.36)] ${
                animated ? 'animate-icon-float' : ''
              }`}
              aria-hidden="true"
            />
          );
        }
        return (
          <CloudRain
            className={`${className} ${
              isLight ? 'text-blue-600' : 'text-blue-600 dark:text-sky-400'
            } drop-shadow-[0_2px_6px_rgba(37,99,235,0.38)] ${
              animated ? 'animate-icon-float' : ''
            }`}
            aria-hidden="true"
          />
        );
      }

      case 'sunny-day':
        return (
          <Sun
            className={`${className} ${
              isLight ? 'text-amber-600' : 'text-amber-500 dark:text-amber-300'
            } drop-shadow-[0_2px_10px_rgba(245,158,11,0.5)] ${
              animated ? 'animate-sun-spin' : ''
            }`}
            aria-hidden="true"
          />
        );

      case 'clear-night':
        return (
          <MoonStar
            className={`${className} ${
              isLight ? 'text-indigo-700' : 'text-indigo-300 dark:text-amber-200'
            } drop-shadow-[0_2px_10px_rgba(199,210,254,0.45)] ${
              animated ? 'animate-icon-float' : ''
            }`}
            aria-hidden="true"
          />
        );

      case 'partly-cloudy-day':
        return (
          <CloudSun
            className={`${className} ${
              isLight ? 'text-amber-600' : 'text-amber-500 dark:text-amber-300'
            } drop-shadow-[0_2px_6px_rgba(245,158,11,0.38)] ${
              animated ? 'animate-icon-float' : ''
            }`}
            aria-hidden="true"
          />
        );

      case 'partly-cloudy-night':
        return (
          <CloudMoon
            className={`${className} ${
              isLight ? 'text-indigo-700' : 'text-indigo-300 dark:text-indigo-200'
            } drop-shadow-[0_2px_8px_rgba(129,140,248,0.4)] ${
              animated ? 'animate-icon-float' : ''
            }`}
            aria-hidden="true"
          />
        );

      case 'cloudy-night':
        return (
          <Cloud
            className={`${className} ${
              isLight ? 'text-slate-700' : 'text-slate-300 dark:text-slate-300'
            } drop-shadow-[0_2px_6px_rgba(148,163,184,0.3)] ${
              animated ? 'animate-icon-float' : ''
            }`}
            aria-hidden="true"
          />
        );

      case 'cloudy-day':
      default:
        return (
          <Cloud
            className={`${className} ${
              isLight ? 'text-slate-700' : 'text-sky-600/85 dark:text-slate-200'
            } ${animated ? 'animate-icon-float' : ''}`}
            aria-hidden="true"
          />
        );
    }
  };

  if (!animated) {
    return renderGlyph();
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={kind}
        initial={{ opacity: 0, scale: 0.82, rotate: -8 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        exit={{ opacity: 0, scale: 0.82, rotate: 8 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="inline-flex items-center justify-center"
      >
        {renderGlyph()}
      </motion.span>
    </AnimatePresence>
  );
};
