import { Loader2, Tag } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type { InventoryItem, PromoHook } from '../../types/domain';
import { formatINR } from '../../utils/formatters';

export interface PromoBuilderPanelProps {
  /** Slow-moving SKUs eligible for clearance bundling. */
  slowItems: InventoryItem[];
  /** Currently selected slow-item IDs (1–3). */
  selectedIds: string[];
  /** Selected promotional framing hook. */
  hook: PromoHook;
  /** Capital tied up in currently selected SKUs. */
  selectedCapital: number;
  /** Whether Gemini is generating the campaign plan. */
  isGenerating: boolean;
  /** Localized error banner text, if any. */
  errorMsg: string;
  /** Toggles selection of a slow-moving item. */
  onToggleItem: (id: string) => void;
  /** Updates selected campaign framing hook. */
  onSelectHook: (hook: PromoHook) => void;
  /** Triggers campaign generation. */
  onGenerate: () => void;
}

/**
 * Left-hand builder panel for selecting 1–3 slow-moving SKUs and choosing a
 * promotional hook to generate a break-even-safe clearance campaign.
 */
export function PromoBuilderPanel({
  slowItems,
  selectedIds,
  hook,
  selectedCapital,
  isGenerating,
  errorMsg,
  onToggleItem,
  onSelectHook,
  onGenerate,
}: PromoBuilderPanelProps) {
  const { t, lang } = useTranslation();

  const hooks: Array<{ id: PromoHook; label: string }> = [
    { id: 'Weekend Combo', label: t('hookWeekend') },
    { id: 'Flash Clearance', label: t('hookFlash') },
    { id: 'Festival Special', label: t('hookFestival') },
    { id: 'VIP Customer Offer', label: t('hookVip') },
  ];

  return (
    <div
      aria-busy={isGenerating}
      className="xl:col-span-5 rounded-lg border border-[#DDD6CB] bg-white p-4 space-y-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
    >
      <div>
        <h2 className="text-sm font-bold text-[#1C1917]">{t('pickSlowItemsTitle')}</h2>
        <p className="text-xs text-[#44403C] mt-0.5">{t('pickSlowItemsSub')}</p>
      </div>

      <div className="space-y-2">
        {slowItems.map((item) => {
          const checked = selectedIds.includes(item.id);
          const name = lang === 'hi' ? item.nameHi : item.name;
          const unit = lang === 'hi' ? item.unitHi : item.unit;
          return (
            <label
              key={item.id}
              className={`flex items-start gap-3 rounded-md border p-3 cursor-pointer transition-colors ${
                checked
                  ? 'border-[#14532D] bg-[#ECFDF5]/60'
                  : 'border-[#DDD6CB] bg-[#FAF9F6] hover:bg-[#F7F5F0]'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggleItem(item.id)}
                className="mt-1 accent-[#14532D]"
              />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-[#1C1917]">{name}</div>
                <div className="text-[11px] font-mono text-[#57534E] mt-0.5">
                  {item.inStock} {unit} · {item.daysSinceLastSale}d · Buy {formatINR(item.buyPrice)}{' '}
                  / MRP {formatINR(item.sellPrice)}
                </div>
              </div>
              <div className="font-mono text-xs font-bold text-[#92400E] tabular-nums shrink-0">
                {formatINR(item.buyPrice * item.inStock)}
              </div>
            </label>
          );
        })}
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-bold text-[#1C1917]">{t('chooseHookTitle')}</h3>
        <div className="grid grid-cols-2 gap-2">
          {hooks.map((h) => (
            <button
              key={h.id}
              type="button"
              aria-pressed={hook === h.id}
              onClick={() => onSelectHook(h.id)}
              className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                hook === h.id
                  ? 'border-[#14532D] bg-[#ECFDF5] text-[#14532D]'
                  : 'border-[#DDD6CB] bg-white text-[#44403C] hover:bg-[#F7F5F0]'
              }`}
            >
              {h.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs pt-2 border-t border-[#EAE5DC]">
        <span className="text-[#44403C]">{t('selectedCapitalLabel')}</span>
        <span className="font-mono font-bold text-[#1C1917] tabular-nums">
          {formatINR(selectedCapital)}
        </span>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      <button
        type="button"
        disabled={isGenerating || selectedIds.length === 0}
        onClick={onGenerate}
        className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
      >
        {isGenerating ? (
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" focusable="false" />
        ) : (
          <Tag className="w-4 h-4" aria-hidden="true" focusable="false" />
        )}
        {isGenerating ? t('buildingOfferBtn') : t('buildOfferBtn')}
      </button>
    </div>
  );
}
