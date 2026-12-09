import { Check, Copy, Download, ExternalLink, Tag } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type { PromoCampaignPlan } from '../../types/domain';
import { formatINR } from '../../utils/formatters';
import { isSafeExternalUrl } from '../../utils/security';

export interface PromoResultPanelProps {
  /** Generated break-even-safe campaign plan, or null before generation. */
  plan: PromoCampaignPlan | null;
  /** Rendered PNG data URL for the printable QR offer poster. */
  posterUrl: string;
  /** Whether the WhatsApp broadcast text was recently copied. */
  copied: boolean;
  /** Whether the campaign was logged to the store ledger. */
  logged: boolean;
  /** Copies the WhatsApp broadcast message to the clipboard. */
  onCopyBroadcast: () => void;
  /** Downloads the generated offer poster PNG. */
  onDownloadPoster: () => void;
  /** Logs the clearance campaign to the store ledger. */
  onLogCampaign: (plan: PromoCampaignPlan) => void;
}

/**
 * Right-hand result panel displaying guarded bundle pricing math, ready-to-share
 * WhatsApp broadcast text, and the downloadable UPI QR promo poster.
 */
export function PromoResultPanel({
  plan,
  posterUrl,
  copied,
  logged,
  onCopyBroadcast,
  onDownloadPoster,
  onLogCampaign,
}: PromoResultPanelProps) {
  const { t } = useTranslation();

  if (!plan) {
    return (
      <div className="xl:col-span-7">
        <div className="rounded-lg border border-dashed border-[#DDD6CB] bg-white p-12 text-center space-y-2">
          <Tag className="w-8 h-8 text-[#A8A29E] mx-auto" aria-hidden="true" focusable="false" />
          <div className="text-sm font-bold text-[#1C1917]">{t('promosEmptyTitle')}</div>
          <p className="text-xs text-[#57534E] max-w-md mx-auto">{t('promosEmptySub')}</p>
        </div>
      </div>
    );
  }

  const waShareUrl = `https://wa.me/?text=${encodeURIComponent(plan.whatsappBroadcast)}`;

  return (
    <div className="xl:col-span-7 space-y-4">
      <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 space-y-3 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#1C1917]">{plan.campaignTitle}</h2>
          <span className="text-xs font-mono font-bold text-[#14532D] tabular-nums">
            {t('estCapitalFreedLabel')}: {formatINR(plan.estimatedCapitalFreed)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded border border-[#DDD6CB] bg-[#FAF9F6] p-3">
            <div className="text-[11px] font-semibold text-[#57534E]">{t('breakEvenLabel')}</div>
            <div className="text-lg font-mono font-bold text-[#1C1917] tabular-nums mt-0.5">
              {formatINR(plan.breakEvenCost)}
            </div>
          </div>
          <div className="rounded border border-[#14532D] bg-[#ECFDF5] p-3">
            <div className="text-[11px] font-semibold text-[#14532D]">{t('offerPriceLabel')}</div>
            <div className="text-lg font-mono font-bold text-[#14532D] tabular-nums mt-0.5">
              {formatINR(plan.offerPrice)}
            </div>
          </div>
          <div className="rounded border border-[#DDD6CB] bg-[#FAF9F6] p-3">
            <div className="text-[11px] font-semibold text-[#57534E]">{t('regularMrpLabel')}</div>
            <div className="text-lg font-mono font-bold text-[#78716C] line-through tabular-nums mt-0.5">
              {formatINR(plan.originalBundlePrice)}
            </div>
          </div>
        </div>

        <div>
          <div className="text-xs font-bold text-[#1C1917]">{t('bundleRationaleTitle')}</div>
          <p className="text-xs text-[#44403C] mt-1 leading-relaxed">{plan.bundleStrategy}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 flex flex-col justify-between space-y-3">
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-[#1C1917]">{t('whatsappBroadcastTitle')}</h3>
            <div className="rounded border border-[#DDD6CB] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#1C1917] whitespace-pre-wrap">
              {plan.whatsappBroadcast}
            </div>
          </div>
          <div className="space-y-2">
            {isSafeExternalUrl(waShareUrl) && (
              <a
                href={waShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#14532D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                {t('shareWhatsappBtn')}
              </a>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onCopyBroadcast}
                className="inline-flex items-center justify-center gap-1 rounded-md border border-[#DDD6CB] px-2.5 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                {copied ? t('copiedBtn') : t('copyBroadcastBtn')}
              </button>
              <button
                type="button"
                onClick={() => onLogCampaign(plan)}
                className="inline-flex items-center justify-center gap-1 rounded-md border border-[#14532D] bg-[#ECFDF5] px-2.5 py-2 text-xs font-semibold text-[#14532D]"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                {logged ? t('campaignLoggedBtn') : t('logCampaignBtn')}
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#1C1917]">{t('posterCardTitle')}</h3>
            <button
              type="button"
              onClick={onDownloadPoster}
              disabled={!posterUrl}
              className="inline-flex items-center gap-1 rounded-md bg-[#14532D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
              {t('downloadPngBtn')}
            </button>
          </div>
          {posterUrl && (
            <img
              src={posterUrl}
              alt={`${plan.posterHeadline} printable offer poster with store UPI QR code`}
              className="w-full rounded border border-[#DDD6CB]"
            />
          )}
        </div>
      </div>
    </div>
  );
}
