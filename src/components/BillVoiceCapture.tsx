import { useMemo, useRef, useState } from 'react';
import { Camera, Mic } from 'lucide-react';
import { IMAGE_COMPRESSION_QUALITY, IMAGE_MAX_WIDTH } from '../constants/config';
import { useTranslation } from '../i18n/useTranslation';
import { scanSupplierBill } from '../services/geminiService';
import type {
  AiTraceEntry,
  ExtractedBill,
  ExtractedBillLineItem,
  ImageCompressionMetrics,
  ParsedVoiceAction,
  StoreProfile,
} from '../types/domain';
import { compressImageDataUrl, formatCompressionSummary } from '../utils/imageOptimizer';
import { generateSampleBillCanvas } from '../utils/sampleBills';
import { validateBillUploadFile } from '../utils/security';
import { BillUploadPanel } from './capture/BillUploadPanel';
import { BillVerificationTable } from './capture/BillVerificationTable';
import { VoiceLedgerPanel } from './capture/VoiceLedgerPanel';

export interface BillVoiceCaptureProps {
  /** Active store workspace profile. */
  store: StoreProfile;
  /** Current online connectivity status. */
  isOnline: boolean;
  /** Posts a verified supplier invoice to inventory and GSTR-2B. */
  onPostSupplierBill: (bill: ExtractedBill) => void;
  /** Commits parsed voice ledger actions to live store state. */
  onCommitVoiceActions: (actions: ParsedVoiceAction[]) => void;
  /** Queues a voice command in IndexedDB while offline. */
  onQueueOfflineVoice: (utterance: string) => void;
  /** Queues a compressed bill image in IndexedDB while offline. */
  onQueueOfflineBill: (payload: {
    imageBase64: string;
    mimeType: string;
    label: string;
    compressionSummary?: string;
  }) => void;
  /** Appends an AI diagnostic trace. */
  onAddTrace: (trace: AiTraceEntry) => void;
}

/**
 * Dual-tab Bill Scanner & Voice Entry module with strict MIME/5MB upload
 * guards, client-side image compression, and WAI-ARIA keyboard tab navigation.
 */
export function BillVoiceCapture({
  store,
  isOnline,
  onPostSupplierBill,
  onCommitVoiceActions,
  onQueueOfflineVoice,
  onQueueOfflineBill,
  onAddTrace,
}: BillVoiceCaptureProps) {
  const { t, lang } = useTranslation();
  const [activeTab, setActiveTab] = useState<'bill' | 'voice'>('bill');
  const billTabRef = useRef<HTMLButtonElement | null>(null);
  const voiceTabRef = useRef<HTMLButtonElement | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [compressionMeta, setCompressionMeta] = useState<ImageCompressionMetrics | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [billError, setBillError] = useState('');
  const [billOfflineNotice, setBillOfflineNotice] = useState('');
  const [extractedBill, setExtractedBill] = useState<ExtractedBill | null>(null);

  const processBillDataUrl = async (rawDataUrl: string, label: string) => {
    setBillError('');
    setBillOfflineNotice('');
    setIsScanning(true);

    try {
      const compressed = await compressImageDataUrl(
        rawDataUrl,
        IMAGE_MAX_WIDTH,
        IMAGE_COMPRESSION_QUALITY
      );
      setPreviewUrl(compressed.dataUrl);
      setCompressionMeta(compressed.metrics);
      const compSummary = formatCompressionSummary(compressed.metrics);

      if (!isOnline) {
        onQueueOfflineBill({
          imageBase64: compressed.dataUrl,
          mimeType: compressed.mimeType,
          label,
          compressionSummary: compSummary,
        });
        setBillOfflineNotice(t('queuedOfflineNotice'));
        return;
      }

      const res = await scanSupplierBill({
        imageBase64: compressed.dataUrl,
        mimeType: compressed.mimeType,
        store,
        lang,
        compressionSummary: compSummary,
      });
      onAddTrace(res.trace);
      setExtractedBill(res.data);
    } catch (err) {
      setBillError(err instanceof Error ? err.message : 'Bill scanning failed.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleFileChange = (file?: File) => {
    if (!file) return;
    const validation = validateBillUploadFile(file);
    if (!validation.valid) {
      setBillError(
        validation.code === 'FILE_TOO_LARGE'
          ? t('billUploadTooLarge')
          : t('billUploadInvalidType')
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void processBillDataUrl(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSampleBill = (kind: 'handwritten' | 'gst') => {
    const asset = generateSampleBillCanvas(kind, lang);
    if (!asset.dataUrl) return;
    void processBillDataUrl(
      asset.dataUrl,
      kind === 'handwritten' ? t('sampleBill1Title') : t('sampleBill2Title')
    );
  };

  const updateLineItem = (id: string, patch: Partial<ExtractedBillLineItem>) => {
    if (!extractedBill) return;
    const nextItems = extractedBill.lineItems.map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
    const nextGrand = nextItems.reduce(
      (sum, item) => sum + item.qty * item.costPrice * (1 + item.gstPercent / 100),
      0
    );
    setExtractedBill({
      ...extractedBill,
      lineItems: nextItems,
      grandTotal: Math.round(nextGrand),
    });
  };

  const removeLineItem = (id: string) => {
    if (!extractedBill) return;
    const nextItems = extractedBill.lineItems.filter((i) => i.id !== id);
    const nextGrand = nextItems.reduce(
      (sum, item) => sum + item.qty * item.costPrice * (1 + item.gstPercent / 100),
      0
    );
    setExtractedBill({
      ...extractedBill,
      lineItems: nextItems,
      grandTotal: Math.round(nextGrand),
    });
  };

  const addBlankLineItem = () => {
    if (!extractedBill) return;
    setExtractedBill({
      ...extractedBill,
      lineItems: [
        ...extractedBill.lineItems,
        {
          id: `manual_${Date.now()}`,
          name: '',
          qty: 1,
          unit: lang === 'hi' ? 'नग' : 'pcs',
          costPrice: 0,
          suggestedSellingPrice: 0,
          gstPercent: 5,
          confidence: 'high',
        },
      ],
    });
  };

  const verifiedTotal = useMemo(() => {
    if (!extractedBill) return 0;
    return Math.round(
      extractedBill.lineItems.reduce(
        (sum, item) => sum + item.qty * item.costPrice * (1 + item.gstPercent / 100),
        0
      )
    );
  }, [extractedBill]);

  const handlePostBill = () => {
    if (!extractedBill || extractedBill.lineItems.length === 0) return;
    onPostSupplierBill({ ...extractedBill, grandTotal: verifiedTotal });
    setExtractedBill(null);
    setPreviewUrl('');
    setCompressionMeta(null);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = activeTab === 'bill' ? 'voice' : 'bill';
      setActiveTab(next);
      (next === 'bill' ? billTabRef.current : voiceTabRef.current)?.focus();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-[#1C1917]">{t('captureTitle')}</h1>

        <div
          className="inline-flex rounded-md border border-[#DDD6CB] bg-white p-1"
          role="tablist"
          aria-label={t('captureTitle')}
        >
          <button
            ref={billTabRef}
            id="capture-tab-bill"
            type="button"
            role="tab"
            aria-selected={activeTab === 'bill'}
            aria-controls="capture-panel-bill"
            tabIndex={activeTab === 'bill' ? 0 : -1}
            onClick={() => setActiveTab('bill')}
            onKeyDown={handleTabKeyDown}
            className={`inline-flex items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'bill'
                ? 'bg-[#14532D] text-white'
                : 'text-[#44403C] hover:text-[#1C1917]'
            }`}
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            {t('tabBillScanner')}
          </button>
          <button
            ref={voiceTabRef}
            id="capture-tab-voice"
            type="button"
            role="tab"
            aria-selected={activeTab === 'voice'}
            aria-controls="capture-panel-voice"
            tabIndex={activeTab === 'voice' ? 0 : -1}
            onClick={() => setActiveTab('voice')}
            onKeyDown={handleTabKeyDown}
            className={`inline-flex items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'voice'
                ? 'bg-[#14532D] text-white'
                : 'text-[#44403C] hover:text-[#1C1917]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            {t('tabVoiceLedger')}
          </button>
        </div>
      </div>

      {activeTab === 'bill' ? (
        <div
          id="capture-panel-bill"
          role="tabpanel"
          aria-labelledby="capture-tab-bill"
          className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start"
        >
          <BillUploadPanel
            previewUrl={previewUrl}
            compressionMeta={compressionMeta}
            isScanning={isScanning}
            onFileSelected={handleFileChange}
            onRescan={() => void processBillDataUrl(previewUrl, 'Rescanned invoice')}
            onSelectSampleBill={handleSampleBill}
          />
          <BillVerificationTable
            inventory={store.inventory}
            bill={extractedBill}
            verifiedTotal={verifiedTotal}
            isScanning={isScanning}
            billError={billError}
            billOfflineNotice={billOfflineNotice}
            onUpdateBillMeta={(patch) =>
              extractedBill && setExtractedBill({ ...extractedBill, ...patch })
            }
            onUpdateLineItem={updateLineItem}
            onRemoveLineItem={removeLineItem}
            onAddLineItem={addBlankLineItem}
            onCancel={() => setExtractedBill(null)}
            onPostBill={handlePostBill}
          />
        </div>
      ) : (
        <div id="capture-panel-voice" role="tabpanel" aria-labelledby="capture-tab-voice">
          <VoiceLedgerPanel
            store={store}
            isOnline={isOnline}
            onCommitVoiceActions={onCommitVoiceActions}
            onQueueOfflineVoice={onQueueOfflineVoice}
            onAddTrace={onAddTrace}
          />
        </div>
      )}
    </div>
  );
}
