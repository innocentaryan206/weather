import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../contexts/LanguageContext';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { tx, t } = useLanguage();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl btn-soft-red active:scale-[0.97] text-sm font-semibold transition-all whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4 shrink-0" />
        {tx('Install App', 'ऐप इंस्टॉल करें')}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl glass-control text-slate-800 dark:text-slate-100 active:scale-[0.97] text-sm font-medium transition-all whitespace-nowrap shrink-0"
        >
          <Share className="w-4 h-4 shrink-0" />
          {tx('Install on iOS', 'iOS पर इंस्टॉल करें')}
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-md p-4">
            <div className="w-full max-w-sm rounded-3xl glass-panel p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {tx('Install on iPhone or iPad', 'iPhone या iPad पर इंस्टॉल करें')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={tx('Close install instructions', 'इंस्टॉल निर्देश बंद करें')}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside leading-relaxed">
                <li>
                  {tx('Tap the ', 'Safari टूलबार में ')}
                  <strong>{tx('Share', 'Share')}</strong>
                  {tx(' icon in the Safari toolbar.', ' आइकन पर टैप करें।')}
                </li>
                <li>
                  {tx('Scroll down and tap ', 'नीचे स्क्रॉल करें और ')}
                  <strong>{tx('Add to Home Screen', 'Add to Home Screen')}</strong>
                  {tx('.', ' पर टैप करें।')}
                </li>
                <li>
                  {tx('Tap ', 'Yaaro Ka Yaar Weather को फुल स्क्रीन में खोलने के लिए ')}
                  <strong>{tx('Add', 'Add')}</strong>
                  {tx(' to launch Yaaro Ka Yaar Weather full screen.', ' पर टैप करें।')}
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl btn-soft-red text-sm font-semibold transition-all"
              >
                {t.common.done}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
