import React, { useMemo } from 'react';
import { LocateFixed, MapPin, ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { getLocationSettingsGuide } from '../utils/locationPermissionHelp';
import { useLanguage } from '../contexts/LanguageContext';

interface LocationPermissionPromptProps {
  open: boolean;
  geoState: 'idle' | 'requesting' | 'granted' | 'denied';
  geoError: string | null;
  geoBlocked: boolean;
  onAllow: () => void;
  onManualEntry: () => void;
  onDismiss: () => void;
}

export const LocationPermissionPrompt: React.FC<LocationPermissionPromptProps> = ({
  open,
  geoState,
  geoError,
  geoBlocked,
  onAllow,
  onManualEntry,
  onDismiss,
}) => {
  const { lang, tx } = useLanguage();
  const isRequesting = geoState === 'requesting';
  const isDenied = geoState === 'denied';
  const locationSettingsGuide = useMemo(() => getLocationSettingsGuide(lang), [lang]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-permission-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onDismiss}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white text-slate-950 border border-slate-200/90 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.65)] p-6 space-y-5 pb-safe"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-black text-white flex items-center justify-center shrink-0 shadow-sm">
                  <MapPin className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="location-permission-title"
                    className="text-lg font-bold tracking-tight text-slate-950 leading-snug"
                  >
                    {tx('Allow Precise Location', 'सटीक लोकेशन की अनुमति दें')}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {tx(
                      'High-accuracy GPS · Street, sector, city & PIN code',
                      'हाई-एक्यूरेसी GPS · गली, सेक्टर, शहर और पिन कोड'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                aria-label={tx('Close location permission prompt', 'लोकेशन अनुमति विंडो बंद करें')}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-950 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">
              {tx(
                'Grant location access so Yaaro Ka Yaar Weather can lock onto your exact GPS coordinates and display your full street-level address and hyperlocal forecast. You can also enter your exact location manually if GPS is unavailable.',
                'लोकेशन एक्सेस की अनुमति दें ताकि Yaaro Ka Yaar Weather आपके सटीक GPS निर्देशांक प्राप्त कर सके और आपका पूरा पता व स्थानीय मौसम पूर्वानुमान दिखा सके। यदि GPS उपलब्ध न हो, तो आप अपना पता मैन्युअल रूप से भी दर्ज कर सकते हैं।'
              )}
            </p>

            {isDenied && (
              <div
                role="alert"
                className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-950 leading-relaxed space-y-2"
              >
                <p className="font-medium">
                  {geoError ||
                    tx(
                      'Location access was blocked or could not lock accurately. Retry GPS or enter your exact street, sector, or PIN code manually.',
                      'लोकेशन एक्सेस ब्लॉक है या सटीक GPS लॉक नहीं हो सका। GPS फिर से आज़माएँ या अपना सेक्टर/पिन कोड मैन्युअल रूप से दर्ज करें।'
                    )}
                </p>
                {geoBlocked && (
                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-amber-900">
                    {locationSettingsGuide.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                )}
              </div>
            )}

            <div className="flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                {tx(
                  'Your coordinates are used only to look up your exact address and live local weather conditions.',
                  'आपके निर्देशांक का उपयोग केवल आपके सटीक पते और लाइव स्थानीय मौसम की जानकारी लाने के लिए किया जाता है।'
                )}
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={isRequesting}
                onClick={onAllow}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-black hover:bg-neutral-900 active:scale-[0.98] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-65 shadow-sm"
              >
                <LocateFixed
                  className={`w-4 h-4 shrink-0 ${isRequesting ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {isRequesting
                    ? tx('Detecting exact GPS...', 'सटीक GPS खोजा जा रहा है...')
                    : isDenied
                      ? tx('Retry High-Accuracy GPS', 'हाई-एक्यूरेसी GPS फिर आज़माएँ')
                      : tx('Allow Precise Location', 'सटीक लोकेशन की अनुमति दें')}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isRequesting}
                  onClick={onManualEntry}
                  className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-[0.98] text-slate-950 text-xs sm:text-sm font-semibold transition-all disabled:opacity-60"
                >
                  {tx('Enter Manually', 'मैन्युअल दर्ज करें')}
                </button>
                <button
                  type="button"
                  disabled={isRequesting}
                  onClick={onDismiss}
                  className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 active:scale-[0.98] text-slate-700 text-xs sm:text-sm font-semibold transition-all disabled:opacity-60"
                >
                  {tx('Not Now', 'अभी नहीं')}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
