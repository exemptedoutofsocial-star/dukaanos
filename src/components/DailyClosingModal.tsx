import { useMemo, useRef } from 'react';
import { ClipboardList, Download, Printer, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useTranslation } from '../i18n/useTranslation';
import type { StoreProfile } from '../types/domain';
import { downloadTextFile, formatINR } from '../utils/formatters';
import { sanitizeCsvCell } from '../utils/security';

export interface DailyClosingModalProps {
  /** Controls modal visibility. */
  isOpen: boolean;
  /** Dismisses the modal. */
  onClose: () => void;
  /** Active store workspace profile. */
  store: StoreProfile;
}

/**
 * End-of-day closing summary dialog with CSV/JSON exports, print sheet support,
 * and WCAG 2.1 AA focus trapping.
 */
export function DailyClosingModal({ isOpen, onClose, store }: DailyClosingModalProps) {
  const { t, lang } = useTranslation();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, isOpen, onClose);

  const summary = useMemo(() => {
    const newCreditIssued = store.ledger
      .filter((e) => e.type === 'CREDIT_ADD')
      .reduce((sum, e) => sum + (e.amount ?? 0), 0);
    const creditRecovered = store.ledger
      .filter((e) => e.type === 'CREDIT_PAID')
      .reduce((sum, e) => sum + (e.amount ?? 0), 0);
    const lowStockItems = store.inventory.filter((i) => i.inStock <= i.reorderPoint);

    return {
      date: new Date().toISOString().slice(0, 10),
      cashCollectedToday: store.cashCollectedToday,
      newCreditIssued,
      creditRecovered,
      lowStockItems,
    };
  }, [store]);

  if (!isOpen) return null;

  const storeName = lang === 'hi' ? store.nameHi : store.name;
  const storeArea = lang === 'hi' ? store.areaHi : store.area;

  const handleDownloadCsv = () => {
    const rows: string[] = [
      ['Metric', 'Value'].map(sanitizeCsvCell).join(','),
      ['Store', storeName].map(sanitizeCsvCell).join(','),
      ['GSTIN', store.gstin].map(sanitizeCsvCell).join(','),
      ['Date', summary.date].map(sanitizeCsvCell).join(','),
      ['Cash & UPI Collected (INR)', summary.cashCollectedToday].map(sanitizeCsvCell).join(','),
      ['New Credit Issued (INR)', summary.newCreditIssued].map(sanitizeCsvCell).join(','),
      ['Credit Recovered (INR)', summary.creditRecovered].map(sanitizeCsvCell).join(','),
      '',
      ['Low-Stock SKU', 'Item Name', 'In Stock', 'Reorder Point', 'Est. Reorder Cost (INR)']
        .map(sanitizeCsvCell)
        .join(','),
      ...summary.lowStockItems.map((item) => {
        const needed = Math.max(1, item.reorderPoint * 2 - item.inStock);
        return [
          item.sku,
          lang === 'hi' ? item.nameHi : item.name,
          item.inStock,
          item.reorderPoint,
          needed * item.buyPrice,
        ]
          .map(sanitizeCsvCell)
          .join(',');
      }),
    ];
    downloadTextFile(
      rows.join('\n'),
      `${store.id}-daily-closing-${summary.date}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  const handleDownloadJson = () => {
    const payload = {
      store: storeName,
      gstin: store.gstin,
      date: summary.date,
      cashAndUpiCollectedInr: summary.cashCollectedToday,
      newCreditIssuedInr: summary.newCreditIssued,
      creditRecoveredInr: summary.creditRecovered,
      lowStockReorderList: summary.lowStockItems.map((i) => ({
        sku: i.sku,
        name: lang === 'hi' ? i.nameHi : i.name,
        inStock: i.inStock,
        reorderPoint: i.reorderPoint,
        unitBuyPriceInr: i.buyPrice,
      })),
    };
    downloadTextFile(
      JSON.stringify(payload, null, 2),
      `${store.id}-daily-closing-${summary.date}.json`,
      'application/json;charset=utf-8'
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-closing-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print-only-sheet"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#DDD6CB] bg-white shadow-2xl print-only-sheet"
      >
        <div className="no-print flex items-center justify-between border-b border-[#DDD6CB] bg-[#F7F5F0] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ClipboardList
              className="w-4 h-4 text-[#14532D]"
              aria-hidden="true"
              focusable="false"
            />
            <h2 id="daily-closing-title" className="text-sm font-bold text-[#1C1917]">
              {t('closingModalTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeBtn')}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-[#44403C] hover:bg-[#EAE5DC]"
          >
            <X className="w-4 h-4" aria-hidden="true" focusable="false" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex items-start justify-between gap-3 border-b border-[#EAE5DC] pb-3">
            <div>
              <div className="text-base font-bold text-[#1C1917]">{storeName}</div>
              <div className="text-xs text-[#57534E]">{storeArea}</div>
            </div>
            <div className="text-right font-mono text-xs text-[#57534E]">
              <div>{summary.date}</div>
              <div>GSTIN: {store.gstin}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border border-[#DDD6CB] bg-[#FAF9F6] p-3.5">
              <div className="text-[11px] font-semibold text-[#57534E]">
                {t('closingCollectedLabel')}
              </div>
              <div className="mt-1 text-lg font-mono font-bold text-[#14532D] tabular-nums">
                {formatINR(summary.cashCollectedToday)}
              </div>
            </div>
            <div className="rounded-lg border border-[#DDD6CB] bg-[#FAF9F6] p-3.5">
              <div className="text-[11px] font-semibold text-[#57534E]">
                {t('closingNewCreditLabel')}
              </div>
              <div className="mt-1 text-lg font-mono font-bold text-[#991B1B] tabular-nums">
                {formatINR(summary.newCreditIssued)}
              </div>
            </div>
            <div className="rounded-lg border border-[#DDD6CB] bg-[#FAF9F6] p-3.5">
              <div className="text-[11px] font-semibold text-[#57534E]">
                {t('closingCreditRecoveredLabel')}
              </div>
              <div className="mt-1 text-lg font-mono font-bold text-[#14532D] tabular-nums">
                {formatINR(summary.creditRecovered)}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold text-[#1C1917]">
              {t('closingLowStockLabel')} ({summary.lowStockItems.length})
            </h3>
            {summary.lowStockItems.length === 0 ? (
              <div className="rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-3.5 py-3 text-xs text-[#57534E]">
                {t('closingAllStockOk')}
              </div>
            ) : (
              <div className="divide-y divide-[#EAE5DC] rounded-md border border-[#DDD6CB] bg-white">
                {summary.lowStockItems.map((item) => {
                  const orderQty = Math.max(1, item.reorderPoint * 2 - item.inStock);
                  return (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#1C1917] truncate">
                          {lang === 'hi' ? item.nameHi : item.name}
                        </div>
                        <div className="text-[11px] text-[#57534E] font-mono">
                          {item.inStock} / {item.reorderPoint}{' '}
                          {lang === 'hi' ? item.unitHi : item.unit}
                        </div>
                      </div>
                      <div className="text-right font-mono shrink-0 tabular-nums">
                        <div className="font-bold text-[#991B1B]">
                          +{orderQty} {lang === 'hi' ? item.unitHi : item.unit}
                        </div>
                        <div className="text-[11px] text-[#57534E]">
                          {formatINR(orderQty * item.buyPrice)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="no-print flex flex-wrap gap-2 pt-2 border-t border-[#EAE5DC]">
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
              {t('closingDownloadCsvBtn')}
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
            >
              <Download
                className="w-3.5 h-3.5 text-[#14532D]"
                aria-hidden="true"
                focusable="false"
              />
              {t('closingDownloadJsonBtn')}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
            >
              <Printer
                className="w-3.5 h-3.5 text-[#14532D]"
                aria-hidden="true"
                focusable="false"
              />
              {t('closingPrintBtn')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
