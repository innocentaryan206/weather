import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AppLanguage = 'en' | 'hi';

const LANGUAGE_STORAGE_KEY = 'yky_language_v1';

const CONDITION_HI_MAP: Record<string, string> = {
  'clear sky': 'साफ़ आसमान',
  'clear': 'साफ़ मौसम',
  'mostly clear': 'मुख्यतः साफ़',
  'mainly clear': 'मुख्यतः साफ़',
  'partly cloudy': 'आंशिक बादल',
  'cloudy': 'बादल छाए हुए',
  'clouds': 'बादल',
  'overcast': 'घने बादल',
  'fog': 'कोहरा',
  'dense fog': 'घना कोहरा',
  'light fog': 'हल्का कोहरा',
  'moderate fog': 'मध्यम कोहरा',
  'fog & mist': 'कोहरा और धुंध',
  'morning fog': 'सुबह का कोहरा',
  'rime fog': 'घना कोहरा',
  'depositing rime fog': 'घना कोहरा',
  'mist': 'धुंध',
  'haze': 'धुंध',
  'light drizzle': 'हल्की बूंदाबांदी',
  'moderate drizzle': 'मध्यम बूंदाबांदी',
  'dense drizzle': 'तेज़ बूंदाबांदी',
  'drizzle': 'बूंदाबांदी',
  'freezing drizzle': 'जमाने वाली बूंदाबांदी',
  'light rain': 'हल्की बारिश',
  'moderate rain': 'मध्यम बारिश',
  'steady rain': 'लगातार बारिश',
  'heavy rain': 'तेज़ बारिश',
  'rain': 'बारिश',
  'rain showers': 'बारिश की बौछारें',
  'light rain showers': 'हल्की बारिश की बौछारें',
  'moderate rain showers': 'मध्यम बारिश की बौछारें',
  'violent rain showers': 'मूसलाधार बारिश',
  'heavy rain showers': 'तेज़ बारिश की बौछारें',
  'freezing rain': 'बर्फीली बारिश',
  'thunderstorm': 'आंधी-तूफ़ान',
  'severe thunderstorm': 'भीषण आंधी-तूफ़ान',
  'storm': 'तूफ़ान',
  'thunderstorm with hail': 'ओलों के साथ आंधी-तूफ़ान',
  'thunderstorm with slight hail': 'हल्के ओलों के साथ आंधी-तूफ़ान',
  'thunderstorm with heavy hail': 'तेज़ ओलों के साथ आंधी-तूफ़ान',
  'light snow': 'हल्की बर्फबारी',
  'moderate snow': 'मध्यम बर्फबारी',
  'heavy snow': 'भारी बर्फबारी',
  'snow': 'बर्फबारी',
  'snowfall': 'बर्फबारी',
  'snow grains': 'बर्फ के कण',
  'snow showers': 'बर्फ की बौछारें',
};

const DAY_HI_MAP: Record<string, string> = {
  today: 'आज',
  tomorrow: 'कल',
  sun: 'रवि',
  mon: 'सोम',
  tue: 'मंगल',
  wed: 'बुध',
  thu: 'गुरु',
  fri: 'शुक्र',
  sat: 'शनि',
  sunday: 'रविवार',
  monday: 'सोमवार',
  tuesday: 'मंगलवार',
  wednesday: 'बुधवार',
  thursday: 'गुरुवार',
  friday: 'शुक्रवार',
  saturday: 'शनिवार',
};

const WIND_DIR_HI_MAP: Record<string, string> = {
  N: 'उत्तर',
  NE: 'उ-पू',
  E: 'पूर्व',
  SE: 'द-पू',
  S: 'दक्षिण',
  SW: 'द-प',
  W: 'पश्चिम',
  NW: 'उ-प',
};

export interface AppTranslations {
  nav: {
    forecast: string;
    rain: string;
    locations: string;
    alerts: string;
  };
  header: {
    sunDetails: string;
    signIn: string;
    account: string;
    footerRight: string;
  };
  common: {
    retry: string;
    refresh: string;
    loading: string;
    done: string;
    select: string;
    close: string;
    switchCity: string;
    myLocation: string;
    locating: string;
    kmh: string;
    offlineBanner: string;
  };
}

const TRANSLATIONS: Record<AppLanguage, AppTranslations> = {
  en: {
    nav: {
      forecast: 'Forecast',
      rain: 'Rain & Fog',
      locations: 'Locations',
      alerts: 'Alerts',
    },
    header: {
      sunDetails: 'Sun Details',
      signIn: 'Sign In',
      account: 'Account',
      footerRight: 'Forecast data via Yaaro Ka Yaar Weather',
    },
    common: {
      retry: 'Retry',
      refresh: 'Refresh',
      loading: 'Loading...',
      done: 'Done',
      select: 'Select',
      close: 'Close',
      switchCity: 'Switch City',
      myLocation: 'My Location',
      locating: 'Locating...',
      kmh: 'km/h',
      offlineBanner: 'Offline mode — showing cached weather data',
    },
  },
  hi: {
    nav: {
      forecast: 'पूर्वानुमान',
      rain: 'बारिश व कोहरा',
      locations: 'लोकेशन',
      alerts: 'अलर्ट',
    },
    header: {
      sunDetails: 'सूर्य विवरण',
      signIn: 'लॉग इन',
      account: 'खाता',
      footerRight: 'मौसम डेटा स्रोत: Yaaro Ka Yaar Weather',
    },
    common: {
      retry: 'पुनः प्रयास करें',
      refresh: 'रीफ़्रेश',
      loading: 'लोड हो रहा है...',
      done: 'पूर्ण',
      select: 'चुनें',
      close: 'बंद करें',
      switchCity: 'शहर बदलें',
      myLocation: 'मेरी लोकेशन',
      locating: 'खोजा जा रहा है...',
      kmh: 'किमी/घंटा',
      offlineBanner: 'ऑफ़लाइन मोड — सेव किया गया मौसम डेटा दिखाया जा रहा है',
    },
  },
};

interface LanguageContextValue {
  lang: AppLanguage;
  isHindi: boolean;
  setLang: (next: AppLanguage) => void;
  toggleLang: () => void;
  t: AppTranslations;
  tx: (enText: string, hiText: string) => string;
  translateCondition: (label: string) => string;
  translateDayName: (dayName: string) => string;
  translateWindDir: (dir: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function loadInitialLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'hi' || saved === 'en') return saved;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => loadInitialLanguage());

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'en' ? 'hi' : 'en'));
  }, []);

  const tx = useCallback(
    (enText: string, hiText: string) => (lang === 'hi' ? hiText : enText),
    [lang]
  );

  const translateCondition = useCallback(
    (label: string) => {
      if (lang !== 'hi' || !label) return label;
      const key = label.trim().toLowerCase();
      if (CONDITION_HI_MAP[key]) return CONDITION_HI_MAP[key];
      if (key.includes('thunder')) return 'आंधी-तूफ़ान';
      if (key.includes('heavy rain') || key.includes('violent')) return 'तेज़ बारिश';
      if (key.includes('light rain') || key.includes('drizzle')) return 'हल्की बारिश';
      if (key.includes('rain') || key.includes('shower')) return 'बारिश';
      if (key.includes('snow')) return 'बर्फबारी';
      if (key.includes('fog') || key.includes('mist')) return 'कोहरा';
      if (key.includes('overcast')) return 'घने बादल';
      if (key.includes('cloud')) return 'बादल छाए हुए';
      if (key.includes('clear') || key.includes('sun')) return 'साफ़ आसमान';
      return label;
    },
    [lang]
  );

  const translateDayName = useCallback(
    (dayName: string) => {
      if (lang !== 'hi' || !dayName) return dayName;
      return DAY_HI_MAP[dayName.trim().toLowerCase()] || dayName;
    },
    [lang]
  );

  const translateWindDir = useCallback(
    (dir: string) => {
      if (lang !== 'hi' || !dir) return dir;
      return WIND_DIR_HI_MAP[dir.trim().toUpperCase()] || dir;
    },
    [lang]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      isHindi: lang === 'hi',
      setLang,
      toggleLang,
      t: TRANSLATIONS[lang],
      tx,
      translateCondition,
      translateDayName,
      translateWindDir,
    }),
    [lang, setLang, toggleLang, tx, translateCondition, translateDayName, translateWindDir]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
