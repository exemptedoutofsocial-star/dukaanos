import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Loader2, Tag } from 'lucide-react';
import type {
  AiTraceEntry,
  PromoCampaignPlan,
  PromoHook,
  StoreProfile,
} from '../types/domain';
import { useTranslation } from '../i18n/useTranslation';
import { formatINR } from '../utils/formatters';
import { generatePromoCampaign } from '../services/geminiService';
import { renderPromoPosterCanvas } from '../utils/promoPosterCanvas';
import { isSafeExternalUrl } from '../utils/security';

interface WhatsAppPromosProps {
  store: StoreProfile;
  isOnline: boolean;
  initialItemId?: string;
  onLogPromoLaunched: (plan: PromoCampaignPlan) => void;
  onAddTrace: (trace: AiTraceEntry) => void;
}

export function WhatsAppPromos({
  store,
  isOnline,
  initialItemId,
  onLogPromoLaunched,
  onAddTrace,
}: WhatsAppPromosProps) {
  const { t, lang } = useTranslation();

  const slowItems = useMemo(
    () => store.inventory.filter((i) => i.daysSinceLastSale >= 21 && i.inStock > 0),
    [store.inventory]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hook, setHook] = useState<PromoHook>('Weekend Combo');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [plan, setPlan] = useState<PromoCampaignPlan | null>(null);
  const [posterUrl, setPosterUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [logged, setLogged] = useState(false);

  useEffect(() => {
    if (initialItemId && slowItems.some((i) => i.id === initialItemId)) {
      setSelectedIds([initialItemId]);
    } else if (slowItems.length > 0) {
      setSelectedIds(slowItems.slice(0, 2).map((i) => i.id));
    } else {
      setSelectedIds([]);
    }
    setPlan(null);
    setPosterUrl('');
    setLogged(false);
    setErrorMsg('');
  }, [store.id, initialItemId, slowItems, lang]);

  const totalTrappedCapital = useMemo(
    () => slowItems.reduce((sum, i) => sum + i.buyPrice * i.inStock, 0),
    [slowItems]
  );

  const selectedItems = useMemo(
    () => slowItems.filter((i) => selectedIds.includes(i.id)),
    [slowItems, selectedIds]
  );

  const selectedCapital = useMemo(
    () => selectedItems.reduce((sum, i) => sum + i.buyPrice * i.inStock, 0),
    [selectedItems]
  );

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleGenerate = async () => {
    if (selectedItems.length === 0) return;
    setErrorMsg('');
    setLogged(false);
    if (!isOnline) {
      setErrorMsg(
        lang === 'hi'
          ? 'ऑफ़लाइन मोड में प्रचार योजना नहीं बनाई जा सकती। कृपया ऑनलाइन होने पर पुनः प्रयास करें।'
          : 'Reconnect to generate a break-even-safe clearance campaign with Gemini.'
      );
      return;
    }

    setIsGenerating(true);
    try {
      const res = await generatePromoCampaign({
        store,
        hook,
        lang,
        selectedItems,
      });
      onAddTrace(res.trace);
      setPlan(res.data);
      const url = await renderPromoPosterCanvas(res.data, store, lang);
      setPosterUrl(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Campaign generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadPoster = () => {
    if (!posterUrl || !plan) return;
    const a = document.createElement('a');
    a.href = posterUrl;
    a.download = `${store.id}-clearance-poster.png`;
    a.click();
  };

  const handleCopyBroadcast = async () => {
    if (!plan) return;
    try {
      await navigator.clipboard.writeText(plan.whatsappBroadcast);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const waShareUrl = plan
    ? `https://wa.me/?text=${encodeURIComponent(plan.whatsappBroadcast)}`
    : '';

  const hooks: Array<{ id: PromoHook; label: string }> = [
    { id: 'Weekend Combo', label: t('hookWeekend') },
    { id: 'Flash Clearance', label: t('hookFlash') },
    { id: 'Festival Special', label: t('hookFestival') },
    { id: 'VIP Customer Offer', label: t('hookVip') },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-[#1C1917]">{t('promosTitle')}</h1>
        <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-right shrink-0">
          <div className="text-[11px] font-semibold text-[#92400E]">{t('trappedCapitalHeading')}</div>
          <div className="text-xl font-mono font-bold text-[#92400E] tabular-nums">
            {formatINR(totalTrappedCapital)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Controls */}
        <div className="xl:col-span-5 rounded-lg border border-[#DDD6CB] bg-white p-4 space-y-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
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
                    onChange={() => toggleItem(item.id)}
                    className="mt-1 accent-[#14532D]"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-[#1C1917]">{name}</div>
                    <div className="text-[11px] font-mono text-[#57534E] mt-0.5">
                      {item.inStock} {unit} · {item.daysSinceLastSale}d · Buy {formatINR(item.buyPrice)} / MRP{' '}
                      {formatINR(item.sellPrice)}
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
                  onClick={() => setHook(h.id)}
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
            <div role="alert" className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={isGenerating || selectedItems.length === 0}
            onClick={handleGenerate}
            className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
          >
            {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Tag className="w-4 h-4" />}
            {isGenerating ? t('buildingOfferBtn') : t('buildOfferBtn')}
          </button>
        </div>

        {/* Right Output: Bundle Math + Broadcast + Poster PNG */}
        <div className="xl:col-span-7 space-y-4">
          {!plan ? (
            <div className="rounded-lg border border-dashed border-[#DDD6CB] bg-white p-12 text-center space-y-2">
              <Tag className="w-8 h-8 text-[#A8A29E] mx-auto" />
              <div className="text-sm font-bold text-[#1C1917]">{t('promosEmptyTitle')}</div>
              <p className="text-xs text-[#57534E] max-w-md mx-auto">{t('promosEmptySub')}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Guarded Pricing Strip */}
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

              {/* Broadcast + Poster Split */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-[#1C1917]">{t('whatsappBroadcastTitle')}</h3>
                    <div className="rounded border border-[#DDD6CB] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#1C1917] whitespace-pre-wrap">
                      {plan.whatsappBroadcast}
                    </div>
                  </div>
                  <div className="space-y-2">
                    {waShareUrl && isSafeExternalUrl(waShareUrl) && (
                      <a
                        href={waShareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#14532D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {t('shareWhatsappBtn')}
                      </a>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleCopyBroadcast}
                        className="inline-flex items-center justify-center gap-1 rounded-md border border-[#DDD6CB] px-2.5 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copied ? t('copiedBtn') : t('copyBroadcastBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onLogPromoLaunched(plan);
                          setLogged(true);
                        }}
                        className="inline-flex items-center justify-center gap-1 rounded-md border border-[#14532D] bg-[#ECFDF5] px-2.5 py-2 text-xs font-semibold text-[#14532D]"
                      >
                        <Check className="w-3.5 h-3.5" />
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
                      onClick={handleDownloadPoster}
                      disabled={!posterUrl}
                      className="inline-flex items-center gap-1 rounded-md bg-[#14532D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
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
          )}
        </div>
      </div>
    </div>
  );
}
