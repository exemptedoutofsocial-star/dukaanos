import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Loader2,
  Printer,
} from 'lucide-react';
import { MAX_UPI_INR } from '../../constants/config';
import { useTranslation } from '../../i18n/useTranslation';
import {
  downloadGstPaymentReceipt,
  executePayUSandboxCollect,
  generatePayUTxnId,
} from '../../services/payuService';
import { isValidUpiVpa } from '../../services/upiService';
import type { CustomerAccount, PayUReceipt, StoreProfile } from '../../types/domain';
import { formatINR } from '../../utils/formatters';
import type { PrintableReceiptData } from '../PaymentReceiptModal';

export interface PayUDemoPanelProps {
  /** Active store workspace profile. */
  store: StoreProfile;
  /** Optional customer account being collected from. */
  customer?: CustomerAccount | null;
  /** Parsed numeric INR amount. */
  numericAmount: number;
  /** Payment description note. */
  noteInput: string;
  /** Records confirmed PayU UPI settlement to live ledger. */
  onPaymentConfirmed: (payload: {
    customerId?: string;
    amount: number;
    utr: string;
    note: string;
  }) => void;
  /** Opens printable receipt dialog. */
  onOpenPrintableReceipt?: (receipt: PrintableReceiptData) => void;
}

/**
 * Built-in PayU UPI Collect Sandbox simulator panel supporting `success@upi`,
 * `pending@upi`, and `failure@upi` test VPAs without requiring external API keys.
 */
export function PayUDemoPanel({
  store,
  customer,
  numericAmount,
  noteInput,
  onPaymentConfirmed,
  onOpenPrintableReceipt,
}: PayUDemoPanelProps) {
  const { t, lang } = useTranslation();
  const [customerVpa, setCustomerVpa] = useState('success@upi');
  const [payuLoading, setPayuLoading] = useState(false);
  const [payuError, setPayuError] = useState('');
  const [payuReceipt, setPayuReceipt] = useState<PayUReceipt | null>(null);

  const payuPresets = [
    {
      vpa: 'success@upi',
      label: lang === 'hi' ? 'सफल' : 'Instant Success',
      tone: 'text-[#14532D] border-[#BBF7D0] bg-[#ECFDF5]',
    },
    {
      vpa: 'pending@upi',
      label: lang === 'hi' ? 'लंबित' : 'Bank Pending',
      tone: 'text-[#92400E] border-[#FDE68A] bg-[#FFFBEB]',
    },
    {
      vpa: 'failure@upi',
      label: lang === 'hi' ? 'असफल' : 'Declined',
      tone: 'text-[#991B1B] border-[#FECACA] bg-[#FEF2F2]',
    },
  ] as const;

  const handlePayUDemoCollect = async () => {
    setPayuError('');
    setPayuReceipt(null);

    if (!isValidUpiVpa(customerVpa)) {
      setPayuError(
        lang === 'hi'
          ? 'मान्य ग्राहक यूपीआई आईडी दर्ज करें (जैसे success@upi, failure@upi, pending@upi)।'
          : 'Enter a valid customer UPI VPA (e.g. success@upi, failure@upi, pending@upi).'
      );
      return;
    }
    if (numericAmount <= 0 || numericAmount > MAX_UPI_INR) {
      setPayuError(
        lang === 'hi'
          ? 'राशि ₹1 से ₹1,00,000 के बीच होनी चाहिए।'
          : 'Amount must be between ₹1 and ₹1,00,000.'
      );
      return;
    }

    setPayuLoading(true);
    try {
      const txnid = generatePayUTxnId();
      const receipt = await executePayUSandboxCollect({
        amount: numericAmount,
        vpa: customerVpa.trim(),
        customerName: customer
          ? lang === 'hi'
            ? customer.nameHi
            : customer.name
          : lang === 'hi'
          ? 'काउंटर ग्राहक'
          : 'Counter Customer',
        storeName: lang === 'hi' ? store.nameHi : store.name,
        storeGstin: store.gstin,
        txnid,
      });
      setPayuReceipt(receipt);

      if (receipt.status === 'success') {
        onPaymentConfirmed({
          customerId: customer?.id,
          amount: receipt.amount,
          utr: receipt.utr,
          note: `PayU UPI Demo (${receipt.vpa}) · ${receipt.txnid}`,
        });
      }
    } catch (err) {
      setPayuError(err instanceof Error ? err.message : 'PayU demo request failed');
    } finally {
      setPayuLoading(false);
    }
  };

  return (
    <section
      aria-labelledby="panel-payu-demo-heading"
      aria-busy={payuLoading}
      className="rounded-lg border border-[#DDD6CB] bg-white overflow-hidden flex flex-col"
    >
      <div className="border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-[#14532D]" aria-hidden="true" focusable="false" />
          <h3 id="panel-payu-demo-heading" className="text-xs font-bold text-[#1C1917]">
            {t('upiTabPayU')}
          </h3>
        </div>
        <span className="rounded bg-[#ECFDF5] border border-[#BBF7D0] px-2 py-0.5 text-[10px] font-mono font-semibold text-[#14532D]">
          {t('noApiKeyNeededBadge')}
        </span>
      </div>

      <div className="p-4 space-y-3.5">
        <p className="text-xs text-[#57534E]">{t('payuInfoText')}</p>

        <div className="space-y-2">
          <label htmlFor="payu-vpa" className="block text-xs font-semibold text-[#1C1917]">
            {t('customerVpaLabel')}
          </label>
          <input
            id="payu-vpa"
            type="text"
            value={customerVpa}
            onChange={(e) => setCustomerVpa(e.target.value)}
            placeholder="success@upi"
            className="w-full rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-sm font-mono text-[#1C1917]"
          />
          <div className="grid grid-cols-3 gap-1.5">
            {payuPresets.map((preset) => {
              const active = customerVpa === preset.vpa;
              return (
                <button
                  key={preset.vpa}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCustomerVpa(preset.vpa)}
                  className={`rounded-md border px-2 py-1.5 text-left transition-colors ${
                    active
                      ? `${preset.tone} ring-1 ring-current`
                      : 'border-[#DDD6CB] bg-white text-[#44403C] hover:bg-[#F7F5F0]'
                  }`}
                >
                  <div className="text-[11px] font-mono font-bold truncate">{preset.vpa}</div>
                  <div className="text-[10px] opacity-85 truncate">{preset.label}</div>
                </button>
              );
            })}
          </div>
        </div>

        {payuError && (
          <div
            role="alert"
            className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-xs font-medium text-[#991B1B]"
          >
            {payuError}
          </div>
        )}

        <button
          type="button"
          onClick={() => void handlePayUDemoCollect()}
          disabled={payuLoading || numericAmount <= 0}
          className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
        >
          {payuLoading && (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" focusable="false" />
          )}
          <span>{payuLoading ? t('processingPayuBtn') : t('initiatePayuBtn')}</span>
        </button>

        {payuReceipt && (
          <div
            className={`rounded-md border p-3.5 space-y-2 ${
              payuReceipt.status === 'success'
                ? 'border-[#BBF7D0] bg-[#ECFDF5]'
                : payuReceipt.status === 'failure'
                ? 'border-[#FECACA] bg-[#FEF2F2]'
                : 'border-[#FDE68A] bg-[#FFFBEB]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-xs">
                {payuReceipt.status === 'success' && (
                  <CheckCircle2
                    className="w-4 h-4 text-[#14532D]"
                    aria-hidden="true"
                    focusable="false"
                  />
                )}
                {payuReceipt.status === 'failure' && (
                  <AlertTriangle
                    className="w-4 h-4 text-[#991B1B]"
                    aria-hidden="true"
                    focusable="false"
                  />
                )}
                {payuReceipt.status === 'pending' && (
                  <Clock className="w-4 h-4 text-[#92400E]" aria-hidden="true" focusable="false" />
                )}
                <span className="text-[#1C1917]">
                  {t('receiptTitle')} — {payuReceipt.status.toUpperCase()}
                </span>
              </div>
              <span className="font-mono text-xs font-bold text-[#1C1917] tabular-nums">
                {formatINR(payuReceipt.amount, true)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-[#44403C] font-mono">
              <div className="truncate">Txn: {payuReceipt.txnid}</div>
              <div className="truncate">UTR: {payuReceipt.utr}</div>
              <div className="truncate">PayU: {payuReceipt.mihpayid}</div>
              <div className="truncate">VPA: {payuReceipt.vpa}</div>
            </div>
            <div className="pt-1 flex flex-wrap gap-2">
              {onOpenPrintableReceipt && payuReceipt.status === 'success' && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenPrintableReceipt({
                      receiptNumber: payuReceipt.txnid,
                      timestamp: payuReceipt.timestamp,
                      customerName: payuReceipt.customerName,
                      paymentMode: 'PayU UPI',
                      utr: payuReceipt.utr,
                      description: noteInput || t('upiTabPayU'),
                      amount: payuReceipt.amount,
                      status: 'PAID',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0F3D21]"
                >
                  <Printer className="w-3 h-3" aria-hidden="true" focusable="false" />
                  {t('printReceiptBtn')}
                </button>
              )}
              <button
                type="button"
                onClick={() => downloadGstPaymentReceipt(payuReceipt)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#14532D] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#14532D] hover:bg-[#F7F5F0]"
              >
                <Download className="w-3 h-3" aria-hidden="true" focusable="false" />
                {t('downloadReceiptBtn')}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
