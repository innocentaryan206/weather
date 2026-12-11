import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  Bell,
  CloudRain,
  CloudSun,
  Languages,
  MapPin,
  Sun,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { auth } from './firebase';
import {
  deleteAlertLogItem,
  ensureUserProfile,
  fetchAlertHistory,
  fetchSavedLocations,
  logWeatherAlert,
  recordLastNotified,
  removeUserLocation,
  saveUserLocation,
  setPrimaryUserLocation,
  updateUserPreferences,
} from './services/firestoreService';
import {
  fetchWeatherForLocation,
  reverseGeocode,
  searchPreciseLocations,
} from './services/weatherApi';
import {
  dispatchWeatherNotification,
  getActiveServiceWorkerRegistration,
  getNotificationPermission,
  registerPeriodicWeatherSync,
  requestNotificationPermission,
  syncConfigToServiceWorker,
  type NotificationPermissionState,
} from './services/notificationManager';
import type {
  ActiveTab,
  AlertTriggerCategory,
  GeoSearchResult,
  LiveWeatherChangeAlert,
  TemperatureUnit,
  WeatherAlertLogItem,
  WeatherData,
  WeatherLocation,
} from './types/weather';
import { ForecastView } from './components/ForecastView';
import { StartupAuthModal } from './components/StartupAuthModal';
import { LocationPermissionPrompt } from './components/LocationPermissionPrompt';
import { OfflineIndicator } from './components/OfflineIndicator';
import { DynamicWeatherBackground } from './components/DynamicWeatherBackground';
import { useLanguage } from './contexts/LanguageContext';
import { resolveAssetUrl } from './utils/assetUrl';

const RainForecastView = lazy(() =>
  import('./components/RainForecastView').then((m) => ({ default: m.RainForecastView }))
);
const LocationsView = lazy(() =>
  import('./components/LocationsView').then((m) => ({ default: m.LocationsView }))
);
const AlertsView = lazy(() =>
  import('./components/AlertsView').then((m) => ({ default: m.AlertsView }))
);
const AccountModal = lazy(() =>
  import('./components/AccountModal').then((m) => ({ default: m.AccountModal }))
);
const ManualLocationModal = lazy(() =>
  import('./components/ManualLocationModal').then((m) => ({ default: m.ManualLocationModal }))
);
const SunDetailsModal = lazy(() =>
  import('./components/SunDetailsModal').then((m) => ({ default: m.SunDetailsModal }))
);

const LOCAL_PREFS_KEY = 'stratos_guest_prefs_v1';
const LOCAL_LOCATIONS_KEY = 'stratos_guest_locations_v1';
const LOCAL_ALERTS_KEY = 'stratos_guest_alerts_v1';
const LOCAL_THEME_KEY = 'yky_theme_soft_black_v1';
const AUTO_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

function isValidWeatherLocation(loc: WeatherLocation | null | undefined): loc is WeatherLocation {
  return Boolean(
    loc &&
      loc.id !== 'default_san_francisco' &&
      typeof loc.lat === 'number' &&
      Number.isFinite(loc.lat) &&
      typeof loc.lon === 'number' &&
      Number.isFinite(loc.lon) &&
      typeof loc.name === 'string' &&
      loc.name.trim().length > 0
  );
}

interface LocalPrefs {
  unit: TemperatureUnit;
  alertsEnabled: boolean;
  alertIntervalHours: number;
  alertTriggers: AlertTriggerCategory[];
  lastNotifiedCondition: string;
  lastNotifiedAt: number;
}

function loadLocalPrefs(): LocalPrefs {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (raw) return JSON.parse(raw) as LocalPrefs;
  } catch {
    // ignore
  }
  return {
    unit: 'C',
    alertsEnabled: true,
    alertIntervalHours: 6,
    alertTriggers: ['rain', 'storm', 'sunshine'],
    lastNotifiedCondition: '',
    lastNotifiedAt: 0,
  };
}

function loadLocalLocations(): WeatherLocation[] {
  try {
    const raw = localStorage.getItem(LOCAL_LOCATIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WeatherLocation[];
      if (Array.isArray(parsed)) {
        return parsed.filter((loc) => isValidWeatherLocation(loc));
      }
    }
  } catch {
    // ignore
  }
  return [];
}

function loadLocalAlerts(): WeatherAlertLogItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_ALERTS_KEY);
    if (raw) return JSON.parse(raw) as WeatherAlertLogItem[];
  } catch {
    // ignore
  }
  return [];
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof CloudSun }> = [
  { id: 'forecast', label: 'Forecast', icon: CloudSun },
  { id: 'rain', label: 'Rain & Fog', icon: CloudRain },
  { id: 'locations', label: 'Locations', icon: MapPin },
  { id: 'alerts', label: 'Alerts', icon: Bell },
];

const BRAND_LOGO_SRC = resolveAssetUrl('assets/aistudio/logo_31cfa3bc.png');

const VALID_TABS: readonly ActiveTab[] = ['forecast', 'rain', 'locations', 'alerts'];

function readTabFromHash(): ActiveTab {
  if (typeof window === 'undefined') return 'forecast';
  const raw = window.location.hash.replace(/^#\/?/, '').toLowerCase() as ActiveTab;
  return VALID_TABS.includes(raw) ? raw : 'forecast';
}

function formatFirebaseAuthError(err: unknown, lang: 'en' | 'hi'): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return lang === 'hi'
        ? 'यह ईमेल पता पहले से रजिस्टर्ड है। कृपया इसके बजाय लॉग इन करें।'
        : 'An account with this email already exists. Please log in instead.';
    case 'auth/invalid-email':
      return lang === 'hi'
        ? 'कृपया एक मान्य ईमेल पता दर्ज करें।'
        : 'Please enter a valid email address.';
    case 'auth/weak-password':
      return lang === 'hi'
        ? 'पासवर्ड बहुत कमज़ोर है। कृपया कम से कम 6 अक्षरों का पासवर्ड चुनें।'
        : 'Password is too weak. Please choose at least 6 characters.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return lang === 'hi'
        ? 'ईमेल या पासवर्ड गलत है। कृपया दोबारा जांचें और प्रयास करें।'
        : 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/user-disabled':
      return lang === 'hi'
        ? 'यह खाता निष्क्रिय कर दिया गया है।'
        : 'This account has been disabled.';
    case 'auth/too-many-requests':
      return lang === 'hi'
        ? 'बहुत अधिक प्रयास किए गए हैं। कृपया कुछ देर बाद पुनः प्रयास करें।'
        : 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/network-request-failed':
      return lang === 'hi'
        ? 'नेटवर्क त्रुटि। कृपया अपना इंटरनेट कनेक्शन जांचें और फिर प्रयास करें।'
        : 'Network error. Please check your internet connection and try again.';
    case 'auth/operation-not-allowed':
      return lang === 'hi'
        ? 'Firebase Console में Email/Password साइन-इन सक्षम नहीं है। कृपया Authentication → Sign-in method में जाकर इसे चालू करें।'
        : 'Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Authentication → Sign-in method.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : lang === 'hi'
          ? 'ऑथेंटिकेशन विफल रहा। कृपया पुनः प्रयास करें।'
          : 'Authentication failed. Please try again.';
  }
}

export default function App() {
  const { lang, toggleLang, t, tx } = useLanguage();
  const [activeTab, setActiveTabState] = useState<ActiveTab>(() => readTabFromHash());

  const setActiveTab = useCallback((next: ActiveTab) => {
    setActiveTabState(next);
    if (typeof window !== 'undefined') {
      const targetHash = `#${next}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActiveTabState(readTabFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore
    }
    return true;
  });

  // Auth state (user is only populated once emailVerified === true)
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [startupAuthOpen, setStartupAuthOpen] = useState(false);
  const [startupAuthHandled, setStartupAuthHandled] = useState(false);

  // Preferences & Locations
  const initialPrefs = loadLocalPrefs();
  const [unit, setUnit] = useState<TemperatureUnit>(initialPrefs.unit);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(initialPrefs.alertsEnabled);
  const [alertIntervalHours, setAlertIntervalHours] = useState<number>(
    initialPrefs.alertIntervalHours
  );
  const [alertTriggers, setAlertTriggers] = useState<AlertTriggerCategory[]>(
    initialPrefs.alertTriggers
  );
  const [lastNotifiedCondition, setLastNotifiedCondition] = useState<string>(
    initialPrefs.lastNotifiedCondition
  );
  const [lastNotifiedAt, setLastNotifiedAt] = useState<number>(initialPrefs.lastNotifiedAt);

  const [savedLocations, setSavedLocations] = useState<WeatherLocation[]>(() =>
    loadLocalLocations()
  );
  // Active location remains null until automatically detected via GPS or manually entered/selected
  const [activeLocation, setActiveLocation] = useState<WeatherLocation | null>(null);
  const [alertHistory, setAlertHistory] = useState<WeatherAlertLogItem[]>(() => loadLocalAlerts());

  // Weather & Geolocation (no weather data is shown until a valid location exists)
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [liveAlert, setLiveAlert] = useState<LiveWeatherChangeAlert | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [geoState, setGeoState] = useState<'idle' | 'requesting' | 'granted' | 'denied'>('idle');
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoBlocked, setGeoBlocked] = useState<boolean>(false);
  const [geoAttemptCount, setGeoAttemptCount] = useState<number>(0);
  const [locationPromptOpen, setLocationPromptOpen] = useState<boolean>(false);
  const [manualLocationOpen, setManualLocationOpen] = useState<boolean>(false);
  const [sunDetailsOpen, setSunDetailsOpen] = useState<boolean>(false);
  const [nextRefreshAt, setNextRefreshAt] = useState<number>(
    () => Date.now() + AUTO_REFRESH_INTERVAL_MS
  );

  // Notification & Service Worker State
  const [permissionState, setPermissionState] = useState<NotificationPermissionState>(() =>
    getNotificationPermission()
  );
  const [swActive, setSwActive] = useState<boolean>(false);
  const [periodicSyncMethod, setPeriodicSyncMethod] = useState<
    'periodic-sync' | 'foreground-fallback'
  >('foreground-fallback');

  const geoAttemptedRef = useRef(false);
  const freshGpsTriggeredRef = useRef(false);
  const geoWatchIdRef = useRef<number | null>(null);
  const geoRefineTimerRef = useRef<number | null>(null);
  const previousWeatherRef = useRef<WeatherData | null>(null);
  const lastLiveLogAtRef = useRef<number>(0);
  const alertEvalContextRef = useRef({
    alertsEnabled,
    alertTriggers,
    lastNotifiedCondition,
    lastNotifiedAt,
    unit,
    user,
  });

  useEffect(() => {
    alertEvalContextRef.current = {
      alertsEnabled,
      alertTriggers,
      lastNotifiedCondition,
      lastNotifiedAt,
      unit,
      user,
    };
  }, [alertsEnabled, alertTriggers, lastNotifiedCondition, lastNotifiedAt, unit, user]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(LOCAL_THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Persist guest preferences locally whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(
        LOCAL_PREFS_KEY,
        JSON.stringify({
          unit,
          alertsEnabled,
          alertIntervalHours,
          alertTriggers,
          lastNotifiedCondition,
          lastNotifiedAt,
        })
      );
    } catch {
      // ignore
    }
  }, [unit, alertsEnabled, alertIntervalHours, alertTriggers, lastNotifiedCondition, lastNotifiedAt]);

  // Subscribe to Firebase Auth state and enforce email verification before granting account access
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;

      if (!firebaseUser) {
        setUser(null);
        setPendingVerificationEmail(null);
        setAuthReady(true);
        setStartupAuthOpen(true);
        setStartupAuthHandled(false);
        return;
      }

      // If the user is signed in but not yet verified, refresh once in case they clicked the email link in another tab
      let resolvedUser = firebaseUser;
      if (!resolvedUser.emailVerified) {
        try {
          await reload(resolvedUser);
          if (auth.currentUser) {
            resolvedUser = auth.currentUser;
          }
        } catch {
          // Keep current state if offline or reload fails
        }
      }

      if (!active) return;

      if (resolvedUser.emailVerified) {
        try {
          await resolvedUser.getIdToken(true);
        } catch {
          // Ignore token refresh errors when offline
        }
        if (!active) return;
        setUser(resolvedUser);
        setPendingVerificationEmail(null);
        setVerificationNotice(null);
        setAuthError(null);
        setAuthReady(true);
        setStartupAuthOpen(false);
        setStartupAuthHandled(true);
      } else {
        // Strictly block account access until emailVerified === true
        setUser(null);
        setPendingVerificationEmail(resolvedUser.email || '');
        setAuthReady(true);
        setStartupAuthOpen(true);
        setStartupAuthHandled(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Load Firestore profile, saved locations, and alert history only when signed in with a verified email
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;
    let cancelled = false;

    const loadCloudData = async () => {
      try {
        const profile = await ensureUserProfile(user);
        if (cancelled) return;
        setUnit(profile.unit);
        setAlertsEnabled(profile.alertsEnabled);
        setAlertIntervalHours(profile.alertIntervalHours);
        setAlertTriggers(profile.alertTriggers);
        setLastNotifiedCondition(profile.lastNotifiedCondition);
        setLastNotifiedAt(profile.lastNotifiedAt);

        const [locs, alerts] = await Promise.all([
          fetchSavedLocations(user.uid),
          fetchAlertHistory(user.uid),
        ]);
        if (cancelled) return;

        const validCloudLocs = locs.filter((loc) => isValidWeatherLocation(loc));
        if (validCloudLocs.length > 0) {
          setSavedLocations(validCloudLocs);
        }
        setAlertHistory(alerts);
      } catch (err) {
        console.error('Failed to sync cloud data:', err);
      }
    };

    void loadCloudData();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Immediately evaluate live weather conditions & update alerts without waiting for a scheduled timeline
  const evaluateLiveWeatherAlerts = useCallback(
    async (freshData: WeatherData, options?: { manualRefresh?: boolean }) => {
      const checkedAtMs = Date.now();
      const prev = previousWeatherRef.current;
      const sameLocation =
        Boolean(prev) &&
        (prev!.location.id === freshData.location.id ||
          (Math.abs(prev!.location.lat - freshData.location.lat) < 0.02 &&
            Math.abs(prev!.location.lon - freshData.location.lon) < 0.02));

      const cur = freshData.current;
      const isFogNow = cur.weatherCode === 45 || cur.weatherCode === 48;
      const isActiveSevere =
        cur.category === 'storm' ||
        cur.category === 'rain' ||
        cur.category === 'snow' ||
        isFogNow ||
        cur.precipitationMm > 0 ||
        cur.windSpeedKmh >= 35;

      let statusType: LiveWeatherChangeAlert['statusType'] = 'steady-live';
      let severity: LiveWeatherChangeAlert['severity'] = 'clear';
      let titleEn = `Live Weather: ${cur.conditionLabel}`;
      let titleHi = `लाइव मौसम: ${cur.conditionLabel}`;
      let detailEn = `${Math.round(cur.temperatureC)}°C · Humidity ${cur.humidity}% · Wind ${cur.windSpeedKmh} km/h`;
      let detailHi = `${Math.round(cur.temperatureC)}°C · नमी ${cur.humidity}% · हवा ${cur.windSpeedKmh} किमी/घं`;

      const conditionChanged =
        sameLocation &&
        prev !== null &&
        (prev.current.conditionLabel !== cur.conditionLabel ||
          prev.current.category !== cur.category ||
          prev.current.weatherCode !== cur.weatherCode);

      const tempDeltaC =
        sameLocation && prev !== null
          ? Number((cur.temperatureC - prev.current.temperatureC).toFixed(1))
          : 0;
      const tempShifted = sameLocation && Math.abs(tempDeltaC) >= 2;

      if (conditionChanged && prev) {
        statusType = 'condition-changed';
        severity = isActiveSevere ? 'alert' : 'change';
        titleEn = `Live Weather Shift: ${prev.current.conditionLabel} → ${cur.conditionLabel}`;
        titleHi = `लाइव मौसम बदला: ${prev.current.conditionLabel} → ${cur.conditionLabel}`;
        detailEn = `Detected immediately on live check · Now ${Math.round(cur.temperatureC)}°C${
          cur.precipitationMm > 0 ? ` · ${cur.precipitationMm} mm rain` : ''
        }`;
        detailHi = `लाइव जाँच में तुरंत बदलाव मिला · अभी ${Math.round(cur.temperatureC)}°C${
          cur.precipitationMm > 0 ? ` · ${cur.precipitationMm} मिमी बारिश` : ''
        }`;
      } else if (tempShifted && prev) {
        statusType = 'temp-shifted';
        severity = 'change';
        const sign = tempDeltaC > 0 ? '+' : '';
        titleEn = `Live Temperature Shift (${sign}${Math.round(tempDeltaC)}°C)`;
        titleHi = `तापमान में तुरंत बदलाव (${sign}${Math.round(tempDeltaC)}°C)`;
        detailEn = `${Math.round(prev.current.temperatureC)}°C → ${Math.round(cur.temperatureC)}°C · ${cur.conditionLabel}`;
        detailHi = `${Math.round(prev.current.temperatureC)}°C → ${Math.round(cur.temperatureC)}°C · ${cur.conditionLabel}`;
      } else if (isActiveSevere) {
        statusType = 'active-weather';
        severity = 'alert';
        titleEn = `Active Now: ${cur.conditionLabel}`;
        titleHi = `अभी सक्रिय मौसम: ${cur.conditionLabel}`;
        const extras: string[] = [];
        const extrasHi: string[] = [];
        if (cur.precipitationMm > 0) {
          extras.push(`${cur.precipitationMm} mm precip`);
          extrasHi.push(`${cur.precipitationMm} मिमी वर्षा`);
        }
        if (cur.windSpeedKmh >= 25) {
          extras.push(`Wind ${cur.windSpeedKmh} km/h`);
          extrasHi.push(`हवा ${cur.windSpeedKmh} किमी/घं`);
        }
        if (extras.length === 0) {
          extras.push(`Humidity ${cur.humidity}%`);
          extrasHi.push(`नमी ${cur.humidity}%`);
        }
        detailEn = `${Math.round(cur.temperatureC)}°C · ${extras.join(' · ')}`;
        detailHi = `${Math.round(cur.temperatureC)}°C · ${extrasHi.join(' · ')}`;
      }

      const nextLiveAlert: LiveWeatherChangeAlert = {
        id: `live_${checkedAtMs}`,
        checkedAtMs,
        locationName: freshData.location.name,
        ...(sameLocation && prev
          ? {
              previousCondition: prev.current.conditionLabel,
              previousCategory: prev.current.category,
              previousTempC: prev.current.temperatureC,
            }
          : {}),
        currentCondition: cur.conditionLabel,
        currentCategory: cur.category,
        currentWeatherCode: cur.weatherCode,
        currentIsDay: cur.isDay,
        currentTempC: cur.temperatureC,
        precipMm: cur.precipitationMm,
        windSpeedKmh: cur.windSpeedKmh,
        severity,
        statusType,
        titleEn,
        titleHi,
        detailEn,
        detailHi,
      };

      setLiveAlert(nextLiveAlert);
      previousWeatherRef.current = freshData;

      // Immediately dispatch & log alert when live conditions change or user triggers a live refresh
      const ctx = alertEvalContextRef.current;
      if (!ctx.alertsEnabled) return;

      const matchesCategoryTrigger =
        ctx.alertTriggers.length === 0 ||
        ctx.alertTriggers.includes(cur.category) ||
        (isFogNow && ctx.alertTriggers.includes('cloudy'));
      const matchesTempTrigger = tempShifted && ctx.alertTriggers.includes('temp_shift');
      const changedFromLastNotified = Boolean(
        ctx.lastNotifiedCondition && ctx.lastNotifiedCondition !== cur.category
      );

      const shouldNotifyNow =
        conditionChanged ||
        matchesTempTrigger ||
        changedFromLastNotified ||
        (Boolean(options?.manualRefresh) &&
          (matchesCategoryTrigger || isActiveSevere) &&
          checkedAtMs - lastLiveLogAtRef.current >= 15_000);

      if (!shouldNotifyNow) return;
      lastLiveLogAtRef.current = checkedAtMs;

      const reason = conditionChanged
        ? `Live change: ${prev?.current.conditionLabel} → ${cur.conditionLabel}`
        : matchesTempTrigger
          ? `Live temperature shift (${tempDeltaC > 0 ? '+' : ''}${Math.round(tempDeltaC)}°C)`
          : isActiveSevere
            ? `Live active weather: ${cur.conditionLabel}`
            : `Live weather check: ${cur.conditionLabel}`;

      const alertCategory: AlertTriggerCategory = matchesTempTrigger
        ? 'temp_shift'
        : (cur.category as AlertTriggerCategory);

      try {
        const result = await dispatchWeatherNotification(freshData, ctx.unit, reason);
        const entryData = {
          locationName: freshData.location.name,
          category: alertCategory,
          title: result.title,
          body: result.body,
          temperatureC: cur.temperatureC,
        };
        setLastNotifiedAt(checkedAtMs);
        setLastNotifiedCondition(cur.category);

        if (ctx.user) {
          const logged = await logWeatherAlert(ctx.user.uid, entryData);
          await recordLastNotified(ctx.user.uid, cur.category, checkedAtMs);
          setAlertHistory((historyPrev) => [logged, ...historyPrev].slice(0, 25));
        } else {
          const localItem: WeatherAlertLogItem = {
            id: `live_${checkedAtMs}`,
            ...entryData,
            createdAtMs: checkedAtMs,
          };
          setAlertHistory((historyPrev) => {
            const next = [localItem, ...historyPrev].slice(0, 25);
            try {
              localStorage.setItem(LOCAL_ALERTS_KEY, JSON.stringify(next));
            } catch {
              // ignore storage quota
            }
            return next;
          });
        }
      } catch {
        // Non-blocking alert log/dispatch failure
      }
    },
    []
  );

  // Fetch live weather whenever activeLocation changes, on manual refresh, or on 5-minute auto-refresh
  const refreshWeather = useCallback(
    async (
      loc: WeatherLocation,
      options?: { silent?: boolean; manualRefresh?: boolean }
    ) => {
      if (!options?.silent) {
        setWeatherLoading(true);
      }
      setWeatherError(null);
      try {
        const data = await fetchWeatherForLocation(loc);
        setWeather(data);
        setNextRefreshAt(Date.now() + AUTO_REFRESH_INTERVAL_MS);
        void evaluateLiveWeatherAlerts(data, { manualRefresh: options?.manualRefresh });
      } catch (err) {
        if (!options?.silent) {
          setWeatherError(
            err instanceof Error ? err.message : 'Unable to load weather forecast.'
          );
        }
        setNextRefreshAt(Date.now() + AUTO_REFRESH_INTERVAL_MS);
      } finally {
        if (!options?.silent) {
          setWeatherLoading(false);
        }
      }
    },
    [evaluateLiveWeatherAlerts]
  );

  useEffect(() => {
    if (!isValidWeatherLocation(activeLocation)) {
      setWeather(null);
      setLiveAlert(null);
      previousWeatherRef.current = null;
      setWeatherLoading(false);
      setWeatherError(null);
      return;
    }
    void refreshWeather(activeLocation);
  }, [activeLocation, refreshWeather]);

  // Automatic 5-minute live weather refresh interval (only when a valid location is active)
  useEffect(() => {
    if (!isValidWeatherLocation(activeLocation)) return;
    const intervalId = window.setInterval(() => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      void refreshWeather(activeLocation, { silent: true });
    }, AUTO_REFRESH_INTERVAL_MS);

    const handleOnline = () => {
      void refreshWeather(activeLocation, { silent: true });
    };
    window.addEventListener('online', handleOnline);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('online', handleOnline);
    };
  }, [activeLocation, refreshWeather]);

  const stopGeoWatch = useCallback(() => {
    if (geoWatchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(geoWatchIdRef.current);
      geoWatchIdRef.current = null;
    }
    if (geoRefineTimerRef.current !== null) {
      window.clearTimeout(geoRefineTimerRef.current);
      geoRefineTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopGeoWatch();
  }, [stopGeoWatch]);

  // Request browser/WebView GPS location permission (invokes navigator.geolocation.getCurrentPosition directly)
  const requestDeviceLocation = useCallback((options?: { silent?: boolean }) => {
    if (!options?.silent) {
      setGeoAttemptCount((c) => c + 1);
    }

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGeoState('denied');
      setGeoBlocked(true);
      setGeoError(
        lang === 'hi'
          ? 'आपका ब्राउज़र Geolocation को सपोर्ट नहीं करता। कृपया अपना शहर या पता मैन्युअल रूप से दर्ज करें।'
          : 'Your browser does not support Geolocation. You can enter your exact city or address manually.'
      );
      return;
    }

    stopGeoWatch();
    setGeoState('requesting');
    setGeoError(null);

    let bestAccuracy = Number.POSITIVE_INFINITY;
    let receivedAnyFix = false;

    const applyPosition = async (pos: GeolocationPosition) => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const accuracyMeters = Number.isFinite(pos.coords.accuracy)
        ? Math.max(1, Math.round(pos.coords.accuracy))
        : undefined;

      setGeoState('granted');
      setGeoBlocked(false);
      setGeoError(null);
      setLocationPromptOpen(false);

      let place: {
        name: string;
        region: string;
        country: string;
        fullAddress?: string;
        locality?: string;
        city?: string;
        postalCode?: string;
      } = {
        name: lang === 'hi' ? 'वर्तमान लोकेशन' : 'Current Location',
        region: `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`,
        country: '',
      };

      try {
        place = await reverseGeocode(lat, lon);
      } catch {
        // Keep coordinate-based fallback so the UI still updates with the user's live position
      }

      const deviceLoc: WeatherLocation = {
        id: `gps_${Math.round(lat * 1000)}_${Math.round(lon * 1000)}`,
        name: place.name,
        region: place.region,
        country: place.country,
        lat,
        lon,
        isPrimary: true,
        isCurrentDevice: true,
        fullAddress: place.fullAddress,
        locality: place.locality,
        city: place.city,
        postalCode: place.postalCode,
        accuracyMeters,
      };
      setActiveLocation(deviceLoc);
      setSavedLocations((prev) => {
        const matchIndex = prev.findIndex(
          (p) => p.id === deviceLoc.id || p.isCurrentDevice
        );
        const next =
          matchIndex >= 0
            ? [
                deviceLoc,
                ...prev
                  .filter((_, idx) => idx !== matchIndex)
                  .map((p) => ({ ...p, isPrimary: false })),
              ]
            : [deviceLoc, ...prev.map((p) => ({ ...p, isPrimary: false }))];
        try {
          localStorage.setItem(LOCAL_LOCATIONS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      if (auth.currentUser && auth.currentUser.emailVerified) {
        try {
          await saveUserLocation(auth.currentUser.uid, deviceLoc);
        } catch {
          // Handled via structured logger
        }
      }
    };

    const handleBlockedError = (err: GeolocationPositionError) => {
      const msg = (err.message || '').toLowerCase();
      setGeoState('denied');
      setGeoBlocked(true);
      if (msg.includes('only secure origins') || msg.includes('secure context')) {
        setGeoError(
          lang === 'hi'
            ? 'लोकेशन एक्सेस के लिए सुरक्षित HTTPS कनेक्शन आवश्यक है। कृपया ऐप को HTTPS पर खोलें या मैन्युअल रूप से लोकेशन दर्ज करें।'
            : 'Location access requires a secure HTTPS connection. Open this app over HTTPS or enter your location manually.'
        );
      } else if (msg.includes('permissions policy') || msg.includes('feature policy')) {
        setGeoError(
          lang === 'hi'
            ? 'इस एम्बेडेड फ्रेम में लोकेशन एक्सेस ब्लॉक है। कृपया ऐप को अलग टैब में खोलें या ब्राउज़र सेटिंग्स में लोकेशन की अनुमति दें।'
            : 'Location access is blocked by this embedded browser frame. Open the app in a standalone browser tab or allow Location in your browser settings.'
        );
      } else {
        setGeoError(
          lang === 'hi'
            ? 'लोकेशन की अनुमति अस्वीकार कर दी गई है। लाइव मौसम देखने के लिए कृपया लोकेशन अनुमति दें या अपना शहर दर्ज करें।'
            : 'Location permission was denied. Please allow location access to load your live local weather, or enter your location manually.'
        );
      }
    };

    const startPinpointRefinement = (initialAccuracy: number) => {
      if (initialAccuracy <= 25) return;
      geoWatchIdRef.current = navigator.geolocation.watchPosition(
        (refinedPos) => {
          const acc = Number.isFinite(refinedPos.coords.accuracy)
            ? refinedPos.coords.accuracy
            : 9999;
          const isSignificantlyMoreAccurate =
            acc < bestAccuracy * 0.75 || (bestAccuracy > 35 && acc <= 25);

          if (isSignificantlyMoreAccurate) {
            bestAccuracy = Math.min(bestAccuracy, acc);
            void applyPosition(refinedPos);
          }

          if (acc <= 25) {
            stopGeoWatch();
          }
        },
        () => {
          stopGeoWatch();
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );

      geoRefineTimerRef.current = window.setTimeout(() => {
        stopGeoWatch();
      }, 6000);
    };

    // Synchronously invoke navigator.geolocation.getCurrentPosition() inside the click gesture so browsers and WebViews show the permission prompt
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const acc = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : 9999;
          receivedAnyFix = true;
          bestAccuracy = acc;
          void applyPosition(pos);
          startPinpointRefinement(acc);
        },
        (err) => {
          stopGeoWatch();
          if (receivedAnyFix) return;

          if (err.code === err.PERMISSION_DENIED) {
            handleBlockedError(err);
            return;
          }

          // Fallback to standard network/Wi-Fi accuracy if high-accuracy GPS times out or is unavailable
          navigator.geolocation.getCurrentPosition(
            (fallbackPos) => {
              receivedAnyFix = true;
              bestAccuracy = Number.isFinite(fallbackPos.coords.accuracy)
                ? fallbackPos.coords.accuracy
                : 9999;
              void applyPosition(fallbackPos);
            },
            (fallbackErr) => {
              if (fallbackErr.code === fallbackErr.PERMISSION_DENIED) {
                handleBlockedError(fallbackErr);
              } else if (fallbackErr.code === fallbackErr.TIMEOUT) {
                setGeoState('denied');
                setGeoBlocked(false);
                setGeoError(
                  lang === 'hi'
                    ? 'लोकेशन अनुरोध का समय समाप्त हो गया। कृपया सुनिश्चित करें कि डिवाइस का GPS / लोकेशन चालू है और फिर प्रयास करें।'
                    : 'Location request timed out. Ensure device GPS / Location Services are turned on and try again, or enter your location manually.'
                );
              } else {
                setGeoState('denied');
                setGeoBlocked(false);
                setGeoError(
                  lang === 'hi'
                    ? 'अभी आपका GPS सिग्नल नहीं मिल पा रहा है। कृपया डिवाइस की लोकेशन सेवा चालू करें या अपना पता मैन्युअल रूप से दर्ज करें।'
                    : 'Unable to detect your GPS signal right now. Check that Location Services are enabled on your device or enter your location manually.'
                );
              }
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 60_000 }
          );
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    } catch {
      setGeoState('denied');
      setGeoBlocked(true);
      setGeoError(
        lang === 'hi'
          ? 'ब्राउज़र ने लोकेशन अनुरोध रोक दिया। कृपया सेटिंग्स में लोकेशन की अनुमति दें और फिर प्रयास करें।'
          : 'Your browser prevented the location request. Allow Location access in your browser settings and try again.'
      );
    }
  }, [lang, stopGeoWatch]);

  // Keep geolocation permission state synced live when user changes browser site settings
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('permissions' in navigator)) return;
    let active = true;
    let permStatus: PermissionStatus | null = null;

    const syncGeoPermission = async (triggerIfNewlyGranted: boolean) => {
      try {
        const status = await navigator.permissions.query({
          name: 'geolocation' as PermissionName,
        });
        if (!active) return;
        if (status.state === 'granted') {
          setGeoBlocked(false);
          if (triggerIfNewlyGranted) {
            requestDeviceLocation();
          }
        } else if (status.state === 'denied') {
          setGeoState('denied');
          setGeoBlocked(true);
        } else if (status.state === 'prompt') {
          setGeoBlocked(false);
        }
      } catch {
        // Permissions API not supported for geolocation in this browser
      }
    };

    const attach = async () => {
      try {
        permStatus = await navigator.permissions.query({
          name: 'geolocation' as PermissionName,
        });
        if (!active) return;
        permStatus.onchange = () => {
          if (!active || !permStatus) return;
          if (permStatus.state === 'granted') {
            setGeoBlocked(false);
            setGeoError(null);
            requestDeviceLocation();
          } else if (permStatus.state === 'denied') {
            setGeoState('denied');
            setGeoBlocked(true);
          } else {
            setGeoBlocked(false);
            setGeoError(null);
          }
        };
      } catch {
        // ignore
      }
    };

    void attach();

    const onWindowFocus = () => {
      void syncGeoPermission(geoState === 'denied' || geoBlocked);
    };
    window.addEventListener('focus', onWindowFocus);

    return () => {
      active = false;
      window.removeEventListener('focus', onWindowFocus);
      if (permStatus) {
        permStatus.onchange = null;
      }
    };
  }, [geoState, geoBlocked, requestDeviceLocation]);

  // Automatically request current GPS location via navigator.geolocation.getCurrentPosition() on home page load
  useEffect(() => {
    if (geoAttemptedRef.current) return;
    geoAttemptedRef.current = true;
    freshGpsTriggeredRef.current = true;

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGeoState('denied');
      setGeoBlocked(true);
      setGeoError(
        lang === 'hi'
          ? 'आपका ब्राउज़र Geolocation को सपोर्ट नहीं करता। कृपया अपना शहर या पता मैन्युअल रूप से दर्ज करें।'
          : 'Your browser does not support Geolocation. You can enter your exact city or address manually.'
      );
      return;
    }

    requestDeviceLocation({ silent: true });
  }, [lang, requestDeviceLocation]);

  const handleDismissLocationPrompt = useCallback(() => {
    setLocationPromptOpen(false);
    try {
      sessionStorage.setItem('yky_loc_prompt_dismissed_v1', '1');
    } catch {
      // ignore
    }
  }, []);

  // Monitor Service Worker readiness & register 6-hour Periodic Background Sync
  useEffect(() => {
    let active = true;
    const initSw = async () => {
      const reg = await getActiveServiceWorkerRegistration();
      if (!active) return;
      setSwActive(Boolean(reg));
      const syncRes = await registerPeriodicWeatherSync(alertIntervalHours);
      if (!active) return;
      setPeriodicSyncMethod(syncRes.method);
    };
    void initSw();

    const handleSwMessage = (event: MessageEvent) => {
      const msg = event.data as {
        type?: string;
        payload?: {
          title: string;
          body: string;
          category: AlertTriggerCategory;
          locationName: string;
          temperatureC: number;
          timestamp: number;
        };
      };
      if (msg?.type === 'WEATHER_ALERT_DISPATCHED' && msg.payload) {
        const p = msg.payload;
        setLastNotifiedAt(p.timestamp);
        setLastNotifiedCondition(p.category);
        const item: WeatherAlertLogItem = {
          id: `sw_${p.timestamp}`,
          locationName: p.locationName,
          category: p.category,
          title: p.title,
          body: p.body,
          temperatureC: p.temperatureC,
          createdAtMs: p.timestamp,
        };
        setAlertHistory((prev) => [item, ...prev].slice(0, 25));
      }
    };

    navigator.serviceWorker?.addEventListener('message', handleSwMessage);

    // Keep notification permission state live if user updates it in browser site settings
    let permStatus: PermissionStatus | null = null;
    const syncPerm = () => setPermissionState(getNotificationPermission());
    window.addEventListener('focus', syncPerm);

    if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'notifications' as PermissionName })
        .then((status) => {
          if (!active) return;
          permStatus = status;
          status.onchange = syncPerm;
        })
        .catch(() => {
          // Ignore browsers where permissions.query('notifications') is unsupported
        });
    }

    return () => {
      active = false;
      navigator.serviceWorker?.removeEventListener('message', handleSwMessage);
      window.removeEventListener('focus', syncPerm);
      if (permStatus) {
        permStatus.onchange = null;
      }
    };
  }, [alertIntervalHours]);

  // Push updated alert configuration to the Service Worker IndexedDB when a valid location exists
  useEffect(() => {
    const primaryLoc = activeLocation || savedLocations.find((l) => l.isPrimary) || null;
    if (!isValidWeatherLocation(primaryLoc)) return;
    void syncConfigToServiceWorker({
      enabled: alertsEnabled,
      intervalHours: alertIntervalHours,
      unit,
      triggers: alertTriggers,
      lat: primaryLoc.lat,
      lon: primaryLoc.lon,
      locationName: primaryLoc.name,
      lastCondition: lastNotifiedCondition,
      lastNotifiedAt,
    });
  }, [
    alertsEnabled,
    alertIntervalHours,
    unit,
    alertTriggers,
    savedLocations,
    activeLocation,
    lastNotifiedCondition,
    lastNotifiedAt,
  ]);

  // Foreground 6-hour interval fallback for browsers without Periodic Background Sync
  useEffect(() => {
    if (!alertsEnabled || !weather) return;
    const intervalMs = alertIntervalHours * 60 * 60 * 1000;

    const checkDue = async () => {
      const now = Date.now();
      if (lastNotifiedAt && now - lastNotifiedAt < intervalMs) return;
      const matchesTrigger =
        alertTriggers.length === 0 || alertTriggers.includes(weather.current.category);
      const changed = Boolean(
        lastNotifiedCondition && lastNotifiedCondition !== weather.current.category
      );
      if (!matchesTrigger && !changed) return;

      const reason = changed
        ? `Condition shifted to ${weather.current.conditionLabel}`
        : `${alertIntervalHours}-hour scheduled weather update`;
      const result = await dispatchWeatherNotification(weather, unit, reason);
      const entryData = {
        locationName: weather.location.name,
        category: weather.current.category as AlertTriggerCategory,
        title: result.title,
        body: result.body,
        temperatureC: weather.current.temperatureC,
      };
      setLastNotifiedAt(now);
      setLastNotifiedCondition(weather.current.category);

      if (user) {
        const logged = await logWeatherAlert(user.uid, entryData);
        await recordLastNotified(user.uid, weather.current.category, now);
        setAlertHistory((prev) => [logged, ...prev].slice(0, 25));
      } else {
        const localItem: WeatherAlertLogItem = {
          id: `local_${now}`,
          ...entryData,
          createdAtMs: now,
        };
        setAlertHistory((prev) => {
          const next = [localItem, ...prev].slice(0, 25);
          localStorage.setItem(LOCAL_ALERTS_KEY, JSON.stringify(next));
          return next;
        });
      }
    };

    const timer = window.setInterval(() => void checkDue(), 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [
    alertsEnabled,
    alertIntervalHours,
    alertTriggers,
    lastNotifiedAt,
    lastNotifiedCondition,
    weather,
    unit,
    user,
  ]);

  // Trigger Location Access (if not already granted/requesting) and Browser Notification prompts right after sign-in
  const triggerPostSignInPermissions = useCallback(async () => {
    geoAttemptedRef.current = true;
    freshGpsTriggeredRef.current = true;

    // 1. Request geolocation if auto page-load check did not already succeed or start
    if (geoState !== 'granted' && geoState !== 'requesting') {
      requestDeviceLocation();
    }

    // 2. Immediately trigger browser notification permission request right after sign-in
    const currentNotifPerm = getNotificationPermission();
    if (currentNotifPerm === 'default') {
      try {
        const result = await requestNotificationPermission();
        setPermissionState(result);
        if (result === 'granted') {
          const syncRes = await registerPeriodicWeatherSync(alertIntervalHours);
          setPeriodicSyncMethod(syncRes.method);
        }
      } catch {
        // Ignore if browser rejects notification prompt in restricted frame
      }
    } else {
      setPermissionState(currentNotifPerm);
      if (currentNotifPerm === 'granted') {
        const syncRes = await registerPeriodicWeatherSync(alertIntervalHours);
        setPeriodicSyncMethod(syncRes.method);
      }
    }
  }, [alertIntervalHours, geoState, requestDeviceLocation]);

  // Auth actions (Email & Password with mandatory email verification)
  const handleClearAuthMessages = useCallback(() => {
    setAuthError(null);
    setVerificationNotice(null);
  }, []);

  const unlockVerifiedAccount = useCallback(
    async (verifiedUser: User) => {
      try {
        await verifiedUser.getIdToken(true);
      } catch {
        // Ignore if offline; Firestore rules check email_verified on fresh token
      }
      setPendingVerificationEmail(null);
      setVerificationNotice(null);
      setAuthError(null);
      setUser(verifiedUser);
      setAccountModalOpen(false);
      setStartupAuthOpen(false);
      setStartupAuthHandled(true);
      // Immediately trigger Location and Browser Notification permission prompts right after verified sign-in
      void triggerPostSignInPermissions();
    },
    [triggerPostSignInPermissions]
  );

  const handleSignUpWithEmail = async ({
    displayName,
    email,
    password,
  }: {
    displayName: string;
    email: string;
    password: string;
  }) => {
    setAuthError(null);
    setVerificationNotice(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const fallbackName = email.split('@')[0]?.slice(0, 100) || 'Weather Traveler';
      const resolvedName = (displayName || fallbackName).slice(0, 100);
      try {
        await updateProfile(cred.user, { displayName: resolvedName });
      } catch {
        // Non-blocking profile name update
      }

      await sendEmailVerification(cred.user);

      // Keep account access strictly blocked until user verifies their email
      setUser(null);
      setPendingVerificationEmail(cred.user.email || email);
      setVerificationNotice(
        lang === 'hi'
          ? 'वेरिफिकेशन ईमेल भेज दिया गया है! अपने इनबॉक्स में लिंक पर क्लिक करें, फिर नीचे "मैंने ईमेल वेरिफाई कर लिया है" पर टैप करें।'
          : 'Verification email sent! Click the link in your inbox, then tap "I\'ve Verified My Email" below.'
      );
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, lang));
    }
  };

  const handleLogInWithEmail = async ({
    email,
    password,
  }: {
    email: string;
    password: string;
  }) => {
    setAuthError(null);
    setVerificationNotice(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      try {
        await reload(cred.user);
      } catch {
        // Use current credential user state if reload fails
      }
      const latestUser = auth.currentUser || cred.user;
      if (!latestUser.emailVerified) {
        setUser(null);
        setPendingVerificationEmail(latestUser.email || email);
        setAuthError(
          lang === 'hi'
            ? 'आपका ईमेल अभी वेरिफाई नहीं हुआ है। अकाउंट एक्सेस करने से पहले कृपया अपने इनबॉक्स में भेजे गए वेरिफिकेशन लिंक पर क्लिक करें।'
            : 'Your email address is not verified yet. Please click the verification link in your inbox before accessing your account.'
        );
        return;
      }

      await unlockVerifiedAccount(latestUser);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, lang));
    }
  };

  const handleCheckEmailVerification = async () => {
    setAuthError(null);
    setVerificationNotice(null);
    const current = auth.currentUser;
    if (!current) {
      setPendingVerificationEmail(null);
      setAuthError(
        lang === 'hi'
          ? 'सेशन समाप्त हो गया है। कृपया अपने ईमेल और पासवर्ड से फिर से लॉग इन करें।'
          : 'Your session expired. Please log in again with your email and password.'
      );
      return;
    }

    try {
      await reload(current);
      const refreshed = auth.currentUser;
      if (refreshed?.emailVerified) {
        await unlockVerifiedAccount(refreshed);
      } else {
        setAuthError(
          lang === 'hi'
            ? 'ईमेल अभी भी वेरिफाई नहीं हुआ है। कृपया अपने इनबॉक्स (या स्पैम फ़ोल्डर) में आए लिंक पर क्लिक करें और फिर प्रयास करें।'
            : 'Email is still not verified. Please click the verification link sent to your inbox (check Spam/Junk too), then try again.'
        );
      }
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, lang));
    }
  };

  const handleResendVerificationEmail = async () => {
    setAuthError(null);
    setVerificationNotice(null);
    const current = auth.currentUser;
    if (!current) {
      setPendingVerificationEmail(null);
      setAuthError(
        lang === 'hi'
          ? 'सेशन समाप्त हो गया है। कृपया फिर से लॉग इन करें।'
          : 'Your session expired. Please log in again.'
      );
      return;
    }

    try {
      await sendEmailVerification(current);
      setVerificationNotice(
        lang === 'hi'
          ? 'नया वेरिफिकेशन ईमेल भेज दिया गया है। कृपया अपना इनबॉक्स और स्पैम फ़ोल्डर जांचें।'
          : 'A new verification email has been sent. Please check your inbox and spam folder.'
      );
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, lang));
    }
  };

  const handleCancelVerification = async () => {
    setAuthError(null);
    setVerificationNotice(null);
    setPendingVerificationEmail(null);
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // Ignore sign-out errors
    }
  };

  const handleSignOut = async () => {
    freshGpsTriggeredRef.current = false;
    setPendingVerificationEmail(null);
    setVerificationNotice(null);
    setAuthError(null);
    await signOut(auth);
  };

  // Preference actions
  const handleChangeUnit = async (nextUnit: TemperatureUnit) => {
    setUnit(nextUnit);
    if (user) {
      await updateUserPreferences(user.uid, {
        displayName: user.displayName || 'Weather Traveler',
        unit: nextUnit,
        alertsEnabled,
        alertIntervalHours,
        alertTriggers,
      });
    }
  };

  const handleUpdateAlertSettings = async (next: {
    alertsEnabled: boolean;
    alertIntervalHours: number;
    alertTriggers: AlertTriggerCategory[];
  }) => {
    setAlertsEnabled(next.alertsEnabled);
    setAlertIntervalHours(next.alertIntervalHours);
    setAlertTriggers(next.alertTriggers);

    if (user) {
      await updateUserPreferences(user.uid, {
        displayName: user.displayName || 'Weather Traveler',
        unit,
        alertsEnabled: next.alertsEnabled,
        alertIntervalHours: next.alertIntervalHours,
        alertTriggers: next.alertTriggers,
      });
    }
  };

  // Location actions
  const handleSaveLocation = async (result: GeoSearchResult) => {
    const existing = savedLocations.find(
      (s) => Math.abs(s.lat - result.lat) < 0.008 && Math.abs(s.lon - result.lon) < 0.008
    );

    const newLoc: WeatherLocation = {
      id: existing?.id || result.id,
      name: result.name,
      region: result.region,
      country: result.country,
      lat: result.lat,
      lon: result.lon,
      isPrimary: existing ? existing.isPrimary : savedLocations.length === 0,
      fullAddress: result.fullAddress,
      locality: result.locality,
      city: result.city,
      postalCode: result.postalCode,
    };

    if (user) {
      const saved = await saveUserLocation(user.uid, newLoc);
      setSavedLocations((prev) =>
        existing
          ? prev.map((item) => (item.id === existing.id ? saved : item))
          : [saved, ...prev]
      );
      setActiveLocation(saved);
    } else {
      setSavedLocations((prev) => {
        const next = existing
          ? prev.map((item) => (item.id === existing.id ? newLoc : item))
          : [newLoc, ...prev];
        localStorage.setItem(LOCAL_LOCATIONS_KEY, JSON.stringify(next));
        return next;
      });
      setActiveLocation(newLoc);
    }
    setActiveTab('forecast');
  };

  const handleSaveCustomAddress = async (custom: {
    areaOrStreet: string;
    city: string;
    state: string;
    postalCode: string;
  }) => {
    const query = [custom.areaOrStreet, custom.city, custom.state, custom.postalCode]
      .filter(Boolean)
      .join(', ');

    let matchedLat: number | null = null;
    let matchedLon: number | null = null;
    let matchedCountry = activeLocation?.country || '';

    try {
      const candidates = await searchPreciseLocations(query);
      if (candidates.length > 0) {
        matchedLat = candidates[0].lat;
        matchedLon = candidates[0].lon;
        matchedCountry = candidates[0].country || matchedCountry;
      } else if (custom.city) {
        const cityMatches = await searchPreciseLocations(
          [custom.city, custom.state, custom.postalCode].filter(Boolean).join(', ')
        );
        if (cityMatches.length > 0) {
          matchedLat = cityMatches[0].lat;
          matchedLon = cityMatches[0].lon;
          matchedCountry = cityMatches[0].country || matchedCountry;
        } else {
          const fallbackCity = await searchPreciseLocations(custom.city);
          if (fallbackCity.length > 0) {
            matchedLat = fallbackCity[0].lat;
            matchedLon = fallbackCity[0].lon;
            matchedCountry = fallbackCity[0].country || matchedCountry;
          }
        }
      }
    } catch {
      // Handled below if no valid coordinates were found
    }

    if (matchedLat === null || matchedLon === null) {
      throw new Error(
        lang === 'hi'
          ? 'यह पता नहीं मिल सका। कृपया एक मान्य शहर, क्षेत्र या पिन कोड दर्ज करें।'
          : 'Could not find coordinates for this address. Please enter a valid city, area, or postal code.'
      );
    }

    const name = [custom.areaOrStreet, custom.city].filter(Boolean).join(', ') || custom.city;
    const region = [custom.state, custom.postalCode].filter(Boolean).join(' ');
    const fullAddress = [
      custom.areaOrStreet,
      custom.city,
      region,
      matchedCountry,
    ]
      .filter(Boolean)
      .join(', ');

    await handleSaveLocation({
      id: `manual_${Math.round(matchedLat * 1000)}_${Math.round(matchedLon * 1000)}`,
      name,
      region,
      country: matchedCountry,
      lat: matchedLat,
      lon: matchedLon,
      fullAddress,
      locality: custom.areaOrStreet,
      city: custom.city,
      postalCode: custom.postalCode,
    });
  };

  const handleSetPrimary = async (locId: string) => {
    const nextList = savedLocations.map((l) => ({
      ...l,
      isPrimary: l.id === locId,
    }));
    setSavedLocations(nextList);
    const chosen = nextList.find((l) => l.id === locId);
    if (chosen) setActiveLocation(chosen);

    if (user) {
      await setPrimaryUserLocation(user.uid, locId, savedLocations);
    } else {
      localStorage.setItem(LOCAL_LOCATIONS_KEY, JSON.stringify(nextList));
    }
  };

  const handleRemoveLocation = async (locId: string) => {
    const nextList = savedLocations.filter((l) => l.id !== locId);
    setSavedLocations(nextList);
    if (activeLocation && activeLocation.id === locId) {
      if (nextList.length > 0) {
        setActiveLocation(nextList[0]);
      } else {
        setActiveLocation(null);
        setWeather(null);
      }
    }
    if (user) {
      await removeUserLocation(user.uid, locId);
    } else {
      localStorage.setItem(LOCAL_LOCATIONS_KEY, JSON.stringify(nextList));
    }
  };

  // Notification actions
  const handleRequestNotificationPermission = async () => {
    const result = await requestNotificationPermission();
    setPermissionState(result);
    if (result === 'granted') {
      const syncRes = await registerPeriodicWeatherSync(alertIntervalHours);
      setPeriodicSyncMethod(syncRes.method);
    }
  };

  const handleSendTestAlert = async () => {
    if (!weather) return;
    if (permissionState === 'default') {
      const res = await requestNotificationPermission();
      setPermissionState(res);
    }

    const now = Date.now();
    const dispatched = await dispatchWeatherNotification(
      weather,
      unit,
      '6-Hour Weather Alert Preview'
    );
    const entry = {
      locationName: weather.location.name,
      category: weather.current.category as AlertTriggerCategory,
      title: dispatched.title,
      body: dispatched.body,
      temperatureC: weather.current.temperatureC,
    };

    setLastNotifiedAt(now);
    setLastNotifiedCondition(weather.current.category);

    if (user) {
      const logged = await logWeatherAlert(user.uid, entry);
      await recordLastNotified(user.uid, weather.current.category, now);
      setAlertHistory((prev) => [logged, ...prev].slice(0, 25));
    } else {
      const localItem: WeatherAlertLogItem = {
        id: `test_${now}`,
        ...entry,
        createdAtMs: now,
      };
      setAlertHistory((prev) => {
        const next = [localItem, ...prev].slice(0, 25);
        localStorage.setItem(LOCAL_ALERTS_KEY, JSON.stringify(next));
        return next;
      });
    }
  };

  const handleDeleteAlertItem = async (id: string) => {
    setAlertHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (!user) {
        localStorage.setItem(LOCAL_ALERTS_KEY, JSON.stringify(next));
      }
      return next;
    });
    if (
      user &&
      !id.startsWith('sw_') &&
      !id.startsWith('local_') &&
      !id.startsWith('test_') &&
      !id.startsWith('live_')
    ) {
      await deleteAlertLogItem(user.uid, id);
    }
  };

  return (
    <div className="relative w-full min-h-[100dvh] h-auto overflow-x-clip overflow-y-visible text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Full-Viewport Photo-Realistic Dynamic Sky Background */}
      <DynamicWeatherBackground
        category={weather?.current.category || 'cloudy'}
        isDay={weather?.current.isDay ?? true}
        conditionLabel={weather?.current.conditionLabel || 'Overcast'}
        darkMode={darkMode}
      />

      {/* Fixed Top Bar on Mobile, Sticky 3-Zone Top Bar on Desktop */}
      <header className="fixed md:sticky top-0 left-0 right-0 z-40 pt-safe glass-header">
        <div className="max-w-7xl mx-auto h-12 md:h-14 px-2 sm:px-5 lg:px-7 flex items-center justify-between gap-1 sm:gap-2.5 md:gap-4">
          {/* Zone 1: Brand Logo + Full Single-Line Wordmark (never truncated) */}
          <button
            type="button"
            onClick={() => setActiveTab('forecast')}
            className="group inline-flex items-center gap-1 sm:gap-2 py-1 shrink-0 text-left active:scale-[0.98] transition-transform"
          >
            <span className="w-5 h-5 sm:w-7 sm:h-7 rounded-lg overflow-hidden bg-black ring-1 ring-white/35 dark:ring-white/20 shadow-[0_3px_10px_rgba(15,23,42,0.22)] group-hover:scale-105 transition-transform duration-200 shrink-0 flex items-center justify-center">
              <img
                src={BRAND_LOGO_SRC}
                alt="Yaaro Ka Yaar Weather logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </span>
            <span className="text-[11.5px] sm:text-[14px] lg:text-[15px] font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              Yaaro Ka Yaar Weather
            </span>
          </button>

          {/* Zone 2: 4 Compact Single-Line Nav Tabs (Desktop) — Solid Black with White Text */}
          <nav
            aria-label={tx('Primary navigation', 'मुख्य नेविगेशन')}
            className="hidden md:flex items-center gap-0.5 p-0.5 rounded-lg bg-black border border-white/15 text-xs font-medium shrink-0 shadow-sm"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative px-2 lg:px-3 py-1 h-7 rounded-md transition-colors duration-200 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-neutral-900 text-white font-bold shadow-[inset_0_0_0_1px_rgba(255,255,255,0.22)]'
                      : 'bg-black text-white/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {t.nav[item.id]}
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute left-2 right-2 bottom-0.5 h-[2px] rounded-full bg-white"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Sun Details, User Profile / Account Action & Language Toggle (far right) — Solid Black with White Text */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSunDetailsOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={sunDetailsOpen}
              className="inline-flex items-center justify-center gap-1 h-7 sm:h-8 px-1.5 sm:px-2.5 rounded-lg bg-black hover:bg-neutral-900 active:scale-[0.97] text-white text-[10px] sm:text-xs font-semibold border border-white/25 shadow-sm transition-all duration-200 whitespace-nowrap shrink-0"
            >
              <Sun className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t.header.sunDetails}</span>
              <span className="sm:hidden">{lang === 'hi' ? 'सूर्य' : 'Sun'}</span>
            </button>

            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-7 sm:h-8 px-1.5 sm:px-2.5 rounded-lg bg-black hover:bg-neutral-900 active:scale-[0.97] text-white text-[10px] sm:text-xs font-semibold border border-white/25 shadow-sm transition-all duration-200 whitespace-nowrap shrink-0"
            >
              {user ? (
                <>
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full object-cover ring-1 ring-white/40 shrink-0"
                    />
                  ) : null}
                  <span className="max-w-[40px] sm:max-w-[76px] lg:max-w-[96px] truncate">
                    {user.displayName?.split(' ')[0] ||
                      user.email?.split('@')[0] ||
                      t.header.account}
                  </span>
                </>
              ) : (
                t.header.signIn
              )}
            </button>

            <button
              type="button"
              onClick={toggleLang}
              aria-label={
                lang === 'en' ? 'Switch language to Hindi' : 'भाषा अंग्रेज़ी में बदलें'
              }
              title={lang === 'en' ? 'Switch to Hindi (हिंदी)' : 'Switch to English'}
              className="inline-flex items-center justify-center gap-1 h-7 sm:h-8 px-1.5 sm:px-2 rounded-lg bg-black hover:bg-neutral-900 active:scale-[0.97] text-white text-[10px] sm:text-xs font-semibold border border-white/25 shadow-sm transition-all duration-200 whitespace-nowrap shrink-0"
            >
              <Languages className="hidden sm:block w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
              <span className={lang === 'en' ? 'text-white font-bold' : 'text-white/55'}>EN</span>
              <span className="text-white/35" aria-hidden="true">/</span>
              <span className={lang === 'hi' ? 'text-amber-300 font-bold' : 'text-white/65'}>हिंदी</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container (padded for fixed top & bottom bars on mobile) */}
      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-[62px] md:pt-6 pb-24 md:pb-12 overflow-visible">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'forecast' && (
              <ForecastView
                hasValidLocation={isValidWeatherLocation(activeLocation)}
                weather={isValidWeatherLocation(activeLocation) ? weather : null}
                liveAlert={isValidWeatherLocation(activeLocation) ? liveAlert : null}
                loading={weatherLoading}
                error={weatherError}
                geoState={geoState}
                geoError={geoError}
                geoBlocked={geoBlocked}
                geoAttemptCount={geoAttemptCount}
                unit={unit}
                darkMode={darkMode}
                nextRefreshAt={nextRefreshAt}
                onChangeUnit={(u) => void handleChangeUnit(u)}
                onToggleDarkMode={() => setDarkMode((prev) => !prev)}
                onRequestLocation={requestDeviceLocation}
                onRefresh={() => {
                  if (isValidWeatherLocation(activeLocation)) {
                    void refreshWeather(activeLocation, { manualRefresh: true });
                  }
                }}
                onOpenLocations={() => setActiveTab('locations')}
                onOpenManualLocation={() => setManualLocationOpen(true)}
                onOpenSunDetails={() => setSunDetailsOpen(true)}
              />
            )}

            <Suspense fallback={null}>
              {activeTab === 'rain' && (
                <RainForecastView
                  activeLocation={activeLocation}
                  geoState={geoState}
                  onRequestLocation={requestDeviceLocation}
                  onOpenManualLocation={() => setManualLocationOpen(true)}
                  onOpenLocations={() => setActiveTab('locations')}
                />
              )}

              {activeTab === 'locations' && (
                <LocationsView
                  activeLocation={activeLocation}
                  savedLocations={savedLocations}
                  unit={unit}
                  isSignedIn={Boolean(user)}
                  geoState={geoState}
                  geoError={geoError}
                  geoBlocked={geoBlocked}
                  onSelectLocation={(loc) => {
                    setActiveLocation(loc);
                    setActiveTab('forecast');
                  }}
                  onSaveLocation={handleSaveLocation}
                  onSetPrimary={handleSetPrimary}
                  onRemoveLocation={handleRemoveLocation}
                  onRequestDeviceLocation={requestDeviceLocation}
                  onOpenManualLocation={() => setManualLocationOpen(true)}
                  onPromptSignIn={() => setAccountModalOpen(true)}
                />
              )}

              {activeTab === 'alerts' && (
                <AlertsView
                  alertsEnabled={alertsEnabled}
                  alertIntervalHours={alertIntervalHours}
                  alertTriggers={alertTriggers}
                  lastNotifiedAt={lastNotifiedAt}
                  permissionState={permissionState}
                  swActive={swActive}
                  periodicSyncMethod={periodicSyncMethod}
                  alertHistory={alertHistory}
                  weather={weather}
                  liveAlert={liveAlert}
                  refreshing={weatherLoading}
                  unit={unit}
                  onRequestPermission={handleRequestNotificationPermission}
                  onUpdateAlertSettings={handleUpdateAlertSettings}
                  onRefreshLiveAlerts={async () => {
                    if (isValidWeatherLocation(activeLocation)) {
                      await refreshWeather(activeLocation, { manualRefresh: true });
                    }
                  }}
                  onSendTestAlert={handleSendTestAlert}
                  onDeleteAlertItem={handleDeleteAlertItem}
                />
              )}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="relative z-10 hidden md:block border-t border-rose-300/30 dark:border-rose-300/15 bg-[#fff2f4]/90 dark:bg-[#141114]/80 backdrop-blur-xl py-5">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 flex items-center justify-between text-xs text-rose-950/75 dark:text-rose-100/65">
          <span>Yaaro Ka Yaar Weather</span>
          <span>{t.header.footerRight}</span>
        </div>
      </footer>

      {/* Mobile Fixed Solid Black Bottom Tab Bar (Thumb Zone Anchor with Safe Area) */}
      <nav
        aria-label={tx('Mobile navigation', 'मोबाइल नेविगेशन')}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe bg-black border-t border-white/15 shadow-[0_-10px_28px_-10px_rgba(0,0,0,0.65)]"
      >
        <div className="grid grid-cols-4 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] active:scale-95 transition-colors duration-200 ${
                  active
                    ? 'text-white font-bold bg-white/10'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    aria-hidden="true"
                    className="absolute top-0 inset-x-4 h-[3px] rounded-full bg-white"
                  />
                )}
                <Icon
                  className={`w-[22px] h-[22px] transition-transform duration-200 ${
                    active ? 'scale-110' : ''
                  }`}
                  aria-hidden="true"
                />
                <span className="text-[11px] leading-none whitespace-nowrap">{t.nav[item.id]}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Account / Yaaro Ka Yaar Email Auth Modal */}
      <Suspense fallback={null}>
        {accountModalOpen && (
          <AccountModal
            open={accountModalOpen}
            user={user}
            pendingVerificationEmail={pendingVerificationEmail}
            authError={authError}
            verificationNotice={verificationNotice}
            onClose={() => setAccountModalOpen(false)}
            onClearMessages={handleClearAuthMessages}
            onLogInWithEmail={handleLogInWithEmail}
            onSignUpWithEmail={handleSignUpWithEmail}
            onCheckEmailVerification={handleCheckEmailVerification}
            onResendVerificationEmail={handleResendVerificationEmail}
            onCancelVerification={handleCancelVerification}
            onSignOut={handleSignOut}
          />
        )}
      </Suspense>

      {/* Startup Email/Password Auth & Email Verification Gate */}
      <StartupAuthModal
        open={startupAuthOpen && !user}
        brandLogoSrc={BRAND_LOGO_SRC}
        pendingVerificationEmail={pendingVerificationEmail}
        authError={authError}
        verificationNotice={verificationNotice}
        onClearMessages={handleClearAuthMessages}
        onLogInWithEmail={handleLogInWithEmail}
        onSignUpWithEmail={handleSignUpWithEmail}
        onCheckEmailVerification={handleCheckEmailVerification}
        onResendVerificationEmail={handleResendVerificationEmail}
        onCancelVerification={handleCancelVerification}
      />

      {/* Explicit High-Accuracy Location Permission Prompt */}
      <LocationPermissionPrompt
        open={locationPromptOpen && !startupAuthOpen}
        geoState={geoState}
        geoError={geoError}
        geoBlocked={geoBlocked}
        onAllow={requestDeviceLocation}
        onManualEntry={() => {
          handleDismissLocationPrompt();
          setManualLocationOpen(true);
        }}
        onDismiss={handleDismissLocationPrompt}
      />

      {/* Manual Exact Location Selection / Custom Address Entry Modal */}
      <Suspense fallback={null}>
        {manualLocationOpen && (
          <ManualLocationModal
            open={manualLocationOpen}
            currentLocation={activeLocation}
            geoState={geoState}
            onClose={() => setManualLocationOpen(false)}
            onSelectResult={handleSaveLocation}
            onSaveCustomAddress={handleSaveCustomAddress}
            onRetryGps={requestDeviceLocation}
          />
        )}
      </Suspense>

      {/* Dedicated Sun Details Card Modal */}
      <Suspense fallback={null}>
        {sunDetailsOpen && (
          <SunDetailsModal
            open={sunDetailsOpen}
            weather={weather}
            activeLocation={activeLocation}
            onClose={() => setSunDetailsOpen(false)}
          />
        )}
      </Suspense>

      <OfflineIndicator />
    </div>
  );
}
