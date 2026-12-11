import React from 'react';
import { Bell, MapPin, ShieldCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../contexts/LanguageContext';
import { EmailAuthForm } from './EmailAuthForm';

interface StartupAuthModalProps {
  open: boolean;
  brandLogoSrc: string;
  pendingVerificationEmail: string | null;
  authError: string | null;
  verificationNotice: string | null;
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
}

export const StartupAuthModal: React.FC<StartupAuthModalProps> = ({
  open,
  brandLogoSrc,
  pendingVerificationEmail,
  authError,
  verificationNotice,
  onClearMessages,
  onLogInWithEmail,
  onSignUpWithEmail,
  onCheckEmailVerification,
  onResendVerificationEmail,
  onCancelVerification,
}) => {
  const { tx } = useLanguage();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="startup-auth-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-md p-0 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white text-slate-950 border border-slate-200/90 shadow-[0_28px_70px_-14px_rgba(0,0,0,0.75)] p-6 space-y-5 pb-safe"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto sm:hidden" />

            <div className="flex items-center gap-3 min-w-0">
              <span className="w-11 h-11 rounded-2xl overflow-hidden bg-black ring-1 ring-black/15 shadow-sm shrink-0 flex items-center justify-center">
                <img
                  src={brandLogoSrc}
                  alt="Yaaro Ka Yaar Weather logo"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </span>
              <div className="min-w-0">
                <h2
                  id="startup-auth-title"
                  className="text-lg font-display font-bold tracking-tight text-slate-950 leading-snug"
                >
                  {tx('Welcome to Yaaro Ka Yaar Weather', 'Yaaro Ka Yaar Weather में स्वागत है')}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {pendingVerificationEmail
                    ? tx(
                        'Email verification is required before accessing your account',
                        'अकाउंट एक्सेस करने से पहले ईमेल वेरिफिकेशन आवश्यक है'
                      )
                    : tx(
                        'Log in or sign up with email to personalize your live forecast',
                        'अपने लाइव मौसम पूर्वानुमान को पर्सनलाइज़ करने के लिए ईमेल से लॉग इन या साइन अप करें'
                      )}
                </p>
              </div>
            </div>

            <EmailAuthForm
              variant="light"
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

            {!pendingVerificationEmail && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">
                  {tx(
                    'Right after sign-in, we will request:',
                    'साइन इन के तुरंत बाद हम इन अनुमतियों का अनुरोध करेंगे:'
                  )}
                </p>
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-black text-white flex items-center justify-center shrink-0">
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  <span>
                    <strong className="text-slate-950">{tx('Location Access', 'लोकेशन एक्सेस')}</strong>{' '}
                    {tx(
                      'for your exact street-level local forecast',
                      'आपके सटीक स्थानीय मौसम पूर्वानुमान के लिए'
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-black text-white flex items-center justify-center shrink-0">
                    <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  <span>
                    <strong className="text-slate-950">
                      {tx('Browser Notifications', 'ब्राउज़र नोटिफिकेशन')}
                    </strong>{' '}
                    {tx(
                      'for real-time weather change alerts',
                      'रीयल-टाइम मौसम बदलाव अलर्ट के लिए'
                    )}
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-start gap-2 text-[11px] text-slate-500 leading-relaxed">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                {tx(
                  'Secured by Yaaro Ka Yaar Authentication. Syncs your saved locations and alert preferences across devices.',
                  'Yaaro Ka Yaar Authentication द्वारा सुरक्षित। आपके सेव किए गए शहर और अलर्ट सेटिंग्स सभी डिवाइस पर सिंक रहते हैं।'
                )}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
