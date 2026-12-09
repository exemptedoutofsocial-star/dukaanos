import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import { updateRecoveredPassword } from '../../services/authService';
import { evaluatePasswordStrength } from '../../utils/authValidation';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';

export interface PasswordRecoveryFormProps {
  /** Invoked once the recovered password has been updated successfully. */
  onRecoveryComplete: () => void;
}

/**
 * Handles setting a new password when returning from a Supabase recovery email link.
 */
export function PasswordRecoveryForm({ onRecoveryComplete }: PasswordRecoveryFormProps) {
  const { t, lang } = useTranslation();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');

  const strength = evaluatePasswordStrength(password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFieldError('');
    setBannerError('');
    setBannerSuccess('');

    if (!strength.isValid) {
      setFieldError(t('authErrPasswordWeak'));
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
    setTimeout(onRecoveryComplete, 800);
  };

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={submitting} className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-[#1C1917]">{t('authUpdatePasswordTitle')}</h2>
        <p className="text-xs text-[#57534E] mt-1">{t('authUpdatePasswordSub')}</p>
      </div>

      {bannerError && (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-medium text-[#991B1B] flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" focusable="false" />
          <span>{bannerError}</span>
        </div>
      )}

      {bannerSuccess && (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-md border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-2.5 text-xs font-medium text-[#14532D] flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" focusable="false" />
          <span>{bannerSuccess}</span>
        </div>
      )}

      <div>
        <label htmlFor="recovery-password" className="block text-xs font-semibold text-[#1C1917] mb-1">
          {t('authNewPasswordLabel')}
        </label>
        <div className="relative">
          <input
            id="recovery-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? 'recovery-password-err' : 'recovery-strength-hint'}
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
              <EyeOff className="w-4 h-4" aria-hidden="true" focusable="false" />
            ) : (
              <Eye className="w-4 h-4" aria-hidden="true" focusable="false" />
            )}
          </button>
        </div>
        {fieldError && (
          <p id="recovery-password-err" className="text-xs text-[#991B1B] mt-1">
            {fieldError}
          </p>
        )}
        <PasswordStrengthMeter id="recovery-strength-hint" strength={strength} showScoreHeader={false} />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
      >
        {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" focusable="false" />}
        {submitting ? t('authSubmittingBtn') : t('authUpdatePasswordBtn')}
      </button>
    </form>
  );
}
