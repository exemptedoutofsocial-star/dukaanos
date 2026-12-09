import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Play,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { AiTraceEntry, OfflineQueueItem } from '../types/domain';
import { useTranslation } from '../i18n/useTranslation';
import { runVerificationSuite, type TestCaseResult } from '../tests/verificationSuite';
import { formatTimeShort } from '../utils/formatters';

interface SystemDiagnosticsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  traces: AiTraceEntry[];
  onClearTraces: () => void;
  offlineQueue: OfflineQueueItem[];
  isOnline: boolean;
  onSyncNow: () => void;
  onTestsRun?: () => void;
}

export function SystemDiagnosticsDrawer({
  isOpen,
  onClose,
  traces,
  onClearTraces,
  offlineQueue,
  isOnline,
  onSyncNow,
  onTestsRun,
}: SystemDiagnosticsDrawerProps) {
  const { t, lang } = useTranslation();
  const [activeTab, setActiveTab] = useState<'tests' | 'trace' | 'security'>('tests');
  const [testResults, setTestResults] = useState<TestCaseResult[]>([]);
  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    setTestResults(runVerificationSuite());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const passCount = testResults.filter((r) => r.passed).length;
  const totalDurationMs =
    Math.round(testResults.reduce((sum, r) => sum + r.durationMs, 0) * 100) / 100;

  const handleRunTests = () => {
    setTestResults(runVerificationSuite());
    onTestsRun?.();
  };

  const handleCopyJsonReport = async () => {
    const report = {
      app: 'DukaanOS',
      timestamp: new Date().toISOString(),
      summary: {
        total: testResults.length,
        passed: passCount,
        failed: testResults.length - passCount,
        totalDurationMs,
      },
      results: testResults,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const securityChecks = [
    {
      title: lang === 'hi' ? 'शून्य ब्राउज़र कुंजी (Zero Exposed Secrets)' : 'Zero Exposed Client Secrets',
      detail:
        lang === 'hi'
          ? 'Gemini API कुंजी और PayU मर्चेंट सॉल्ट केवल सर्वर पर्यावरण में सुरक्षित हैं।'
          : 'Gemini API key & PayU Merchant Salt stay strictly server-side; Supabase uses public PKCE anon key only.',
    },
    {
      title: lang === 'hi' ? 'प्रॉम्प्ट-इंजेक्शन सुरक्षा' : 'XML Prompt-Injection Guardrails',
      detail:
        lang === 'hi'
          ? 'सभी उपयोगकर्ता इनपुट <user_input> टैग के भीतर सुरक्षित किए जाते हैं।'
          : 'All voice, customer, and invoice metadata are wrapped in XML <user_input> delimiters.',
    },
    {
      title: lang === 'hi' ? 'CSV फ़ॉर्मूला इंजेक्शन बचाव' : 'CSV Formula-Injection Escaping',
      detail:
        lang === 'hi'
          ? 'अकाउंटेंट CSV निर्यात में =, +, -, @ प्रीफ़िक्स को निष्क्रिय किया जाता है।'
          : 'Leading =, +, -, and @ prefixes are neutralized in all inventory, daily closing, and GST CSV downloads.',
    },
    {
      title: lang === 'hi' ? 'समान-मूल रीडायरेक्ट व PKCE प्रमाणीकरण' : 'Same-Origin Redirect & PKCE Auth Guard',
      detail:
        lang === 'hi'
          ? 'ओ-ऑथ और पासवर्ड रीसेट लिंक केवल समान-मूल यूआरएल की अनुमति देते हैं।'
          : 'OAuth & password reset URLs enforce strict same-origin validation alongside 5-attempt cooldown locking.',
    },
    {
      title: lang === 'hi' ? 'ऑफ़लाइन-प्रथम IndexedDB + Service Worker' : 'Offline-First IndexedDB & Service Worker',
      detail:
        lang === 'hi'
          ? 'नेटवर्क न होने पर वॉइस और बिल स्थानीय कतार में सहेजे जाते हैं और ऑनलाइन होते ही सिंक होते हैं।'
          : 'Voice entries and compressed bill photos queue in IndexedDB offline and auto-sync on reconnect.',
    },
    {
      title: lang === 'hi' ? 'WCAG 2.1 AA सुलभता मानक' : 'WCAG 2.1 AA Accessibility',
      detail:
        lang === 'hi'
          ? 'उच्च-कंट्रास्ट A+ मोड, बोलकर सुनाना (वाचन), 2px फ़ोकस रिंग और Escape संवाद बंद।'
          : 'A+ large-text mode, SpeechSynthesis voice readout, focus-restoring dialogs, and aria-live announcements.',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="diag-drawer-title"
      className="no-print fixed inset-0 z-50 flex justify-end bg-black/40"
    >
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-[#DDD6CB] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#DDD6CB] bg-[#F7F5F0] px-5 py-4">
          <div>
            <h2 id="diag-drawer-title" className="text-base font-bold text-[#1C1917]">
              {t('diagTitle')}
            </h2>
            <p className="text-xs text-[#44403C] mt-0.5">{t('diagSub')}</p>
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

        {/* Tabs */}
        <div className="flex border-b border-[#DDD6CB] bg-white px-5" role="tablist">
          {(
            [
              ['tests', `${t('diagTabTests')} (${passCount}/${testResults.length})`, CheckCircle2],
              ['trace', `${t('diagTabTrace')} (${traces.length})`, Activity],
              ['security', t('diagTabSecurity'), ShieldCheck],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-3 text-xs font-semibold transition-colors ${
                activeTab === id
                  ? 'border-[#14532D] text-[#14532D]'
                  : 'border-transparent text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'tests' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-3">
                <div className="text-xs font-semibold text-[#14532D] font-mono tabular-nums">
                  {passCount}/{testResults.length} {t('testsPassedSummary')} · {t('totalTimeLabel')}{' '}
                  {totalDurationMs}ms
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyJsonReport}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#14532D] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-[#F7F5F0]"
                  >
                    {copiedReport ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {copiedReport ? t('reportCopiedMsg') : t('copyJsonReportBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={handleRunTests}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    {t('runTestsBtn')}
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#EAE5DC] rounded-md border border-[#DDD6CB] bg-white">
                {testResults.map((res) => (
                  <div key={res.id} className="p-3 flex items-start gap-3">
                    {res.passed ? (
                      <CheckCircle2
                        className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <XCircle
                        className="w-4 h-4 text-[#991B1B] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#1C1917]">{res.name}</span>
                        <span className="text-[11px] font-mono text-[#57534E] tabular-nums shrink-0">
                          {res.category} · {res.durationMs}ms
                        </span>
                      </div>
                      <p className="text-xs text-[#44403C] mt-0.5">{res.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'trace' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-[#44403C]">
                  {lang === 'hi'
                    ? 'लाइव Gemini JSON स्कीमा प्रतिक्रिया, विलंबता, कैश और छवि संपीड़न विवरण।'
                    : 'Live Gemini structured JSON telemetry, model latency, session cache hits, and Vision compression.'}
                </p>
                {traces.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearTraces}
                    className="inline-flex items-center gap-1 rounded border border-[#DDD6CB] px-2.5 py-1 text-xs font-medium text-[#57534E] hover:bg-[#F7F5F0]"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    {t('clearTracesBtn')}
                  </button>
                )}
              </div>

              {traces.length === 0 ? (
                <div className="rounded-md border border-dashed border-[#DDD6CB] p-8 text-center text-xs text-[#57534E]">
                  {t('noTracesMsg')}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {traces.map((tr) => {
                    const isExpanded = expandedTraceId === tr.id;
                    return (
                      <div key={tr.id} className="rounded-md border border-[#DDD6CB] bg-white p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-xs font-bold text-[#1C1917]">{tr.feature}</span>
                            <span className="ml-2 text-[11px] font-mono text-[#57534E]">
                              {tr.model}
                            </span>
                            {tr.cached && (
                              <span className="ml-2 rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#14532D]">
                                CACHED
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-[#44403C] tabular-nums">
                            {tr.latencyMs}ms · {formatTimeShort(tr.timestamp)}
                          </div>
                        </div>
                        <p className="text-xs text-[#44403C] mt-1">{tr.inputSummary}</p>
                        {tr.compressionSummary && (
                          <p className="text-[11px] font-mono text-[#14532D] mt-1">
                            {tr.compressionSummary}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() => setExpandedTraceId(isExpanded ? null : tr.id)}
                          className="mt-2 text-xs font-semibold text-[#14532D] hover:underline"
                        >
                          {isExpanded
                            ? lang === 'hi'
                              ? 'JSON छुपाएँ'
                              : 'Hide JSON Payload'
                            : lang === 'hi'
                            ? 'JSON स्कीमा देखें'
                            : 'Inspect JSON Payload'}
                        </button>
                        {isExpanded && (
                          <pre className="mt-2 max-h-64 overflow-auto rounded bg-[#1C1917] p-3 text-[11px] font-mono text-[#F7F5F0]">
                            {JSON.stringify(tr.rawJsonOutput, null, 2)}
                          </pre>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-4">
              {/* Offline Queue Status Card */}
              <div className="rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
                    <Database className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                    <span>
                      IndexedDB Sync Queue ({offlineQueue.length}) ·{' '}
                      {isOnline ? t('onlineStatus') : t('offlineStatus')}
                    </span>
                  </div>
                  {offlineQueue.length > 0 && isOnline && (
                    <button
                      type="button"
                      onClick={onSyncNow}
                      className="rounded bg-[#14532D] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                    >
                      {t('syncNowBtn')}
                    </button>
                  )}
                </div>
                {offlineQueue.length === 0 ? (
                  <p className="text-xs text-[#57534E]">
                    {lang === 'hi'
                      ? 'ऑफ़लाइन कतार खाली है — सभी प्रविष्टियाँ सिंक हैं।'
                      : 'Offline sync queue is empty — all local entries are synchronized.'}
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {offlineQueue.map((q) => (
                      <li
                        key={q.id}
                        className="rounded border border-[#DDD6CB] bg-white px-2.5 py-1.5 flex items-center justify-between gap-2"
                      >
                        <span className="truncate text-[#1C1917]">
                          {q.kind === 'VOICE_COMMAND' ? q.utterance : q.label}
                        </span>
                        <span className="font-mono text-[11px] uppercase text-[#92400E]">
                          {q.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Security & Accessibility Checklist */}
              <div className="divide-y divide-[#EAE5DC] rounded-md border border-[#DDD6CB] bg-white">
                {securityChecks.map((item) => (
                  <div key={item.title} className="p-3.5 flex items-start gap-3">
                    <ShieldCheck
                      className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <div className="text-xs font-bold text-[#1C1917]">{item.title}</div>
                      <p className="text-xs text-[#44403C] mt-0.5">{item.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
