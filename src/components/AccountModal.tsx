import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { LogOut, ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../contexts/LanguageContext';
import { EmailAuthForm } from './EmailAuthForm';

interface AccountModalProps {
  open: boolean;
  user: User | null;
  pendingVerificationEmail: string | null;
  authError: string | null;
  verificationNotice: string | null;
  onClose: () => void;
  onClearMessages: () => void;
  onLogInWithEmail: (payload: { email: string; password: string }) => Promise<void>;
  onSignUpWithEmail: (payload: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<void>;
  onCheckEmailVerification: () => Promise<void>;
  onResendVerificationEmail: () => Promise<void>;
  onCancelVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  user,
  pendingVerificationEmail,
  authError,
  verificationNotice,
  onClose,
  onClearMessages,
  onLogInWithEmail,
  onSignUpWithEmail,
  onCheckEmailVerification,
  onResendVerificationEmail,
  onCancelVerification,
  onSignOut,
}) => {
  const { tx } = useLanguage();
  const [busy, setBusy] = useState(false);

  const handleLogout = async () => {
    setBusy(true);
    try {
      await onSignOut();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-md p-0 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl glass-panel p-6 space-y-5 pb-safe"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-400/60 dark:bg-slate-600 mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <h2 id="account-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
                {user
                  ? tx('Your Account', 'आपका खाता')
                  : pendingVerificationEmail
                    ? tx('Verify Your Email', 'ईमेल वेरिफाई करें')
                    : tx('Yaaro Ka Yaar Account', 'Yaaro Ka Yaar खाता')}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={tx('Close account modal', 'खाता विंडो बंद करें')}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-900/5 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {user ? (
              <div className="space-y-5">
                <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-black text-white border border-white/20 shadow-sm">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Profile photo'}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-full object-cover ring-2 ring-white/35 shadow-sm"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-white text-black font-semibold flex items-center justify-center shadow-sm">
                      {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {user.displayName || tx('Verified Account', 'वेरिफाइड खाता')}
                    </p>
                    <p className="text-xs text-white/75 truncate">
                      {user.email}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <p>
                    {tx(
                      'Signed in via Yaaro Ka Yaar Authentication. Your saved locations, °C/°F unit, and 6-hour alert triggers sync automatically via Yaaro Ka Yaar Authentication.',
                      'Yaaro Ka Yaar Authentication के माध्यम से लॉग इन है। आपकी सेव की गई लोकेशन, °C/°F यूनिट और 6-घंटे के अलर्ट Yaaro Ka Yaar Authentication से अपने आप सिंक होते हैं।'
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleLogout()}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl glass-control text-slate-800 dark:text-slate-100 active:scale-[0.98] text-sm font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  <LogOut className="w-4 h-4" />
                  {tx('Sign Out', 'लॉग आउट करें')}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {!pendingVerificationEmail && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tx(
                      'Log in or create an account with your email and password to sync saved cities, temperature units, and weather alerts across devices.',
                      'अपने सेव किए गए शहर, तापमान यूनिट और मौसम अलर्ट को सभी डिवाइस पर सिंक करने के लिए ईमेल और पासवर्ड से लॉग इन या साइन अप करें।'
                    )}
                  </p>
                )}

                <EmailAuthForm
                  variant="adaptive"
                  pendingVerificationEmail={pendingVerificationEmail}
                  authError={authError}
                  verificationNotice={verificationNotice}
                  onClearMessages={onClearMessages}
                  onLogInWithEmail={onLogInWithEmail}
                  onSignUpWithEmail={onSignUpWithEmail}
                  onCheckEmailVerification={onCheckEmailVerification}
                  onResendVerificationEmail={onResendVerificationEmail}
                  onCancelVerification={onCancelVerification}
                />

                <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <p>
                    {tx(
                      'Secured by Yaaro Ka Yaar Authentication. Email verification is required before activating new accounts.',
                      'Yaaro Ka Yaar Authentication द्वारा सुरक्षित। नए खाते को सक्रिय करने से पहले ईमेल वेरिफिकेशन आवश्यक है।'
                    )}
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
