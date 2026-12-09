import { useCallback, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useVoiceRecognition } from '../../hooks/useVoiceRecognition';
import { useTranslation } from '../../i18n/useTranslation';
import { parseVoiceLedger } from '../../services/geminiService';
import type { AiTraceEntry, ParsedVoiceAction, StoreProfile } from '../../types/domain';
import { formatINR } from '../../utils/formatters';

export interface VoiceLedgerPanelProps {
  /** Active store workspace profile. */
  store: StoreProfile;
  /** Whether online connectivity is available for Gemini parsing. */
  isOnline: boolean;
  /** Commits parsed ledger actions to store state. */
  onCommitVoiceActions: (actions: ParsedVoiceAction[]) => void;
  /** Enqueues a voice utterance in IndexedDB when offline. */
  onQueueOfflineVoice: (utterance: string) => void;
  /** Appends an AI trace entry to diagnostics. */
  onAddTrace: (trace: AiTraceEntry) => void;
}

/**
 * Full-page Voice & Text Ledger capture panel using the shared `useVoiceRecognition` hook.
 */
export function VoiceLedgerPanel({
  store,
  isOnline,
  onCommitVoiceActions,
  onQueueOfflineVoice,
  onAddTrace,
}: VoiceLedgerPanelProps) {
  const { t, lang } = useTranslation();
  const [transcript, setTranscript] = useState('');
  const [isParsingVoice, setIsParsingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [voiceOfflineNotice, setVoiceOfflineNotice] = useState('');
  const [voiceActions, setVoiceActions] = useState<ParsedVoiceAction[]>([]);
  const [voiceSummary, setVoiceSummary] = useState('');

  const handleTranscript = useCallback((spoken: string) => {
    setTranscript((prev) => (prev ? `${prev} ${spoken}` : spoken));
  }, []);

  const {
    isListening,
    error: micError,
    toggleListening,
  } = useVoiceRecognition({ lang, onTranscript: handleTranscript });

  const sampleCommands = lang === 'hi' ? store.sampleCommands.hi : store.sampleCommands.en;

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

  const displayError = voiceError || micError || '';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5" aria-busy={isParsingVoice}>
      <div className="lg:col-span-6 rounded-lg border border-[#DDD6CB] bg-white p-5 space-y-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
        <div>
          <h2 className="text-sm font-bold text-[#1C1917]">{t('voiceSectionTitle')}</h2>
          <p className="text-xs text-[#44403C] mt-0.5">{t('voiceSectionSub')}</p>
        </div>

        <div>
          <label
            htmlFor="voice-transcript"
            className="block text-xs font-semibold text-[#1C1917] mb-1.5"
          >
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
            aria-pressed={isListening}
            onClick={toggleListening}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-semibold ${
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
            {isListening ? t('stopMicBtn') : t('startMicBtn')}
          </button>
          <button
            type="button"
            disabled={isParsingVoice || !transcript.trim()}
            onClick={() => void handleParseVoice()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
          >
            {isParsingVoice
              ? t('parsingBtn')
              : isOnline
              ? t('parseCommandBtn')
              : t('queueOfflineBtn')}
          </button>
        </div>

        {voiceOfflineNotice && (
          <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
            {voiceOfflineNotice}
          </div>
        )}
        {displayError && (
          <div
            role="alert"
            className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
          >
            {displayError}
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
                void handleParseVoice(cmd);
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
  );
}
