import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  ClipboardList,
  Mic,
  MicOff,
  QrCode,
  RotateCcw,
  Send,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import type {
  AiTraceEntry,
  ModuleId,
  ParsedVoiceAction,
  StoreProfile,
} from '../types/domain';
import { useTranslation } from '../i18n/useTranslation';
import { buildPriorityAlerts, computeStoreKPIs } from '../utils/ledgerEngine';
import { formatINR, formatTimeShort } from '../utils/formatters';
import { parseVoiceLedger } from '../services/geminiService';

interface TodaysDeskProps {
  store: StoreProfile;
  isOnline: boolean;
  onCommitVoiceActions: (actions: ParsedVoiceAction[]) => void;
  onQueueOfflineVoice: (utterance: string) => void;
  onUndoEntry: (entryId: string) => void;
  onAddTrace: (trace: AiTraceEntry) => void;
  onNavigate: (mod: ModuleId, entityId?: string) => void;
  onOpenQuickUpi: () => void;
  onOpenDailyClosing: () => void;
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

export function TodaysDesk({
  store,
  isOnline,
  onCommitVoiceActions,
  onQueueOfflineVoice,
  onUndoEntry,
  onAddTrace,
  onNavigate,
  onOpenQuickUpi,
  onOpenDailyClosing,
}: TodaysDeskProps) {
  const { t, lang } = useTranslation();
  const [utterance, setUtterance] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [offlineQueuedMsg, setOfflineQueuedMsg] = useState('');
  const [pendingActions, setPendingActions] = useState<ParsedVoiceAction[]>([]);
  const [parseSummary, setParseSummary] = useState('');
  const recognitionRef = useRef<SpeechRecInstance | null>(null);

  const kpis = useMemo(() => computeStoreKPIs(store), [store]);
  const alerts = useMemo(() => buildPriorityAlerts(store, lang), [store, lang]);

  const sampleCommands = lang === 'hi' ? store.sampleCommands.hi : store.sampleCommands.en;

  const toggleMic = () => {
    setErrorMsg('');
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg(
        lang === 'hi'
          ? 'इस ब्राउज़र में माइक्रोफ़ोन डिक्टेशन समर्थित नहीं है। कृपया टाइप करें या नमूना कमांड चुनें।'
          : 'Browser microphone dictation is unavailable here. Type directly or tap a sample command below.'
      );
      return;
    }

    const rec = new SpeechRec();
    rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || '';
      if (spoken) setUtterance((prev) => (prev ? `${prev} ${spoken}` : spoken));
    };
    rec.onerror = () => {
      setIsListening(false);
    };
    rec.onend = () => {
      setIsListening(false);
    };
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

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

  return (
    <div className="space-y-5">
      {/* Header + Quick UPI CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1C1917]">{t('deskTitle')}</h1>
          <p className="text-sm text-[#44403C]">
            {lang === 'hi' ? store.nameHi : store.name} · {lang === 'hi' ? store.areaHi : store.area}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenDailyClosing}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0] transition-colors"
          >
            <ClipboardList className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
            <span>{t('closeDayBtn')}</span>
          </button>
          <button
            type="button"
            onClick={onOpenQuickUpi}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21] transition-colors"
          >
            <QrCode className="w-4 h-4" aria-hidden="true" />
            <span>{t('quickUpiCollectBtn')}</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="text-xs font-semibold text-[#44403C]">{t('kpiCashLabel')}</div>
          <div className="mt-2 text-2xl font-mono font-bold text-[#14532D] tabular-nums">
            {formatINR(kpis.cashCollectedToday)}
          </div>
          <div className="mt-1 text-xs text-[#57534E]">{t('kpiCashSub')}</div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('credit')}
          className="text-left rounded-lg border border-[#DDD6CB] bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)] hover:border-[#991B1B] transition-colors"
        >
          <div className="text-xs font-semibold text-[#44403C]">{t('kpiOverdueLabel')}</div>
          <div className="mt-2 text-2xl font-mono font-bold text-[#991B1B] tabular-nums">
            {formatINR(kpis.overdueCreditTotal)}
          </div>
          <div className="mt-1 text-xs text-[#57534E] font-mono tabular-nums">
            {kpis.overdueCustomerCount} {t('kpiOverdueSubPrefix')}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('promos')}
          className="text-left rounded-lg border border-[#DDD6CB] bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)] hover:border-[#92400E] transition-colors"
        >
          <div className="text-xs font-semibold text-[#44403C]">{t('kpiSlowLabel')}</div>
          <div className="mt-2 text-2xl font-mono font-bold text-[#92400E] tabular-nums">
            {formatINR(kpis.slowStockCapital)}
          </div>
          <div className="mt-1 text-xs text-[#57534E] font-mono tabular-nums">
            {kpis.slowStockCount} {t('kpiSlowSubPrefix')}
          </div>
        </button>

        <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#44403C]">{t('kpiSavedLabel')}</span>
            <TrendingUp className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-mono font-bold text-[#1C1917] tabular-nums">
            {formatINR(kpis.estimatedSaved)}
          </div>
          <div className="mt-1 text-xs text-[#57534E]">{t('kpiSavedSub')}</div>
        </div>
      </div>

      {/* Quick-Capture Bar */}
      <section className="rounded-lg border border-[#DDD6CB] bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)] space-y-3">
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
              if (e.key === 'Enter' && !isParsing) handleParse();
            }}
            placeholder={t('quickCapturePlaceholder')}
            className="flex-1 rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#78716C]"
          />
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleMic}
              aria-pressed={isListening}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                isListening
                  ? 'border-[#991B1B] bg-[#FEF2F2] text-[#991B1B]'
                  : 'border-[#DDD6CB] bg-white text-[#1C1917] hover:bg-[#F7F5F0]'
              }`}
            >
              {isListening ? (
                <MicOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Mic className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
              )}
              <span>{isListening ? t('listeningBtn') : t('speakBtn')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('capture')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
            >
              <Camera className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
              <span>{t('scanBillBtn')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleParse()}
              disabled={isParsing || !utterance.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
            >
              {isOnline ? (
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {isParsing ? t('parsingBtn') : isOnline ? t('parseEntryBtn') : t('queueOfflineBtn')}
              </span>
            </button>
          </div>
        </div>

        {/* Compact Quick Example Chips */}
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
                  handleParse(cmd);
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
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{offlineQueuedMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]"
          >
            {errorMsg}
          </div>
        )}

        {isParsing && (
          <div
            aria-busy="true"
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

        {/* Parsed Action Preview */}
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
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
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

      {/* Two-column Workspace: Priority Action Queue + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 rounded-lg border border-[#DDD6CB] bg-white overflow-hidden shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="flex items-center justify-between border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-2.5">
            <h2 className="text-sm font-bold text-[#1C1917]">{t('priorityQueueTitle')}</h2>
            <span className="font-mono text-xs font-bold text-[#991B1B] tabular-nums">
              {alerts.length}
            </span>
          </div>

          <div className="divide-y divide-[#EAE5DC]">
            {alerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#57534E]">{t('allHealthyMsg')}</div>
            ) : (
              alerts.map((al) => (
                <div key={al.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AlertCircle
                      className={`w-4 h-4 shrink-0 ${
                        al.severity === 'critical' ? 'text-[#991B1B]' : 'text-[#92400E]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#1C1917] truncate">{al.title}</div>
                      <div className="text-[11px] text-[#57534E]">{al.detail}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-xs font-bold text-[#1C1917] tabular-nums">
                      {formatINR(al.rupeeValue)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate(al.targetModule, al.targetEntityId)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-semibold text-[#14532D] hover:border-[#14532D] hover:bg-[#ECFDF5] transition-colors"
                    >
                      <span>{t(al.ctaLabelKey)}</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="lg:col-span-6 rounded-lg border border-[#DDD6CB] bg-white overflow-hidden shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="flex items-center justify-between border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-2.5">
            <h2 className="text-sm font-bold text-[#1C1917]">{t('recentLedgerTitle')}</h2>
            <span className="font-mono text-xs font-semibold text-[#57534E] tabular-nums">
              {store.ledger.length}
            </span>
          </div>

          <div className="divide-y divide-[#EAE5DC] max-h-[380px] overflow-y-auto">
            {store.ledger.map((entry) => (
              <div key={entry.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#1C1917] truncate">
                      {lang === 'hi' && entry.titleHi ? entry.titleHi : entry.title}
                    </span>
                    <span className="text-[11px] font-mono text-[#78716C] shrink-0">
                      {formatTimeShort(entry.timestamp)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#57534E] truncate mt-0.5">
                    {lang === 'hi' && entry.detailHi ? entry.detailHi : entry.detail}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {entry.amount !== undefined && (
                    <span className="font-mono text-xs font-bold text-[#14532D] tabular-nums">
                      {formatINR(entry.amount)}
                    </span>
                  )}
                  {entry.undoable && (
                    <button
                      type="button"
                      onClick={() => onUndoEntry(entry.id)}
                      className="inline-flex items-center gap-1 rounded border border-[#DDD6CB] px-2 py-0.5 text-[11px] font-medium text-[#57534E] hover:bg-[#F7F5F0]"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      {t('undoBtn')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
