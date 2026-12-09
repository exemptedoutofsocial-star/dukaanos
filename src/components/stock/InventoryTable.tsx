import { Minus, Plus } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type { InventoryItem } from '../../types/domain';
import { formatINR, formatPercent } from '../../utils/formatters';
import { getGrossMarginPct, getStockStatus } from '../../utils/ledgerEngine';

export interface InventoryTableProps {
  /** Filtered list of inventory items to render. */
  items: InventoryItem[];
  /** Adjusts stock quantity by a positive or negative delta. */
  onAdjustStock: (itemId: string, delta: number) => void;
  /** Navigates to Clearance Promos pre-selecting a slow-moving item. */
  onLaunchPromoForItem: (itemId: string) => void;
}

/**
 * Accessible semantic inventory ledger table with sr-only caption and column scopes.
 */
export function InventoryTable({
  items,
  onAdjustStock,
  onLaunchPromoForItem,
}: InventoryTableProps) {
  const { t, lang } = useTranslation();

  return (
    <div className="rounded-lg border border-[#DDD6CB] bg-white overflow-hidden shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <caption className="sr-only">{t('tableCaptionInventory')}</caption>
          <thead>
            <tr className="border-b border-[#DDD6CB] bg-[#F7F5F0] text-[#57534E] font-semibold">
              <th scope="col" className="py-2.5 px-4">
                {t('colItemCat')}
              </th>
              <th scope="col" className="py-2.5 px-4">
                {t('colInStock')}
              </th>
              <th scope="col" className="py-2.5 px-4 text-right">
                {t('colBuySell')}
              </th>
              <th scope="col" className="py-2.5 px-4 text-right">
                {t('colMargin')}
              </th>
              <th scope="col" className="py-2.5 px-4 text-right">
                {t('colDaysIdle')}
              </th>
              <th scope="col" className="py-2.5 px-4">
                {t('colStatus')}
              </th>
              <th scope="col" className="py-2.5 px-4 text-right">
                {t('colAction')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE5DC]">
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-[#57534E]">
                  {t('noStockMatch')}
                </td>
              </tr>
            ) : (
              items.map((item) => {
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
                          <Minus className="w-3 h-3" aria-hidden="true" focusable="false" />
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
                          <Plus className="w-3 h-3" aria-hidden="true" focusable="false" />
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
  );
}
