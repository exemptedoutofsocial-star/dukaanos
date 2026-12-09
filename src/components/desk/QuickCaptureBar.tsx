import { useCallback, useState } from 'react';
import { Camera, Check, Mic, MicOff, Send, WifiOff } from 'lucide-react';
import { useVoiceRecognition } from '../../hooks/useVoiceRecognition';
import { useTranslation } from '../../i18n/useTranslation';
import { parseVoiceLedger } from '../../services/geminiService';
import type {
  AiTraceEntry,
  ModuleId,
  ParsedVoiceAction,
  StoreProfile,
} from '../../types/domain';
import { formatINR } from '../../utils/formatters';

export interface QuickCaptureBarProps {
  /** Active store workspace profile. */
  store: StoreProfile;
  /** Current network connectivity status. */
  isOnline: boolean;
  /** Callback to commit confirmed voice/text actions to store state. */
  onCommitVoiceActions: (actions: ParsedVoiceAction[]) => void;
  /** Callback to enqueue a voice utterance into IndexedDB when offline. */
  onQueueOfflineVoice: (utterance: string) => void;
  /** Callback to append an AI diagnostic trace. */
  onAddTrace: (trace: AiTraceEntry) => void;
  /** Navigation helper to jump to the full Bill Scanner module. */
  onNavigate: (mod: ModuleId) => void;
}

/**
 * Quick voice-and-text ledger capture bar on Today's Desk with Web Speech API
 * dictation, localized 1-tap sample chips, and editable confirmation preview.
 */
export function QuickCaptureBar({
  store,
  isOnline,
  onCommitVoiceActions,
  onQueueOfflineVoice,
  onAddTrace,
  onNavigate,
}: QuickCaptureBarProps) {
  const { t, lang } = useTranslation();
  const [utterance, setUtterance] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [offlineQueuedMsg, setOfflineQueuedMsg] = useState('');
  const [pendingActions, setPendingActions] = useState<ParsedVoiceAction[]>([]);
  const [parseSummary, setParseSummary] = useState('');

  const handleTranscript = useCallback((spoken: string) => {
    setUtterance((prev) => (prev ? `${prev} ${spoken}` : spoken));
  }, []);

  const {
    isListening,
    error: voiceError,
    toggleListening,
  } = useVoiceRecognition({ lang, onTranscript: handleTranscript });

  const sampleCommands = lang === 'hi' ? store.sampleCommands.hi : store.sampleCommands.en;

  const handleParse = async (textOverride?: string) => {
    const text = (textOverride ?? utterance).trim();
    if (!text) return;
    setErrorMsg('');
    setOfflineQueuedMsg('');

    if (!isOnline) {
      onQueueOfflineVoice(text);
      setUtterance('');
      setOfflineQueuedMsg(t('queuedOfflineNotice'));
      return;
    }

    setIsParsing(true);
    try {
      const res = await parseVoiceLedger({ utterance: text, store, lang });
      onAddTrace(res.trace);
      if (res.data.actions.length === 0) {
        setErrorMsg(
          lang === 'hi'
            ? 'कोई स्पष्ट खाता प्रविष्टि नहीं मिली। कृपया वस्तु, मात्रा या राशि जोड़कर पुनः प्रयास करें।'
            : 'No structured ledger actions detected. Include an item, quantity, or ₹ amount and retry.'
        );
      } else {
        setPendingActions(res.data.actions);
        setParseSummary(res.data.summary);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse entry');
    } finally {
      setIsParsing(false);
    }
  };

  const handleCommit = () => {
    if (pendingActions.length === 0) return;
    onCommitVoiceActions(pendingActions);
    setPendingActions([]);
    setParseSummary('');
    setUtterance('');
  };

  const actionTypeLabel = (type: ParsedVoiceAction['type']) => {
    if (type === 'STOCK_IN') return t('actStockIn');
    if (type === 'SALE') return t('actSale');
    if (type === 'CREDIT_ADD') return t('actCreditAdd');
    return t('actCreditPaid');
  };

  const displayError = errorMsg || voiceError || '';

  return (
    <section
      aria-busy={isParsing}
      className="rounded-lg border border-[#DDD6CB] bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)] space-y-3"
    >
      <div className="flex flex-col sm:flex-row gap-2">
        <label htmlFor="desk-quick-capture" className="sr-only">
          {t('quickCaptureInputLabel')}
        </label>
        <input
          id="desk-quick-capture"
          type="text"
          value={utterance}
          onChange={(e) => setUtterance(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isParsing) void handleParse();
          }}
          placeholder={t('quickCapturePlaceholder')}
          className="flex-1 rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#78716C]"
        />
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleListening}
            aria-pressed={isListening}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
              isListening
                ? 'border-[#991B1B] bg-[#FEF2F2] text-[#991B1B]'
                : 'border-[#DDD6CB] bg-white text-[#1C1917] hover:bg-[#F7F5F0]'
            }`}
          >
            {isListening ? (
              <MicOff className="w-4 h-4" aria-hidden="true" focusable="false" />
            ) : (
              <Mic className="w-4 h-4 text-[#14532D]" aria-hidden="true" focusable="false" />
            )}
            <span>{isListening ? t('listeningBtn') : t('speakBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('capture')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
          >
            <Camera className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" focusable="false" />
            <span>{t('scanBillBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleParse()}
            disabled={isParsing || !utterance.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
          >
            {isOnline ? (
              <Send className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            )}
            <span>
              {isParsing ? t('parsingBtn') : isOnline ? t('parseEntryBtn') : t('queueOfflineBtn')}
            </span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-[#78716C] mr-1">
          {t('sampleCommandsLabel')}:
        </span>
        {sampleCommands.map((cmd, idx) => {
          const shortLabels =
            lang === 'hi'
              ? ['स्टॉक + उधार', 'यूपीआई बिक्री', 'उधार भुगतान']
              : ['Stock + Credit', 'UPI Sale', 'Credit Paid'];
          return (
            <button
              key={cmd}
              type="button"
              title={cmd}
              onClick={() => {
                setUtterance(cmd);
                void handleParse(cmd);
              }}
              className="rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#44403C] hover:border-[#14532D] hover:bg-[#ECFDF5] hover:text-[#14532D] transition-colors"
            >
              {shortLabels[idx] || cmd.slice(0, 28)}
            </button>
          );
        })}
      </div>

      {offlineQueuedMsg && (
        <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs font-medium text-[#92400E] flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" focusable="false" />
          <span>{offlineQueuedMsg}</span>
        </div>
      )}

      {displayError && (
        <div
          role="alert"
          className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]"
        >
          {displayError}
        </div>
      )}

      {isParsing && (
        <div
          aria-label={t('parsingBtn')}
          className="rounded-md border border-[#DDD6CB] bg-[#FAF9F6] p-3.5 space-y-2.5 animate-pulse"
        >
          <div className="h-3.5 w-48 rounded bg-[#E7E2D8]" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="h-12 rounded-md bg-[#EAE5DC]" />
            <div className="h-12 rounded-md bg-[#EAE5DC]" />
          </div>
        </div>
      )}

      {!isParsing && pendingActions.length > 0 && (
        <div className="rounded-md border border-[#14532D] bg-[#ECFDF5]/60 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#14532D]">{parseSummary}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingActions([]);
                  setParseSummary('');
                }}
                className="rounded-md border border-[#DDD6CB] bg-white px-3 py-1.5 text-xs font-semibold text-[#44403C] hover:bg-[#F7F5F0]"
              >
                {t('discardBtn')}
              </button>
              <button
                type="button"
                onClick={handleCommit}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3D21]"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                {t('confirmCommitBtn')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {pendingActions.map((act) => (
              <div
                key={act.id}
                className="rounded-md border border-[#DDD6CB] bg-white px-3 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="text-[10px] font-mono font-bold text-[#14532D] uppercase">
                    {actionTypeLabel(act.type)}
                  </span>
                  <p className="text-xs font-semibold text-[#1C1917] truncate">
                    {act.itemName || act.customerName || act.note}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-[#1C1917] tabular-nums shrink-0">
                  {formatINR(act.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
