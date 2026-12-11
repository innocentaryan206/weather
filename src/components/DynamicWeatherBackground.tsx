import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { WeatherCategory } from '../types/weather';
import {
  WEATHER_CLEAR_NIGHT_BACKDROP,
  WEATHER_HERO_BACKDROPS,
} from '../services/weatherApi';

interface DynamicWeatherBackgroundProps {
  category: WeatherCategory;
  isDay: boolean;
  conditionLabel: string;
  darkMode: boolean;
}

interface SceneStyle {
  fallbackGradient: string;
  scrimDark: string;
  scrimLight: string;
}

const SCENE_STYLES: Record<WeatherCategory | 'clear_night', SceneStyle> = {
  sunshine: {
    fallbackGradient: 'from-sky-400 via-sky-300 to-amber-200',
    scrimDark: 'from-slate-950/18 via-transparent to-slate-950/38',
    scrimLight: 'from-slate-950/8 via-transparent to-slate-950/22',
  },
  clear_night: {
    fallbackGradient: 'from-[#090d1f] via-[#12152b] to-[#130f17]',
    scrimDark: 'from-slate-950/25 via-transparent to-slate-950/48',
    scrimLight: 'from-slate-950/18 via-transparent to-slate-950/36',
  },
  cloudy: {
    fallbackGradient: 'from-[#475361] via-[#343e4a] to-[#1e252e]',
    scrimDark: 'from-slate-950/16 via-transparent to-slate-950/36',
    scrimLight: 'from-slate-950/8 via-transparent to-slate-950/20',
  },
  rain: {
    fallbackGradient: 'from-slate-800 via-slate-900 to-[#121014]',
    scrimDark: 'from-slate-950/24 via-transparent to-slate-950/45',
    scrimLight: 'from-slate-950/14 via-transparent to-slate-950/30',
  },
  storm: {
    fallbackGradient: 'from-[#0f1021] via-[#1a1528] to-[#110f14]',
    scrimDark: 'from-slate-950/28 via-transparent to-slate-950/50',
    scrimLight: 'from-slate-950/18 via-transparent to-slate-950/34',
  },
  snow: {
    fallbackGradient: 'from-slate-300 via-sky-100 to-slate-500',
    scrimDark: 'from-slate-950/18 via-transparent to-slate-950/38',
    scrimLight: 'from-slate-950/8 via-transparent to-slate-950/22',
  },
};

export const DynamicWeatherBackground: React.FC<DynamicWeatherBackgroundProps> = ({
  category,
  isDay,
  darkMode,
}) => {
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});

  const sceneKey: WeatherCategory | 'clear_night' =
    category === 'sunshine' && !isDay ? 'clear_night' : category;

  const backdropSrc =
    sceneKey === 'clear_night'
      ? WEATHER_CLEAR_NIGHT_BACKDROP
      : WEATHER_HERO_BACKDROPS[category];

  const style = SCENE_STYLES[sceneKey];
  const imgFailed = Boolean(failedSrcs[backdropSrc]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none bg-[#181c22]"
    >
      {/* Seamless Full-Viewport Photo-Realistic Sky Background */}
      <AnimatePresence mode="sync">
        <motion.div
          key={sceneKey}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
          className={`absolute inset-0 bg-gradient-to-b ${style.fallbackGradient}`}
        >
          {!imgFailed && (
            <img
              src={backdropSrc}
              alt=""
              decoding="async"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedSrcs((prev) => ({ ...prev, [backdropSrc]: true }))
              }
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Light, clean atmospheric scrim preserving photographic clarity and UI legibility */}
      <div
        className={`absolute inset-0 bg-gradient-to-b transition-colors duration-500 ${
          darkMode ? style.scrimDark : style.scrimLight
        }`}
      />
    </div>
  );
};
