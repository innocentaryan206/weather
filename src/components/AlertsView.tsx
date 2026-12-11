import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  Clock,
  Copy,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  AlertTriggerCategory,
  LiveWeatherChangeAlert,
  TemperatureUnit,
  WeatherAlertLogItem,
  WeatherData,
} from '../types/weather';
import type { NotificationPermissionState } from '../services/notificationManager';
import { formatTemperature } from '../services/weatherApi';
import { useLanguage } from '../contexts/LanguageContext';
import { WeatherIcon } from './WeatherIcon';

interface AlertsViewProps {
  alertsEnabled: boolean;
  alertIntervalHours: number;
  alertTriggers: AlertTriggerCategory[];
  lastNotifiedAt: number;
  permissionState: NotificationPermissionState;
  swActive: boolean;
  periodicSyncMethod: 'periodic-sync' | 'foreground-fallback';
  alertHistory: WeatherAlertLogItem[];
  weather: WeatherData | null;
  liveAlert: LiveWeatherChangeAlert | null;
  refreshing: boolean;
  unit: TemperatureUnit;
  onRequestPermission: () => Promise<void>;
  onUpdateAlertSettings: (next: {
    alertsEnabled: boolean;
    alertIntervalHours: number;
    alertTriggers: AlertTriggerCategory[];
  }) => Promise<void>;
  onRefreshLiveAlerts: () => Promise<void>;
  onSendTestAlert: () => Promise<void>;
  onDeleteAlertItem: (id: string) => Promise<void>;
}

const TRIGGER_OPTIONS: Array<{
  id: AlertTriggerCategory;
  labelEn: string;
  labelHi: string;
  descEn: string;
  descHi: string;
}> = [
  {
    id: 'rain',
    labelEn: 'Rain & Showers',
    labelHi: 'बारिश और बौछारें',
    descEn: 'Drizzle, steady rain, or showers',
    descHi: 'बूंदाबांदी, लगातार बारिश या बौछारें',
  },
  {
    id: 'storm',
    labelEn: 'Thunderstorms',
    labelHi: 'आंधी-तूफ़ान',
    descEn: 'Severe storm cells and lightning',
    descHi: 'तेज़ तूफ़ान और बिजली कड़कना',
  },
  {
    id: 'sunshine',
    labelEn: 'Clear & Sunshine',
    labelHi: 'साफ़ आसमान और धूप',
    descEn: 'Skies clearing to bright sun',
    descHi: 'आसमान साफ़ होकर धूप निकलना',
  },
  {
    id: 'snow',
    labelEn: 'Snow & Ice',
    labelHi: 'बर्फबारी और हिमपात',
    descEn: 'Snowfall or freezing precipitation',
    descHi: 'बर्फबारी या बर्फीली बारिश',
  },
  {
    id: 'cloudy',
    labelEn: 'Cloud & Fog',
    labelHi: 'बादल और कोहरा',
    descEn: 'Heavy cloud cover or dense fog',
    descHi: 'घने बादल या गहरा कोहरा',
  },
  {
    id: 'temp_shift',
    labelEn: 'Temperature Shifts',
    labelHi: 'तापमान में बदलाव',
    descEn: 'Notable drops or spikes',
    descHi: 'तापमान में अचानक गिरावट या बढ़ोतरी',
  },
];

export const AlertsView: React.FC<AlertsViewProps> = ({
  alertsEnabled,
  alertIntervalHours,
  alertTriggers,
  lastNotifiedAt,
  permissionState,
  swActive,
  periodicSyncMethod,
  alertHistory,
  weather,
  liveAlert,
  refreshing,
  unit,
  onRequestPermission,
  onUpdateAlertSettings,
  onRefreshLiveAlerts,
  onSendTestAlert,
  onDeleteAlertItem,
}) => {
  const { isHindi, tx, translateCondition } = useLanguage();
  const [sendingTest, setSendingTest] = useState(false);
  const [managingPerms, setManagingPerms] = useState(false);
  const [showSettingsGuide, setShowSettingsGuide] = useState(false);
  const [copiedSettingsUrl, setCopiedSettingsUrl] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const platformInfo = useMemo(() => {
    if (typeof navigator === 'undefined' || typeof window === 'undefined') {
      return {
        label: 'Browser Settings',
        settingsUrl: null as string | null,
        steps:
          'Open your browser site settings for this page and set Notifications to Allow.',
      };
    }
    const ua = navigator.userAgent;
    const origin = window.location.origin;
    const isEdge = /Edg\//i.test(ua);
    const isFirefox = /Firefox\//i.test(ua);
    const isSafari = /Safari\//i.test(ua) && !/Chrome|Chromium|Edg/i.test(ua);
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    const isAndroid = /Android/i.test(ua);

    if (isEdge) {
      return {
        label: 'Microsoft Edge Site Settings',
        settingsUrl: `edge://settings/content/siteDetails?site=${encodeURIComponent(origin)}`,
        steps:
          'Click the lock/settings icon in the address bar → Permissions for this site → Notifications → Allow.',
      };
    }
    if (isFirefox) {
      return {
        label: 'Firefox Site Permissions',
        settingsUrl: null as string | null,
        steps:
          'Click the lock/permissions icon in the address bar → clear Blocked under Send Notifications → reload or tap Manage Permissions again.',
      };
    }
    if (isIOS || isSafari) {
      return {
        label: isIOS ? 'iOS Notification Settings' : 'Safari Notification Settings',
        settingsUrl: null as string | null,
        steps: isIOS
          ? 'Open iPhone/iPad Settings → Notifications → Yaaro Ka Yaar Weather (after adding to Home Screen) and toggle Allow Notifications on.'
          : 'Open Safari → Settings → Websites → Notifications, find this site, and choose Allow.',
      };
    }
    if (isAndroid) {
      return {
        label: 'Android Chrome Site Settings',
        settingsUrl: `chrome://settings/content/siteDetails?site=${encodeURIComponent(origin)}`,
        steps:
          'Tap the settings/lock icon in the address bar → Permissions → Notifications → toggle Allow on.',
      };
    }
    return {
      label: 'Chrome Site Settings',
      settingsUrl: `chrome://settings/content/siteDetails?site=${encodeURIComponent(origin)}`,
      steps:
        'Click the tune/lock icon to the left of the address bar → Site settings → Notifications → Allow.',
    };
  }, []);

  const handleManagePermissions = async () => {
    setManagingPerms(true);
    try {
      // Trigger the native browser/platform notification permission prompt directly
      await onRequestPermission();

      // If permission is already blocked/denied or already granted (browsers only show a native
      // prompt from 'default'), reveal direct platform site-settings instructions & shortcut
      const latest =
        typeof window !== 'undefined' && 'Notification' in window
          ? Notification.permission
          : 'unsupported';
      if (latest !== 'default') {
        setShowSettingsGuide(true);
      }
    } finally {
      setManagingPerms(false);
    }
  };

  const handleCopySettingsUrl = async () => {
    if (!platformInfo.settingsUrl || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(platformInfo.settingsUrl);
      setCopiedSettingsUrl(true);
      window.setTimeout(() => setCopiedSettingsUrl(false), 2500);
    } catch {
      // Ignore clipboard write restrictions
    }
  };

  const nextScheduledMs = lastNotifiedAt
    ? lastNotifiedAt + alertIntervalHours * 60 * 60 * 1000
    : Date.now() + alertIntervalHours * 60 * 60 * 1000;

  const nextCheckLabel = new Date(nextScheduledMs).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

  const handleToggleEnabled = async () => {
    const nextEnabled = !alertsEnabled;
    if (nextEnabled && permissionState === 'default') {
      await onRequestPermission();
    }
    await onUpdateAlertSettings({
      alertsEnabled: nextEnabled,
      alertIntervalHours,
      alertTriggers,
    });
  };

  const handleSelectInterval = async (hours: number) => {
    await onUpdateAlertSettings({
      alertsEnabled,
      alertIntervalHours: hours,
      alertTriggers,
    });
  };

  const handleToggleTrigger = async (trigger: AlertTriggerCategory) => {
    const exists = alertTriggers.includes(trigger);
    const next = exists
      ? alertTriggers.filter((t) => t !== trigger)
      : [...alertTriggers, trigger];
    await onUpdateAlertSettings({
      alertsEnabled,
      alertIntervalHours,
      alertTriggers: next,
    });
  };

  const handleTest = async () => {
    setSendingTest(true);
    setFeedback(null);
    try {
      await onSendTestAlert();
      setFeedback(
        permissionState === 'granted'
          ? tx(
              'Notification sent via Service Worker and logged below.',
              'सर्विस वर्कर द्वारा नोटिफिकेशन भेजा गया और नीचे रिकॉर्ड किया गया।'
            )
          : tx(
              'Alert logged below. Grant browser notification permission above to receive OS popups.',
              'अलर्ट नीचे रिकॉर्ड किया गया। पॉपअप नोटिफिकेशन के लिए ऊपर अनुमति चालू करें।'
            )
      );
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
      {/* Left Column: Live Alert Binding & Scheduler Config */}
      <section className="lg:col-span-6 rounded-3xl bg-white text-slate-900 border border-slate-200/90 shadow-[0_20px_48px_-14px_rgba(0,0,0,0.45)] p-5 sm:p-6 space-y-6">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-950">
            {tx('Live Weather Change Alerts', 'लाइव मौसम बदलाव अलर्ट')}
          </h1>
          <p className="text-sm text-slate-600">
            {tx(
              'Bound directly to live weather data — checks current conditions immediately on refresh without waiting for a scheduled interval.',
              'लाइव मौसम डेटा से सीधे जुड़ा हुआ — रिफ़्रेश करते ही मौजूदा मौसम की तुरंत जाँच कर अलर्ट अपडेट करता है।'
            )}
          </p>
        </div>

        {/* Live Weather Check Status Card */}
        {weather && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-black text-white flex items-center justify-center shrink-0">
                  <WeatherIcon
                    category={liveAlert?.currentCategory ?? weather.current.category}
                    weatherCode={liveAlert?.currentWeatherCode ?? weather.current.weatherCode}
                    conditionLabel={liveAlert?.currentCondition ?? weather.current.conditionLabel}
                    isDay={liveAlert?.currentIsDay ?? weather.current.isDay}
                    className="w-5 h-5"
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-950 truncate">
                    {liveAlert?.statusType === 'condition-changed' && liveAlert.previousCondition
                      ? `${translateCondition(liveAlert.previousCondition)} → ${translateCondition(liveAlert.currentCondition)}`
                      : translateCondition(liveAlert?.currentCondition ?? weather.current.conditionLabel)}{' '}
                    · {formatTemperature(liveAlert?.currentTempC ?? weather.current.temperatureC, unit)}
                  </p>
                  <p className="text-xs text-slate-600">
                    {weather.location.name} ·{' '}
                    {tx('Checked live at', 'लाइव जाँच')}{' '}
                    <span className="font-data font-semibold text-slate-800">
                      {new Date(liveAlert?.checkedAtMs ?? weather.fetchedAt).toLocaleTimeString(
                        isHindi ? 'hi-IN' : 'en-US',
                        { hour: 'numeric', minute: '2-digit', second: '2-digit' }
                      )}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={refreshing}
                onClick={async () => {
                  setFeedback(null);
                  await onRefreshLiveAlerts();
                  setFeedback(
                    tx(
                      'Live weather checked and Weather Change Alerts updated immediately.',
                      'मौजूदा मौसम की लाइव जाँच पूरी हुई और Weather Change Alerts तुरंत अपडेट हो गए।'
                    )
                  );
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-black hover:bg-neutral-900 text-white text-xs font-semibold active:scale-[0.97] transition-all shrink-0 disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{refreshing ? tx('Checking...', 'जाँच जारी...') : tx('Check Live Now', 'अभी लाइव जाँचें')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Permission & Worker Summary */}
        <div className="space-y-3 py-4 border-y border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-slate-950">
                  {tx('Browser Notification Permission', 'ब्राउज़र नोटिफिकेशन अनुमति')}
                </p>
                {permissionState === 'granted' && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    {tx('Allowed', 'अनुमत')}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                {permissionState === 'granted' &&
                  tx('Granted — ready to deliver background alerts', 'अनुमति प्राप्त — बैकग्राउंड अलर्ट के लिए तैयार')}
                {permissionState === 'default' &&
                  tx(
                    'Not requested yet — tap Manage Permissions to allow alerts',
                    'अभी अनुरोध नहीं हुआ — अलर्ट चालू करने के लिए अनुमतियाँ प्रबंधित करें पर टैप करें'
                  )}
                {permissionState === 'denied' &&
                  tx('Blocked in browser site settings', 'ब्राउज़र साइट सेटिंग्स में ब्लॉक है')}
                {permissionState === 'unsupported' &&
                  tx('Notification API unavailable in this browser', 'इस ब्राउज़र में नोटिफिकेशन उपलब्ध नहीं हैं')}
              </p>
            </div>

            <button
              type="button"
              disabled={managingPerms}
              onClick={() => void handleManagePermissions()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-black hover:bg-neutral-900 active:scale-[0.97] text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0 shadow-sm disabled:opacity-60"
            >
              <Settings
                className={`w-3.5 h-3.5 shrink-0 ${managingPerms ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{tx('Manage Permissions', 'अनुमतियाँ प्रबंधित करें')}</span>
            </button>
          </div>

          {showSettingsGuide && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5 text-xs text-slate-700">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-slate-950">{platformInfo.label}</p>
                <button
                  type="button"
                  onClick={() => void onRequestPermission()}
                  className="inline-flex items-center gap-1 font-semibold text-slate-900 hover:underline underline-offset-2"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  {tx('Refresh Status', 'स्थिति रीफ़्रेश करें')}
                </button>
              </div>
              <p className="leading-relaxed">{platformInfo.steps}</p>
              {platformInfo.settingsUrl && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <code className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-data text-slate-800 break-all flex-1 min-w-0">
                    {platformInfo.settingsUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopySettingsUrl()}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 font-semibold transition-colors shrink-0"
                  >
                    {copiedSettingsUrl ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        {tx('Copied', 'कॉपी हुआ')}
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        {tx('Copy Settings URL', 'सेटिंग्स URL कॉपी करें')}
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {tx('Service Worker:', 'सर्विस वर्कर:')}{' '}
              {swActive ? tx('Registered', 'सक्रिय') : tx('Initializing', 'प्रारंभ हो रहा है')}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {tx('Scheduler:', 'शेड्यूलर:')}{' '}
              {periodicSyncMethod === 'periodic-sync'
                ? tx('Periodic Background Sync', 'नियमित बैकग्राउंड सिंक')
                : tx('Active SW + In-Session Fallback', 'सक्रिय SW + सेशन सिंक')}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-data">
              {tx('Next check ~', 'अगली जाँच ~')}
              {nextCheckLabel}
            </span>
          </div>
        </div>

        {/* Master Toggle & Interval */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {alertsEnabled ? (
                <BellRing className="w-5 h-5 text-rose-600 shrink-0" />
              ) : (
                <BellOff className="w-5 h-5 text-slate-500 shrink-0" />
              )}
              <div>
                <p className="text-sm font-semibold text-slate-950">
                  {tx('Automatic Weather Checks', 'स्वचालित मौसम जाँच')}
                </p>
                <p className="text-xs text-slate-600">
                  {isHindi
                    ? `हर ${alertIntervalHours} घंटे में ${weather?.location.name || 'आपके प्राथमिक शहर'} की निगरानी करता है`
                    : `Monitors ${weather?.location.name || 'your primary city'} every ${alertIntervalHours} hours`}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={alertsEnabled}
              onClick={() => void handleToggleEnabled()}
              className={`min-h-[44px] min-w-[82px] px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-200 active:scale-[0.97] whitespace-nowrap shrink-0 ${
                alertsEnabled
                  ? 'btn-soft-red'
                  : 'bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800'
              }`}
            >
              {alertsEnabled ? tx('Active', 'सक्रिय') : tx('Paused', 'रुका हुआ')}
            </button>
          </div>

          {/* Interval Selector */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
              {tx('Check Interval', 'जाँच अंतराल')}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[3, 6, 12].map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() => void handleSelectInterval(hrs)}
                  className={`min-h-[48px] rounded-xl text-sm font-semibold font-data transition-all duration-200 active:scale-[0.97] ${
                    alertIntervalHours === hrs
                      ? 'btn-soft-red'
                      : 'bg-white hover:bg-slate-50 border border-slate-300 text-slate-900'
                  }`}
                >
                  {isHindi ? `हर ${hrs} घंटे` : `Every ${hrs}h`}
                </button>
              ))}
            </div>
          </div>

          {/* Condition Triggers */}
          <div className="space-y-2.5 pt-2">
            <p className="text-xs font-semibold text-slate-800">
              {tx('Notify me when forecast changes to', 'मौसम बदलने पर मुझे सूचित करें')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {TRIGGER_OPTIONS.map((opt) => {
                const checked = alertTriggers.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-3 min-h-[56px] p-3.5 rounded-xl border cursor-pointer transition-all duration-200 ${
                      checked
                        ? 'border-rose-400 bg-rose-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => void handleToggleTrigger(opt.id)}
                      className="mt-0.5 h-5 w-5 rounded border-slate-300 text-rose-600 accent-rose-600 focus:ring-rose-500 shrink-0"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-950">
                        {isHindi ? opt.labelHi : opt.labelEn}
                      </span>
                      <span className="block text-xs text-slate-600">
                        {isHindi ? opt.descHi : opt.descEn}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Test Notification Action */}
          <div className="pt-2 space-y-2">
            <button
              type="button"
              disabled={sendingTest || !weather}
              onClick={() => void handleTest()}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl btn-soft-red active:scale-[0.98] text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-200 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {sendingTest
                ? tx('Dispatching alert...', 'अलर्ट भेजा जा रहा है...')
                : tx('Send Live Test Notification Now', 'अभी लाइव टेस्ट नोटिफिकेशन भेजें')}
            </button>
            {feedback && (
              <p className="text-xs text-slate-700">{feedback}</p>
            )}
          </div>
        </div>
      </section>

      {/* Right Column: Alert Delivery Log */}
      <section className="lg:col-span-6 rounded-3xl bg-white text-slate-900 border border-slate-200/90 shadow-[0_20px_48px_-14px_rgba(0,0,0,0.45)] p-5 sm:p-6 space-y-4">
        <div className="flex items-baseline justify-between pb-4 border-b border-slate-200">
          <h2 className="text-lg font-bold text-slate-950">
            {tx('Alert History', 'अलर्ट इतिहास')}
          </h2>
          <span className="text-xs text-slate-600 font-data">
            {alertHistory.length} {tx('logged', 'दर्ज')}
          </span>
        </div>

        {alertHistory.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Bell className="w-7 h-7 mx-auto text-slate-400" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-800">
              {tx('No weather alerts delivered yet', 'अभी तक कोई मौसम अलर्ट नहीं भेजा गया')}
            </p>
            <p className="text-xs text-slate-600 max-w-xs mx-auto">
              {tx(
                'Tap Send Live Test Notification Now to verify your Service Worker alert pipeline immediately.',
                'अपना अलर्ट सिस्टम तुरंत जाँचने के लिए ऊपर "अभी लाइव टेस्ट नोटिफिकेशन भेजें" पर टैप करें।'
              )}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {alertHistory.map((item) => (
              <div key={item.id} className="py-3.5 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-950">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {item.body}
                  </p>
                  <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 font-data">
                    <span>{item.locationName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTemperature(item.temperatureC, unit)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {new Date(item.createdAtMs).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteAlertItem(item.id)}
                  aria-label="Delete alert history entry"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
