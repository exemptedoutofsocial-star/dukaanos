import { X } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type { MarginAdvisorResponse } from '../../types/domain';
import { formatINR } from '../../utils/formatters';

export interface MarginAdvisorBannerProps {
  /** Quantified Gemini inventory margin & restock brief. */
  data: MarginAdvisorResponse;
  /** Dismisses the advisor panel. */
  onClose: () => void;
}

/**
 * Displays up to three quantified margin, restock, and bundle recommendations.
 */
export function MarginAdvisorBanner({ data, onClose }: MarginAdvisorBannerProps) {
  const { t } = useTranslation();

  return (
    <section className="rounded-lg border border-[#14532D] bg-white p-4 space-y-3 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#14532D]">
            {t('advisorResultTitle')}
          </div>
          <h2 className="text-sm font-bold text-[#1C1917] mt-0.5">{data.headline}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('closeBtn')}
          className="p-1 rounded text-[#57534E] hover:bg-[#F7F5F0]"
        >
          <X className="w-4 h-4" aria-hidden="true" focusable="false" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {data.recommendations.map((rec, idx) => (
          <div
            key={`${rec.targetSku}-${idx}`}
            className="rounded-md border border-[#DDD6CB] bg-[#FAF9F6] p-3.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold uppercase text-[#14532D]">
                {rec.category} · {rec.targetSku}
              </span>
              <span className="font-mono text-xs font-bold text-[#14532D] tabular-nums">
                +{formatINR(rec.rupeeImpact)}
              </span>
            </div>
            <div className="text-xs font-bold text-[#1C1917]">{rec.title}</div>
            <p className="text-xs text-[#44403C] leading-relaxed">{rec.rationale}</p>
            <p className="text-xs font-semibold text-[#1C1917] pt-1">{rec.suggestedAction}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
