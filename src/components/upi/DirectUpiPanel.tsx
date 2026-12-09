import { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Pencil,
  Printer,
  QrCode,
  Smartphone,
} from 'lucide-react';
import { MAX_UPI_INR } from '../../constants/config';
import { useTranslation } from '../../i18n/useTranslation';
import { downloadGstPaymentReceipt } from '../../services/payuService';
import { isValidUpiVpa } from '../../services/upiService';
import type { AppLanguage, CustomerAccount, PayUReceipt, StoreProfile } from '../../types/domain';
import { formatINR } from '../../utils/formatters';
import { isSafeExternalUrl } from '../../utils/security';
import type { PrintableReceiptData } from '../PaymentReceiptModal';

export type DemoUpiApp = 'Google Pay' | 'PhonePe' | 'Paytm';

function buildDemoUpiReceipt(params: {
  appName: DemoUpiApp;
  amount: number;
  customer?: CustomerAccount | null;
  store: StoreProfile;
  lang: AppLanguage;
}): PayUReceipt {
  const { appName, amount, customer, store, lang } = params;
  const now = Date.now();
  const txnid = `DKUPI${now.toString().slice(-8)}`;
  const utr = `UTR${now.toString().slice(-9)}`;
  const appVpaHandle =
    appName === 'Google Pay' ? 'okaxis' : appName === 'PhonePe' ? 'ybl' : 'paytm';
  return {
    txnid,
    mihpayid: `${appName.replace(/\s+/g, '').toUpperCase()}-${Math.floor(100000 + Math.random() * 899999)}`,
    utr,
    amount: Math.round(amount * 100) / 100,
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
    timestamp: new Date(now).toISOString(),
    mode: 'NPCI_UPI_DIRECT',
  };
}

export interface DirectUpiPanelProps {
  /** Active store profile. */
  store: StoreProfile;
  /** Optional customer associated with this collection. */
  customer?: CustomerAccount | null;
  /** Parsed numeric INR amount. */
  numericAmount: number;
  /** Payment description note. */
  noteInput: string;
  /** Generated NPCI QR code data URL. */
  qrDataUrl: string;
  /** Constructed `upi://pay` deep link URI. */
  upiUri: string;
  /** Updates the merchant store's UPI VPA. */
  onUpdateStoreVpa: (newVpa: string) => void;
  /** Records confirmed payment settlement into live ledger. */
  onPaymentConfirmed: (payload: {
    customerId?: string;
    amount: number;
    utr: string;
    note: string;
  }) => void;
  /** Opens printable receipt dialog. */
  onOpenPrintableReceipt?: (receipt: PrintableReceiptData) => void;
  /** Closes the parent UPI collection modal. */
  onClose: () => void;
}

/**
 * Direct NPCI UPI QR, deep-link, interactive UPI app simulator, and manual UTR
 * settlement panel requiring zero payment gateway API keys.
 */
export function DirectUpiPanel({
  store,
  customer,
  numericAmount,
  noteInput,
  qrDataUrl,
  upiUri,
  onUpdateStoreVpa,
  onPaymentConfirmed,
  onOpenPrintableReceipt,
  onClose,
}: DirectUpiPanelProps) {
  const { t, lang } = useTranslation();
  const [editingVpa, setEditingVpa] = useState(false);
  const [vpaDraft, setVpaDraft] = useState(store.upiId);
  const [vpaError, setVpaError] = useState('');
  const [copiedUri, setCopiedUri] = useState(false);
  const [utrInput, setUtrInput] = useState('');
  const [upiSimLoading, setUpiSimLoading] = useState<DemoUpiApp | null>(null);
  const [upiReceipt, setUpiReceipt] = useState<PayUReceipt | null>(null);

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
      window.setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSimulateUpiApp = async (appName: DemoUpiApp) => {
    if (numericAmount <= 0 || numericAmount > MAX_UPI_INR || upiSimLoading) return;
    setUpiReceipt(null);
    setUpiSimLoading(appName);
    await new Promise((resolve) => window.setTimeout(resolve, 500));

    const receipt = buildDemoUpiReceipt({
      appName,
      amount: numericAmount,
      customer,
      store,
      lang,
    });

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
    onPaymentConfirmed({ customerId: customer?.id, amount: numericAmount, utr, note: noteInput });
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

  return (
    <section
      aria-labelledby="panel-upi-direct-heading"
      aria-busy={Boolean(upiSimLoading)}
      className="rounded-lg border border-[#DDD6CB] bg-white overflow-hidden flex flex-col"
    >
      <div className="border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-[#14532D]" aria-hidden="true" focusable="false" />
          <h3 id="panel-upi-direct-heading" className="text-xs font-bold text-[#1C1917]">
            {t('upiTabDirect')}
          </h3>
        </div>
        <span className="rounded bg-[#ECFDF5] border border-[#BBF7D0] px-2 py-0.5 text-[10px] font-mono font-semibold text-[#14532D]">
          {t('noApiKeyNeededBadge')}
        </span>
      </div>

      <div className="p-4 space-y-3.5">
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
                onClick={() => {
                  setVpaDraft(store.upiId);
                  setEditingVpa(true);
                }}
                className="inline-flex items-center gap-1 rounded border border-[#DDD6CB] bg-white px-2 py-1 text-[11px] font-medium text-[#1C1917] hover:bg-[#F7F5F0] shrink-0"
              >
                <Pencil className="w-3 h-3" aria-hidden="true" focusable="false" />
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
                  <ExternalLink className="w-3 h-3" aria-hidden="true" focusable="false" />
                  {t('payViaAppBtn')}
                </a>
              )}
              <button
                type="button"
                onClick={() => void handleCopyUri()}
                disabled={!upiUri}
                className="inline-flex items-center gap-1 rounded-md border border-[#DDD6CB] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0] disabled:opacity-50"
              >
                <Copy className="w-3 h-3" aria-hidden="true" focusable="false" />
                {copiedUri ? t('copiedBtn') : t('copyUpiLinkBtn')}
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-md border border-[#BBF7D0] bg-[#ECFDF5]/50 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            <span>{t('simulateUpiHeading')}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['Google Pay', 'PhonePe', 'Paytm'] as const).map((appName) => (
              <button
                key={appName}
                type="button"
                disabled={Boolean(upiSimLoading) || numericAmount <= 0}
                onClick={() => void handleSimulateUpiApp(appName)}
                className="rounded-md border border-[#14532D] bg-white px-2 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#14532D] hover:text-white transition-colors disabled:opacity-50"
              >
                {upiSimLoading === appName ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin mx-auto"
                    aria-hidden="true"
                    focusable="false"
                  />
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

        {upiReceipt && (
          <div className="rounded-md border border-[#BBF7D0] bg-[#ECFDF5] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" focusable="false" />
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
                  <Printer className="w-3 h-3" aria-hidden="true" focusable="false" />
                  {t('printReceiptBtn')}
                </button>
              )}
              <button
                type="button"
                onClick={() => downloadGstPaymentReceipt(upiReceipt)}
                className="inline-flex items-center gap-1.5 rounded border border-[#14532D] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14532D] hover:bg-[#F7F5F0]"
              >
                <Download className="w-3 h-3" aria-hidden="true" focusable="false" />
                {t('downloadReceiptBtn')}
              </button>
            </div>
          </div>
        )}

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
  );
}
