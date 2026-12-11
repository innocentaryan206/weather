import type { AlertTriggerCategory, TemperatureUnit, WeatherData } from '../types/weather';
import { formatTemperature } from './weatherApi';
import { resolveAssetUrl } from '../utils/assetUrl';

export interface AlertSyncPayload {
  enabled: boolean;
  intervalHours: number;
  unit: TemperatureUnit;
  triggers: AlertTriggerCategory[];
  lat: number;
  lon: number;
  locationName: string;
  lastCondition: string;
  lastNotifiedAt: number;
}

export type NotificationPermissionState = NotificationPermission | 'unsupported';

export function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.requestPermission();
}

export async function getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

export async function registerPeriodicWeatherSync(intervalHours = 6): Promise<{
  registered: boolean;
  method: 'periodic-sync' | 'foreground-fallback';
}> {
  const reg = await getActiveServiceWorkerRegistration();
  if (!reg) return { registered: false, method: 'foreground-fallback' };

  const periodicSync = (
    reg as ServiceWorkerRegistration & {
      periodicSync?: {
        register: (tag: string, options: { minInterval: number }) => Promise<void>;
      };
    }
  ).periodicSync;

  if (periodicSync) {
    try {
      const status = await navigator.permissions.query({
        name: 'periodic-background-sync' as PermissionName,
      });
      if (status.state === 'granted') {
        await periodicSync.register('weather-sync-6h', {
          minInterval: Math.max(1, intervalHours) * 60 * 60 * 1000,
        });
        return { registered: true, method: 'periodic-sync' };
      }
    } catch {
      // Browser does not allow periodic-background-sync outside installed PWA context
    }
  }

  return { registered: false, method: 'foreground-fallback' };
}

export async function syncConfigToServiceWorker(payload: AlertSyncPayload): Promise<boolean> {
  const reg = await getActiveServiceWorkerRegistration();
  const target = reg?.active || navigator.serviceWorker?.controller;
  if (!target) return false;
  target.postMessage({
    type: 'SYNC_ALERT_CONFIG',
    payload,
  });
  return true;
}

export async function dispatchWeatherNotification(
  weather: WeatherData,
  unit: TemperatureUnit,
  reasonLabel: string
): Promise<{ title: string; body: string; deliveredVia: 'service-worker' | 'window' | 'in-app' }> {
  const temp = formatTemperature(weather.current.temperatureC, unit);
  const nextPrecip = Math.max(
    0,
    ...weather.hourly.slice(0, 4).map((h) => h.precipProbability)
  );

  const title = `${weather.location.name} · ${weather.current.conditionLabel} (${temp}${unit})`;
  const body =
    nextPrecip >= 30
      ? `${reasonLabel}: ${nextPrecip}% chance of precipitation in the next 6 hours. Wind ${weather.current.windSpeedKmh} km/h.`
      : `${reasonLabel}: Feels like ${formatTemperature(
          weather.current.feelsLikeC,
          unit
        )}${unit}, humidity ${weather.current.humidity}%, UV ${weather.current.uvIndex}.`;

  const notifIcon = resolveAssetUrl('pwa-192x192.png');
  const appUrl = resolveAssetUrl('');

  if (getNotificationPermission() === 'granted') {
    const reg = await getActiveServiceWorkerRegistration();
    if (reg) {
      try {
        await reg.showNotification(title, {
          body,
          icon: notifIcon,
          badge: notifIcon,
          tag: 'stratos-weather-6h',
          data: { url: new URL(appUrl, window.location.href).href },
        });
        return { title, body, deliveredVia: 'service-worker' };
      } catch {
        // Fall through to standard Notification API
      }
    }

    try {
      new Notification(title, {
        body,
        icon: notifIcon,
      });
      return { title, body, deliveredVia: 'window' };
    } catch {
      // Fall through to in-app alert banner
    }
  }

  return { title, body, deliveredVia: 'in-app' };
}
