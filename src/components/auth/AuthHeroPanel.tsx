import { Camera, IndianRupee, Lock, QrCode, ShieldCheck } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';

export interface AuthHeroPanelProps {
  /** Whether Supabase authentication credentials are configured in the environment. */
  isConfigured: boolean;
}

/**
 * Left-hand merchant value proposition panel for the authentication screen.
 */
export function AuthHeroPanel({ isConfigured }: AuthHeroPanelProps) {
  const { t } = useTranslation();

  const features = [
    [Camera, t('authFeature1Title'), t('authFeature1Desc')],
    [QrCode, t('authFeature2Title'), t('authFeature2Desc')],
    [IndianRupee, t('authFeature3Title'), t('authFeature3Desc')],
  ] as const;

  return (
    <section className="lg:col-span-6 space-y-6">
      <div className="space-y-2.5">
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
            isConfigured
              ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#14532D]'
              : 'border-[#DDD6CB] bg-white text-[#57534E]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" focusable="false" />
          {isConfigured ? t('authEnvConfiguredBadge') : t('authEnvPendingBadge')}
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1917] leading-tight">
          {t('authHeroTitle')}
        </h1>
        <p className="text-sm text-[#44403C] leading-relaxed max-w-lg">{t('authHeroSub')}</p>
      </div>

      <div className="space-y-3">
        {features.map(([Icon, title, desc]) => (
          <div
            key={title}
            className="rounded-lg border border-[#DDD6CB] bg-white p-4 flex items-start gap-3.5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
          >
            <div className="w-8 h-8 rounded-md bg-[#F7F5F0] border border-[#DDD6CB] flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4 text-[#14532D]" aria-hidden="true" focusable="false" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1C1917]">{title}</h2>
              <p className="text-xs text-[#57534E] mt-0.5 leading-relaxed">{desc}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 text-xs text-[#57534E] pt-1">
        <Lock className="w-3.5 h-3.5 text-[#14532D] shrink-0" aria-hidden="true" focusable="false" />
        <span>{t('authTrustFooter')}</span>
      </div>
    </section>
  );
}
