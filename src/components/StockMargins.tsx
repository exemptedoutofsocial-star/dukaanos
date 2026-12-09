import { useEffect, useMemo, useState } from 'react';
import { Download, Loader2, Minus, Plus, Search, TrendingUp, X } from 'lucide-react';
import type {
  AiTraceEntry,
  InventoryItem,
  MarginAdvisorResponse,
  StoreProfile,
} from '../types/domain';
import { useTranslation } from '../i18n/useTranslation';
import { downloadTextFile, formatINR, formatPercent, inventoryToCsv } from '../utils/formatters';
import { getGrossMarginPct, getStockStatus } from '../utils/ledgerEngine';
import { runMarginAdvisor } from '../services/geminiService';

interface StockMarginsProps {
  store: StoreProfile;
  isOnline: boolean;
  onAdjustStock: (itemId: string, delta: number) => void;
  onAddItem: (item: Omit<InventoryItem, 'id'>) => void;
  onLaunchPromoForItem: (itemId: string) => void;
  onAddTrace: (trace: AiTraceEntry) => void;
}

export function StockMargins({
  store,
  isOnline,
  onAdjustStock,
  onAddItem,
  onLaunchPromoForItem,
  onAddTrace,
}: StockMarginsProps) {
  const { t, lang } = useTranslation();
  const [filter, setFilter] = useState<'all' | 'low' | 'dead' | 'healthy'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  // Margin advisor
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState('');
  const [advisorData, setAdvisorData] = useState<MarginAdvisorResponse | null>(null);

  // Add item modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState('General');
  const [newUnit, setNewUnit] = useState('pkt');
  const [newStock, setNewStock] = useState('10');
  const [newReorder, setNewReorder] = useState('5');
  const [newGst, setNewGst] = useState('5');
  const [newBuy, setNewBuy] = useState('100');
  const [newSell, setNewSell] = useState('125');

  // 250ms debounced search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchInput.trim().toLowerCase()), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setAdvisorData(null);
    setAdvisorError('');
  }, [store.id, lang]);

  useEffect(() => {
    if (!showAddModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAddModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAddModal]);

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
    setAdvisorError('');
    if (!isOnline) {
      setAdvisorError(
        lang === 'hi'
          ? 'ऑफ़लाइन मोड में सलाहकार उपलब्ध नहीं है। कृपया ऑनलाइन होने पर पुनः प्रयास करें।'
          : 'Margin advisor requires connectivity. Reconnect to run live Gemini analysis.'
      );
      return;
    }
    setAdvisorLoading(true);
    try {
      const res = await runMarginAdvisor(store, lang);
      onAddTrace(res.trace);
      setAdvisorData(res.data);
    } catch (err) {
      setAdvisorError(err instanceof Error ? err.message : 'Advisor failed.');
    } finally {
      setAdvisorLoading(false);
    }
  };

  const handleSaveNewItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const buy = Math.max(1, Number(newBuy) || 1);
    const sell = Math.max(buy, Number(newSell) || Math.round(buy * 1.2));
    const stock = Math.max(0, Number(newStock) || 0);
    const reorder = Math.max(1, Number(newReorder) || 4);
    onAddItem({
      sku: `SKU-${Math.floor(400 + Math.random() * 599)}`,
      name: newName.trim(),
      nameHi: newName.trim(),
      category: newCat.trim() || 'General',
      categoryHi: newCat.trim() || 'सामान्य',
      unit: newUnit.trim() || 'pcs',
      unitHi: newUnit.trim() || 'नग',
      inStock: stock,
      reorderPoint: reorder,
      maxCapacity: Math.max(20, stock * 2),
      buyPrice: buy,
      sellPrice: sell,
      gstPercent: Number(newGst) || 0,
      hsnCode: '9999',
      daysSinceLastSale: 0,
    });
    setShowAddModal(false);
    setNewName('');
  };

  return (
    <div className="space-y-5">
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
            <Download className="w-3.5 h-3.5 text-[#14532D]" />
            {t('exportCsvBtn')}
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
          >
            <Plus className="w-3.5 h-3.5 text-[#14532D]" />
            {t('addItemBtn')}
          </button>
          <button
            type="button"
            disabled={advisorLoading}
            onClick={handleRunAdvisor}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
          >
            {advisorLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <TrendingUp className="w-3.5 h-3.5" />
            )}
            {advisorLoading ? t('analyzingBtn') : t('advisorBtn')}
          </button>
        </div>
      </div>

      {advisorError && (
        <div role="alert" className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
          {advisorError}
        </div>
      )}

      {advisorData && (
        <section className="rounded-lg border border-[#14532D] bg-white p-4 space-y-3 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#14532D]">
                {t('advisorResultTitle')}
              </div>
              <h2 className="text-sm font-bold text-[#1C1917] mt-0.5">{advisorData.headline}</h2>
            </div>
            <button
              type="button"
              onClick={() => setAdvisorData(null)}
              aria-label={t('closeBtn')}
              className="p-1 rounded text-[#57534E] hover:bg-[#F7F5F0]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {advisorData.recommendations.map((rec, idx) => (
              <div key={idx} className="rounded-md border border-[#DDD6CB] bg-[#FAF9F6] p-3.5 space-y-1.5">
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
      )}

      {/* Filter & Debounced Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex rounded-md border border-[#DDD6CB] bg-white p-0.5 text-xs">
          {(
            [
              ['all', t('filterAll')],
              ['low', t('filterLow')],
              ['dead', t('filterDead')],
              ['healthy', t('filterHealthy')],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilter(val)}
              className={`rounded px-3 py-1.5 font-semibold transition-colors ${
                filter === val ? 'bg-[#14532D] text-white' : 'text-[#44403C] hover:text-[#1C1917]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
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

      {/* Inventory Table */}
      <div className="rounded-lg border border-[#DDD6CB] bg-white overflow-hidden shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DDD6CB] bg-[#F7F5F0] text-[#57534E] font-semibold">
                <th className="py-2.5 px-4">{t('colItemCat')}</th>
                <th className="py-2.5 px-4">{t('colInStock')}</th>
                <th className="py-2.5 px-4 text-right">{t('colBuySell')}</th>
                <th className="py-2.5 px-4 text-right">{t('colMargin')}</th>
                <th className="py-2.5 px-4 text-right">{t('colDaysIdle')}</th>
                <th className="py-2.5 px-4">{t('colStatus')}</th>
                <th className="py-2.5 px-4 text-right">{t('colAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE5DC]">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#57534E]">
                    {t('noStockMatch')}
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const status = getStockStatus(item);
                  const margin = getGrossMarginPct(item);
                  const name = lang === 'hi' ? item.nameHi : item.name;
                  const cat = lang === 'hi' ? item.categoryHi : item.category;
                  const unit = lang === 'hi' ? item.unitHi : item.unit;

                  return (
                    <tr key={item.id} className="hover:bg-[#FAF8F4]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#1C1917]">{name}</div>
                        <div className="text-[11px] text-[#57534E] font-mono">
                          {item.sku} · {cat} · GST {item.gstPercent}%
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onAdjustStock(item.id, -1)}
                            aria-label={`Decrease stock for ${name}`}
                            className="w-7 h-7 rounded border border-[#DDD6CB] bg-white flex items-center justify-center hover:bg-[#F7F5F0]"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono font-bold text-[#1C1917] tabular-nums min-w-[44px] text-center">
                            {item.inStock} {unit}
                          </span>
                          <button
                            type="button"
                            onClick={() => onAdjustStock(item.id, 1)}
                            aria-label={`Increase stock for ${name}`}
                            className="w-7 h-7 rounded border border-[#DDD6CB] bg-white flex items-center justify-center hover:bg-[#F7F5F0]"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="text-[11px] text-[#57534E] mt-0.5">
                          {t('reorderAtPrefix')} {item.reorderPoint}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <span className="text-[#57534E]">{formatINR(item.buyPrice)}</span> /{' '}
                        <span className="font-bold text-[#1C1917]">{formatINR(item.sellPrice)}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-[#14532D] tabular-nums">
                        {formatPercent(margin)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#44403C]">
                        {item.daysSinceLastSale}d
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[11px] font-semibold ${
                            status === 'low'
                              ? 'bg-[#FEF2F2] text-[#991B1B]'
                              : status === 'dead'
                              ? 'bg-[#FFFBEB] text-[#92400E]'
                              : 'bg-[#ECFDF5] text-[#14532D]'
                          }`}
                        >
                          {status === 'low'
                            ? t('statusLow')
                            : status === 'dead'
                            ? t('statusDead')
                            : t('statusHealthy')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {status === 'dead' ? (
                          <button
                            type="button"
                            onClick={() => onLaunchPromoForItem(item.id)}
                            className="rounded border border-[#92400E] bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                          >
                            {t('moveSlowStockBtn')}
                          </button>
                        ) : status === 'low' ? (
                          <button
                            type="button"
                            onClick={() => onAdjustStock(item.id, Math.max(5, item.reorderPoint))}
                            className="rounded border border-[#14532D] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#14532D] hover:bg-[#D1FAE5]"
                          >
                            {t('restockBtnPrefix')} {Math.max(5, item.reorderPoint)}
                          </button>
                        ) : (
                          <span className="text-[#78716C]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Item Modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-sku-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <form
            onSubmit={handleSaveNewItem}
            className="w-full max-w-md rounded-lg border border-[#DDD6CB] bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="add-sku-title" className="text-sm font-bold text-[#1C1917]">
                {t('addSkuModalTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label={t('closeBtn')}
                className="p-1 rounded text-[#57534E] hover:bg-[#F7F5F0]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#1C1917] mb-1">{t('productNameLabel')}</label>
                <input
                  required
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full rounded border border-[#DDD6CB] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#1C1917] mb-1">{t('categoryLabel')}</label>
                  <input
                    type="text"
                    value={newCat}
                    onChange={(e) => setNewCat(e.target.value)}
                    className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#1C1917] mb-1">{t('unitLabel')}</label>
                  <input
                    type="text"
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-[#1C1917] mb-1">{t('openingStockLabel')}</label>
                  <input
                    type="number"
                    min={0}
                    value={newStock}
                    onChange={(e) => setNewStock(e.target.value)}
                    className="w-full rounded border border-[#DDD6CB] px-2 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#1C1917] mb-1">{t('reorderPointLabel')}</label>
                  <input
                    type="number"
                    min={1}
                    value={newReorder}
                    onChange={(e) => setNewReorder(e.target.value)}
                    className="w-full rounded border border-[#DDD6CB] px-2 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#1C1917] mb-1">{t('gstRateLabel')}</label>
                  <select
                    value={newGst}
                    onChange={(e) => setNewGst(e.target.value)}
                    className="w-full rounded border border-[#DDD6CB] px-2 py-1.5 font-mono bg-white"
                  >
                    {[0, 5, 12, 18, 28].map((r) => (
                      <option key={r} value={r}>
                        {r}%
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#1C1917] mb-1">{t('buyPriceLabel')}</label>
                  <input
                    type="number"
                    min={1}
                    value={newBuy}
                    onChange={(e) => setNewBuy(e.target.value)}
                    className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#1C1917] mb-1">{t('sellPriceLabel')}</label>
                  <input
                    type="number"
                    min={1}
                    value={newSell}
                    onChange={(e) => setNewSell(e.target.value)}
                    className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-md border border-[#DDD6CB] px-3 py-2 text-xs font-semibold text-[#44403C]"
              >
                {t('cancelBtn')}
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
              >
                {t('saveSkuBtn')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
