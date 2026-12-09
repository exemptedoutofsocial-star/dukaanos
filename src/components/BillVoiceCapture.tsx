import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  WifiOff,
} from 'lucide-react';
import type {
  AiTraceEntry,
  ExtractedBill,
  ExtractedBillLineItem,
  ImageCompressionMetrics,
  ParsedVoiceAction,
  StoreProfile,
} from '../types/domain';
import { useTranslation } from '../i18n/useTranslation';
import { formatINR } from '../utils/formatters';
import { generateSampleBillCanvas } from '../utils/sampleBills';
import { compressImageDataUrl, formatCompressionSummary } from '../utils/imageOptimizer';
import { parseVoiceLedger, scanSupplierBill } from '../services/geminiService';
import { findMatchingInventoryItem } from '../utils/ledgerEngine';

interface BillVoiceCaptureProps {
  store: StoreProfile;
  isOnline: boolean;
  onPostSupplierBill: (bill: ExtractedBill) => void;
  onCommitVoiceActions: (actions: ParsedVoiceAction[]) => void;
  onQueueOfflineVoice: (utterance: string) => void;
  onQueueOfflineBill: (payload: {
    imageBase64: string;
    mimeType: string;
    label: string;
    compressionSummary?: string;
  }) => void;
  onAddTrace: (trace: AiTraceEntry) => void;
}

interface SpeechRecInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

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

  // Bill Scanner state
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [compressionMeta, setCompressionMeta] = useState<ImageCompressionMetrics | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [billError, setBillError] = useState('');
  const [billOfflineNotice, setBillOfflineNotice] = useState('');
  const [extractedBill, setExtractedBill] = useState<ExtractedBill | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Voice Ledger state
  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isParsingVoice, setIsParsingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [voiceOfflineNotice, setVoiceOfflineNotice] = useState('');
  const [voiceActions, setVoiceActions] = useState<ParsedVoiceAction[]>([]);
  const [voiceSummary, setVoiceSummary] = useState('');
  const recRef = useRef<SpeechRecInstance | null>(null);

  const sampleCommands = lang === 'hi' ? store.sampleCommands.hi : store.sampleCommands.en;

  const processBillDataUrl = async (rawDataUrl: string, label: string) => {
    setBillError('');
    setBillOfflineNotice('');
    setIsScanning(true);

    try {
      const compressed = await compressImageDataUrl(rawDataUrl, 1280, 0.82);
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
        setIsScanning(false);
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
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        processBillDataUrl(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSampleBill = (kind: 'handwritten' | 'gst') => {
    const asset = generateSampleBillCanvas(kind, lang);
    if (!asset.dataUrl) return;
    processBillDataUrl(
      asset.dataUrl,
      kind === 'handwritten' ? t('sampleBill1Title') : t('sampleBill2Title')
    );
  };

  const updateLineItem = (
    id: string,
    patch: Partial<ExtractedBillLineItem>
  ) => {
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

  // Voice handlers
  const toggleVoiceMic = () => {
    setVoiceError('');
    if (isListening && recRef.current) {
      recRef.current.stop();
      setIsListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError(
        lang === 'hi'
          ? 'माइक्रोफ़ोन उपलब्ध नहीं है। नीचे टाइप करें या नमूना कमांड चुनें।'
          : 'Microphone recognition unavailable. Type your entry or tap a sample command.'
      );
      return;
    }
    const rec = new SpeechRec();
    rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || '';
      if (spoken) setTranscript((prev) => (prev ? `${prev} ${spoken}` : spoken));
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleParseVoice = async (overrideText?: string) => {
    const text = (overrideText ?? transcript).trim();
    if (!text) return;
    setVoiceError('');
    setVoiceOfflineNotice('');

    if (!isOnline) {
      onQueueOfflineVoice(text);
      setTranscript('');
      setVoiceOfflineNotice(t('queuedOfflineNotice'));
      return;
    }

    setIsParsingVoice(true);
    try {
      const res = await parseVoiceLedger({ utterance: text, store, lang });
      onAddTrace(res.trace);
      setVoiceActions(res.data.actions);
      setVoiceSummary(res.data.summary);
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Voice parse failed.');
    } finally {
      setIsParsingVoice(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-[#1C1917]">{t('captureTitle')}</h1>

        {/* Tabs */}
        <div className="inline-flex rounded-md border border-[#DDD6CB] bg-white p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bill'}
            onClick={() => setActiveTab('bill')}
            className={`inline-flex items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'bill'
                ? 'bg-[#14532D] text-white'
                : 'text-[#44403C] hover:text-[#1C1917]'
            }`}
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            {t('tabBillScanner')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'voice'}
            onClick={() => setActiveTab('voice')}
            className={`inline-flex items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'voice'
                ? 'bg-[#14532D] text-white'
                : 'text-[#44403C] hover:text-[#1C1917]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" aria-hidden="true" />
            {t('tabVoiceLedger')}
          </button>
        </div>
      </div>

      {activeTab === 'bill' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Upload + Sample Invoices */}
          <div className="xl:col-span-4 space-y-4">
            <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 space-y-3.5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
              <h2 className="text-sm font-bold text-[#1C1917]">{t('uploadBillTitle')}</h2>

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFileChange(e.dataTransfer.files?.[0]);
                }}
                className="rounded-md border-2 border-dashed border-[#DDD6CB] bg-[#FAF9F6] p-5 text-center space-y-3"
              >
                <Upload className="w-6 h-6 text-[#14532D] mx-auto" aria-hidden="true" />
                <p className="text-xs text-[#44403C]">{t('dropzoneText')}</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                >
                  {t('choosePhotoBtn')}
                </button>
              </div>

              {previewUrl && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1C1917]">
                      {lang === 'hi' ? 'संपीड़ित बिल पूर्वावलोकन' : 'Compressed Invoice Preview'}
                    </span>
                    <button
                      type="button"
                      onClick={() => processBillDataUrl(previewUrl, 'Rescanned invoice')}
                      disabled={isScanning}
                      className="inline-flex items-center gap-1 text-[#14532D] font-semibold hover:underline"
                    >
                      <RefreshCw className="w-3 h-3" />
                      {t('rescanBtn')}
                    </button>
                  </div>
                  <img
                    src={previewUrl}
                    alt="Supplier invoice preview"
                    className="w-full max-h-60 object-contain rounded border border-[#DDD6CB] bg-[#F7F5F0]"
                  />
                  {compressionMeta && (
                    <p className="text-[11px] font-mono text-[#14532D] bg-[#ECFDF5] rounded px-2.5 py-1.5 border border-[#BBF7D0]">
                      {formatCompressionSummary(compressionMeta)}
                    </p>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-[#EAE5DC] space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                  {t('sampleBillsHeading')}
                </div>
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => handleSampleBill('handwritten')}
                  className="w-full text-left rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-3 hover:border-[#14532D] hover:bg-[#ECFDF5]/60 transition-colors"
                >
                  <div className="text-xs font-bold text-[#1C1917]">{t('sampleBill1Title')}</div>
                  <div className="text-[11px] text-[#44403C] mt-0.5">{t('sampleBill1Desc')}</div>
                </button>
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => handleSampleBill('gst')}
                  className="w-full text-left rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-3 hover:border-[#14532D] hover:bg-[#ECFDF5]/60 transition-colors"
                >
                  <div className="text-xs font-bold text-[#1C1917]">{t('sampleBill2Title')}</div>
                  <div className="text-[11px] text-[#44403C] mt-0.5">{t('sampleBill2Desc')}</div>
                </button>
              </div>
            </div>
          </div>

          {/* Right Verification Table */}
          <div className="xl:col-span-8 rounded-lg border border-[#DDD6CB] bg-white overflow-hidden shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            <div className="border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-3">
              <h2 className="text-sm font-bold text-[#1C1917]">{t('verificationTableTitle')}</h2>
              <p className="text-xs text-[#44403C] mt-0.5">{t('verificationTableSub')}</p>
            </div>

            <div className="p-4">
              {billOfflineNotice && (
                <div className="mb-3 rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs font-medium text-[#92400E] flex items-center gap-2">
                  <WifiOff className="w-4 h-4 shrink-0" />
                  <span>{billOfflineNotice}</span>
                </div>
              )}

              {billError && (
                <div role="alert" className="mb-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-medium text-[#991B1B]">
                  {billError}
                </div>
              )}

              {isScanning ? (
                <div className="py-16 text-center space-y-2.5">
                  <Loader2 className="w-7 h-7 text-[#14532D] animate-spin mx-auto" />
                  <div className="text-sm font-bold text-[#1C1917]">{t('scanningBillHeading')}</div>
                  <p className="text-xs text-[#57534E] max-w-md mx-auto">{t('scanningBillSub')}</p>
                </div>
              ) : !extractedBill ? (
                <div className="py-16 text-center space-y-2">
                  <FileText className="w-8 h-8 text-[#A8A29E] mx-auto" aria-hidden="true" />
                  <div className="text-sm font-bold text-[#1C1917]">{t('noBillYetTitle')}</div>
                  <p className="text-xs text-[#57534E] max-w-md mx-auto">{t('noBillYetSub')}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Metadata Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#57534E] mb-1">
                        {t('supplierNameLabel')}
                      </label>
                      <input
                        type="text"
                        value={extractedBill.supplierName}
                        onChange={(e) =>
                          setExtractedBill({ ...extractedBill, supplierName: e.target.value })
                        }
                        className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5 text-xs font-semibold text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#57534E] mb-1">
                        {t('invoiceNoLabel')}
                      </label>
                      <input
                        type="text"
                        value={extractedBill.invoiceNumber}
                        onChange={(e) =>
                          setExtractedBill({ ...extractedBill, invoiceNumber: e.target.value })
                        }
                        className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5 text-xs font-mono text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#57534E] mb-1">
                        {t('billDateLabel')}
                      </label>
                      <input
                        type="date"
                        value={extractedBill.billDate}
                        onChange={(e) =>
                          setExtractedBill({ ...extractedBill, billDate: e.target.value })
                        }
                        className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5 text-xs font-mono text-[#1C1917]"
                      />
                    </div>
                  </div>

                  {/* Compact, non-clipping verification table */}
                  <div className="overflow-x-auto border border-[#DDD6CB] rounded-md">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#DDD6CB] bg-[#F7F5F0] text-[#57534E] font-semibold">
                          <th className="py-2 px-2.5">{t('colItemName')}</th>
                          <th className="py-2 px-1.5 w-16">{t('colQty')}</th>
                          <th className="py-2 px-1.5 w-16">{t('colUnit')}</th>
                          <th className="py-2 px-1.5 w-20">{t('colCost')}</th>
                          <th className="py-2 px-1.5 w-20">{t('colSell')}</th>
                          <th className="py-2 px-1.5 w-16">{t('colGst')}</th>
                          <th className="py-2 px-1.5 w-8" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EAE5DC]">
                        {extractedBill.lineItems.map((line) => {
                          const existing = findMatchingInventoryItem(store.inventory, line.name);
                          const costHike = existing && line.costPrice > existing.buyPrice
                            ? line.costPrice - existing.buyPrice
                            : 0;
                          return (
                            <tr key={line.id}>
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  value={line.name}
                                  onChange={(e) => updateLineItem(line.id, { name: e.target.value })}
                                  className="w-full min-w-[150px] rounded border border-[#DDD6CB] px-2 py-1 text-xs text-[#1C1917]"
                                />
                                {costHike > 0 && (
                                  <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#92400E]">
                                    <AlertTriangle className="w-3 h-3" />
                                    {t('costIncreaseAlert')} +₹{costHike}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-1">
                                <input
                                  type="number"
                                  min={1}
                                  value={line.qty}
                                  onChange={(e) =>
                                    updateLineItem(line.id, { qty: Math.max(1, Number(e.target.value) || 1) })
                                  }
                                  className="w-14 rounded border border-[#DDD6CB] px-1.5 py-1 text-xs font-mono text-right"
                                />
                              </td>
                              <td className="py-2 px-1">
                                <input
                                  type="text"
                                  value={line.unit}
                                  onChange={(e) => updateLineItem(line.id, { unit: e.target.value })}
                                  className="w-14 rounded border border-[#DDD6CB] px-1.5 py-1 text-xs"
                                />
                              </td>
                              <td className="py-2 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  value={line.costPrice}
                                  onChange={(e) =>
                                    updateLineItem(line.id, { costPrice: Math.max(0, Number(e.target.value) || 0) })
                                  }
                                  className="w-16 rounded border border-[#DDD6CB] px-1.5 py-1 text-xs font-mono text-right"
                                />
                              </td>
                              <td className="py-2 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  value={line.suggestedSellingPrice}
                                  onChange={(e) =>
                                    updateLineItem(line.id, {
                                      suggestedSellingPrice: Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                  className="w-16 rounded border border-[#DDD6CB] px-1.5 py-1 text-xs font-mono text-right"
                                />
                              </td>
                              <td className="py-2 px-1">
                                <select
                                  value={line.gstPercent}
                                  onChange={(e) =>
                                    updateLineItem(line.id, { gstPercent: Number(e.target.value) })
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
                                  onClick={() => removeLineItem(line.id)}
                                  aria-label="Remove line item"
                                  className="p-1 rounded text-[#57534E] hover:text-[#991B1B] hover:bg-[#FEF2F2]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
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
                      onClick={addBlankLineItem}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" />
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
                          onClick={() => setExtractedBill(null)}
                          className="rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-xs font-semibold text-[#44403C] hover:bg-[#F7F5F0]"
                        >
                          {t('cancelBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={handlePostBill}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {t('postToInventoryBtn')}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Voice & Text Ledger Tab */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-lg border border-[#DDD6CB] bg-white p-5 space-y-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            <div>
              <h2 className="text-sm font-bold text-[#1C1917]">{t('voiceSectionTitle')}</h2>
              <p className="text-xs text-[#44403C] mt-0.5">{t('voiceSectionSub')}</p>
            </div>

            <div>
              <label htmlFor="voice-transcript" className="block text-xs font-semibold text-[#1C1917] mb-1.5">
                {t('transcriptLabel')}
              </label>
              <textarea
                id="voice-transcript"
                rows={4}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder={t('quickCapturePlaceholder')}
                className="w-full rounded-md border border-[#DDD6CB] bg-[#FAF9F6] p-3 text-sm text-[#1C1917]"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={toggleVoiceMic}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-semibold ${
                  isListening
                    ? 'border-[#991B1B] bg-[#FEF2F2] text-[#991B1B]'
                    : 'border-[#DDD6CB] bg-white text-[#1C1917] hover:bg-[#F7F5F0]'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#14532D]" />}
                {isListening ? t('stopMicBtn') : t('startMicBtn')}
              </button>
              <button
                type="button"
                disabled={isParsingVoice || !transcript.trim()}
                onClick={() => handleParseVoice()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
              >
                {isParsingVoice ? t('parsingBtn') : isOnline ? t('parseCommandBtn') : t('queueOfflineBtn')}
              </button>
            </div>

            {voiceOfflineNotice && (
              <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
                {voiceOfflineNotice}
              </div>
            )}
            {voiceError && (
              <div role="alert" className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
                {voiceError}
              </div>
            )}

            <div className="pt-2 border-t border-[#EAE5DC] space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                {t('sampleCommandsLabel')}
              </div>
              {sampleCommands.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => {
                    setTranscript(cmd);
                    handleParseVoice(cmd);
                  }}
                  className="block w-full text-left rounded-md border border-[#DDD6CB] bg-[#F7F5F0] px-3 py-2 text-xs text-[#1C1917] hover:border-[#14532D] hover:bg-[#ECFDF5]"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 rounded-lg border border-[#DDD6CB] bg-white p-5 space-y-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#1C1917]">{t('parsedQueueTitle')}</h2>
                <p className="text-xs text-[#44403C] mt-0.5">{t('parsedQueueSub')}</p>
              </div>
              {voiceActions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onCommitVoiceActions(voiceActions);
                    setVoiceActions([]);
                    setVoiceSummary('');
                    setTranscript('');
                  }}
                  className="rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                >
                  {t('commitActionsBtn')}
                </button>
              )}
            </div>

            {voiceSummary && (
              <div className="rounded-md border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-2 text-xs text-[#14532D] font-medium">
                {voiceSummary}
              </div>
            )}

            {voiceActions.length === 0 ? (
              <div className="rounded-md border border-dashed border-[#DDD6CB] p-10 text-center text-xs text-[#57534E]">
                {t('noPendingActionsMsg')}
              </div>
            ) : (
              <div className="space-y-2.5">
                {voiceActions.map((act) => (
                  <div
                    key={act.id}
                    className="rounded-md border border-[#DDD6CB] bg-[#FAF9F6] p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="text-[10px] font-mono font-bold uppercase text-[#14532D]">
                        {act.type}
                      </span>
                      <div className="text-xs font-bold text-[#1C1917] mt-0.5">
                        {act.itemName || act.customerName || act.note}
                      </div>
                      <div className="text-[11px] text-[#57534E]">{act.note}</div>
                    </div>
                    <div className="font-mono text-sm font-bold text-[#1C1917] tabular-nums">
                      {formatINR(act.amount)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
