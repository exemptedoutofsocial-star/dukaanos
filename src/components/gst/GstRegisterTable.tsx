import { useRef } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import type { GstTaxRecord } from '../../types/domain';
import { formatINR } from '../../utils/formatters';

export type GstRegisterFilter = 'ALL' | 'OUTPUT_SALE' | 'INPUT_PURCHASE';

export interface GstRegisterTableProps {
  /** Filtered GSTR-1 / GSTR-2B invoice records to display. */
  records: GstTaxRecord[];
  /** Currently active return direction filter. */
  filter: GstRegisterFilter;
  /** Callback updating the active register filter. */
  onFilterChange: (filter: GstRegisterFilter) => void;
}

const FILTER_ORDER: readonly GstRegisterFilter[] = ['ALL', 'OUTPUT_SALE', 'INPUT_PURCHASE'];

/**
 * Filterable GST invoice register table with WAI-ARIA tablist navigation and semantic headers.
 */
export function GstRegisterTable({
  records,
  filter,
  onFilterChange,
}: GstRegisterTableProps) {
  const { t, lang } = useTranslation();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const tabs: Array<{ id: GstRegisterFilter; label: string }> = [
    { id: 'ALL', label: t('tabRegisterAll') },
    { id: 'OUTPUT_SALE', label: t('tabRegisterSales') },
    { id: 'INPUT_PURCHASE', label: t('tabRegisterPurchases') },
  ];

  const handleTabKeyDown = (index: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const nextIdx =
      e.key === 'ArrowRight'
        ? (index + 1) % FILTER_ORDER.length
        : (index - 1 + FILTER_ORDER.length) % FILTER_ORDER.length;
    onFilterChange(FILTER_ORDER[nextIdx]);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <section className="rounded-lg border border-[#DDD6CB] bg-white overflow-hidden shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-3">
        <h2 className="text-sm font-bold text-[#1C1917]">{t('taxRegisterTitle')}</h2>
        <div
          role="tablist"
          aria-label={t('taxRegisterTitle')}
          className="inline-flex rounded-md border border-[#DDD6CB] bg-white p-0.5 text-xs"
        >
          {tabs.map((tab, idx) => (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`gst-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              aria-controls="gst-register-panel"
              tabIndex={filter === tab.id ? 0 : -1}
              onClick={() => onFilterChange(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(idx, e)}
              className={`rounded px-2.5 py-1 font-semibold transition-colors ${
                filter === tab.id
                  ? 'bg-[#14532D] text-white'
                  : 'text-[#44403C] hover:text-[#1C1917]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div
        id="gst-register-panel"
        role="tabpanel"
        aria-labelledby={`gst-tab-${filter}`}
        className="overflow-x-auto"
      >
        <table className="w-full text-left border-collapse text-xs">
          <caption className="sr-only">{t('tableCaptionGstRegister')}</caption>
          <thead>
            <tr className="border-b border-[#DDD6CB] bg-white text-[#57534E] font-semibold">
              <th scope="col" className="py-2.5 px-4">
                {t('colInvDate')}
              </th>
              <th scope="col" className="py-2.5 px-4">
                {t('colParty')}
              </th>
              <th scope="col" className="py-2.5 px-4">
                {t('colType')}
              </th>
              <th scope="col" className="py-2.5 px-4 text-right">
                {t('colTaxableVal')}
              </th>
              <th scope="col" className="py-2.5 px-4 text-right">
                {t('colTaxAmt')}
              </th>
              <th scope="col" className="py-2.5 px-4 text-right">
                {t('colGrossTotal')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE5DC]">
            {records.map((rec) => {
              const isSale = rec.direction === 'OUTPUT_SALE';
              return (
                <tr key={rec.id} className="hover:bg-[#FAF8F4]">
                  <td className="py-2.5 px-4">
                    <div className="font-mono font-semibold text-[#1C1917]">{rec.invoiceNo}</div>
                    <div className="text-[11px] font-mono text-[#57534E]">{rec.date}</div>
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-[#1C1917]">
                      {lang === 'hi' && rec.counterpartyHi ? rec.counterpartyHi : rec.counterparty}
                    </div>
                    <div className="text-[11px] text-[#57534E]">
                      {lang === 'hi' && rec.itemSummaryHi ? rec.itemSummaryHi : rec.itemSummary}
                      {rec.counterpartyGstin ? ` · ${rec.counterpartyGstin}` : ''}
                    </div>
                  </td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`inline-block rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        isSale
                          ? 'bg-[#FEF2F2] text-[#991B1B]'
                          : 'bg-[#ECFDF5] text-[#14532D]'
                      }`}
                    >
                      {isSale ? 'GSTR-1' : 'GSTR-2B'} ({rec.gstRate}%)
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#1C1917]">
                    {formatINR(rec.taxableValue, true)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#44403C]">
                    {formatINR(rec.cgstAmount + rec.sgstAmount, true)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-[#1C1917]">
                    {formatINR(rec.totalAmount, true)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
