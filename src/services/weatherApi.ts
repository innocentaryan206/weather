import type {
  DailyForecastItem,
  FogForecastDay,
  FogTimeSlot,
  GeoSearchResult,
  HourlyForecastItem,
  RainForecastDay,
  RainTimeSlot,
  ThirtyDayRainData,
  WeatherCategory,
  WeatherData,
  WeatherLocation,
  WeatherTimelinePoint,
} from '../types/weather';

import clearSkyBackdrop from '../assets/images/weather_clear_sky_1796880153584.jpg';
import overcastSkyBackdrop from '../assets/images/overcast_sky_photo_1796885209671.jpg';
import rainStormBackdrop from '../assets/images/weather_rain_storm_1796880153834.jpg';
import snowSkyBackdrop from '../assets/images/weather_snow_sky_1796883858767.jpg';
import clearNightBackdrop from '../assets/images/weather_clear_night_1796883859069.jpg';

const WEATHER_CACHE_KEY = 'stratos_last_weather_v1';

export const WEATHER_HERO_BACKDROPS: Record<WeatherCategory, string> = {
  sunshine: clearSkyBackdrop,
  cloudy: overcastSkyBackdrop,
  rain: rainStormBackdrop,
  storm: rainStormBackdrop,
  snow: snowSkyBackdrop,
};

export const WEATHER_CLEAR_NIGHT_BACKDROP = clearNightBackdrop;

export function decodeWmoWeather(code: number): { label: string; category: WeatherCategory } {
  if (code === 0) return { label: 'Clear Sky', category: 'sunshine' };
  if (code === 1) return { label: 'Mostly Clear', category: 'sunshine' };
  if (code === 2) return { label: 'Partly Cloudy', category: 'cloudy' };
  if (code === 3) return { label: 'Overcast', category: 'cloudy' };
  if (code === 45 || code === 48) return { label: 'Fog & Mist', category: 'cloudy' };
  if (code >= 51 && code <= 55) return { label: 'Light Drizzle', category: 'rain' };
  if (code === 56 || code === 57) return { label: 'Freezing Drizzle', category: 'rain' };
  if (code === 61 || code === 63) return { label: 'Steady Rain', category: 'rain' };
  if (code === 65) return { label: 'Heavy Rain', category: 'rain' };
  if (code === 66 || code === 67) return { label: 'Freezing Rain', category: 'rain' };
  if (code >= 71 && code <= 75) return { label: 'Snowfall', category: 'snow' };
  if (code === 77) return { label: 'Snow Grains', category: 'snow' };
  if (code >= 80 && code <= 82) return { label: 'Rain Showers', category: 'rain' };
  if (code === 85 || code === 86) return { label: 'Snow Showers', category: 'snow' };
  if (code === 95) return { label: 'Thunderstorm', category: 'storm' };
  if (code === 96 || code === 99) return { label: 'Severe Thunderstorm', category: 'storm' };
  return { label: 'Partly Cloudy', category: 'cloudy' };
}

function mapOpenWeatherCode(owmId: number): { label: string; category: WeatherCategory } {
  if (owmId >= 200 && owmId < 300) return { label: 'Thunderstorm', category: 'storm' };
  if (owmId >= 300 && owmId < 400) return { label: 'Drizzle', category: 'rain' };
  if (owmId >= 500 && owmId < 600) return { label: 'Rain', category: 'rain' };
  if (owmId >= 600 && owmId < 700) return { label: 'Snowfall', category: 'snow' };
  if (owmId >= 700 && owmId < 800) return { label: 'Mist & Haze', category: 'cloudy' };
  if (owmId === 800) return { label: 'Clear Sky', category: 'sunshine' };
  if (owmId === 801 || owmId === 802) return { label: 'Partly Cloudy', category: 'cloudy' };
  return { label: 'Overcast', category: 'cloudy' };
}

function formatDayName(dateIso: string, index: number): { dayName: string; shortDate: string } {
  const date = new Date(`${dateIso}T12:00:00`);
  const shortDate = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (index === 0) return { dayName: 'Today', shortDate };
  if (index === 1) return { dayName: 'Tomorrow', shortDate };
  return {
    dayName: date.toLocaleDateString('en-US', { weekday: 'long' }),
    shortDate,
  };
}

function formatClock(isoTime: string): string {
  const d = new Date(isoTime);
  if (Number.isNaN(d.getTime())) return isoTime.slice(-5);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function formatHourShort(isoTime: string): string {
  const d = new Date(isoTime);
  if (Number.isNaN(d.getTime())) return isoTime.slice(-5);
  return d.toLocaleTimeString('en-US', { hour: 'numeric' });
}

function parseLocalIsoToUtcMs(localIso: string, utcOffsetSeconds: number): number {
  if (!localIso) return 0;
  // If string already includes an explicit timezone offset or Z, parse directly as UTC epoch ms.
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(localIso)) {
    const parsed = Date.parse(localIso);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  // Local ISO from Open-Meteo looks like "2026-12-10T07:15" without timezone offset.
  const normalized = localIso.length === 16 ? `${localIso}:00Z` : `${localIso}Z`;
  const asUtc = Date.parse(normalized);
  if (Number.isNaN(asUtc)) return 0;
  return asUtc - utcOffsetSeconds * 1000;
}

export interface ReverseGeocodeResult {
  name: string;
  region: string;
  country: string;
  locality: string;
  city: string;
  postalCode: string;
  fullAddress: string;
}

function normalizePart(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function pushUnique(list: string[], value: string) {
  const clean = value.trim();
  if (!clean) return;
  const lower = clean.toLowerCase();
  const alreadyPresent = list.some((item) => {
    const itemLower = item.toLowerCase();
    return itemLower === lower || itemLower.includes(lower) || lower.includes(itemLower);
  });
  if (!alreadyPresent) {
    list.push(clean);
  }
}

function buildPreciseAddressResult(parts: {
  premise?: string;
  houseNumber?: string;
  road?: string;
  subLocality?: string;
  area?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  fallbackDisplayName?: string;
}): ReverseGeocodeResult {
  const premise = normalizePart(parts.premise);
  const houseNumber = normalizePart(parts.houseNumber);
  const road = normalizePart(parts.road);
  const subLocality = normalizePart(parts.subLocality);
  const area = normalizePart(parts.area);
  const city = normalizePart(parts.city);
  const state = normalizePart(parts.state);
  const postalCode = normalizePart(parts.postalCode);
  const country = normalizePart(parts.country);

  // Street / building line (e.g. "12 MG Road" or "Block B Road")
  const streetLine = [houseNumber, road].filter(Boolean).join(' ').trim();

  // Local area / sector parts (exclude duplicates of city/state)
  const localParts: string[] = [];
  for (const candidate of [subLocality, area]) {
    if (
      candidate &&
      candidate.toLowerCase() !== city.toLowerCase() &&
      candidate.toLowerCase() !== state.toLowerCase()
    ) {
      pushUnique(localParts, candidate);
    }
  }

  const locality = localParts.join(', ') || streetLine || premise;

  // Concise heading: primary local area/sector + city (fits comfortably within 100 chars)
  const headlineParts: string[] = [];
  if (localParts.length > 0) {
    pushUnique(headlineParts, localParts[localParts.length - 1]);
  } else if (streetLine) {
    pushUnique(headlineParts, streetLine);
  } else if (premise) {
    pushUnique(headlineParts, premise);
  }
  if (city) {
    pushUnique(headlineParts, city);
  }
  if (headlineParts.length === 0 && state) {
    pushUnique(headlineParts, state);
  }
  const name = headlineParts.join(', ') || 'Current Location';

  // Region combines State + PIN / Postal Code for compact storage & clear display
  const region = [state, postalCode].filter(Boolean).join(' ');

  // Full Google Maps-style precise address:
  // Premise / Street, Neighbourhood / Sector, City, State PIN, Country
  const addressSegments: string[] = [];
  if (
    premise &&
    premise.toLowerCase() !== city.toLowerCase() &&
    premise.toLowerCase() !== road.toLowerCase()
  ) {
    pushUnique(addressSegments, premise);
  }
  if (streetLine && streetLine.toLowerCase() !== city.toLowerCase()) {
    pushUnique(addressSegments, streetLine);
  }
  for (const lp of localParts) {
    pushUnique(addressSegments, lp);
  }
  if (city) {
    pushUnique(addressSegments, city);
  }
  if (state && state.toLowerCase() !== city.toLowerCase()) {
    addressSegments.push(postalCode ? `${state} ${postalCode}` : state);
  } else if (postalCode) {
    if (addressSegments.length > 0) {
      addressSegments[addressSegments.length - 1] = `${
        addressSegments[addressSegments.length - 1]
      } ${postalCode}`;
    } else {
      addressSegments.push(postalCode);
    }
  }
  if (country) {
    pushUnique(addressSegments, country);
  }

  const fullAddress =
    addressSegments.join(', ') ||
    normalizePart(parts.fallbackDisplayName) ||
    name;

  return {
    name,
    region,
    country,
    locality,
    city,
    postalCode,
    fullAddress,
  };
}

type RawAddressParts = Parameters<typeof buildPreciseAddressResult>[0];

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = 5000,
  init?: RequestInit
): Promise<unknown> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchNominatimStreetAddress(
  lat: number,
  lon: number
): Promise<RawAddressParts | null> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
    lat
  )}&lon=${encodeURIComponent(lon)}&addressdetails=1&zoom=18&accept-language=en`;
  const data = (await fetchJsonWithTimeout(url, 5000, {
    referrerPolicy: 'no-referrer',
    headers: { Accept: 'application/json' },
  })) as {
    address?: Record<string, string | undefined>;
    display_name?: string;
  } | null;

  const addr = data?.address;
  if (!addr) return null;

  return {
    premise:
      addr.building ||
      addr.amenity ||
      addr.office ||
      addr.shop ||
      addr.commercial ||
      addr.industrial ||
      '',
    houseNumber: addr.house_number || '',
    road: addr.road || addr.pedestrian || addr.footway || '',
    subLocality:
      addr.neighbourhood || addr.quarter || addr.residential || addr.hamlet || '',
    area:
      addr.suburb || addr.borough || addr.city_district || addr.village || '',
    city:
      addr.city ||
      addr.town ||
      addr.municipality ||
      addr.state_district ||
      addr.county ||
      '',
    state: addr.state || addr.region || '',
    postalCode: addr.postcode || '',
    country: addr.country || '',
    fallbackDisplayName: typeof data.display_name === 'string' ? data.display_name : '',
  };
}

async function fetchArcGisStreetAddress(
  lat: number,
  lon: number
): Promise<RawAddressParts | null> {
  // ArcGIS REST reverseGeocode takes location as lon,lat and returns street, block, sector, neighborhood, city, region, postal
  const url = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?f=pjson&location=${encodeURIComponent(
    `${lon},${lat}`
  )}&langCode=en`;
  const data = (await fetchJsonWithTimeout(url, 5000, {
    referrerPolicy: 'no-referrer',
  })) as {
    address?: {
      Address?: string;
      AddNum?: string;
      Block?: string;
      Sector?: string;
      Neighborhood?: string;
      District?: string;
      City?: string;
      Subregion?: string;
      Region?: string;
      Postal?: string;
      CntryName?: string;
      LongLabel?: string;
      Match_addr?: string;
    };
  } | null;

  const a = data?.address;
  if (!a) return null;

  const streetRaw = normalizePart(a.Address);
  const addNum = normalizePart(a.AddNum);
  const road =
    addNum && streetRaw.toLowerCase().startsWith(addNum.toLowerCase())
      ? streetRaw.slice(addNum.length).trim()
      : streetRaw;

  const subLocality = [normalizePart(a.Block), normalizePart(a.Sector)]
    .filter(Boolean)
    .join(', ');

  return {
    houseNumber: addNum,
    road,
    subLocality: subLocality || normalizePart(a.Neighborhood),
    area: normalizePart(a.Neighborhood) || normalizePart(a.Sector) || normalizePart(a.District),
    city: normalizePart(a.City) || normalizePart(a.Subregion),
    state: normalizePart(a.Region),
    postalCode: normalizePart(a.Postal),
    country: normalizePart(a.CntryName),
    fallbackDisplayName: normalizePart(a.LongLabel) || normalizePart(a.Match_addr),
  };
}

async function fetchPhotonStreetAddress(
  lat: number,
  lon: number
): Promise<RawAddressParts | null> {
  const url = `https://photon.komoot.io/reverse?lat=${encodeURIComponent(
    lat
  )}&lon=${encodeURIComponent(lon)}&lang=en`;
  const data = (await fetchJsonWithTimeout(url, 5000, {
    referrerPolicy: 'no-referrer',
  })) as {
    features?: Array<{
      properties?: {
        name?: string;
        housenumber?: string;
        street?: string;
        district?: string;
        locality?: string;
        city?: string;
        county?: string;
        state?: string;
        postcode?: string;
        country?: string;
      };
    }>;
  } | null;

  const p = data?.features?.[0]?.properties;
  if (!p) return null;

  return {
    premise: normalizePart(p.name),
    houseNumber: normalizePart(p.housenumber),
    road: normalizePart(p.street),
    subLocality: normalizePart(p.locality),
    area: normalizePart(p.district),
    city: normalizePart(p.city) || normalizePart(p.county),
    state: normalizePart(p.state),
    postalCode: normalizePart(p.postcode),
    country: normalizePart(p.country),
  };
}

function mergeAddressParts(...sources: Array<RawAddressParts | null>): RawAddressParts {
  const pick = (key: keyof RawAddressParts): string => {
    for (const src of sources) {
      const val = src ? normalizePart(src[key]) : '';
      if (val) return val;
    }
    return '';
  };

  return {
    premise: pick('premise'),
    houseNumber: pick('houseNumber'),
    road: pick('road'),
    subLocality: pick('subLocality'),
    area: pick('area'),
    city: pick('city'),
    state: pick('state'),
    postalCode: pick('postalCode'),
    country: pick('country'),
    fallbackDisplayName: pick('fallbackDisplayName'),
  };
}

export async function reverseGeocode(lat: number, lon: number): Promise<ReverseGeocodeResult> {
  // Query two independent street-level reverse geocoders in parallel (ArcGIS + OSM Nominatim)
  const [arcGisParts, nominatimParts] = await Promise.all([
    fetchArcGisStreetAddress(lat, lon),
    fetchNominatimStreetAddress(lat, lon),
  ]);

  let merged = mergeAddressParts(nominatimParts, arcGisParts);

  // If neither returned street/sector detail or postal code, also query Photon (OSM)
  if ((!merged.road && !merged.subLocality && !merged.area) || !merged.postalCode) {
    const photonParts = await fetchPhotonStreetAddress(lat, lon);
    merged = mergeAddressParts(nominatimParts, arcGisParts, photonParts);
  }

  const streetResult = buildPreciseAddressResult(merged);
  if (
    streetResult.fullAddress &&
    streetResult.name !== 'Current Location' &&
    (merged.road || merged.subLocality || merged.area || merged.postalCode || merged.city)
  ) {
    return streetResult;
  }

  // Last-resort fallback only if all three street-level reverse geocoders failed
  try {
    const data = (await fetchJsonWithTimeout(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        lat
      )}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`,
      4500
    )) as {
      locality?: string;
      city?: string;
      principalSubdivision?: string;
      postcode?: string;
      countryName?: string;
      countryCode?: string;
      localityInfo?: {
        administrative?: Array<{ name?: string; adminLevel?: number }>;
      };
    } | null;

    if (data) {
      const adminList = Array.isArray(data.localityInfo?.administrative)
        ? data.localityInfo.administrative
        : [];
      const granularAdmin = adminList
        .filter((a) => typeof a.adminLevel === 'number' && a.adminLevel >= 8 && a.name)
        .sort((a, b) => (b.adminLevel || 0) - (a.adminLevel || 0))[0]?.name;

      return buildPreciseAddressResult({
        subLocality: granularAdmin || '',
        area: data.locality || '',
        city: data.city || data.locality || '',
        state: data.principalSubdivision || '',
        postalCode: data.postcode || '',
        country: data.countryName || data.countryCode || '',
      });
    }
  } catch {
    // Graceful coordinate fallback below
  }

  const coordsLabel = `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`;
  return {
    name: coordsLabel,
    region: 'GPS Coordinates',
    country: '',
    locality: '',
    city: '',
    postalCode: '',
    fullAddress: coordsLabel,
  };
}

export async function searchPreciseLocations(queryText: string): Promise<GeoSearchResult[]> {
  const q = queryText.trim();
  if (q.length < 2) return [];

  // Query ArcGIS street/sector/PIN geocoder and Photon (OSM) in parallel
  const arcgisUrl = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=pjson&singleLine=${encodeURIComponent(
    q
  )}&outFields=Match_addr,LongLabel,AddNum,Address,Block,Sector,Neighborhood,District,City,Subregion,Region,Postal,CntryName&maxLocations=6&langCode=en`;

  const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lang=en`;

  const [arcgisData, photonData] = await Promise.all([
    fetchJsonWithTimeout(arcgisUrl, 5000, { referrerPolicy: 'no-referrer' }) as Promise<{
      candidates?: Array<{
        address?: string;
        location?: { x: number; y: number };
        attributes?: {
          Match_addr?: string;
          LongLabel?: string;
          AddNum?: string;
          Address?: string;
          Block?: string;
          Sector?: string;
          Neighborhood?: string;
          District?: string;
          City?: string;
          Subregion?: string;
          Region?: string;
          Postal?: string;
          CntryName?: string;
        };
      }>;
    } | null>,
    fetchJsonWithTimeout(photonUrl, 5000, { referrerPolicy: 'no-referrer' }) as Promise<{
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: {
          osm_id?: number;
          name?: string;
          housenumber?: string;
          street?: string;
          district?: string;
          locality?: string;
          city?: string;
          county?: string;
          state?: string;
          postcode?: string;
          country?: string;
        };
      }>;
    } | null>,
  ]);

  const results: GeoSearchResult[] = [];
  const seenKeys = new Set<string>();

  const pushResult = (item: GeoSearchResult) => {
    const key = `${item.fullAddress?.toLowerCase() || item.name.toLowerCase()}_${item.lat.toFixed(
      2
    )}_${item.lon.toFixed(2)}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    results.push(item);
  };

  if (Array.isArray(arcgisData?.candidates)) {
    for (const c of arcgisData.candidates) {
      if (!c.location || !Number.isFinite(c.location.y) || !Number.isFinite(c.location.x)) {
        continue;
      }
      const a = c.attributes || {};
      const streetRaw = normalizePart(a.Address);
      const addNum = normalizePart(a.AddNum);
      const road =
        addNum && streetRaw.toLowerCase().startsWith(addNum.toLowerCase())
          ? streetRaw.slice(addNum.length).trim()
          : streetRaw;

      const built = buildPreciseAddressResult({
        houseNumber: addNum,
        road,
        subLocality: [normalizePart(a.Block), normalizePart(a.Sector)]
          .filter(Boolean)
          .join(', '),
        area: normalizePart(a.Neighborhood) || normalizePart(a.Sector) || normalizePart(a.District),
        city: normalizePart(a.City) || normalizePart(a.Subregion),
        state: normalizePart(a.Region),
        postalCode: normalizePart(a.Postal),
        country: normalizePart(a.CntryName),
        fallbackDisplayName: normalizePart(a.LongLabel) || normalizePart(c.address),
      });

      const lat = Number(c.location.y);
      const lon = Number(c.location.x);
      pushResult({
        id: `addr_${Math.round(lat * 1000)}_${Math.round(lon * 1000)}`,
        name: built.name,
        region: built.region,
        country: built.country,
        lat,
        lon,
        fullAddress: built.fullAddress,
        locality: built.locality,
        city: built.city,
        postalCode: built.postalCode,
      });
    }
  }

  if (results.length < 4 && Array.isArray(photonData?.features)) {
    for (const f of photonData.features) {
      const coords = f.geometry?.coordinates;
      const p = f.properties;
      if (!coords || coords.length < 2 || !p) continue;
      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const built = buildPreciseAddressResult({
        premise: normalizePart(p.name),
        houseNumber: normalizePart(p.housenumber),
        road: normalizePart(p.street),
        subLocality: normalizePart(p.locality),
        area: normalizePart(p.district),
        city: normalizePart(p.city) || normalizePart(p.county),
        state: normalizePart(p.state),
        postalCode: normalizePart(p.postcode),
        country: normalizePart(p.country),
      });

      pushResult({
        id: `osm_${p.osm_id || `${Math.round(lat * 1000)}_${Math.round(lon * 1000)}`}`,
        name: built.name,
        region: built.region,
        country: built.country,
        lat,
        lon,
        fullAddress: built.fullAddress,
        locality: built.locality,
        city: built.city,
        postalCode: built.postalCode,
      });
    }
  }

  if (results.length > 0) {
    return results.slice(0, 6);
  }

  // Fallback to Open-Meteo city search if neither street geocoder returned results
  const res = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      q
    )}&count=6&language=en&format=json`
  );
  if (!res.ok) throw new Error('Location search is temporarily unavailable.');
  const data = await res.json();
  const matches = Array.isArray(data.results) ? data.results : [];
  return matches.map(
    (r: {
      id?: number;
      name?: string;
      admin1?: string;
      country?: string;
      latitude: number;
      longitude: number;
    }) => ({
      id: `city_${r.id || Math.round(r.latitude * 1000)}`,
      name: r.name || 'Unknown City',
      region: r.admin1 || '',
      country: r.country || '',
      lat: Number(r.latitude),
      lon: Number(r.longitude),
      fullAddress: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
    })
  );
}

export async function searchCities(queryText: string): Promise<GeoSearchResult[]> {
  return searchPreciseLocations(queryText);
}

async function fetchFromOpenWeatherMap(
  location: WeatherLocation,
  apiKey: string
): Promise<WeatherData> {
  const [curRes, fcRes] = await Promise.all([
    fetch(
      `https://api.openweathermap.org/data/2.5/weather?lat=${location.lat}&lon=${location.lon}&units=metric&appid=${encodeURIComponent(
        apiKey
      )}`,
      { cache: 'no-store' }
    ),
    fetch(
      `https://api.openweathermap.org/data/2.5/forecast?lat=${location.lat}&lon=${location.lon}&units=metric&appid=${encodeURIComponent(
        apiKey
      )}`,
      { cache: 'no-store' }
    ),
  ]);

  if (!curRes.ok || !fcRes.ok) {
    throw new Error('OpenWeatherMap request failed');
  }

  const cur = await curRes.json();
  const fc = await fcRes.json();

  const curWeather = cur.weather?.[0];
  const curDecoded = mapOpenWeatherCode(Number(curWeather?.id ?? 800));

  const list: Array<{
    dt: number;
    dt_txt: string;
    main: { temp: number; temp_min: number; temp_max: number };
    pop?: number;
    rain?: { '3h'?: number };
    wind?: { speed?: number };
    weather?: Array<{ id?: number; main?: string }>;
  }> = Array.isArray(fc.list) ? fc.list : [];

  const utcOffsetSeconds = Number(cur.timezone ?? fc.city?.timezone ?? 0);

  const hourly: HourlyForecastItem[] = list.slice(0, 8).map((slot) => {
    const tsMs = slot.dt * 1000;
    const iso = new Date(tsMs).toISOString();
    const dec = mapOpenWeatherCode(Number(slot.weather?.[0]?.id ?? 800));
    const localHour = new Date(tsMs + utcOffsetSeconds * 1000).getUTCHours();
    return {
      timeIso: iso,
      hourLabel: formatHourShort(iso),
      temperatureC: Number(slot.main.temp),
      precipProbability: Math.round((slot.pop ?? 0) * 100),
      weatherCode: Number(slot.weather?.[0]?.id ?? 800),
      conditionLabel: dec.label,
      category: dec.category,
      isDay: localHour >= 6 && localHour < 19,
      windSpeedKmh: Math.round((slot.wind?.speed ?? 0) * 3.6),
    };
  });

  const dayMap = new Map<string, typeof list>();
  for (const slot of list) {
    const key = slot.dt_txt.slice(0, 10);
    const arr = dayMap.get(key) || [];
    arr.push(slot);
    dayMap.set(key, arr);
  }
  const sunriseTs = cur.sys?.sunrise ? Number(cur.sys.sunrise) * 1000 : undefined;
  const sunsetTs = cur.sys?.sunset ? Number(cur.sys.sunset) * 1000 : undefined;

  const daily: DailyForecastItem[] = Array.from(dayMap.entries())
    .slice(0, 5)
    .map(([dateIso, slots], idx) => {
      const temps = slots.map((s) => s.main.temp);
      const midSlot = slots[Math.floor(slots.length / 2)] || slots[0];
      const dec = mapOpenWeatherCode(Number(midSlot?.weather?.[0]?.id ?? 800));
      const { dayName, shortDate } = formatDayName(dateIso, idx);
      const dayShiftMs = idx * 24 * 60 * 60 * 1000;
      return {
        dateIso,
        dayName,
        shortDate,
        tempMinC: Math.min(...temps),
        tempMaxC: Math.max(...temps),
        precipProbabilityMax: Math.round(Math.max(...slots.map((s) => (s.pop ?? 0) * 100))),
        precipSumMm: Number(
          slots.reduce((acc, s) => acc + (s.rain?.['3h'] ?? 0), 0).toFixed(1)
        ),
        uvIndexMax: dec.category === 'sunshine' ? 7 : 3,
        windSpeedMaxKmh: Math.round(
          Math.max(...slots.map((s) => (s.wind?.speed ?? 0) * 3.6))
        ),
        sunrise: cur.sys?.sunrise
          ? formatClock(new Date(cur.sys.sunrise * 1000).toISOString())
          : '6:30 AM',
        sunset: cur.sys?.sunset
          ? formatClock(new Date(cur.sys.sunset * 1000).toISOString())
          : '6:30 PM',
        sunriseTimestampMs: sunriseTs ? sunriseTs + dayShiftMs : undefined,
        sunsetTimestampMs: sunsetTs ? sunsetTs + dayShiftMs : undefined,
        weatherCode: Number(midSlot?.weather?.[0]?.id ?? 800),
        conditionLabel: dec.label,
        category: dec.category,
      };
    });

  const timeline: WeatherTimelinePoint[] = list.slice(0, 32).map((slot) => {
    const tsMs = slot.dt * 1000;
    const dec = mapOpenWeatherCode(Number(slot.weather?.[0]?.id ?? 800));
    const localHour = new Date(tsMs + utcOffsetSeconds * 1000).getUTCHours();
    return {
      timeIso: new Date(tsMs).toISOString(),
      timestampMs: tsMs,
      weatherCode: Number(slot.weather?.[0]?.id ?? 800),
      conditionLabel: dec.label,
      category: dec.category,
      isDay: localHour >= 6 && localHour < 19,
      precipProbability: Math.round((slot.pop ?? 0) * 100),
    };
  });

  const nowSec = Date.now() / 1000;
  const isCurrentlyDay =
    cur.sys?.sunrise && cur.sys?.sunset
      ? nowSec >= Number(cur.sys.sunrise) && nowSec < Number(cur.sys.sunset)
      : true;

  return {
    provider: 'OpenWeatherMap',
    location,
    current: {
      temperatureC: Number(cur.main?.temp ?? 20),
      feelsLikeC: Number(cur.main?.feels_like ?? 20),
      humidity: Number(cur.main?.humidity ?? 50),
      windSpeedKmh: Math.round(Number(cur.wind?.speed ?? 0) * 3.6),
      windDirectionDeg: Number(cur.wind?.deg ?? 0),
      pressureHpa: Number(cur.main?.pressure ?? 1013),
      uvIndex: curDecoded.category === 'sunshine' ? 6 : 2,
      cloudCover: Number(cur.clouds?.all ?? 0),
      precipitationMm: Number(cur.rain?.['1h'] ?? 0),
      weatherCode: Number(curWeather?.id ?? 800),
      conditionLabel: curDecoded.label,
      category: curDecoded.category,
      isDay: isCurrentlyDay,
      observedAt: new Date().toISOString(),
    },
    hourly,
    daily,
    timeline,
    utcOffsetSeconds,
    fetchedAt: Date.now(),
  };
}

async function fetchFromOpenMeteo(location: WeatherLocation): Promise<WeatherData> {
  const params = new URLSearchParams({
    latitude: String(location.lat),
    longitude: String(location.lon),
    current:
      'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m',
    minutely_15: 'weather_code,is_day,precipitation',
    forecast_minutely_15: '96',
    hourly: 'temperature_2m,precipitation_probability,weather_code,wind_speed_10m,uv_index,is_day',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max',
    forecast_days: '5',
    timezone: 'auto',
  });

  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Unable to fetch weather forecast right now.');
  }
  const data = await res.json();

  const utcOffsetSeconds = Number(data.utc_offset_seconds ?? 0);
  const cur = data.current || {};
  const curCode = Number(cur.weather_code ?? 0);
  const curDecoded = decodeWmoWeather(curCode);

  // Align hourly slice to start near current local time
  const hourlyTimes: string[] = Array.isArray(data.hourly?.time) ? data.hourly.time : [];
  const currentIsoPrefix = typeof cur.time === 'string' ? cur.time.slice(0, 13) : '';
  let startIndex = hourlyTimes.findIndex((t) => t.startsWith(currentIsoPrefix));
  if (startIndex < 0) startIndex = 0;

  const hourly: HourlyForecastItem[] = [];
  for (let i = startIndex; i < Math.min(startIndex + 24, hourlyTimes.length); i += 2) {
    const code = Number(data.hourly.weather_code?.[i] ?? 0);
    const dec = decodeWmoWeather(code);
    hourly.push({
      timeIso: hourlyTimes[i],
      hourLabel: i === startIndex ? 'Now' : formatHourShort(hourlyTimes[i]),
      temperatureC: Number(data.hourly.temperature_2m?.[i] ?? cur.temperature_2m ?? 20),
      precipProbability: Number(data.hourly.precipitation_probability?.[i] ?? 0),
      weatherCode: code,
      conditionLabel: dec.label,
      category: dec.category,
      isDay: data.hourly.is_day?.[i] !== 0,
      windSpeedKmh: Math.round(Number(data.hourly.wind_speed_10m?.[i] ?? 0)),
    });
  }

  // Build high-precision future timeline: 15-min steps for next 24h + 1-hour steps up to 72h
  const hourlyPrecipByHour = new Map<string, number>();
  for (let i = 0; i < hourlyTimes.length; i++) {
    hourlyPrecipByHour.set(
      hourlyTimes[i].slice(0, 13),
      Number(data.hourly.precipitation_probability?.[i] ?? 0)
    );
  }

  const timeline: WeatherTimelinePoint[] = [];
  const minutelyTimes: string[] = Array.isArray(data.minutely_15?.time) ? data.minutely_15.time : [];
  let lastMinutelyMs = 0;

  for (let i = 0; i < minutelyTimes.length; i++) {
    const tIso = minutelyTimes[i];
    const tsMs = parseLocalIsoToUtcMs(tIso, utcOffsetSeconds);
    if (!tsMs) continue;
    const code = Number(data.minutely_15.weather_code?.[i] ?? 0);
    const dec = decodeWmoWeather(code);
    lastMinutelyMs = Math.max(lastMinutelyMs, tsMs);
    timeline.push({
      timeIso: tIso,
      timestampMs: tsMs,
      weatherCode: code,
      conditionLabel: dec.label,
      category: dec.category,
      isDay: data.minutely_15.is_day?.[i] !== 0,
      precipProbability: hourlyPrecipByHour.get(tIso.slice(0, 13)),
    });
  }

  for (let i = startIndex; i < Math.min(startIndex + 96, hourlyTimes.length); i++) {
    const tIso = hourlyTimes[i];
    const tsMs = parseLocalIsoToUtcMs(tIso, utcOffsetSeconds);
    if (!tsMs || tsMs <= lastMinutelyMs) continue;
    const code = Number(data.hourly.weather_code?.[i] ?? 0);
    const dec = decodeWmoWeather(code);
    timeline.push({
      timeIso: tIso,
      timestampMs: tsMs,
      weatherCode: code,
      conditionLabel: dec.label,
      category: dec.category,
      isDay: data.hourly.is_day?.[i] !== 0,
      precipProbability: Number(data.hourly.precipitation_probability?.[i] ?? 0),
    });
  }

  const currentUv = Number(data.hourly?.uv_index?.[startIndex] ?? data.daily?.uv_index_max?.[0] ?? 0);

  const dailyTimes: string[] = Array.isArray(data.daily?.time) ? data.daily.time : [];
  const daily: DailyForecastItem[] = dailyTimes.slice(0, 5).map((dateIso, idx) => {
    const code = Number(data.daily.weather_code?.[idx] ?? 0);
    const dec = decodeWmoWeather(code);
    const { dayName, shortDate } = formatDayName(dateIso, idx);
    const sunriseIso = String(data.daily.sunrise?.[idx] ?? '');
    const sunsetIso = String(data.daily.sunset?.[idx] ?? '');
    return {
      dateIso,
      dayName,
      shortDate,
      tempMinC: Number(data.daily.temperature_2m_min?.[idx] ?? 12),
      tempMaxC: Number(data.daily.temperature_2m_max?.[idx] ?? 22),
      precipProbabilityMax: Number(data.daily.precipitation_probability_max?.[idx] ?? 0),
      precipSumMm: Number(Number(data.daily.precipitation_sum?.[idx] ?? 0).toFixed(1)),
      uvIndexMax: Number(Number(data.daily.uv_index_max?.[idx] ?? 0).toFixed(1)),
      windSpeedMaxKmh: Math.round(Number(data.daily.wind_speed_10m_max?.[idx] ?? 0)),
      sunrise: formatClock(sunriseIso),
      sunset: formatClock(sunsetIso),
      sunriseTimestampMs: parseLocalIsoToUtcMs(sunriseIso, utcOffsetSeconds) || undefined,
      sunsetTimestampMs: parseLocalIsoToUtcMs(sunsetIso, utcOffsetSeconds) || undefined,
      weatherCode: code,
      conditionLabel: dec.label,
      category: dec.category,
    };
  });

  return {
    provider: 'Open-Meteo',
    location,
    current: {
      temperatureC: Number(cur.temperature_2m ?? 20),
      feelsLikeC: Number(cur.apparent_temperature ?? cur.temperature_2m ?? 20),
      humidity: Math.round(Number(cur.relative_humidity_2m ?? 50)),
      windSpeedKmh: Math.round(Number(cur.wind_speed_10m ?? 0)),
      windDirectionDeg: Math.round(Number(cur.wind_direction_10m ?? 0)),
      pressureHpa: Math.round(Number(cur.surface_pressure ?? 1013)),
      uvIndex: Number(currentUv.toFixed(1)),
      cloudCover: Math.round(Number(cur.cloud_cover ?? 0)),
      precipitationMm: Number(Number(cur.precipitation ?? 0).toFixed(1)),
      weatherCode: curCode,
      conditionLabel: curDecoded.label,
      category: curDecoded.category,
      isDay: cur.is_day !== 0,
      observedAt: typeof cur.time === 'string' ? cur.time : new Date().toISOString(),
    },
    hourly,
    daily,
    timeline,
    utcOffsetSeconds,
    fetchedAt: Date.now(),
  };
}

export async function fetchWeatherForLocation(location: WeatherLocation): Promise<WeatherData> {
  const owmKey = (import.meta.env.VITE_OPENWEATHER_API_KEY as string | undefined)?.trim();

  let weather: WeatherData;
  if (owmKey) {
    try {
      weather = await fetchFromOpenWeatherMap(location, owmKey);
    } catch {
      weather = await fetchFromOpenMeteo(location);
    }
  } else {
    weather = await fetchFromOpenMeteo(location);
  }

  try {
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(weather));
  } catch {
    // Ignore storage quota errors
  }

  return weather;
}

export function loadCachedWeather(): WeatherData | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherData;
    return {
      ...parsed,
      timeline: Array.isArray(parsed.timeline) ? parsed.timeline : [],
      utcOffsetSeconds: typeof parsed.utcOffsetSeconds === 'number' ? parsed.utcOffsetSeconds : 0,
    };
  } catch {
    return null;
  }
}

export function formatTemperature(tempC: number, unit: 'C' | 'F'): string {
  const value = unit === 'F' ? Math.round((tempC * 9) / 5 + 32) : Math.round(tempC);
  return `${value}°`;
}

export function windDirectionLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(((deg % 360) / 45)) % 8];
}

function formatHour12(hour24: number): string {
  const normalized = ((hour24 % 24) + 24) % 24;
  const suffix = normalized >= 12 ? 'PM' : 'AM';
  const h12 = normalized % 12 === 0 ? 12 : normalized % 12;
  return `${h12}:00 ${suffix}`;
}

function formatFullCalendarDate(dateIso: string): string {
  const dt = new Date(`${dateIso}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return dateIso;
  return dt.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatRangeShortDate(dateIso: string): string {
  const dt = new Date(`${dateIso}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return dateIso;
  return dt.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });
}

interface HourlyRainSample {
  hour: number;
  prob: number;
  rainMm: number;
  code: number;
}

interface HourlyFogSample {
  hour: number;
  prob: number;
  isFog: boolean;
  visibilityKm: number | null;
  code: number;
  conditionLabel: string;
}

function inferStepHours(hours: Array<{ hour: number }>): number {
  let minStep = Infinity;
  for (let i = 1; i < hours.length; i++) {
    const diff = hours[i].hour - hours[i - 1].hour;
    if (diff > 0 && diff < minStep) {
      minStep = diff;
    }
  }
  if (!Number.isFinite(minStep) || minStep <= 0) return 1;
  return Math.min(6, minStep);
}

function classifyRainIntensity(totalMm: number, peakHourlyMm: number): string {
  if (peakHourlyMm >= 4 || totalMm >= 20) return 'Heavy Rain';
  if (peakHourlyMm >= 1 || totalMm >= 6) return 'Moderate Rain';
  if (totalMm > 0) return 'Light Rain';
  return 'Rain Showers';
}

function classifyFogSample(
  code: number,
  visibilityMeters: number | null,
  humidity: number | null,
  tempC: number | null,
  dewPointC: number | null,
  rainMm: number
): { isFog: boolean; prob: number; conditionLabel: string; visibilityKm: number | null } {
  const visibilityKm =
    visibilityMeters !== null && Number.isFinite(visibilityMeters) && visibilityMeters >= 0
      ? Number((visibilityMeters / 1000).toFixed(1))
      : null;

  if (code === 48) {
    return { isFog: true, prob: 92, conditionLabel: 'Dense Fog', visibilityKm };
  }

  if (code === 45) {
    const isDense = visibilityMeters !== null && visibilityMeters <= 500;
    return {
      isFog: true,
      prob: isDense ? 90 : 84,
      conditionLabel: isDense ? 'Dense Fog' : 'Fog',
      visibilityKm,
    };
  }

  // Avoid misclassifying heavy downpours as fog when WMO code isn't 45/48
  if (rainMm < 1.0) {
    if (visibilityMeters !== null && visibilityMeters <= 1000) {
      const isDense = visibilityMeters <= 500;
      return {
        isFog: true,
        prob: isDense ? 88 : 78,
        conditionLabel: isDense ? 'Dense Fog' : 'Fog',
        visibilityKm,
      };
    }

    const dewSpread =
      tempC !== null && dewPointC !== null && Number.isFinite(tempC) && Number.isFinite(dewPointC)
        ? tempC - dewPointC
        : null;

    if (
      visibilityMeters !== null &&
      visibilityMeters <= 2500 &&
      humidity !== null &&
      humidity >= 92 &&
      dewSpread !== null &&
      dewSpread <= 1.5
    ) {
      return {
        isFog: true,
        prob: 65,
        conditionLabel: 'Light Fog',
        visibilityKm,
      };
    }

    if (
      humidity !== null &&
      humidity >= 96 &&
      dewSpread !== null &&
      dewSpread <= 0.8 &&
      rainMm < 0.2
    ) {
      return {
        isFog: true,
        prob: 58,
        conditionLabel: 'Fog & Mist',
        visibilityKm,
      };
    }
  }

  return { isFog: false, prob: 0, conditionLabel: 'Clear', visibilityKm };
}

function buildRainTimeSlots(
  dayHours: HourlyRainSample[],
  maxProbability: number,
  dailyCode: number,
  totalRainMm: number,
  defaultCondition: string
): RainTimeSlot[] {
  const stepHours = inferStepHours(dayHours);

  // Primary filter: hours where rain probability exceeds 50%
  let qualifyingHours = dayHours.filter((h) => h.prob > 50);

  // Fallback if daily probability > 50% (e.g. ensemble spread across hours) but individual hours sit slightly under 50%
  if (qualifyingHours.length === 0 && dayHours.length > 0) {
    const hourlyMaxProb = dayHours.reduce((m, h) => Math.max(m, h.prob), 0);
    const moderateHours = dayHours.filter((h) => h.prob >= Math.max(25, hourlyMaxProb - 10));
    if (moderateHours.length > 0 && hourlyMaxProb > 0) {
      qualifyingHours = moderateHours;
    } else {
      const rainPositive = dayHours.filter((h) => h.rainMm >= 0.05);
      if (rainPositive.length > 0) {
        qualifyingHours = rainPositive;
      }
    }
  }

  if (qualifyingHours.length === 0) {
    return [
      {
        startHour: 0,
        endHour: 24,
        label: 'Expected during the day',
        peakProbability: maxProbability,
        totalRainMm,
        conditionLabel: defaultCondition,
      },
    ];
  }

  const timeSlots: RainTimeSlot[] = [];
  let group: HourlyRainSample[] = [qualifyingHours[0]];

  const flushGroup = (items: HourlyRainSample[]) => {
    const startHour = items[0].hour;
    const endHour = Math.min(24, items[items.length - 1].hour + stepHours);
    const peakItem = items.reduce(
      (best, cur) =>
        cur.prob > best.prob || (cur.prob === best.prob && cur.rainMm > best.rainMm) ? cur : best,
      items[0]
    );
    const slotRain = items.reduce((sum, cur) => sum + cur.rainMm, 0);
    const peakHourRain = items.reduce((m, cur) => Math.max(m, cur.rainMm), 0);
    const slotDecoded = peakItem.code ? decodeWmoWeather(peakItem.code) : null;
    const slotCondition =
      slotDecoded && (slotDecoded.category === 'rain' || slotDecoded.category === 'storm')
        ? slotDecoded.label
        : dailyCode
          ? decodeWmoWeather(dailyCode).label
          : classifyRainIntensity(slotRain, peakHourRain);

    timeSlots.push({
      startHour,
      endHour,
      label: `${formatHour12(startHour)} – ${formatHour12(endHour)}`,
      peakProbability: Math.max(
        peakItem.prob,
        maxProbability > 50 && peakItem.prob === 0 ? maxProbability : peakItem.prob
      ),
      totalRainMm: Number(slotRain.toFixed(1)),
      conditionLabel: slotCondition,
    });
  };

  for (let i = 1; i < qualifyingHours.length; i++) {
    if (qualifyingHours[i].hour <= group[group.length - 1].hour + stepHours) {
      group.push(qualifyingHours[i]);
    } else {
      flushGroup(group);
      group = [qualifyingHours[i]];
    }
  }
  flushGroup(group);

  return timeSlots;
}

function buildFogTimeSlots(
  dayHours: HourlyFogSample[],
  maxProbability: number,
  defaultCondition: string
): FogTimeSlot[] {
  const stepHours = inferStepHours(dayHours);
  const qualifyingHours = dayHours.filter((h) => h.isFog);

  if (qualifyingHours.length === 0) {
    return [
      {
        startHour: 4,
        endHour: 8,
        label: `${formatHour12(4)} – ${formatHour12(8)}`,
        peakProbability: maxProbability,
        conditionLabel: defaultCondition,
      },
    ];
  }

  const timeSlots: FogTimeSlot[] = [];
  let group: HourlyFogSample[] = [qualifyingHours[0]];

  const flushGroup = (items: HourlyFogSample[]) => {
    const startHour = items[0].hour;
    const endHour = Math.min(24, items[items.length - 1].hour + stepHours);
    const peakItem = items.reduce(
      (best, cur) => (cur.prob > best.prob ? cur : best),
      items[0]
    );
    const visValues = items
      .map((item) => item.visibilityKm)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const minVisibilityKm =
      visValues.length > 0 ? Number(Math.min(...visValues).toFixed(1)) : undefined;

    const hasDenseFog =
      items.some((i) => i.conditionLabel === 'Dense Fog') ||
      (minVisibilityKm !== undefined && minVisibilityKm <= 0.5);
    const hasFog = items.some((i) => i.conditionLabel === 'Fog');
    const slotCondition = hasDenseFog
      ? 'Dense Fog'
      : hasFog
        ? 'Fog'
        : peakItem.conditionLabel || defaultCondition;

    timeSlots.push({
      startHour,
      endHour,
      label: `${formatHour12(startHour)} – ${formatHour12(endHour)}`,
      peakProbability: peakItem.prob,
      ...(minVisibilityKm !== undefined ? { minVisibilityKm } : {}),
      conditionLabel: slotCondition,
    });
  };

  for (let i = 1; i < qualifyingHours.length; i++) {
    if (qualifyingHours[i].hour <= group[group.length - 1].hour + stepHours) {
      group.push(qualifyingHours[i]);
    } else {
      flushGroup(group);
      group = [qualifyingHours[i]];
    }
  }
  flushGroup(group);

  return timeSlots;
}

export async function fetch30DayRainForecast(
  location: WeatherLocation
): Promise<ThirtyDayRainData> {
  // Fetch Days 1-16 high-resolution forecast AND Days 1-30 NOAA GFS Seamless ensemble in parallel
  const forecast16Url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
    location.lat
  )}&longitude=${encodeURIComponent(
    location.lon
  )}&hourly=precipitation_probability,precipitation,rain,weather_code,visibility,relative_humidity_2m,temperature_2m,dew_point_2m&daily=weather_code,precipitation_probability_max,precipitation_sum,rain_sum&timezone=auto&forecast_days=16`;

  const ensemble30Url = `https://ensemble-api.open-meteo.com/v1/ensemble?latitude=${encodeURIComponent(
    location.lat
  )}&longitude=${encodeURIComponent(
    location.lon
  )}&hourly=precipitation,rain,weather_code,relative_humidity_2m,temperature_2m,dew_point_2m&models=gfs_seamless&timezone=auto&forecast_days=30`;

  const [forecastRes, ensembleRes] = await Promise.allSettled([
    fetch(forecast16Url, { referrerPolicy: 'no-referrer' }),
    fetch(ensemble30Url, { referrerPolicy: 'no-referrer' }),
  ]);

  const forecastData =
    forecastRes.status === 'fulfilled' && forecastRes.value.ok
      ? await forecastRes.value.json()
      : null;

  const ensembleData =
    ensembleRes.status === 'fulfilled' && ensembleRes.value.ok
      ? await ensembleRes.value.json()
      : null;

  if (!forecastData && !ensembleData) {
    throw new Error('Failed to load 30-day rain & fog forecast data.');
  }

  // Build Days 1-16 lookup from standard Open-Meteo forecast
  const standardDailyMap = new Map<
    string,
    {
      dailyMaxProb: number;
      totalRainMm: number;
      dailyCode: number;
      hours: HourlyRainSample[];
      fogHours: HourlyFogSample[];
    }
  >();

  if (forecastData) {
    const fDailyTimes: string[] = Array.isArray(forecastData.daily?.time)
      ? forecastData.daily.time
      : [];
    const fHourlyTimes: string[] = Array.isArray(forecastData.hourly?.time)
      ? forecastData.hourly.time
      : [];

    const fHourlyByDate = new Map<string, HourlyRainSample[]>();
    const fFogByDate = new Map<string, HourlyFogSample[]>();

    for (let i = 0; i < fHourlyTimes.length; i++) {
      const timeIso = fHourlyTimes[i];
      if (typeof timeIso !== 'string' || timeIso.length < 13) continue;
      const dateKey = timeIso.slice(0, 10);
      const hourNum = Number(timeIso.slice(11, 13));
      if (!Number.isFinite(hourNum)) continue;

      const probRaw = forecastData.hourly?.precipitation_probability?.[i];
      const prob = Number.isFinite(Number(probRaw)) ? Math.round(Number(probRaw)) : 0;
      const rainRaw =
        forecastData.hourly?.rain?.[i] ?? forecastData.hourly?.precipitation?.[i] ?? 0;
      const rainMm = Number.isFinite(Number(rainRaw)) ? Number(rainRaw) : 0;
      const code = Number(forecastData.hourly?.weather_code?.[i] ?? 0);

      const visRaw = forecastData.hourly?.visibility?.[i];
      const visibilityMeters =
        visRaw !== null && visRaw !== undefined && Number.isFinite(Number(visRaw))
          ? Number(visRaw)
          : null;
      const humRaw = forecastData.hourly?.relative_humidity_2m?.[i];
      const humidity =
        humRaw !== null && humRaw !== undefined && Number.isFinite(Number(humRaw))
          ? Number(humRaw)
          : null;
      const tempRaw = forecastData.hourly?.temperature_2m?.[i];
      const tempC =
        tempRaw !== null && tempRaw !== undefined && Number.isFinite(Number(tempRaw))
          ? Number(tempRaw)
          : null;
      const dewRaw = forecastData.hourly?.dew_point_2m?.[i];
      const dewPointC =
        dewRaw !== null && dewRaw !== undefined && Number.isFinite(Number(dewRaw))
          ? Number(dewRaw)
          : null;

      const list = fHourlyByDate.get(dateKey) ?? [];
      list.push({ hour: hourNum, prob, rainMm, code });
      fHourlyByDate.set(dateKey, list);

      const fogEval = classifyFogSample(code, visibilityMeters, humidity, tempC, dewPointC, rainMm);
      const fogList = fFogByDate.get(dateKey) ?? [];
      fogList.push({
        hour: hourNum,
        prob: fogEval.prob,
        isFog: fogEval.isFog,
        visibilityKm: fogEval.visibilityKm,
        code,
        conditionLabel: fogEval.conditionLabel,
      });
      fFogByDate.set(dateKey, fogList);
    }

    for (let idx = 0; idx < fDailyTimes.length; idx++) {
      const dateIso = fDailyTimes[idx];
      const dailyProbRaw = forecastData.daily?.precipitation_probability_max?.[idx];
      const dailyMaxProb = Number.isFinite(Number(dailyProbRaw))
        ? Math.round(Number(dailyProbRaw))
        : 0;
      const dailyRainRaw =
        forecastData.daily?.rain_sum?.[idx] ?? forecastData.daily?.precipitation_sum?.[idx] ?? 0;
      const totalRainMm = Number(
        (Number.isFinite(Number(dailyRainRaw)) ? Number(dailyRainRaw) : 0).toFixed(1)
      );
      const dailyCode = Number(forecastData.daily?.weather_code?.[idx] ?? 61);

      standardDailyMap.set(dateIso, {
        dailyMaxProb,
        totalRainMm,
        dailyCode,
        hours: fHourlyByDate.get(dateIso) ?? [],
        fogHours: fFogByDate.get(dateIso) ?? [],
      });
    }
  }

  // Build 30-day ensemble lookup (used for Days 17-30, or fallback if standard forecast is unavailable)
  const ensembleDailyMap = new Map<
    string,
    {
      dailyMaxProb: number;
      totalRainMm: number;
      dailyCode: number;
      hours: HourlyRainSample[];
      fogHours: HourlyFogSample[];
    }
  >();

  if (ensembleData?.hourly && Array.isArray(ensembleData.hourly.time)) {
    const eHourly = ensembleData.hourly as Record<string, unknown>;
    const eTimes: string[] = eHourly.time as string[];

    const collectSeries = (prefix: string) =>
      Object.keys(eHourly)
        .filter((k) => k === prefix || k.startsWith(`${prefix}_member`))
        .sort()
        .map((k) => eHourly[k])
        .filter((arr): arr is Array<number | null> => Array.isArray(arr));

    const rainSeries = collectSeries('rain');
    const precipSeries = collectSeries('precipitation');
    const memberSeries = rainSeries.length > 0 ? rainSeries : precipSeries;
    const codeSeries = collectSeries('weather_code');
    const humiditySeries = collectSeries('relative_humidity_2m');
    const tempSeries = collectSeries('temperature_2m');
    const dewSeries = collectSeries('dew_point_2m');

    // Group indices by calendar date
    const indicesByDate = new Map<string, number[]>();
    for (let i = 0; i < eTimes.length; i++) {
      const t = eTimes[i];
      if (typeof t !== 'string' || t.length < 13) continue;
      const dateKey = t.slice(0, 10);
      const list = indicesByDate.get(dateKey) ?? [];
      list.push(i);
      indicesByDate.set(dateKey, list);
    }

    for (const [dateKey, indices] of indicesByDate.entries()) {
      const hours: HourlyRainSample[] = [];
      const fogHours: HourlyFogSample[] = [];
      const memberDailyTotals = new Array<number>(memberSeries.length).fill(0);
      const memberHasData = new Array<boolean>(memberSeries.length).fill(false);

      let dominantWetCode = 0;

      for (const idx of indices) {
        const hourNum = Number(eTimes[idx].slice(11, 13));
        if (!Number.isFinite(hourNum)) continue;

        let validCount = 0;
        let wetCount = 0;
        let rainSum = 0;

        for (let m = 0; m < memberSeries.length; m++) {
          const v = memberSeries[m][idx];
          if (typeof v === 'number' && Number.isFinite(v)) {
            validCount++;
            memberHasData[m] = true;
            memberDailyTotals[m] += v;
            rainSum += v;
            if (v >= 0.05) {
              wetCount++;
            }
          }
        }

        const hourlyProb = validCount > 0 ? Math.round((wetCount / validCount) * 100) : 0;
        const meanRainMm = validCount > 0 ? rainSum / validCount : 0;

        // Pick a representative rainy WMO code if ensemble members report rain/storm
        let hourCode = 0;
        if (codeSeries.length > 0) {
          for (let c = 0; c < codeSeries.length; c++) {
            const cv = codeSeries[c][idx];
            if (typeof cv === 'number' && Number.isFinite(cv) && cv >= 51) {
              hourCode = Math.max(hourCode, cv);
            }
          }
        }
        if (hourCode >= 51) {
          dominantWetCode = Math.max(dominantWetCode, hourCode);
        }

        hours.push({
          hour: hourNum,
          prob: hourlyProb,
          rainMm: Number(meanRainMm.toFixed(2)),
          code: hourCode,
        });

        // Evaluate ensemble fog likelihood for this timestamp
        const maxFogMembers = Math.max(
          codeSeries.length,
          humiditySeries.length,
          tempSeries.length,
          dewSeries.length
        );
        let validFogMembers = 0;
        let fogMemberHits = 0;
        let denseFogHits = 0;
        let explicitFogCodeHits = 0;

        for (let m = 0; m < maxFogMembers; m++) {
          const cv = codeSeries[m]?.[idx];
          const hv = humiditySeries[m]?.[idx];
          const tv = tempSeries[m]?.[idx];
          const dv = dewSeries[m]?.[idx];
          const rv = memberSeries[m]?.[idx];

          const hasCode = typeof cv === 'number' && Number.isFinite(cv);
          const hasAtmos =
            typeof hv === 'number' &&
            Number.isFinite(hv) &&
            typeof tv === 'number' &&
            Number.isFinite(tv) &&
            typeof dv === 'number' &&
            Number.isFinite(dv);

          if (!hasCode && !hasAtmos) continue;
          validFogMembers++;

          if (hasCode && (cv === 45 || cv === 48)) {
            fogMemberHits++;
            explicitFogCodeHits++;
            if (cv === 48) denseFogHits++;
            continue;
          }

          const rainVal = typeof rv === 'number' && Number.isFinite(rv) ? rv : 0;
          if (hasAtmos && rainVal < 0.5 && hv >= 93 && tv - dv <= 1.4) {
            fogMemberHits++;
            if (hv >= 97 && tv - dv <= 0.6) {
              denseFogHits++;
            }
          }
        }

        const fogProb =
          validFogMembers > 0 ? Math.round((fogMemberHits / validFogMembers) * 100) : 0;
        const isFog = fogProb >= 35;
        const fogCondition =
          denseFogHits > 0 && denseFogHits >= fogMemberHits * 0.4
            ? 'Dense Fog'
            : explicitFogCodeHits > 0
              ? 'Fog'
              : 'Fog & Mist';

        fogHours.push({
          hour: hourNum,
          prob: fogProb,
          isFog,
          visibilityKm: null,
          code: denseFogHits > 0 ? 48 : explicitFogCodeHits > 0 ? 45 : 0,
          conditionLabel: isFog ? fogCondition : 'Clear',
        });
      }

      // Compute daily ensemble probability (% of members predicting >= 0.3 mm rainfall that day)
      let validDailyMembers = 0;
      let wetDailyMembers = 0;
      let dailyRainAccumSum = 0;

      for (let m = 0; m < memberSeries.length; m++) {
        if (!memberHasData[m]) continue;
        validDailyMembers++;
        dailyRainAccumSum += memberDailyTotals[m];
        if (memberDailyTotals[m] >= 0.3) {
          wetDailyMembers++;
        }
      }

      const dailyEnsembleProb =
        validDailyMembers > 0 ? Math.round((wetDailyMembers / validDailyMembers) * 100) : 0;
      const meanDailyRainMm =
        validDailyMembers > 0 ? Number((dailyRainAccumSum / validDailyMembers).toFixed(1)) : 0;

      ensembleDailyMap.set(dateKey, {
        dailyMaxProb: dailyEnsembleProb,
        totalRainMm: meanDailyRainMm,
        dailyCode: dominantWetCode,
        hours,
        fogHours,
      });
    }
  }

  // Merge all unique dates in chronological order up to 30 days
  const allDates = Array.from(
    new Set([...standardDailyMap.keys(), ...ensembleDailyMap.keys()])
  )
    .sort()
    .slice(0, 30);

  let highestProbabilityOverall = 0;
  let highestFogProbabilityOverall = 0;
  const rainyDays: RainForecastDay[] = [];
  const foggyDays: FogForecastDay[] = [];

  for (let idx = 0; idx < allDates.length; idx++) {
    const dateIso = allDates[idx];
    const standardEntry = standardDailyMap.get(dateIso);
    const ensembleEntry = ensembleDailyMap.get(dateIso);
    const isExtendedRange = !standardEntry;
    const entry = standardEntry || ensembleEntry;
    if (!entry) continue;

    const { dayName } = formatDayName(dateIso, idx);
    const formattedDate = formatFullCalendarDate(dateIso);

    // 1. Track Rain days (> 50% probability)
    const hourlyMaxProb = entry.hours.reduce((m, h) => Math.max(m, h.prob), 0);
    const maxProbability = Math.max(entry.dailyMaxProb, hourlyMaxProb);

    if (maxProbability > highestProbabilityOverall) {
      highestProbabilityOverall = maxProbability;
    }

    if (maxProbability > 50) {
      const peakHourlyRain = entry.hours.reduce((m, h) => Math.max(m, h.rainMm), 0);
      const decodedDaily = entry.dailyCode ? decodeWmoWeather(entry.dailyCode) : null;
      const conditionLabel =
        decodedDaily && (decodedDaily.category === 'rain' || decodedDaily.category === 'storm')
          ? decodedDaily.label
          : classifyRainIntensity(entry.totalRainMm, peakHourlyRain);

      const timeSlots = buildRainTimeSlots(
        entry.hours,
        maxProbability,
        entry.dailyCode,
        entry.totalRainMm,
        conditionLabel
      );

      rainyDays.push({
        dateIso,
        dayName,
        formattedDate,
        daysFromNow: idx,
        maxProbability,
        totalRainMm: entry.totalRainMm,
        conditionLabel,
        timeSlots,
        isExtendedRange,
      });
    }

    // 2. Track Fog days separately across all 30 days
    const dailyMaxFogProb = entry.fogHours.reduce((m, h) => Math.max(m, h.prob), 0);
    if (dailyMaxFogProb > highestFogProbabilityOverall) {
      highestFogProbabilityOverall = dailyMaxFogProb;
    }

    const qualifyingFogHours = entry.fogHours.filter((h) => h.isFog);
    const dailyCodeIsFog = entry.dailyCode === 45 || entry.dailyCode === 48;

    if (qualifyingFogHours.length > 0 || dailyCodeIsFog) {
      const effectiveFogProb = Math.max(dailyMaxFogProb, dailyCodeIsFog ? 80 : 0);
      const visValues = qualifyingFogHours
        .map((h) => h.visibilityKm)
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      const minVisibilityKm =
        visValues.length > 0 ? Number(Math.min(...visValues).toFixed(1)) : undefined;

      const hasDenseFog =
        entry.dailyCode === 48 ||
        qualifyingFogHours.some((h) => h.conditionLabel === 'Dense Fog') ||
        (minVisibilityKm !== undefined && minVisibilityKm <= 0.5);
      const hasRegularFog =
        entry.dailyCode === 45 || qualifyingFogHours.some((h) => h.conditionLabel === 'Fog');
      const fogConditionLabel = hasDenseFog
        ? 'Dense Fog'
        : hasRegularFog
          ? 'Fog'
          : qualifyingFogHours[0]?.conditionLabel || 'Fog & Mist';

      const fogTimeSlots = buildFogTimeSlots(
        entry.fogHours,
        effectiveFogProb,
        fogConditionLabel
      );

      foggyDays.push({
        dateIso,
        dayName,
        formattedDate,
        daysFromNow: idx,
        maxProbability: effectiveFogProb,
        ...(minVisibilityKm !== undefined ? { minVisibilityKm } : {}),
        conditionLabel: fogConditionLabel,
        timeSlots: fogTimeSlots,
        isExtendedRange,
      });
    }
  }

  return {
    location,
    startDateLabel: allDates[0] ? formatRangeShortDate(allDates[0]) : '',
    endDateLabel: allDates.length > 0 ? formatRangeShortDate(allDates[allDates.length - 1]) : '',
    totalDaysChecked: allDates.length || 30,
    highestProbabilityOverall,
    highestFogProbabilityOverall,
    rainyDays,
    foggyDays,
    fetchedAt: Date.now(),
  };
}
