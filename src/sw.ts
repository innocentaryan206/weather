/// <reference lib="webworker" />
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// Offline-resilient SPA navigation fallback scoped relatively for GitHub Pages subpath hosting
registerRoute(
  new NavigationRoute(async ({ request }) => {
    try {
      const networkResponse = await fetch(request);
      if (networkResponse && networkResponse.ok) {
        return networkResponse;
      }
    } catch {
      // Offline — serve precached app shell
    }
    const cachedIndex =
      (await matchPrecache('index.html')) ||
      (await caches.match(new URL('index.html', self.registration.scope).href));
    if (cachedIndex) return cachedIndex;
    return Response.error();
  })
);

// Cache Google Fonts stylesheets & font files
registerRoute(
  ({ url }) =>
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'stratos-fonts-cache',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }),
    ],
  })
);

// Cache live weather, 30-day rain ensemble, and geocoding API responses for offline resilience
registerRoute(
  ({ url }) =>
    url.origin === 'https://api.open-meteo.com' ||
    url.origin === 'https://ensemble-api.open-meteo.com' ||
    url.origin === 'https://geocoding-api.open-meteo.com' ||
    url.origin === 'https://api.openweathermap.org',
  new NetworkFirst({
    cacheName: 'stratos-weather-api-cache',
    networkTimeoutSeconds: 6,
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 40, maxAgeSeconds: 60 * 60 * 6 }),
    ],
  })
);

interface SwAlertConfig {
  enabled: boolean;
  intervalHours: number;
  unit: 'C' | 'F';
  triggers: string[];
  lat: number;
  lon: number;
  locationName: string;
  lastCondition: string;
  lastNotifiedAt: number;
}

const DB_NAME = 'stratos-weather-sw';
const STORE_NAME = 'config';
const CONFIG_KEY = 'alert-config';

function openConfigDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveSwConfig(config: SwAlertConfig): Promise<void> {
  const db = await openConfigDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(config, CONFIG_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadSwConfig(): Promise<SwAlertConfig | null> {
  try {
    const db = await openConfigDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(CONFIG_KEY);
      req.onsuccess = () => resolve((req.result as SwAlertConfig) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

function classifyWmoCode(code: number): { category: string; label: string } {
  if (code === 0 || code === 1) return { category: 'sunshine', label: 'Clear & Sunny' };
  if (code === 2 || code === 3 || code === 45 || code === 48) {
    return { category: 'cloudy', label: code >= 45 ? 'Fog & Mist' : 'Partly Cloudy' };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { category: 'rain', label: 'Rain Expected' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { category: 'snow', label: 'Snowfall' };
  }
  if (code >= 95) {
    return { category: 'storm', label: 'Thunderstorm Alert' };
  }
  return { category: 'cloudy', label: 'Weather Update' };
}

function formatTemp(celsius: number, unit: 'C' | 'F'): string {
  const val = unit === 'F' ? Math.round((celsius * 9) / 5 + 32) : Math.round(celsius);
  return `${val}°${unit}`;
}

async function runBackgroundWeatherCheck(forceNotify = false): Promise<void> {
  const config = await loadSwConfig();
  if (!config || (!config.enabled && !forceNotify)) return;

  const intervalMs = (config.intervalHours || 6) * 60 * 60 * 1000;
  const now = Date.now();
  if (!forceNotify && config.lastNotifiedAt && now - config.lastNotifiedAt < intervalMs - 60_000) {
    return;
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      config.lat
    )}&longitude=${encodeURIComponent(
      config.lon
    )}&current=temperature_2m,weather_code,wind_speed_10m&hourly=weather_code,precipitation_probability&forecast_days=1&timezone=auto`;

    const res = await fetch(url);
    if (!res.ok) return;
    const data = await res.json();

    const currentTemp = Number(data?.current?.temperature_2m ?? 20);
    const currentCode = Number(data?.current?.weather_code ?? 0);
    const currentInfo = classifyWmoCode(currentCode);

    // Inspect the next 6 hours for upcoming rain, storm, or sunshine shift
    const next6Codes: number[] = Array.isArray(data?.hourly?.weather_code)
      ? data.hourly.weather_code.slice(0, 6)
      : [currentCode];
    const next6Precip: number[] = Array.isArray(data?.hourly?.precipitation_probability)
      ? data.hourly.precipitation_probability.slice(0, 6)
      : [0];

    let detected = currentInfo;
    for (const code of next6Codes) {
      const info = classifyWmoCode(code);
      if (info.category === 'storm') {
        detected = info;
        break;
      }
      if (info.category === 'rain' && detected.category !== 'storm') {
        detected = info;
      } else if (info.category === 'snow' && detected.category !== 'storm') {
        detected = info;
      }
    }

    const maxPrecip = Math.max(0, ...next6Precip);
    const conditionChanged = Boolean(config.lastCondition && config.lastCondition !== detected.category);
    const matchesTrigger =
      config.triggers.length === 0 || config.triggers.includes(detected.category);

    if (forceNotify || conditionChanged || matchesTrigger) {
      const tempLabel = formatTemp(currentTemp, config.unit);
      const title = conditionChanged
        ? `${config.locationName}: Shift to ${detected.label}`
        : `${config.locationName} 6-Hour Forecast · ${tempLabel}`;
      const body =
        maxPrecip >= 30
          ? `${detected.label} ahead (${maxPrecip}% precip chance in the next 6 hours). Currently ${tempLabel}.`
          : `${detected.label} with ${tempLabel}. Next 6-hour check scheduled automatically.`;

      const scopeUrl = self.registration.scope;
      const iconUrl = new URL('pwa-192x192.png', scopeUrl).href;

      await self.registration.showNotification(title, {
        body,
        icon: iconUrl,
        badge: iconUrl,
        tag: 'stratos-weather-6h',
        data: { url: scopeUrl, category: detected.category, locationName: config.locationName },
      });

      await saveSwConfig({
        ...config,
        lastCondition: detected.category,
        lastNotifiedAt: now,
      });

      // Notify open clients so they can refresh alert history
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) {
        client.postMessage({
          type: 'WEATHER_ALERT_DISPATCHED',
          payload: {
            title,
            body,
            category: detected.category,
            locationName: config.locationName,
            temperatureC: currentTemp,
            timestamp: now,
          },
        });
      }
    }
  } catch {
    // Network unavailable in background — retry at next periodic sync window
  }
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Periodic Background Sync (triggers every 6 hours when installed as PWA)
self.addEventListener('periodicsync', (event: Event) => {
  const syncEvent = event as ExtendableEvent & { tag?: string };
  if (syncEvent.tag === 'weather-sync-6h') {
    syncEvent.waitUntil(runBackgroundWeatherCheck(false));
  }
});

// Standard Web Push / Firebase Cloud Messaging payload handler
self.addEventListener('push', (event: PushEvent) => {
  const data = (() => {
    try {
      return event.data?.json() as { title?: string; body?: string; url?: string } | undefined;
    } catch {
      return { title: 'Yaaro Ka Yaar Weather Update', body: event.data?.text() || 'New weather change detected.' };
    }
  })();

  const title = data?.title || 'Yaaro Ka Yaar Weather Update';
  const body = data?.body || 'Check your latest 5-day weather forecast.';

  const scopeUrl = self.registration.scope;
  const iconUrl = new URL('pwa-192x192.png', scopeUrl).href;

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: iconUrl,
      badge: iconUrl,
      tag: 'stratos-weather-push',
      data: { url: data?.url || scopeUrl },
    })
  );
});

// Open or focus app when user taps a weather notification
self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data as { url?: string } | undefined)?.url || self.registration.scope;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});

// Client <-> Service Worker command channel
self.addEventListener('message', (event: ExtendableMessageEvent) => {
  const msg = event.data as { type?: string; payload?: unknown } | undefined;
  if (!msg?.type) return;

  if (msg.type === 'SYNC_ALERT_CONFIG' && msg.payload) {
    event.waitUntil(saveSwConfig(msg.payload as SwAlertConfig));
  } else if (msg.type === 'CHECK_WEATHER_NOW') {
    event.waitUntil(runBackgroundWeatherCheck(true));
  } else if (msg.type === 'SHOW_TEST_NOTIFICATION' && msg.payload) {
    const p = msg.payload as { title: string; body: string };
    const scopeUrl = self.registration.scope;
    const iconUrl = new URL('pwa-192x192.png', scopeUrl).href;
    event.waitUntil(
      self.registration.showNotification(p.title, {
        body: p.body,
        icon: iconUrl,
        badge: iconUrl,
        tag: 'stratos-weather-test',
        data: { url: scopeUrl },
      })
    );
  }
});
