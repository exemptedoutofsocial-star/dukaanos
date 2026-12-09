import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  IndianRupee,
  Loader2,
  Lock,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import { useAuth } from '../../context/AuthContext';
import {
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogleOAuth,
  signUpWithEmail,
  updateRecoveredPassword,
} from '../../services/authService';
import { evaluatePasswordStrength, isValidEmail } from '../../utils/authValidation';

type AuthView = 'signin' | 'signup' | 'reset';

const MAX_FAILED_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 30;

export function AuthPage() {
  const { t, lang, setLang } = useTranslation();
  const { isConfigured, isPasswordRecovery, enterDemoMode, completePasswordRecovery } = useAuth();

  const [view, setView] = useState<AuthView>('signin');
  const [fullName, setFullName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    storeName?: string;
    email?: string;
    password?: string;
  }>({});

  // Brute-force cooldown state (client reinforcement alongside Supabase rate limits)
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);

  useEffect(() => {
    if (cooldownRemaining <= 0) return;
    const timer = setInterval(() => {
      setCooldownRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownRemaining]);

  const strength = evaluatePasswordStrength(password);

  const resetFeedback = () => {
    setBannerError('');
    setBannerSuccess('');
    setFieldErrors({});
  };

  const switchView = (next: AuthView) => {
    setView(next);
    setPassword('');
    setShowPassword(false);
    resetFeedback();
  };

  const handlePasswordRecoverySubmit = async (e: FormEvent) => {
    e.preventDefault();
    resetFeedback();
    if (!strength.isValid) {
      setFieldErrors({ password: t('authErrPasswordWeak') });
      return;
    }
    setSubmitting(true);
    const res = await updateRecoveredPassword(password, lang);
    setSubmitting(false);
    if (!res.ok) {
      setBannerError(res.error || t('authErrPasswordWeak'));
      return;
    }
    setPassword('');
    setBannerSuccess(t('authUpdatePasswordSuccess'));
    setTimeout(() => {
      completePasswordRecovery();
    }, 800);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || cooldownRemaining > 0) return;
    resetFeedback();

    const nextErrors: typeof fieldErrors = {};

    if (view === 'signup') {
      if (!fullName.trim()) nextErrors.fullName = t('authErrNameRequired');
      if (!storeName.trim()) nextErrors.storeName = t('authErrStoreRequired');
    }

    if (!isValidEmail(email)) {
      nextErrors.email = t('authErrEmailInvalid');
    }

    if (view === 'signin' && !password) {
      nextErrors.password = t('authErrPasswordRequired');
    } else if (view === 'signup' && !strength.isValid) {
      nextErrors.password = t('authErrPasswordWeak');
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);

    if (view === 'reset') {
      const res = await requestPasswordReset(email, lang);
      setSubmitting(false);
      if (!res.ok) {
        setBannerError(res.error || '');
        return;
      }
      setBannerSuccess(t('authResetSentMsg'));
      return;
    }

    if (view === 'signup') {
      const res = await signUpWithEmail({
        email,
        password,
        fullName,
        storeName,
        lang,
      });
      setSubmitting(false);
      if (!res.ok) {
        setBannerError(res.error || '');
        return;
      }
      setPassword('');
      if (res.needsEmailConfirmation) {
        setBannerSuccess(t('authConfirmEmailMsg'));
      }
      return;
    }

    // Sign In
    const res = await signInWithEmail({ email, password, lang });
    setSubmitting(false);
    if (!res.ok) {
      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      if (nextFails >= MAX_FAILED_ATTEMPTS) {
        setCooldownRemaining(COOLDOWN_SECONDS);
        setFailedAttempts(0);
      }
      setBannerError(res.error || '');
      return;
    }

    setFailedAttempts(0);
    setPassword('');
  };

  const handleGoogleOAuth = async () => {
    if (googleLoading || submitting) return;
    resetFeedback();
    setGoogleLoading(true);
    const res = await signInWithGoogleOAuth(lang);
    setGoogleLoading(false);
    if (!res.ok && res.error) {
      setBannerError(res.error);
    }
  };

  const strengthRules: Array<{ key: keyof typeof strength.rules; label: string }> = [
    { key: 'minLength', label: t('authRuleMinLen') },
    { key: 'hasUpper', label: t('authRuleUpper') },
    { key: 'hasLower', label: t('authRuleLower') },
    { key: 'hasNumber', label: t('authRuleNumber') },
    { key: 'hasSpecial', label: t('authRuleSpecial') },
  ];

  const strengthColor =
    strength.score <= 2
      ? 'bg-[#991B1B]'
      : strength.score <= 4
      ? 'bg-[#B45309]'
      : 'bg-[#14532D]';

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1C1917] flex flex-col">
      {/* Top Utility Bar */}
      <header className="border-b border-[#DDD6CB] bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#14532D] flex items-center justify-center text-white font-bold text-sm font-mono">
              D
            </div>
            <span className="font-bold text-base tracking-tight text-[#1C1917]">
              {t('appName')}
            </span>
          </div>

          <div
            role="group"
            aria-label={t('languageToggleAria')}
            className="inline-flex rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-0.5 text-xs"
          >
            <button
              type="button"
              aria-pressed={lang === 'en'}
              onClick={() => setLang('en')}
              className={`rounded px-2.5 py-1 font-semibold transition-colors ${
                lang === 'en' ? 'bg-[#14532D] text-white' : 'text-[#44403C] hover:text-[#1C1917]'
              }`}
            >
              {t('langEnglish')}
            </button>
            <button
              type="button"
              aria-pressed={lang === 'hi'}
              onClick={() => setLang('hi')}
              className={`rounded px-2.5 py-1 font-semibold transition-colors ${
                lang === 'hi' ? 'bg-[#14532D] text-white' : 'text-[#44403C] hover:text-[#1C1917]'
              }`}
            >
              {t('langHindi')}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split-Panel Layout */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Panel: Warm Paper Ledger Brief */}
        <section className="lg:col-span-6 space-y-6">
          <div className="space-y-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                isConfigured
                  ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#14532D]'
                  : 'border-[#DDD6CB] bg-white text-[#57534E]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
              {isConfigured ? t('authEnvConfiguredBadge') : t('authEnvPendingBadge')}
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1917] leading-tight">
              {t('authHeroTitle')}
            </h1>
            <p className="text-sm text-[#44403C] leading-relaxed max-w-lg">
              {t('authHeroSub')}
            </p>
          </div>

          <div className="space-y-3">
            {(
              [
                [Camera, t('authFeature1Title'), t('authFeature1Desc')],
                [QrCode, t('authFeature2Title'), t('authFeature2Desc')],
                [IndianRupee, t('authFeature3Title'), t('authFeature3Desc')],
              ] as const
            ).map(([Icon, title, desc]) => (
              <div
                key={title}
                className="rounded-lg border border-[#DDD6CB] bg-white p-4 flex items-start gap-3.5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
              >
                <div className="w-8 h-8 rounded-md bg-[#F7F5F0] border border-[#DDD6CB] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#1C1917]">{title}</h2>
                  <p className="text-xs text-[#57534E] mt-0.5 leading-relaxed">{desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-[#57534E] pt-1">
            <Lock className="w-3.5 h-3.5 text-[#14532D] shrink-0" aria-hidden="true" />
            <span>{t('authTrustFooter')}</span>
          </div>
        </section>

        {/* Right Panel: Crisp White Auth Card */}
        <section className="lg:col-span-6 w-full max-w-md mx-auto lg:ml-auto lg:mr-0">
          <div className="rounded-xl border border-[#DDD6CB] bg-white p-6 shadow-[0_2px_8px_rgba(28,25,23,0.06)] space-y-5">
            {isPasswordRecovery ? (
              <form onSubmit={handlePasswordRecoverySubmit} noValidate className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#1C1917]">
                    {t('authUpdatePasswordTitle')}
                  </h2>
                  <p className="text-xs text-[#57534E] mt-1">{t('authUpdatePasswordSub')}</p>
                </div>

                {bannerError && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-medium text-[#991B1B] flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{bannerError}</span>
                  </div>
                )}

                {bannerSuccess && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="rounded-md border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-2.5 text-xs font-medium text-[#14532D] flex items-start gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{bannerSuccess}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="recovery-password"
                    className="block text-xs font-semibold text-[#1C1917] mb-1"
                  >
                    {t('authNewPasswordLabel')}
                  </label>
                  <div className="relative">
                    <input
                      id="recovery-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      aria-invalid={Boolean(fieldErrors.password)}
                      aria-describedby={
                        fieldErrors.password ? 'recovery-password-err' : 'recovery-strength-hint'
                      }
                      placeholder={t('authPasswordPlaceholder')}
                      className="w-full rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-3 py-2.5 pr-10 text-sm text-[#1C1917]"
                    />
                    <button
                      type="button"
                      aria-pressed={showPassword}
                      aria-label={showPassword ? t('authHidePasswordAria') : t('authShowPasswordAria')}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#57534E] hover:text-[#1C1917]"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p id="recovery-password-err" className="text-xs text-[#991B1B] mt-1">
                      {fieldErrors.password}
                    </p>
                  )}

                  {/* Password Strength Meter */}
                  <div id="recovery-strength-hint" className="mt-2.5 space-y-1.5">
                    <div className="flex gap-1" aria-hidden="true">
                      {[1, 2, 3, 4, 5].map((idx) => (
                        <div
                          key={idx}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            idx <= strength.score ? strengthColor : 'bg-[#E7E2D8]'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {strengthRules.map((rule) => {
                        const met = strength.rules[rule.key];
                        return (
                          <span
                            key={rule.key}
                            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                              met ? 'text-[#14532D]' : 'text-[#78716C]'
                            }`}
                          >
                            <Check className="w-3 h-3" aria-hidden="true" />
                            {rule.label}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  {submitting ? t('authSubmittingBtn') : t('authUpdatePasswordBtn')}
                </button>
              </form>
            ) : (
              <>
                {/* Tab Switcher */}
                {view !== 'reset' ? (
                  <div
                    role="tablist"
                    aria-label={t('authSignInTab')}
                    className="grid grid-cols-2 rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={view === 'signin'}
                      onClick={() => switchView('signin')}
                      className={`rounded py-2 text-xs font-semibold transition-colors ${
                        view === 'signin'
                          ? 'bg-white text-[#14532D] shadow-xs'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      {t('authSignInTab')}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={view === 'signup'}
                      onClick={() => switchView('signup')}
                      className={`rounded py-2 text-xs font-semibold transition-colors ${
                        view === 'signup'
                          ? 'bg-white text-[#14532D] shadow-xs'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      {t('authSignUpTab')}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#1C1917]">{t('authResetTab')}</h2>
                    <button
                      type="button"
                      onClick={() => switchView('signin')}
                      className="text-xs font-semibold text-[#14532D] hover:underline"
                    >
                      {t('authBackToSignInLink')}
                    </button>
                  </div>
                )}

                {/* Alert Banners */}
                {cooldownRemaining > 0 && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5 text-xs font-medium text-[#92400E]"
                  >
                    {t('authErrCooldownPrefix')} {cooldownRemaining} {t('authErrCooldownSuffix')}
                  </div>
                )}

                {bannerError && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-medium text-[#991B1B] flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{bannerError}</span>
                  </div>
                )}

                {bannerSuccess && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="rounded-md border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-2.5 text-xs font-medium text-[#14532D] flex items-start gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{bannerSuccess}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
                  {view === 'signup' && (
                    <>
                      <div>
                        <label
                          htmlFor="auth-fullname"
                          className="block text-xs font-semibold text-[#1C1917] mb-1"
                        >
                          {t('authFullNameLabel')}
                        </label>
                        <input
                          id="auth-fullname"
                          type="text"
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          aria-invalid={Boolean(fieldErrors.fullName)}
                          aria-describedby={fieldErrors.fullName ? 'auth-fullname-err' : undefined}
                          placeholder={t('authFullNamePlaceholder')}
                          className="w-full rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#1C1917]"
                        />
                        {fieldErrors.fullName && (
                          <p id="auth-fullname-err" className="text-xs text-[#991B1B] mt-1">
                            {fieldErrors.fullName}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="auth-storename"
                          className="block text-xs font-semibold text-[#1C1917] mb-1"
                        >
                          {t('authStoreNameLabel')}
                        </label>
                        <input
                          id="auth-storename"
                          type="text"
                          autoComplete="organization"
                          value={storeName}
                          onChange={(e) => setStoreName(e.target.value)}
                          aria-invalid={Boolean(fieldErrors.storeName)}
                          aria-describedby={
                            fieldErrors.storeName ? 'auth-storename-err' : undefined
                          }
                          placeholder={t('authStoreNamePlaceholder')}
                          className="w-full rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#1C1917]"
                        />
                        {fieldErrors.storeName && (
                          <p id="auth-storename-err" className="text-xs text-[#991B1B] mt-1">
                            {fieldErrors.storeName}
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-semibold text-[#1C1917] mb-1"
                    >
                      {t('authEmailLabel')}
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      aria-invalid={Boolean(fieldErrors.email)}
                      aria-describedby={fieldErrors.email ? 'auth-email-err' : undefined}
                      placeholder={t('authEmailPlaceholder')}
                      className="w-full rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#1C1917]"
                    />
                    {fieldErrors.email && (
                      <p id="auth-email-err" className="text-xs text-[#991B1B] mt-1">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>

                  {view !== 'reset' && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label
                          htmlFor="auth-password"
                          className="block text-xs font-semibold text-[#1C1917]"
                        >
                          {t('authPasswordLabel')}
                        </label>
                        {view === 'signin' && (
                          <button
                            type="button"
                            onClick={() => switchView('reset')}
                            className="text-xs font-semibold text-[#14532D] hover:underline"
                          >
                            {t('authForgotPasswordLink')}
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          id="auth-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={view === 'signup' ? 'new-password' : 'current-password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          aria-invalid={Boolean(fieldErrors.password)}
                          aria-describedby={
                            fieldErrors.password
                              ? 'auth-password-err'
                              : view === 'signup'
                              ? 'auth-password-strength'
                              : undefined
                          }
                          placeholder={t('authPasswordPlaceholder')}
                          className="w-full rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-3 py-2.5 pr-10 text-sm text-[#1C1917]"
                        />
                        <button
                          type="button"
                          aria-pressed={showPassword}
                          aria-label={
                            showPassword ? t('authHidePasswordAria') : t('authShowPasswordAria')
                          }
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#57534E] hover:text-[#1C1917]"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {fieldErrors.password && (
                        <p id="auth-password-err" className="text-xs text-[#991B1B] mt-1">
                          {fieldErrors.password}
                        </p>
                      )}

                      {view === 'signup' && (
                        <div id="auth-password-strength" className="mt-2.5 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-[#57534E]">
                            <span>{t('authStrengthLabel')}</span>
                            <span className="font-mono tabular-nums">{strength.score}/5</span>
                          </div>
                          <div className="flex gap-1" aria-hidden="true">
                            {[1, 2, 3, 4, 5].map((idx) => (
                              <div
                                key={idx}
                                className={`h-1.5 flex-1 rounded-full transition-colors ${
                                  idx <= strength.score ? strengthColor : 'bg-[#E7E2D8]'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1">
                            {strengthRules.map((rule) => {
                              const met = strength.rules[rule.key];
                              return (
                                <span
                                  key={rule.key}
                                  className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                    met ? 'text-[#14532D]' : 'text-[#78716C]'
                                  }`}
                                >
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                  {rule.label}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || cooldownRemaining > 0}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50 transition-colors"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    <span>
                      {submitting
                        ? t('authSubmittingBtn')
                        : view === 'signin'
                        ? t('authSignInBtn')
                        : view === 'signup'
                        ? t('authCreateAccountBtn')
                        : t('authSendResetBtn')}
                    </span>
                  </button>
                </form>

                {/* Divider */}
                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-[#E5E0D8]" />
                  <span className="mx-3 shrink text-xs text-[#78716C]">{t('authOrDivider')}</span>
                  <div className="flex-grow border-t border-[#E5E0D8]" />
                </div>

                {/* Google OAuth + Instant Demo Workspace */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={googleLoading || submitting}
                    onClick={handleGoogleOAuth}
                    className="w-full inline-flex items-center justify-center gap-2.5 rounded-md border border-[#DDD6CB] bg-white px-4 py-2.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0] disabled:opacity-50 transition-colors"
                  >
                    {googleLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3c-1.08.72-2.46 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.97H1.26v3.09A12 12 0 0 0 12 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.25 14.27A7.2 7.2 0 0 1 4.88 12c0-.79.14-1.56.37-2.27V6.64H1.26A12 12 0 0 0 0 12c0 1.94.46 3.77 1.26 5.36l3.99-3.09z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.26 6.64l3.99 3.09C6.2 6.88 8.86 4.76 12 4.76z"
                        />
                      </svg>
                    )}
                    <span>{t('authGoogleBtn')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={enterDemoMode}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-[#14532D] bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#14532D] hover:bg-[#DCFCE7] transition-colors"
                  >
                    <span>{t('authDemoBtn')}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
