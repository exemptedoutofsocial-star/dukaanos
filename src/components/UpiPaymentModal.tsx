import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { MAX_UPI_INR } from '../constants/config';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useTranslation } from '../i18n/useTranslation';
import { buildNpciUpiUri, generateUpiQrDataUrl, isValidUpiVpa } from '../services/upiService';
import type { CustomerAccount, StoreProfile } from '../types/domain';
import type { PrintableReceiptData } from './PaymentReceiptModal';
import { DirectUpiPanel } from './upi/DirectUpiPanel';
import { PayUDemoPanel } from './upi/PayUDemoPanel';

export interface UpiPaymentModalProps {
  /** Controls modal visibility. */
  isOpen: boolean;
  /** Closes the modal. */
  onClose: () => void;
  /** Active store profile. */
  store: StoreProfile;
  /** Optional customer for credit balance collection. */
  customer?: CustomerAccount | null;
  /** Optional pre-filled amount override. */
  defaultAmount?: number;
  /** Updates store's UPI VPA. */
  onUpdateStoreVpa: (newVpa: string) => void;
  /** Records a confirmed UPI payment settlement. */
  onPaymentConfirmed: (payload: {
    customerId?: string;
    amount: number;
    utr: string;
    note: string;
  }) => void;
  /** Opens the printable receipt sheet. */
  onOpenPrintableReceipt?: (receipt: PrintableReceiptData) => void;
}

/**
 * Side-by-side NPCI Direct UPI QR & PayU Sandbox UPI collection modal with
 * WCAG 2.1 AA focus trapping and live QR regeneration.
 */
export function UpiPaymentModal({
  isOpen,
  onClose,
  store,
  customer,
  defaultAmount,
  onUpdateStoreVpa,
  onPaymentConfirmed,
  onOpenPrintableReceipt,
}: UpiPaymentModalProps) {
  const { t, lang } = useTranslation();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, isOpen, onClose);

  const modalKey = `${isOpen ? 'open' : 'closed'}:${customer?.id ?? 'counter'}:${defaultAmount ?? ''}:${lang}:${store.id}`;
  const defaultAmtStr = String(
    defaultAmount !== undefined
      ? defaultAmount
      : customer && customer.pendingBalance > 0
      ? customer.pendingBalance
      : 500
  );
  const custLabel = customer ? (lang === 'hi' ? customer.nameHi : customer.name) : '';
  const defaultNoteStr = custLabel
    ? lang === 'hi'
      ? `${custLabel} — बकाया भुगतान`
      : `Credit settlement - ${custLabel}`
    : lang === 'hi'
    ? `${store.nameHi} भुगतान`
    : `${store.name} counter payment`;

  const [inputsState, setInputsState] = useState<{
    key: string;
    amount: string;
    note: string;
  }>({ key: modalKey, amount: defaultAmtStr, note: defaultNoteStr });

  const amountInput = inputsState.key === modalKey ? inputsState.amount : defaultAmtStr;
  const noteInput = inputsState.key === modalKey ? inputsState.note : defaultNoteStr;
  const setAmountInput = (amount: string) =>
    setInputsState({ key: modalKey, amount, note: noteInput });
  const setNoteInput = (note: string) =>
    setInputsState({ key: modalKey, amount: amountInput, note });

  const numericAmount = Number(amountInput) || 0;

  const upiUri = useMemo(() => {
    if (!isOpen || !isValidUpiVpa(store.upiId) || numericAmount <= 0 || numericAmount > MAX_UPI_INR) {
      return '';
    }
    try {
      return buildNpciUpiUri({
        merchantVpa: store.upiId,
        merchantName: store.name,
        amount: numericAmount,
        note: noteInput || 'Store Payment',
      }).uri;
    } catch {
      return '';
    }
  }, [isOpen, store.upiId, store.name, numericAmount, noteInput]);

  const [qrState, setQrState] = useState<{ uri: string; dataUrl: string }>({
    uri: '',
    dataUrl: '',
  });
  const qrDataUrl = qrState.uri === upiUri ? qrState.dataUrl : '';

  useEffect(() => {
    if (!upiUri) return;
    let cancelled = false;
    void generateUpiQrDataUrl(upiUri, 196).then((url) => {
      if (!cancelled) setQrState({ uri: upiUri, dataUrl: url });
    });
    return () => {
      cancelled = true;
    };
  }, [upiUri]);

  if (!isOpen) return null;

  const customerDisplayName = customer
    ? lang === 'hi'
      ? customer.nameHi
      : customer.name
    : lang === 'hi'
    ? 'काउंटर ग्राहक'
    : 'Walk-in Counter Customer';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upi-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-5 overflow-y-auto"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-4xl rounded-lg border border-[#DDD6CB] bg-white shadow-xl overflow-hidden my-auto"
      >
        <div className="flex items-center justify-between border-b border-[#DDD6CB] bg-[#F7F5F0] px-5 py-3.5">
          <div>
            <h2 id="upi-modal-title" className="text-base font-bold text-[#1C1917]">
              {t('upiModalTitle')}
            </h2>
            <p className="text-xs text-[#44403C]">
              {customerDisplayName} · {lang === 'hi' ? store.nameHi : store.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeBtn')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[#44403C] hover:bg-[#EAE5DC]"
          >
            <X className="w-4 h-4" aria-hidden="true" focusable="false" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-md border border-[#DDD6CB] bg-[#FAF9F6] p-3.5">
            <div>
              <label htmlFor="upi-amount" className="block text-xs font-semibold text-[#1C1917] mb-1">
                {t('amountInrLabel')}
              </label>
              <input
                id="upi-amount"
                type="number"
                min={1}
                max={MAX_UPI_INR}
                step="1"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-sm font-mono font-bold text-[#14532D]"
              />
            </div>
            <div>
              <label htmlFor="upi-note" className="block text-xs font-semibold text-[#1C1917] mb-1">
                {t('paymentNoteLabel')}
              </label>
              <input
                id="upi-note"
                type="text"
                maxLength={80}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                className="w-full rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-sm text-[#1C1917]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <DirectUpiPanel
              store={store}
              customer={customer}
              numericAmount={numericAmount}
              noteInput={noteInput}
              qrDataUrl={qrDataUrl}
              upiUri={upiUri}
              onUpdateStoreVpa={onUpdateStoreVpa}
              onPaymentConfirmed={onPaymentConfirmed}
              onOpenPrintableReceipt={onOpenPrintableReceipt}
              onClose={onClose}
            />
            <PayUDemoPanel
              store={store}
              customer={customer}
              numericAmount={numericAmount}
              noteInput={noteInput}
              onPaymentConfirmed={onPaymentConfirmed}
              onOpenPrintableReceipt={onOpenPrintableReceipt}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
