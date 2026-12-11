export type TemperatureUnit = 'C' | 'F';

export type WeatherCategory = 'sunshine' | 'cloudy' | 'rain' | 'storm' | 'snow';

export type AlertTriggerCategory = WeatherCategory | 'temp_shift';

export type ActiveTab = 'forecast' | 'rain' | 'locations' | 'alerts';

export interface Coordinates {
  lat: number;
  lon: number;
}

export interface WeatherLocation {
  id: string;
  name: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  isPrimary: boolean;
  isCurrentDevice?: boolean;
  fullAddress?: string;
  locality?: string;
  city?: string;
  postalCode?: string;
  accuracyMeters?: number;
}

export interface CurrentWeather {
  temperatureC: number;
  feelsLikeC: number;
  humidity: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  pressureHpa: number;
  uvIndex: number;
  cloudCover: number;
  precipitationMm: number;
  weatherCode: number;
  conditionLabel: string;
  category: WeatherCategory;
  isDay: boolean;
  observedAt: string;
}

export interface HourlyForecastItem {
  timeIso: string;
  hourLabel: string;
  temperatureC: number;
  precipProbability: number;
  weatherCode: number;
  conditionLabel: string;
  category: WeatherCategory;
  isDay?: boolean;
  windSpeedKmh: number;
}

export interface DailyForecastItem {
  dateIso: string;
  dayName: string;
  shortDate: string;
  tempMinC: number;
  tempMaxC: number;
  precipProbabilityMax: number;
  precipSumMm: number;
  uvIndexMax: number;
  windSpeedMaxKmh: number;
  sunrise: string;
  sunset: string;
  sunriseTimestampMs?: number;
  sunsetTimestampMs?: number;
  weatherCode: number;
  conditionLabel: string;
  category: WeatherCategory;
}

export interface WeatherTimelinePoint {
  timeIso: string;
  timestampMs: number;
  weatherCode: number;
  conditionLabel: string;
  category: WeatherCategory;
  isDay: boolean;
  precipProbability?: number;
}

export interface WeatherData {
  provider: 'OpenWeatherMap' | 'Open-Meteo';
  location: WeatherLocation;
  current: CurrentWeather;
  hourly: HourlyForecastItem[];
  daily: DailyForecastItem[];
  timeline: WeatherTimelinePoint[];
  utcOffsetSeconds: number;
  fetchedAt: number;
}

export interface GeoSearchResult {
  id: string;
  name: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  fullAddress?: string;
  locality?: string;
  city?: string;
  postalCode?: string;
}

export interface UserPreferences {
  uid: string;
  displayName: string;
  unit: TemperatureUnit;
  alertsEnabled: boolean;
  alertIntervalHours: number;
  alertTriggers: AlertTriggerCategory[];
  lastNotifiedCondition: string;
  lastNotifiedAt: number;
}

export interface WeatherAlertLogItem {
  id: string;
  locationName: string;
  category: AlertTriggerCategory;
  title: string;
  body: string;
  temperatureC: number;
  createdAtMs: number;
}

export interface LiveWeatherChangeAlert {
  id: string;
  checkedAtMs: number;
  locationName: string;
  previousCondition?: string;
  previousCategory?: WeatherCategory;
  previousTempC?: number;
  currentCondition: string;
  currentCategory: WeatherCategory;
  currentWeatherCode: number;
  currentIsDay: boolean;
  currentTempC: number;
  precipMm: number;
  windSpeedKmh: number;
  severity: 'alert' | 'change' | 'clear';
  statusType: 'condition-changed' | 'temp-shifted' | 'active-weather' | 'steady-live';
  titleEn: string;
  titleHi: string;
  detailEn: string;
  detailHi: string;
}

export interface RainTimeSlot {
  startHour: number;
  endHour: number;
  label: string;
  peakProbability: number;
  totalRainMm: number;
  conditionLabel: string;
}

export interface RainForecastDay {
  dateIso: string;
  dayName: string;
  formattedDate: string;
  daysFromNow: number;
  maxProbability: number;
  totalRainMm: number;
  conditionLabel: string;
  timeSlots: RainTimeSlot[];
  isExtendedRange?: boolean;
}

export interface FogTimeSlot {
  startHour: number;
  endHour: number;
  label: string;
  peakProbability: number;
  minVisibilityKm?: number;
  conditionLabel: string;
}

export interface FogForecastDay {
  dateIso: string;
  dayName: string;
  formattedDate: string;
  daysFromNow: number;
  maxProbability: number;
  minVisibilityKm?: number;
  conditionLabel: string;
  timeSlots: FogTimeSlot[];
  isExtendedRange?: boolean;
}

export interface ThirtyDayRainData {
  location: WeatherLocation;
  startDateLabel: string;
  endDateLabel: string;
  totalDaysChecked: number;
  highestProbabilityOverall: number;
  highestFogProbabilityOverall: number;
  rainyDays: RainForecastDay[];
  foggyDays: FogForecastDay[];
  fetchedAt: number;
}
