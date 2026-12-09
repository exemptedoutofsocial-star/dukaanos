import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Loader2,
  Pencil,
  Printer,
  QrCode,
  Smartphone,
  X,
} from 'lucide-react';
import type { CustomerAccount, PayUReceipt, StoreProfile } from '../types/domain';
import type { PrintableReceiptData } from './PaymentReceiptModal';
import { useTranslation } from '../i18n/useTranslation';
import { formatINR } from '../utils/formatters';
import { buildNpciUpiUri, generateUpiQrDataUrl, isValidUpiVpa } from '../services/upiService';
import {
  downloadGstPaymentReceipt,
  executePayUSandboxCollect,
  generatePayUTxnId,
} from '../services/payuService';
import { isSafeExternalUrl } from '../utils/security';

interface UpiPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  store: StoreProfile;
  customer?: CustomerAccount | null;
  defaultAmount?: number;
  onUpdateStoreVpa: (newVpa: string) => void;
  onPaymentConfirmed: (payload: {
    customerId?: string;
    amount: number;
    utr: string;
    note: string;
  }) => void;
  onOpenPrintableReceipt?: (receipt: PrintableReceiptData) => void;
}

type DemoUpiApp = 'Google Pay' | 'PhonePe' | 'Paytm';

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
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [amountInput, setAmountInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [utrInput, setUtrInput] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [upiUri, setUpiUri] = useState<string>('');
  const [copiedUri, setCopiedUri] = useState(false);

  // Store VPA edit
  const [editingVpa, setEditingVpa] = useState(false);
  const [vpaDraft, setVpaDraft] = useState(store.upiId);
  const [vpaError, setVpaError] = useState('');

  // Left Panel: Direct UPI Demo Simulator
  const [upiSimLoading, setUpiSimLoading] = useState<DemoUpiApp | null>(null);
  const [upiReceipt, setUpiReceipt] = useState<PayUReceipt | null>(null);

  // Right Panel: PayU UPI Built-In Demo (Zero API Key Required)
  const [customerVpa, setCustomerVpa] = useState('success@upi');
  const [payuLoading, setPayuLoading] = useState(false);
  const [payuError, setPayuError] = useState('');
  const [payuReceipt, setPayuReceipt] = useState<PayUReceipt | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const initialAmt =
      defaultAmount !== undefined
        ? defaultAmount
        : customer && customer.pendingBalance > 0
        ? customer.pendingBalance
        : 500;
    setAmountInput(String(initialAmt));
    const custLabel = customer ? (lang === 'hi' ? customer.nameHi : customer.name) : '';
    setNoteInput(
      custLabel
        ? lang === 'hi'
          ? `${custLabel} — बकाया भुगतान`
          : `Credit settlement - ${custLabel}`
        : lang === 'hi'
        ? `${store.nameHi} भुगतान`
        : `${store.name} counter payment`
    );
    setUtrInput('');
    setUpiReceipt(null);
    setUpiSimLoading(null);
    setPayuReceipt(null);
    setPayuError('');
    setVpaDraft(store.upiId);
    setEditingVpa(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, customer?.id, defaultAmount, lang]);

  // Escape key to close & focus restoration (WCAG 2.1 AA dialog compliance)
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

  const numericAmount = Number(amountInput) || 0;

  useEffect(() => {
    if (!isOpen) return;
    if (!isValidUpiVpa(store.upiId) || numericAmount <= 0 || numericAmount > 100000) {
      setQrDataUrl('');
      setUpiUri('');
      return;
    }
    let cancelled = false;
    try {
      const { uri } = buildNpciUpiUri({
        merchantVpa: store.upiId,
        merchantName: store.name,
        amount: numericAmount,
        note: noteInput || 'Store Payment',
      });
      setUpiUri(uri);
      generateUpiQrDataUrl(uri, 196).then((url) => {
        if (!cancelled) setQrDataUrl(url);
      });
    } catch {
      setQrDataUrl('');
      setUpiUri('');
    }
    return () => {
      cancelled = true;
    };
  }, [isOpen, store.upiId, store.name, numericAmount, noteInput]);

  if (!isOpen) return null;

  const handleSaveVpa = () => {
    const trimmed = vpaDraft.trim();
    if (!isValidUpiVpa(trimmed)) {
      setVpaError(
        lang === 'hi'
          ? 'अमान्य यूपीआई आईडी प्रारूप (उदा. store@okhdfcbank)'
          : 'Invalid UPI VPA format (e.g. store@okhdfcbank)'
      );
      return;
    }
    setVpaError('');
    onUpdateStoreVpa(trimmed);
    setEditingVpa(false);
  };

  const handleCopyUri = async () => {
    if (!upiUri) return;
    try {
      await navigator.clipboard.writeText(upiUri);
      setCopiedUri(true);
      setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleSimulateUpiApp = async (appName: DemoUpiApp) => {
    if (numericAmount <= 0 || numericAmount > 100000 || upiSimLoading) return;
    setUpiReceipt(null);
    setUpiSimLoading(appName);

    await new Promise((resolve) => setTimeout(resolve, 650));

    const txnid = `DKUPI${Date.now().toString().slice(-8)}`;
    const utr = `UTR${Date.now().toString().slice(-9)}`;
    const appVpaHandle =
      appName === 'Google Pay' ? 'okaxis' : appName === 'PhonePe' ? 'ybl' : 'paytm';
    const receipt: PayUReceipt = {
      txnid,
      mihpayid: `${appName.replace(/\s+/g, '').toUpperCase()}-${Math.floor(100000 + Math.random() * 899999)}`,
      utr,
      amount: Math.round(numericAmount * 100) / 100,
      vpa: `customer@${appVpaHandle}`,
      customerName: customer
        ? lang === 'hi'
          ? customer.nameHi
          : customer.name
        : lang === 'hi'
        ? 'काउंटर ग्राहक'
        : 'Counter Customer',
      storeName: lang === 'hi' ? store.nameHi : store.name,
      storeGstin: store.gstin,
      status: 'success',
      timestamp: new Date().toISOString(),
      mode: 'NPCI_UPI_DIRECT',
    };

    setUpiReceipt(receipt);
    setUpiSimLoading(null);
    onPaymentConfirmed({
      customerId: customer?.id,
      amount: receipt.amount,
      utr: receipt.utr,
      note: `${appName} UPI Demo · ${receipt.txnid}`,
    });
  };

  const handleConfirmDirectPaid = () => {
    if (numericAmount <= 0) return;
    const utr = utrInput.trim() || `UPI${Date.now().toString().slice(-8)}`;
    onPaymentConfirmed({
      customerId: customer?.id,
      amount: numericAmount,
      utr,
      note: noteInput,
    });
    if (onOpenPrintableReceipt) {
      onOpenPrintableReceipt({
        receiptNumber: `DK-${Date.now().toString().slice(-6)}`,
        timestamp: new Date().toISOString(),
        customerName: customer
          ? lang === 'hi'
            ? customer.nameHi
            : customer.name
          : lang === 'hi'
          ? 'काउंटर ग्राहक'
          : 'Walk-in Counter Customer',
        paymentMode: 'UPI QR',
        utr,
        description: noteInput || (lang === 'hi' ? 'यूपीआई भुगतान' : 'UPI Payment'),
        amount: numericAmount,
        status: 'PAID',
      });
    }
    onClose();
  };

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
    if (numericAmount <= 0 || numericAmount > 100000) {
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

  const customerDisplayName = customer
    ? lang === 'hi'
      ? customer.nameHi
      : customer.name
    : lang === 'hi'
    ? 'काउंटर ग्राहक'
    : 'Walk-in Counter Customer';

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upi-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-4xl rounded-lg border border-[#DDD6CB] bg-white shadow-xl overflow-hidden my-auto">
        {/* Header */}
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
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={t('closeBtn')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[#44403C] hover:bg-[#EAE5DC]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Shared Amount & Payment Note Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-md border border-[#DDD6CB] bg-[#FAF9F6] p-3.5">
            <div>
              <label htmlFor="upi-amount" className="block text-xs font-semibold text-[#1C1917] mb-1">
                {t('amountInrLabel')}
              </label>
              <input
                id="upi-amount"
                type="number"
                min={1}
                max={100000}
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

          {/* Side-by-Side Comparison: Direct UPI Demo vs PayU UPI Demo */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* LEFT PANEL: Direct UPI QR & Customer App Demo */}
            <section
              aria-labelledby="panel-upi-direct-heading"
              className="rounded-lg border border-[#DDD6CB] bg-white overflow-hidden flex flex-col"
            >
              <div className="border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                  <h3 id="panel-upi-direct-heading" className="text-xs font-bold text-[#1C1917]">
                    {t('upiTabDirect')}
                  </h3>
                </div>
                <span className="rounded bg-[#ECFDF5] border border-[#BBF7D0] px-2 py-0.5 text-[10px] font-mono font-semibold text-[#14532D]">
                  {t('noApiKeyNeededBadge')}
                </span>
              </div>

              <div className="p-4 space-y-3.5">
                {/* Merchant VPA */}
                <div className="rounded-md border border-[#EAE5DC] bg-[#FAF9F6] px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                        {t('merchantVpaLabel')}
                      </div>
                      {!editingVpa && (
                        <div className="text-xs font-mono font-semibold text-[#14532D] truncate">
                          {store.upiId}
                        </div>
                      )}
                    </div>
                    {!editingVpa && (
                      <button
                        type="button"
                        onClick={() => setEditingVpa(true)}
                        className="inline-flex items-center gap-1 rounded border border-[#DDD6CB] bg-white px-2 py-1 text-[11px] font-medium text-[#1C1917] hover:bg-[#F7F5F0] shrink-0"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                        <span>{lang === 'hi' ? 'बदलें' : 'Edit'}</span>
                      </button>
                    )}
                  </div>
                  {editingVpa && (
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={vpaDraft}
                        onChange={(e) => setVpaDraft(e.target.value)}
                        aria-label={t('merchantVpaLabel')}
                        placeholder="merchant@okhdfcbank"
                        className="flex-1 rounded border border-[#DDD6CB] bg-white px-2 py-1 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleSaveVpa}
                        className="rounded bg-[#14532D] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                      >
                        {t('saveVpaBtn')}
                      </button>
                    </div>
                  )}
                  {vpaError && <p className="text-[11px] text-[#991B1B] mt-1">{vpaError}</p>}
                </div>

                {/* Live NPCI QR + Deep Link */}
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="shrink-0">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`NPCI UPI QR code for ${formatINR(numericAmount)}`}
                        className="w-36 h-36 rounded border border-[#DDD6CB] bg-white p-1"
                      />
                    ) : (
                      <div className="w-36 h-36 rounded border border-dashed border-[#DDD6CB] flex items-center justify-center text-[11px] text-[#57534E] text-center p-2">
                        {lang === 'hi' ? 'मान्य राशि दर्ज करें' : 'Enter ₹1–₹1,00,000'}
                      </div>
                    )}
                  </div>
                  <div className="flex-1 w-full space-y-2.5">
                    <div>
                      <p className="text-[11px] font-semibold text-[#44403C]">{t('scanQrTitle')}</p>
                      <p className="text-xl font-mono font-bold text-[#14532D] mt-0.5 tabular-nums">
                        {formatINR(numericAmount, true)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {upiUri && isSafeExternalUrl(upiUri) && (
                        <a
                          href={upiUri}
                          className="inline-flex items-center gap-1 rounded-md bg-[#14532D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                        >
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          {t('payViaAppBtn')}
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={handleCopyUri}
                        disabled={!upiUri}
                        className="inline-flex items-center gap-1 rounded-md border border-[#DDD6CB] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0] disabled:opacity-50"
                      >
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        {copiedUri ? t('copiedBtn') : t('copyUpiLinkBtn')}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Interactive UPI App Simulator (One-Click Demo) */}
                <div className="rounded-md border border-[#BBF7D0] bg-[#ECFDF5]/50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                      <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t('simulateUpiHeading')}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['Google Pay', 'PhonePe', 'Paytm'] as const).map((appName) => (
                      <button
                        key={appName}
                        type="button"
                        disabled={Boolean(upiSimLoading) || numericAmount <= 0}
                        onClick={() => handleSimulateUpiApp(appName)}
                        className="rounded-md border border-[#14532D] bg-white px-2 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#14532D] hover:text-white transition-colors disabled:opacity-50"
                      >
                        {upiSimLoading === appName ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin mx-auto" />
                        ) : (
                          appName
                        )}
                      </button>
                    ))}
                  </div>
                  {upiSimLoading && (
                    <p className="text-[11px] font-mono text-[#14532D]">{t('simulatingUpiStep1')}</p>
                  )}
                </div>

                {/* Direct UPI Demo Receipt */}
                {upiReceipt && (
                  <div className="rounded-md border border-[#BBF7D0] bg-[#ECFDF5] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{t('receiptTitle')} — UPI</span>
                      </div>
                      <span className="font-mono text-xs font-bold text-[#1C1917] tabular-nums">
                        {formatINR(upiReceipt.amount, true)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px] font-mono text-[#44403C]">
                      <div>UTR: {upiReceipt.utr}</div>
                      <div>Txn: {upiReceipt.txnid}</div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {onOpenPrintableReceipt && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPrintableReceipt({
                              receiptNumber: upiReceipt.txnid,
                              timestamp: upiReceipt.timestamp,
                              customerName: upiReceipt.customerName,
                              paymentMode: 'UPI QR',
                              utr: upiReceipt.utr,
                              description: noteInput || t('upiTabDirect'),
                              amount: upiReceipt.amount,
                              status: 'PAID',
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded bg-[#14532D] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0F3D21]"
                        >
                          <Printer className="w-3 h-3" aria-hidden="true" />
                          {t('printReceiptBtn')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => downloadGstPaymentReceipt(upiReceipt)}
                        className="inline-flex items-center gap-1.5 rounded border border-[#14532D] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14532D] hover:bg-[#F7F5F0]"
                      >
                        <Download className="w-3 h-3" aria-hidden="true" />
                        {t('downloadReceiptBtn')}
                      </button>
                    </div>
                  </div>
                )}

                {/* Manual UTR Confirmation */}
                <div className="pt-2 border-t border-[#EAE5DC] flex gap-2">
                  <input
                    id="upi-utr"
                    type="text"
                    value={utrInput}
                    onChange={(e) => setUtrInput(e.target.value)}
                    aria-label={t('markPaidUtrLabel')}
                    placeholder={t('markPaidUtrLabel')}
                    className="flex-1 rounded-md border border-[#DDD6CB] bg-white px-2.5 py-1.5 text-xs font-mono text-[#1C1917]"
                  />
                  <button
                    type="button"
                    onClick={handleConfirmDirectPaid}
                    disabled={numericAmount <= 0}
                    className="rounded-md bg-[#1C1917] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#44403C] disabled:opacity-50 shrink-0"
                  >
                    {t('confirmUpiPaidBtn')}
                  </button>
                </div>
              </div>
            </section>

            {/* RIGHT PANEL: Built-In PayU UPI Checkout Demo (Zero API Key Needed) */}
            <section
              aria-labelledby="panel-payu-demo-heading"
              className="rounded-lg border border-[#DDD6CB] bg-white overflow-hidden flex flex-col"
            >
              <div className="border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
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

                {/* Customer VPA + 1-Click Scenario Chips */}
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
                  <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-xs font-medium text-[#991B1B]">
                    {payuError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handlePayUDemoCollect}
                  disabled={payuLoading || numericAmount <= 0}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
                >
                  {payuLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{payuLoading ? t('processingPayuBtn') : t('initiatePayuBtn')}</span>
                </button>

                {/* PayU Demo Receipt */}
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
                          <CheckCircle2 className="w-4 h-4 text-[#14532D]" />
                        )}
                        {payuReceipt.status === 'failure' && (
                          <AlertTriangle className="w-4 h-4 text-[#991B1B]" />
                        )}
                        {payuReceipt.status === 'pending' && (
                          <Clock className="w-4 h-4 text-[#92400E]" />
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
                          <Printer className="w-3 h-3" aria-hidden="true" />
                          {t('printReceiptBtn')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => downloadGstPaymentReceipt(payuReceipt)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#14532D] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#14532D] hover:bg-[#F7F5F0]"
                      >
                        <Download className="w-3 h-3" aria-hidden="true" />
                        {t('downloadReceiptBtn')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
