import { AlertTriangle, Check, FileText, Loader2, Plus, Trash2, WifiOff } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type {
  ExtractedBill,
  ExtractedBillLineItem,
  InventoryItem,
} from '../../types/domain';
import { formatINR } from '../../utils/formatters';
import { findMatchingInventoryItem } from '../../utils/ledgerEngine';

export interface BillVerificationTableProps {
  /** Current store inventory for wholesale cost-hike comparison. */
  inventory: InventoryItem[];
  /** Extracted supplier invoice awaiting merchant review. */
  bill: ExtractedBill | null;
  /** Recomputed invoice grand total including GST. */
  verifiedTotal: number;
  /** Whether Gemini Vision OCR is actively running. */
  isScanning: boolean;
  /** Localized scanning or validation error message. */
  billError: string;
  /** Localized offline queue notice. */
  billOfflineNotice: string;
  /** Updates top-level bill metadata fields. */
  onUpdateBillMeta: (patch: Partial<ExtractedBill>) => void;
  /** Updates a single line item row. */
  onUpdateLineItem: (id: string, patch: Partial<ExtractedBillLineItem>) => void;
  /** Deletes a single line item row. */
  onRemoveLineItem: (id: string) => void;
  /** Appends an empty editable line item row. */
  onAddLineItem: () => void;
  /** Discards the current extracted bill. */
  onCancel: () => void;
  /** Commits the verified supplier bill to inventory and GSTR-2B. */
  onPostBill: () => void;
}

/**
 * Editable supplier invoice line-item verification table with semantic headers,
 * screen-reader caption, and wholesale cost-hike alerts.
 */
export function BillVerificationTable({
  inventory,
  bill,
  verifiedTotal,
  isScanning,
  billError,
  billOfflineNotice,
  onUpdateBillMeta,
  onUpdateLineItem,
  onRemoveLineItem,
  onAddLineItem,
  onCancel,
  onPostBill,
}: BillVerificationTableProps) {
  const { t } = useTranslation();

  return (
    <div
      aria-busy={isScanning}
      className="xl:col-span-8 rounded-lg border border-[#DDD6CB] bg-white overflow-hidden shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
    >
      <div className="border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-3">
        <h2 className="text-sm font-bold text-[#1C1917]">{t('verificationTableTitle')}</h2>
        <p className="text-xs text-[#44403C] mt-0.5">{t('verificationTableSub')}</p>
      </div>

      <div className="p-4">
        {billOfflineNotice && (
          <div className="mb-3 rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs font-medium text-[#92400E] flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" focusable="false" />
            <span>{billOfflineNotice}</span>
          </div>
        )}

        {billError && (
          <div
            role="alert"
            className="mb-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-medium text-[#991B1B]"
          >
            {billError}
          </div>
        )}

        {isScanning ? (
          <div className="py-16 text-center space-y-2.5">
            <Loader2
              className="w-7 h-7 text-[#14532D] animate-spin mx-auto"
              aria-hidden="true"
              focusable="false"
            />
            <div className="text-sm font-bold text-[#1C1917]">{t('scanningBillHeading')}</div>
            <p className="text-xs text-[#57534E] max-w-md mx-auto">{t('scanningBillSub')}</p>
          </div>
        ) : !bill ? (
          <div className="py-16 text-center space-y-2">
            <FileText
              className="w-8 h-8 text-[#A8A29E] mx-auto"
              aria-hidden="true"
              focusable="false"
            />
            <div className="text-sm font-bold text-[#1C1917]">{t('noBillYetTitle')}</div>
            <p className="text-xs text-[#57534E] max-w-md mx-auto">{t('noBillYetSub')}</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="bill-supplier"
                  className="block text-[11px] font-semibold text-[#57534E] mb-1"
                >
                  {t('supplierNameLabel')}
                </label>
                <input
                  id="bill-supplier"
                  type="text"
                  value={bill.supplierName}
                  onChange={(e) => onUpdateBillMeta({ supplierName: e.target.value })}
                  className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5 text-xs font-semibold text-[#1C1917]"
                />
              </div>
              <div>
                <label
                  htmlFor="bill-invoice-no"
                  className="block text-[11px] font-semibold text-[#57534E] mb-1"
                >
                  {t('invoiceNoLabel')}
                </label>
                <input
                  id="bill-invoice-no"
                  type="text"
                  value={bill.invoiceNumber}
                  onChange={(e) => onUpdateBillMeta({ invoiceNumber: e.target.value })}
                  className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5 text-xs font-mono text-[#1C1917]"
                />
              </div>
              <div>
                <label
                  htmlFor="bill-date"
                  className="block text-[11px] font-semibold text-[#57534E] mb-1"
                >
                  {t('billDateLabel')}
                </label>
                <input
                  id="bill-date"
                  type="date"
                  value={bill.billDate}
                  onChange={(e) => onUpdateBillMeta({ billDate: e.target.value })}
                  className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5 text-xs font-mono text-[#1C1917]"
                />
              </div>
            </div>

            <div className="overflow-x-auto border border-[#DDD6CB] rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <caption className="sr-only">{t('tableCaptionBillItems')}</caption>
                <thead>
                  <tr className="border-b border-[#DDD6CB] bg-[#F7F5F0] text-[#57534E] font-semibold">
                    <th scope="col" className="py-2 px-2.5">
                      {t('colItemName')}
                    </th>
                    <th scope="col" className="py-2 px-1.5 w-16">
                      {t('colQty')}
                    </th>
                    <th scope="col" className="py-2 px-1.5 w-16">
                      {t('colUnit')}
                    </th>
                    <th scope="col" className="py-2 px-1.5 w-20">
                      {t('colCost')}
                    </th>
                    <th scope="col" className="py-2 px-1.5 w-20">
                      {t('colSell')}
                    </th>
                    <th scope="col" className="py-2 px-1.5 w-16">
                      {t('colGst')}
                    </th>
                    <th scope="col" className="py-2 px-1.5 w-8">
                      <span className="sr-only">{t('colAction')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE5DC]">
                  {bill.lineItems.map((line) => {
                    const existing = findMatchingInventoryItem(inventory, line.name);
                    const costHike =
                      existing && line.costPrice > existing.buyPrice
                        ? line.costPrice - existing.buyPrice
                        : 0;
                    return (
                      <tr key={line.id}>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            aria-label={t('colItemName')}
                            value={line.name}
                            onChange={(e) => onUpdateLineItem(line.id, { name: e.target.value })}
                            className="w-full min-w-[150px] rounded border border-[#DDD6CB] px-2 py-1 text-xs text-[#1C1917]"
                          />
                          {costHike > 0 && (
                            <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#92400E]">
                              <AlertTriangle
                                className="w-3 h-3"
                                aria-hidden="true"
                                focusable="false"
                              />
                              {t('costIncreaseAlert')} +₹{costHike}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-1">
                          <input
                            type="number"
                            min={1}
                            aria-label={t('colQty')}
                            value={line.qty}
                            onChange={(e) =>
                              onUpdateLineItem(line.id, {
                                qty: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-14 rounded border border-[#DDD6CB] px-1.5 py-1 text-xs font-mono text-right"
                          />
                        </td>
                        <td className="py-2 px-1">
                          <input
                            type="text"
                            aria-label={t('colUnit')}
                            value={line.unit}
                            onChange={(e) => onUpdateLineItem(line.id, { unit: e.target.value })}
                            className="w-14 rounded border border-[#DDD6CB] px-1.5 py-1 text-xs"
                          />
                        </td>
                        <td className="py-2 px-1">
                          <input
                            type="number"
                            min={0}
                            aria-label={t('colCost')}
                            value={line.costPrice}
                            onChange={(e) =>
                              onUpdateLineItem(line.id, {
                                costPrice: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-16 rounded border border-[#DDD6CB] px-1.5 py-1 text-xs font-mono text-right"
                          />
                        </td>
                        <td className="py-2 px-1">
                          <input
                            type="number"
                            min={0}
                            aria-label={t('colSell')}
                            value={line.suggestedSellingPrice}
                            onChange={(e) =>
                              onUpdateLineItem(line.id, {
                                suggestedSellingPrice: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-16 rounded border border-[#DDD6CB] px-1.5 py-1 text-xs font-mono text-right"
                          />
                        </td>
                        <td className="py-2 px-1">
                          <select
                            aria-label={t('colGst')}
                            value={line.gstPercent}
                            onChange={(e) =>
                              onUpdateLineItem(line.id, { gstPercent: Number(e.target.value) })
                            }
                            className="w-14 rounded border border-[#DDD6CB] px-1 py-1 text-xs font-mono bg-white"
                          >
                            {[0, 5, 12, 18, 28].map((r) => (
                              <option key={r} value={r}>
                                {r}%
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-1 text-center">
                          <button
                            type="button"
                            onClick={() => onRemoveLineItem(line.id)}
                            aria-label="Remove line item"
                            className="p-1 rounded text-[#57534E] hover:text-[#991B1B] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={onAddLineItem}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                {t('addLineItemBtn')}
              </button>

              <div className="flex flex-wrap items-center gap-4">
                <div className="text-right">
                  <div className="text-[11px] text-[#57534E]">{t('verifiedGrandTotal')}</div>
                  <div className="text-lg font-mono font-bold text-[#14532D] tabular-nums">
                    {formatINR(verifiedTotal)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onCancel}
                    className="rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-xs font-semibold text-[#44403C] hover:bg-[#F7F5F0]"
                  >
                    {t('cancelBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={onPostBill}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                    {t('postToInventoryBtn')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
