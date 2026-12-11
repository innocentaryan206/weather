import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  MailCheck,
  RefreshCw,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

export type AuthCardMode = 'login' | 'signup';

export interface EmailAuthFormProps {
  variant?: 'light' | 'adaptive';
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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const EmailAuthForm: React.FC<EmailAuthFormProps> = ({
  variant = 'light',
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
  const [mode, setMode] = useState<AuthCardMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<
    'submit' | 'check' | 'resend' | 'cancel' | null
  >(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const isAdaptive = variant === 'adaptive';

  const switchMode = (nextMode: AuthCardMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setLocalError(null);
    onClearMessages();
  };

  const activeError = localError || authError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearMessages();

    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setLocalError(
        tx('Please enter a valid email address.', 'कृपया एक मान्य ईमेल पता दर्ज करें।')
      );
      return;
    }

    if (password.length < 6) {
      setLocalError(
        tx(
          'Password must be at least 6 characters long.',
          'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
        )
      );
      return;
    }

    if (mode === 'signup') {
      if (password !== confirmPassword) {
        setLocalError(
          tx('Passwords do not match.', 'दोनों पासवर्ड मेल नहीं खाते।')
        );
        return;
      }
    }

    setBusyAction('submit');
    try {
      if (mode === 'signup') {
        await onSignUpWithEmail({
          displayName: displayName.trim().slice(0, 100),
          email: trimmedEmail,
          password,
        });
      } else {
        await onLogInWithEmail({
          email: trimmedEmail,
          password,
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckVerification = async () => {
    setLocalError(null);
    setBusyAction('check');
    try {
      await onCheckEmailVerification();
    } finally {
      setBusyAction(null);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setLocalError(null);
    setBusyAction('resend');
    try {
      await onResendVerificationEmail();
      setResendCooldown(30);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancel = async () => {
    setLocalError(null);
    setBusyAction('cancel');
    try {
      await onCancelVerification();
      setPassword('');
      setConfirmPassword('');
      setMode('login');
    } finally {
      setBusyAction(null);
    }
  };

  const labelClass = isAdaptive
    ? 'block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1'
    : 'block text-xs font-semibold text-slate-700 mb-1';

  const inputClass = isAdaptive
    ? 'w-full h-11 rounded-xl border border-slate-300/90 dark:border-white/15 bg-white/90 dark:bg-black/45 pl-9 pr-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white/60 transition-all'
    : 'w-full h-11 rounded-xl border border-slate-300 bg-white pl-9 pr-3.5 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-black focus:border-black transition-all';

  const iconClass = isAdaptive
    ? 'w-4 h-4 text-slate-400 dark:text-slate-500 pointer-events-none'
    : 'w-4 h-4 text-slate-400 pointer-events-none';

  // Blocked Verification-Pending State
  if (pendingVerificationEmail) {
    return (
      <div className="space-y-4">
        <div
          className={
            isAdaptive
              ? 'rounded-2xl border border-amber-300/70 dark:border-amber-400/30 bg-amber-50/90 dark:bg-amber-950/35 p-4 space-y-2.5'
              : 'rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2.5'
          }
        >
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-black text-amber-300 flex items-center justify-center shrink-0">
              <MailCheck className="w-4.5 h-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1">
              <h3
                className={
                  isAdaptive
                    ? 'text-sm font-bold text-slate-900 dark:text-white'
                    : 'text-sm font-bold text-slate-950'
                }
              >
                {tx('Verify your email to continue', 'आगे बढ़ने के लिए अपना ईमेल वेरिफाई करें')}
              </h3>
              <p
                className={
                  isAdaptive
                    ? 'text-xs text-slate-700 dark:text-slate-200 leading-relaxed'
                    : 'text-xs text-slate-700 leading-relaxed'
                }
              >
                {tx(
                  'A verification email has been sent to ',
                  'वेरिफिकेशन ईमेल इस पते पर भेजा गया है: '
                )}
                <strong className="font-semibold break-all">{pendingVerificationEmail}</strong>.{' '}
                {tx(
                  'Account access is locked until you click the verification link in your inbox (check Spam/Junk too).',
                  'जब तक आप अपने इनबॉक्स (या स्पैम फ़ोल्डर) में आए वेरिफिकेशन लिंक पर क्लिक नहीं करते, अकाउंट एक्सेस ब्लॉक रहेगा।'
                )}
              </p>
            </div>
          </div>
        </div>

        {verificationNotice && (
          <p
            role="status"
            className={
              isAdaptive
                ? 'text-xs text-emerald-700 dark:text-emerald-300 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/45 border border-emerald-200/80 dark:border-emerald-500/30 px-3.5 py-2.5 leading-relaxed'
                : 'text-xs text-emerald-800 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 leading-relaxed'
            }
          >
            {verificationNotice}
          </p>
        )}

        {activeError && (
          <p
            role="alert"
            className={
              isAdaptive
                ? 'text-xs text-red-700 dark:text-red-300 rounded-xl bg-red-50/90 dark:bg-red-950/50 border border-red-200 dark:border-red-500/30 px-3.5 py-2.5 leading-relaxed'
                : 'text-xs text-red-700 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 leading-relaxed'
            }
          >
            {activeError}
          </p>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleCheckVerification()}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-black hover:bg-neutral-900 active:scale-[0.98] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all shadow-sm disabled:opacity-60"
          >
            {busyAction === 'check' ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {busyAction === 'check'
                ? tx('Checking verification...', 'वेरिफिकेशन जांचा जा रहा है...')
                : tx("I've Verified My Email", 'मैंने ईमेल वेरिफाई कर लिया है')}
            </span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null || resendCooldown > 0}
            onClick={() => void handleResend()}
            className={
              isAdaptive
                ? 'w-full min-h-[44px] px-4 py-2.5 rounded-xl glass-control text-slate-800 dark:text-slate-100 active:scale-[0.98] text-xs font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-60'
                : 'w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-900 active:scale-[0.98] text-xs font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-60'
            }
          >
            {busyAction === 'resend' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {resendCooldown > 0
                ? tx(
                    `Resend available in ${resendCooldown}s`,
                    `${resendCooldown} सेकंड में फिर से भेज सकते हैं`
                  )
                : tx('Resend Verification Email', 'वेरिफिकेशन ईमेल फिर से भेजें')}
            </span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleCancel()}
            className={
              isAdaptive
                ? 'w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60'
                : 'w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-950 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60'
            }
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {tx(
                'Back to Log In / Use different email',
                'लॉग इन पर वापस जाएं / दूसरा ईमेल उपयोग करें'
              )}
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Separate Log In / Sign Up Mode Selector */}
      <div
        role="tablist"
        aria-label={tx('Authentication mode', 'ऑथेंटिकेशन विकल्प')}
        className={
          isAdaptive
            ? 'grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-white/10 border border-slate-300/60 dark:border-white/10'
            : 'grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200'
        }
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          onClick={() => switchMode('login')}
          className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
            mode === 'login'
              ? 'bg-black text-white shadow-sm'
              : isAdaptive
                ? 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                : 'text-slate-600 hover:text-slate-950'
          }`}
        >
          <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{tx('Log In', 'लॉग इन')}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'signup'}
          onClick={() => switchMode('signup')}
          className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
            mode === 'signup'
              ? 'bg-black text-white shadow-sm'
              : isAdaptive
                ? 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                : 'text-slate-600 hover:text-slate-950'
          }`}
        >
          <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{tx('Sign Up', 'साइन अप')}</span>
        </button>
      </div>

      {activeError && (
        <p
          role="alert"
          className={
            isAdaptive
              ? 'text-xs text-red-700 dark:text-red-300 rounded-xl bg-red-50/90 dark:bg-red-950/50 border border-red-200 dark:border-red-500/30 px-3.5 py-2.5 leading-relaxed'
              : 'text-xs text-red-700 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 leading-relaxed'
          }
        >
          {activeError}
        </p>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
        {mode === 'signup' && (
          <div>
            <label htmlFor={`auth-name-${variant}`} className={labelClass}>
              {tx('Full Name (optional)', 'पूरा नाम (वैकल्पिक)')}
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-3 flex items-center">
                <UserIcon className={iconClass} aria-hidden="true" />
              </span>
              <input
                id={`auth-name-${variant}`}
                type="text"
                autoComplete="name"
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={tx('Your name', 'आपका नाम')}
                className={inputClass}
              />
            </div>
          </div>
        )}

        <div>
          <label htmlFor={`auth-email-${variant}`} className={labelClass}>
            {tx('Email Address', 'ईमेल पता')}
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-3 flex items-center">
              <Mail className={iconClass} aria-hidden="true" />
            </span>
            <input
              id={`auth-email-${variant}`}
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={tx('you@example.com', 'you@example.com')}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor={`auth-password-${variant}`} className={labelClass}>
            {tx('Password', 'पासवर्ड')}
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-3 flex items-center">
              <Lock className={iconClass} aria-hidden="true" />
            </span>
            <input
              id={`auth-password-${variant}`}
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === 'signup'
                  ? tx('At least 6 characters', 'कम से कम 6 अक्षर')
                  : tx('Enter your password', 'अपना पासवर्ड दर्ज करें')
              }
              className={`${inputClass} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword
                  ? tx('Hide password', 'पासवर्ड छिपाएं')
                  : tx('Show password', 'पासवर्ड दिखाएं')
              }
              className={
                isAdaptive
                  ? 'absolute inset-y-0 right-1.5 px-2 flex items-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  : 'absolute inset-y-0 right-1.5 px-2 flex items-center text-slate-500 hover:text-slate-900'
              }
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mode === 'signup' && (
          <div>
            <label htmlFor={`auth-confirm-password-${variant}`} className={labelClass}>
              {tx('Confirm Password', 'पासवर्ड की पुष्टि करें')}
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-3 flex items-center">
                <Lock className={iconClass} aria-hidden="true" />
              </span>
              <input
                id={`auth-confirm-password-${variant}`}
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={tx('Re-enter your password', 'पासवर्ड दोबारा दर्ज करें')}
                className={inputClass}
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={busyAction !== null}
          className="w-full min-h-[46px] mt-1 px-4 py-2.5 rounded-xl bg-black hover:bg-neutral-900 active:scale-[0.98] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all shadow-sm disabled:opacity-60"
        >
          {busyAction === 'submit' ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : mode === 'signup' ? (
            <UserPlus className="w-4 h-4" aria-hidden="true" />
          ) : (
            <LogIn className="w-4 h-4" aria-hidden="true" />
          )}
          <span>
            {busyAction === 'submit'
              ? mode === 'signup'
                ? tx('Creating account...', 'खाता बनाया जा रहा है...')
                : tx('Logging in...', 'लॉग इन हो रहा है...')
              : mode === 'signup'
                ? tx('Sign Up & Send Verification Email', 'साइन अप करें और वेरिफिकेशन ईमेल भेजें')
                : tx('Log In with Email', 'ईमेल से लॉग इन करें')}
          </span>
        </button>
      </form>

      <p
        className={
          isAdaptive
            ? 'text-center text-xs text-slate-600 dark:text-slate-300'
            : 'text-center text-xs text-slate-600'
        }
      >
        {mode === 'login' ? (
          <>
            {tx("Don't have an account?", 'खाता नहीं है?')}{' '}
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={
                isAdaptive
                  ? 'font-semibold text-slate-950 dark:text-white underline underline-offset-2'
                  : 'font-semibold text-slate-950 underline underline-offset-2'
              }
            >
              {tx('Sign Up', 'साइन अप करें')}
            </button>
          </>
        ) : (
          <>
            {tx('Already have an account?', 'पहले से खाता है?')}{' '}
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={
                isAdaptive
                  ? 'font-semibold text-slate-950 dark:text-white underline underline-offset-2'
                  : 'font-semibold text-slate-950 underline underline-offset-2'
              }
            >
              {tx('Log In', 'लॉग इन करें')}
            </button>
          </>
        )}
      </p>
    </div>
  );
};
