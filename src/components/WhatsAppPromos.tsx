import { useMemo, useRef, useState } from 'react';
import { MessageSquareText, Tag } from 'lucide-react';
import { DEAD_STOCK_DAYS } from '../constants/config';
import { useTranslation } from '../i18n/useTranslation';
import { generatePromoCampaign } from '../services/geminiService';
import type {
  AiTraceEntry,
  CustomerSupportReply,
  PromoCampaignPlan,
  PromoHook,
  StoreProfile,
} from '../types/domain';
import { formatINR } from '../utils/formatters';
import { renderPromoPosterCanvas } from '../utils/promoPosterCanvas';
import { CustomerSupportPanel } from './CustomerSupportPanel';
import { PromoBuilderPanel } from './promos/PromoBuilderPanel';
import { PromoResultPanel } from './promos/PromoResultPanel';

export interface WhatsAppPromosProps {
  /** Active store workspace profile. */
  store: StoreProfile;
  /** Whether online connectivity is available for Gemini calls. */
  isOnline: boolean;
  /** Optional slow-stock item ID pre-selected from an alert or inventory action. */
  initialItemId?: string;
  /** Logs a launched promo campaign to the store ledger. */
  onLogPromoLaunched: (plan: PromoCampaignPlan) => void;
  /** Logs a drafted customer support reply to KPIs and the store ledger. */
  onLogSupportReply: (queryPreview: string, reply: CustomerSupportReply) => void;
  /** Appends an AI trace entry to diagnostics. */
  onAddTrace: (trace: AiTraceEntry) => void;
}

type PromosTabId = 'promos' | 'support';

/**
 * Dual-tab module combining Slow-Stock Clearance Promos and the AI Customer
 * Support Auto-Responder with full WAI-ARIA keyboard tab navigation.
 */
export function WhatsAppPromos({
  store,
  isOnline,
  initialItemId,
  onLogPromoLaunched,
  onLogSupportReply,
  onAddTrace,
}: WhatsAppPromosProps) {
  const { t, lang } = useTranslation();
  const [activeTab, setActiveTab] = useState<PromosTabId>('promos');
  const promosTabRef = useRef<HTMLButtonElement | null>(null);
  const supportTabRef = useRef<HTMLButtonElement | null>(null);

  const slowItems = useMemo(
    () => store.inventory.filter((i) => i.daysSinceLastSale >= DEAD_STOCK_DAYS && i.inStock > 0),
    [store.inventory]
  );

  const contextKey = `${store.id}:${initialItemId ?? ''}:${lang}`;
  const defaultSelectedIds = useMemo(() => {
    if (initialItemId && slowItems.some((i) => i.id === initialItemId)) {
      return [initialItemId];
    }
    return slowItems.slice(0, 2).map((i) => i.id);
  }, [initialItemId, slowItems]);

  const [selectionState, setSelectionState] = useState<{ key: string; ids: string[] }>({
    key: contextKey,
    ids: defaultSelectedIds,
  });
  const selectedIds = selectionState.key === contextKey ? selectionState.ids : defaultSelectedIds;

  const [hook, setHook] = useState<PromoHook>('Weekend Combo');
  const [isGenerating, setIsGenerating] = useState(false);
  const [campaignState, setCampaignState] = useState<{
    key: string;
    error: string;
    plan: PromoCampaignPlan | null;
    posterUrl: string;
    logged: boolean;
  }>({ key: contextKey, error: '', plan: null, posterUrl: '', logged: false });
  const [copied, setCopied] = useState(false);

  const activeCampaign =
    campaignState.key === contextKey
      ? campaignState
      : { key: contextKey, error: '', plan: null, posterUrl: '', logged: false };
  const errorMsg = activeCampaign.error;
  const plan = activeCampaign.plan;
  const posterUrl = activeCampaign.posterUrl;
  const logged = activeCampaign.logged;
  const setLogged = (val: boolean) =>
    setCampaignState({ ...activeCampaign, key: contextKey, logged: val });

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
    const prev = selectedIds;
    const next = prev.includes(id)
      ? prev.filter((x) => x !== id)
      : prev.length >= 3
      ? [...prev.slice(1), id]
      : [...prev, id];
    setSelectionState({ key: contextKey, ids: next });
  };

  const handleGenerate = async () => {
    if (selectedItems.length === 0) return;
    setCampaignState({ key: contextKey, error: '', plan: null, posterUrl: '', logged: false });
    if (!isOnline) {
      setCampaignState({
        key: contextKey,
        error:
          lang === 'hi'
            ? 'ऑफ़लाइन मोड में प्रचार योजना नहीं बनाई जा सकती। कृपया ऑनलाइन होने पर पुनः प्रयास करें।'
            : 'Reconnect to generate a break-even-safe clearance campaign with Gemini.',
        plan: null,
        posterUrl: '',
        logged: false,
      });
      return;
    }

    setIsGenerating(true);
    try {
      const res = await generatePromoCampaign({ store, hook, lang, selectedItems });
      onAddTrace(res.trace);
      const url = await renderPromoPosterCanvas(res.data, store, lang);
      setCampaignState({
        key: contextKey,
        error: '',
        plan: res.data,
        posterUrl: url,
        logged: false,
      });
    } catch (err) {
      setCampaignState({
        key: contextKey,
        error: err instanceof Error ? err.message : 'Campaign generation failed.',
        plan: null,
        posterUrl: '',
        logged: false,
      });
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
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next: PromosTabId = activeTab === 'promos' ? 'support' : 'promos';
      setActiveTab(next);
      (next === 'promos' ? promosTabRef.current : supportTabRef.current)?.focus();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1C1917]">{t('navPromos')}</h1>
          <div
            role="tablist"
            aria-label={t('navPromos')}
            className="mt-2 inline-flex rounded-md border border-[#DDD6CB] bg-white p-0.5 text-xs"
          >
            <button
              ref={promosTabRef}
              id="tab-promos-clearance"
              type="button"
              role="tab"
              aria-selected={activeTab === 'promos'}
              aria-controls="panel-promos-clearance"
              tabIndex={activeTab === 'promos' ? 0 : -1}
              onClick={() => setActiveTab('promos')}
              onKeyDown={handleTabKeyDown}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-semibold transition-colors ${
                activeTab === 'promos'
                  ? 'bg-[#14532D] text-white'
                  : 'text-[#44403C] hover:text-[#1C1917]'
              }`}
            >
              <Tag className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
              <span>{t('tabClearancePromos')}</span>
            </button>
            <button
              ref={supportTabRef}
              id="tab-promos-support"
              type="button"
              role="tab"
              aria-selected={activeTab === 'support'}
              aria-controls="panel-promos-support"
              tabIndex={activeTab === 'support' ? 0 : -1}
              onClick={() => setActiveTab('support')}
              onKeyDown={handleTabKeyDown}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-semibold transition-colors ${
                activeTab === 'support'
                  ? 'bg-[#14532D] text-white'
                  : 'text-[#44403C] hover:text-[#1C1917]'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
              <span>{t('tabCustomerSupport')}</span>
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-right shrink-0">
          <div className="text-[11px] font-semibold text-[#92400E]">
            {t('trappedCapitalHeading')}
          </div>
          <div className="text-xl font-mono font-bold text-[#92400E] tabular-nums">
            {formatINR(totalTrappedCapital)}
          </div>
        </div>
      </div>

      {activeTab === 'promos' ? (
        <div
          id="panel-promos-clearance"
          role="tabpanel"
          aria-labelledby="tab-promos-clearance"
          className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start"
        >
          <PromoBuilderPanel
            slowItems={slowItems}
            selectedIds={selectedIds}
            hook={hook}
            selectedCapital={selectedCapital}
            isGenerating={isGenerating}
            errorMsg={errorMsg}
            onToggleItem={toggleItem}
            onSelectHook={setHook}
            onGenerate={() => void handleGenerate()}
          />
          <PromoResultPanel
            plan={plan}
            posterUrl={posterUrl}
            copied={copied}
            logged={logged}
            onCopyBroadcast={() => void handleCopyBroadcast()}
            onDownloadPoster={handleDownloadPoster}
            onLogCampaign={(p) => {
              onLogPromoLaunched(p);
              setLogged(true);
            }}
          />
        </div>
      ) : (
        <div id="panel-promos-support" role="tabpanel" aria-labelledby="tab-promos-support">
          <CustomerSupportPanel
            store={store}
            isOnline={isOnline}
            onAddTrace={onAddTrace}
            onLogSupportReply={onLogSupportReply}
          />
        </div>
      )}
    </div>
  );
}
