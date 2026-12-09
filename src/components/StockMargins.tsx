import { useMemo, useRef, useState } from 'react';
import { Download, Loader2, Plus, Search, TrendingUp } from 'lucide-react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useTranslation } from '../i18n/useTranslation';
import { runMarginAdvisor } from '../services/geminiService';
import type {
  AiTraceEntry,
  InventoryItem,
  MarginAdvisorResponse,
  StoreProfile,
} from '../types/domain';
import { downloadTextFile, inventoryToCsv } from '../utils/formatters';
import { getStockStatus } from '../utils/ledgerEngine';
import { AddSkuModal } from './stock/AddSkuModal';
import { InventoryTable } from './stock/InventoryTable';
import { MarginAdvisorBanner } from './stock/MarginAdvisorBanner';

export interface StockMarginsProps {
  /** Active store workspace profile. */
  store: StoreProfile;
  /** Whether online connectivity is available for Gemini calls. */
  isOnline: boolean;
  /** Adjusts SKU stock quantity by delta. */
  onAdjustStock: (itemId: string, delta: number) => void;
  /** Adds a new SKU to the store inventory. */
  onAddItem: (item: Omit<InventoryItem, 'id'>) => void;
  /** Jumps to Clearance Promos pre-selecting a slow SKU. */
  onLaunchPromoForItem: (itemId: string) => void;
  /** Appends an AI trace entry to diagnostics. */
  onAddTrace: (trace: AiTraceEntry) => void;
}

type StockFilterId = 'all' | 'low' | 'dead' | 'healthy';
const FILTER_ORDER: readonly StockFilterId[] = ['all', 'low', 'dead', 'healthy'];

/**
 * Inventory & Margins module with debounced SKU search, WAI-ARIA filter tabs,
 * CSV export, new SKU modal, and live Gemini margin advisor.
 */
export function StockMargins({
  store,
  isOnline,
  onAdjustStock,
  onAddItem,
  onLaunchPromoForItem,
  onAddTrace,
}: StockMarginsProps) {
  const { t, lang } = useTranslation();
  const [filter, setFilter] = useState<StockFilterId>('all');
  const [searchInput, setSearchInput] = useState('');
  const debouncedQuery = useDebouncedValue(searchInput.trim().toLowerCase());
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const contextKey = `${store.id}:${lang}`;
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorState, setAdvisorState] = useState<{
    key: string;
    data: MarginAdvisorResponse | null;
    error: string;
  }>({ key: contextKey, data: null, error: '' });
  const [showAddModal, setShowAddModal] = useState(false);

  const advisorData = advisorState.key === contextKey ? advisorState.data : null;
  const advisorError = advisorState.key === contextKey ? advisorState.error : '';

  const filteredItems = useMemo(() => {
    return store.inventory.filter((item) => {
      const status = getStockStatus(item);
      if (filter !== 'all' && status !== filter) return false;
      if (!debouncedQuery) return true;
      return (
        item.sku.toLowerCase().includes(debouncedQuery) ||
        item.name.toLowerCase().includes(debouncedQuery) ||
        item.nameHi.toLowerCase().includes(debouncedQuery) ||
        item.category.toLowerCase().includes(debouncedQuery) ||
        item.categoryHi.toLowerCase().includes(debouncedQuery)
      );
    });
  }, [store.inventory, filter, debouncedQuery]);

  const handleRunAdvisor = async () => {
    setAdvisorState((prev) => ({ key: contextKey, data: prev.key === contextKey ? prev.data : null, error: '' }));
    if (!isOnline) {
      setAdvisorState({
        key: contextKey,
        data: null,
        error:
          lang === 'hi'
            ? 'ऑफ़लाइन मोड में सलाहकार उपलब्ध नहीं है। कृपया ऑनलाइन होने पर पुनः प्रयास करें।'
            : 'Margin advisor requires connectivity. Reconnect to run live Gemini analysis.',
      });
      return;
    }
    setAdvisorLoading(true);
    try {
      const res = await runMarginAdvisor(store, lang);
      onAddTrace(res.trace);
      setAdvisorState({ key: contextKey, data: res.data, error: '' });
    } catch (err) {
      setAdvisorState({
        key: contextKey,
        data: null,
        error: err instanceof Error ? err.message : 'Advisor failed.',
      });
    } finally {
      setAdvisorLoading(false);
    }
  };

  const filterTabs: Array<{ id: StockFilterId; label: string }> = [
    { id: 'all', label: t('filterAll') },
    { id: 'low', label: t('filterLow') },
    { id: 'dead', label: t('filterDead') },
    { id: 'healthy', label: t('filterHealthy') },
  ];

  const handleTabKeyDown = (index: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const nextIdx =
      e.key === 'ArrowRight'
        ? (index + 1) % FILTER_ORDER.length
        : (index - 1 + FILTER_ORDER.length) % FILTER_ORDER.length;
    setFilter(FILTER_ORDER[nextIdx]);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <div className="space-y-5" aria-busy={advisorLoading}>
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-[#1C1917]">{t('stockTitle')}</h1>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadTextFile(inventoryToCsv(store.inventory, lang), `${store.id}-inventory.csv`)
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
          >
            <Download className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" focusable="false" />
            {t('exportCsvBtn')}
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
          >
            <Plus className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" focusable="false" />
            {t('addItemBtn')}
          </button>
          <button
            type="button"
            disabled={advisorLoading}
            onClick={() => void handleRunAdvisor()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
          >
            {advisorLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" focusable="false" />
            ) : (
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            )}
            {advisorLoading ? t('analyzingBtn') : t('advisorBtn')}
          </button>
        </div>
      </div>

      {advisorError && (
        <div
          role="alert"
          className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
        >
          {advisorError}
        </div>
      )}

      {advisorData && (
        <MarginAdvisorBanner
          data={advisorData}
          onClose={() => setAdvisorState({ key: contextKey, data: null, error: '' })}
        />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div
          role="tablist"
          aria-label={t('stockTitle')}
          className="inline-flex rounded-md border border-[#DDD6CB] bg-white p-0.5 text-xs"
        >
          {filterTabs.map((tab, idx) => (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`stock-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              aria-controls="stock-table-panel"
              tabIndex={filter === tab.id ? 0 : -1}
              onClick={() => setFilter(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(idx, e)}
              className={`rounded px-3 py-1.5 font-semibold transition-colors ${
                filter === tab.id ? 'bg-[#14532D] text-white' : 'text-[#44403C] hover:text-[#1C1917]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
            focusable="false"
          />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label={t('searchStockPlaceholder')}
            placeholder={t('searchStockPlaceholder')}
            className="w-full rounded-md border border-[#DDD6CB] bg-white pl-9 pr-3 py-2 text-xs text-[#1C1917]"
          />
        </div>
      </div>

      <div id="stock-table-panel" role="tabpanel" aria-labelledby={`stock-tab-${filter}`}>
        <InventoryTable
          items={filteredItems}
          onAdjustStock={onAdjustStock}
          onLaunchPromoForItem={onLaunchPromoForItem}
        />
      </div>

      <AddSkuModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSave={onAddItem}
      />
    </div>
  );
}
