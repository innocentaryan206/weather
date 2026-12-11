import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AlertTriggerCategory,
  TemperatureUnit,
  UserPreferences,
  WeatherAlertLogItem,
  WeatherLocation,
} from '../types/weather';

const ALLOWED_TRIGGERS: ReadonlySet<AlertTriggerCategory> = new Set([
  'rain',
  'storm',
  'sunshine',
  'snow',
  'cloudy',
  'temp_shift',
]);

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

function sanitizeTriggers(triggers: AlertTriggerCategory[]): AlertTriggerCategory[] {
  const unique = Array.from(new Set(triggers)).filter((t) => ALLOWED_TRIGGERS.has(t));
  return unique.slice(0, 6);
}

export async function ensureUserProfile(user: User): Promise<UserPreferences> {
  const uid = user.uid;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid,
        displayName: typeof data.displayName === 'string' ? data.displayName : user.displayName || 'User',
        unit: data.unit === 'F' ? 'F' : 'C',
        alertsEnabled: Boolean(data.alertsEnabled),
        alertIntervalHours: typeof data.alertIntervalHours === 'number' ? data.alertIntervalHours : 6,
        alertTriggers: Array.isArray(data.alertTriggers)
          ? sanitizeTriggers(data.alertTriggers as AlertTriggerCategory[])
          : ['rain', 'storm', 'sunshine'],
        lastNotifiedCondition:
          typeof data.lastNotifiedCondition === 'string' ? data.lastNotifiedCondition : '',
        lastNotifiedAt: typeof data.lastNotifiedAt === 'number' ? data.lastNotifiedAt : 0,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const defaults: UserPreferences = {
    uid,
    displayName: clampString(user.displayName || 'Weather Traveler', 100),
    unit: 'C',
    alertsEnabled: true,
    alertIntervalHours: 6,
    alertTriggers: ['rain', 'storm', 'sunshine'],
    lastNotifiedCondition: '',
    lastNotifiedAt: 0,
  };

  try {
    await setDoc(ref, {
      ...defaults,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return defaults;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: {
    displayName: string;
    unit: TemperatureUnit;
    alertsEnabled: boolean;
    alertIntervalHours: number;
    alertTriggers: AlertTriggerCategory[];
  }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      displayName: clampString(updates.displayName || 'Weather Traveler', 100),
      unit: updates.unit === 'F' ? 'F' : 'C',
      alertsEnabled: Boolean(updates.alertsEnabled),
      alertIntervalHours: Math.max(1, Math.min(24, Math.round(updates.alertIntervalHours || 6))),
      alertTriggers: sanitizeTriggers(updates.alertTriggers),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordLastNotified(
  uid: string,
  condition: string,
  timestampMs: number
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      lastNotifiedCondition: clampString(condition, 60),
      lastNotifiedAt: Math.max(0, Math.floor(timestampMs)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchSavedLocations(uid: string): Promise<WeatherLocation[]> {
  const path = `users/${uid}/locations`;
  try {
    const q = query(collection(db, 'users', uid, 'locations'), where('uid', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || 'Unknown'),
        region: String(data.region || ''),
        country: String(data.country || ''),
        lat: Number(data.lat || 0),
        lon: Number(data.lon || 0),
        isPrimary: Boolean(data.isPrimary),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserLocation(
  uid: string,
  loc: Omit<WeatherLocation, 'id'> & { id?: string }
): Promise<WeatherLocation> {
  const locId = sanitizeId(
    loc.id || `loc_${Math.round(loc.lat * 1000)}_${Math.round(loc.lon * 1000)}`
  );
  const path = `users/${uid}/locations/${locId}`;
  const ref = doc(db, 'users', uid, 'locations', locId);

  const sanitizedLat = Math.max(-90, Math.min(90, Number(loc.lat)));
  const sanitizedLon = Math.max(-180, Math.min(180, Number(loc.lon)));
  const name = clampString(loc.name || 'Saved Location', 100) || 'Saved Location';
  const region = clampString(loc.region || '', 100);
  const country = clampString(loc.country || '', 80);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name,
        region,
        country,
        lat: sanitizedLat,
        lon: sanitizedLon,
        isPrimary: Boolean(loc.isPrimary),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        name,
        region,
        country,
        lat: sanitizedLat,
        lon: sanitizedLon,
        isPrimary: Boolean(loc.isPrimary),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: locId,
      name,
      region,
      country,
      lat: sanitizedLat,
      lon: sanitizedLon,
      isPrimary: Boolean(loc.isPrimary),
      ...(loc.isCurrentDevice ? { isCurrentDevice: true } : {}),
      ...(loc.fullAddress ? { fullAddress: loc.fullAddress } : {}),
      ...(loc.locality ? { locality: loc.locality } : {}),
      ...(loc.city ? { city: loc.city } : {}),
      ...(loc.postalCode ? { postalCode: loc.postalCode } : {}),
      ...(typeof loc.accuracyMeters === 'number' ? { accuracyMeters: loc.accuracyMeters } : {}),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setPrimaryUserLocation(
  uid: string,
  targetId: string,
  locations: WeatherLocation[]
): Promise<void> {
  const path = `users/${uid}/locations/${targetId}`;
  try {
    const batch = writeBatch(db);
    for (const loc of locations) {
      const ref = doc(db, 'users', uid, 'locations', loc.id);
      const nextPrimary = loc.id === targetId;
      if (loc.isPrimary !== nextPrimary) {
        batch.update(ref, {
          isPrimary: nextPrimary,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeUserLocation(uid: string, locationId: string): Promise<void> {
  const path = `users/${uid}/locations/${locationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'locations', locationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAlertHistory(uid: string): Promise<WeatherAlertLogItem[]> {
  const path = `users/${uid}/alertHistory`;
  try {
    const q = query(
      collection(db, 'users', uid, 'alertHistory'),
      where('uid', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
      return {
        id: d.id,
        locationName: String(data.locationName || 'Location'),
        category: (ALLOWED_TRIGGERS.has(data.category as AlertTriggerCategory)
          ? data.category
          : 'cloudy') as AlertTriggerCategory,
        title: String(data.title || 'Weather Update'),
        body: String(data.body || ''),
        temperatureC: Number(data.temperatureC ?? 0),
        createdAtMs: ts,
      };
    });
    return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function logWeatherAlert(
  uid: string,
  entry: Omit<WeatherAlertLogItem, 'id' | 'createdAtMs'>
): Promise<WeatherAlertLogItem> {
  const alertId = sanitizeId(`alert_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
  const path = `users/${uid}/alertHistory/${alertId}`;
  const ref = doc(db, 'users', uid, 'alertHistory', alertId);

  const safeCategory: AlertTriggerCategory = ALLOWED_TRIGGERS.has(entry.category)
    ? entry.category
    : 'cloudy';
  const safeLocation = clampString(entry.locationName || 'Current Location', 100) || 'Location';
  const safeTitle = clampString(entry.title || 'Weather Update', 140) || 'Weather Update';
  const safeBody = clampString(entry.body || 'Weather conditions updated.', 320) || 'Updated';
  const safeTemp = Math.max(-100, Math.min(70, Number(entry.temperatureC || 0)));

  try {
    await setDoc(ref, {
      uid,
      locationName: safeLocation,
      category: safeCategory,
      title: safeTitle,
      body: safeBody,
      temperatureC: safeTemp,
      createdAt: serverTimestamp(),
    });
    return {
      id: alertId,
      locationName: safeLocation,
      category: safeCategory,
      title: safeTitle,
      body: safeBody,
      temperatureC: safeTemp,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAlertLogItem(uid: string, alertId: string): Promise<void> {
  const path = `users/${uid}/alertHistory/${alertId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'alertHistory', alertId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
