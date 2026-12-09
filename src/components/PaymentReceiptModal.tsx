import { useEffect, useRef } from 'react';
import { CheckCircle2, Download, Printer, X } from 'lucide-react';
import type { StoreProfile } from '../types/domain';
import { useTranslation } from '../i18n/useTranslation';
import { formatINR } from '../utils/formatters';
import { downloadTextFile } from '../utils/formatters';

export interface PrintableReceiptData {
  receiptNumber: string;
  timestamp: string;
  customerName: string;
  paymentMode: 'UPI QR' | 'PayU UPI' | 'CASH';
  utr: string;
  description: string;
  amount: number;
  status: 'PAID' | 'PENDING' | 'FAILED';
}

interface PaymentReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  store: StoreProfile;
  receipt: PrintableReceiptData | null;
}

export function PaymentReceiptModal({
  isOpen,
  onClose,
  store,
  receipt,
}: PaymentReceiptModalProps) {
  const { t, lang } = useTranslation();
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen || !receipt) return null;

  const storeName = lang === 'hi' ? store.nameHi : store.name;
  const storeArea = lang === 'hi' ? store.areaHi : store.area;
  const formattedDate = new Date(receipt.timestamp).toLocaleString(
    lang === 'hi' ? 'hi-IN' : 'en-IN',
    { dateStyle: 'medium', timeStyle: 'short' }
  );

  const handleDownloadTxt = () => {
    const lines = [
      '============================================',
      `           ${storeName.toUpperCase()}`,
      `           ${storeArea}`,
      `           GSTIN: ${store.gstin}`,
      `           UPI ID: ${store.upiId}`,
      '============================================',
      `${t('receiptNoLabel')}: ${receipt.receiptNumber}`,
      `${t('receiptDateLabel')}: ${formattedDate}`,
      `${t('receiptCustomerLabel')}: ${receipt.customerName}`,
      `${t('receiptModeLabel')}: ${receipt.paymentMode}`,
      `${t('receiptUtrLabel')}: ${receipt.utr || 'N/A'}`,
      '--------------------------------------------',
      `${t('receiptItemizedLabel')}: ${receipt.description}`,
      `${t('receiptTotalLabel')}: ${formatINR(receipt.amount, true)}`,
      '============================================',
      t('receiptVerifiedFooter'),
    ];
    downloadTextFile(
      lines.join('\n'),
      `receipt-${receipt.receiptNumber}.txt`,
      'text/plain;charset=utf-8'
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="printable-receipt-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print-only-sheet"
    >
      <div className="w-full max-w-md rounded-xl border border-[#DDD6CB] bg-white shadow-2xl overflow-hidden print-only-sheet">
        {/* Modal Header (hidden on print) */}
        <div className="no-print flex items-center justify-between border-b border-[#DDD6CB] bg-[#F7F5F0] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
            <h2 id="printable-receipt-title" className="text-sm font-bold text-[#1C1917]">
              {t('receiptModalTitle')}
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={t('closeBtn')}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-[#44403C] hover:bg-[#EAE5DC]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-6 space-y-4">
          <div className="text-center border-b border-dashed border-[#DDD6CB] pb-4">
            <div className="text-base font-bold text-[#1C1917]">{storeName}</div>
            <div className="text-xs text-[#57534E] mt-0.5">{storeArea}</div>
            <div className="text-[11px] font-mono text-[#57534E] mt-1">
              GSTIN: {store.gstin} · {store.upiId}
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
            <div>
              <dt className="text-[#78716C]">{t('receiptNoLabel')}</dt>
              <dd className="font-mono font-semibold text-[#1C1917] mt-0.5">
                {receipt.receiptNumber}
              </dd>
            </div>
            <div className="text-right">
              <dt className="text-[#78716C]">{t('receiptDateLabel')}</dt>
              <dd className="font-mono text-[#1C1917] mt-0.5">{formattedDate}</dd>
            </div>
            <div>
              <dt className="text-[#78716C]">{t('receiptCustomerLabel')}</dt>
              <dd className="font-semibold text-[#1C1917] mt-0.5">{receipt.customerName}</dd>
            </div>
            <div className="text-right">
              <dt className="text-[#78716C]">{t('receiptModeLabel')}</dt>
              <dd className="font-semibold text-[#14532D] mt-0.5">{receipt.paymentMode}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[#78716C]">{t('receiptUtrLabel')}</dt>
              <dd className="font-mono text-[#1C1917] mt-0.5 break-all">{receipt.utr || '—'}</dd>
            </div>
          </dl>

          <div className="border-t border-b border-dashed border-[#DDD6CB] py-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#44403C] gap-3">
              <span>{receipt.description}</span>
              <span className="font-mono tabular-nums shrink-0">
                {formatINR(receipt.amount, true)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[#EAE5DC]">
              <span className="text-sm font-bold text-[#1C1917]">{t('receiptTotalLabel')}</span>
              <span className="text-lg font-mono font-bold text-[#14532D] tabular-nums">
                {formatINR(receipt.amount, true)}
              </span>
            </div>
          </div>

          <p className="text-center text-[11px] text-[#78716C]">{t('receiptVerifiedFooter')}</p>

          {/* Actions (hidden when printing) */}
          <div className="no-print flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21]"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              {t('printReceiptBtn')}
            </button>
            <button
              type="button"
              onClick={handleDownloadTxt}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
            >
              <Download className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
              {t('downloadReceiptBtn')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
