import { useRef, useState, type KeyboardEvent } from 'react';
import { Activity, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useTranslation } from '../i18n/useTranslation';
import { runVerificationSuite, type TestCaseResult } from '../tests/verificationSuite';
import type { AiTraceEntry, OfflineQueueItem } from '../types/domain';
import { DiagnosticsSecurityTab } from './diagnostics/DiagnosticsSecurityTab';
import { DiagnosticsTestsTab } from './diagnostics/DiagnosticsTestsTab';
import { DiagnosticsTraceTab } from './diagnostics/DiagnosticsTraceTab';

export interface SystemDiagnosticsDrawerProps {
  /** Controls visibility of the diagnostics slide-over drawer. */
  isOpen: boolean;
  /** Closes the drawer and restores focus to the trigger control. */
  onClose: () => void;
  /** Recorded Gemini API execution trace entries. */
  traces: AiTraceEntry[];
  /** Clears recorded AI traces. */
  onClearTraces: () => void;
  /** Current IndexedDB offline sync queue items. */
  offlineQueue: OfflineQueueItem[];
  /** Current network connectivity status. */
  isOnline: boolean;
  /** Triggers manual synchronization of the offline queue. */
  onSyncNow: () => void;
  /** Optional callback fired when automated tests are re-run. */
  onTestsRun?: () => void;
}

const TAB_ORDER = ['tests', 'trace', 'security'] as const;
type DiagnosticsTab = (typeof TAB_ORDER)[number];

/**
 * Focus-trapped slide-over drawer surfacing automated verification tests,
 * live Gemini JSON traces, and offline-sync/security checklists.
 */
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
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<DiagnosticsTab>('tests');
  const [testResults, setTestResults] = useState<TestCaseResult[]>(() => runVerificationSuite());
  const [copiedReport, setCopiedReport] = useState(false);

  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(drawerRef, isOpen, onClose, closeBtnRef);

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
      // Ignore clipboard permission errors
    }
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const idx = TAB_ORDER.indexOf(activeTab);
    const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + TAB_ORDER.length) % TAB_ORDER.length;
    setActiveTab(TAB_ORDER[nextIdx]);
  };

  const tabs: Array<{ id: DiagnosticsTab; label: string; Icon: typeof CheckCircle2 }> = [
    { id: 'tests', label: `${t('diagTabTests')} (${passCount}/${testResults.length})`, Icon: CheckCircle2 },
    { id: 'trace', label: `${t('diagTabTrace')} (${traces.length})`, Icon: Activity },
    { id: 'security', label: t('diagTabSecurity'), Icon: ShieldCheck },
  ];

  return (
    <div
      id="system-diagnostics-drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="diag-drawer-title"
      className="no-print fixed inset-0 z-50 flex justify-end bg-black/40"
    >
      <div
        ref={drawerRef}
        className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-[#DDD6CB] flex flex-col"
      >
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
            <X className="w-4 h-4" aria-hidden="true" focusable="false" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label={t('diagTitle')}
          className="flex border-b border-[#DDD6CB] bg-white px-5"
        >
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              id={`diag-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              aria-controls={`diag-panel-${id}`}
              tabIndex={activeTab === id ? 0 : -1}
              onKeyDown={handleTabKeyDown}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-3 text-xs font-semibold transition-colors ${
                activeTab === id
                  ? 'border-[#14532D] text-[#14532D]'
                  : 'border-transparent text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
              {label}
            </button>
          ))}
        </div>

        <div
          id={`diag-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`diag-tab-${activeTab}`}
          className="flex-1 overflow-y-auto p-5 space-y-4"
        >
          {activeTab === 'tests' && (
            <DiagnosticsTestsTab
              testResults={testResults}
              passCount={passCount}
              totalDurationMs={totalDurationMs}
              copiedReport={copiedReport}
              onCopyReport={handleCopyJsonReport}
              onRunTests={handleRunTests}
            />
          )}
          {activeTab === 'trace' && (
            <DiagnosticsTraceTab traces={traces} onClearTraces={onClearTraces} />
          )}
          {activeTab === 'security' && (
            <DiagnosticsSecurityTab
              offlineQueue={offlineQueue}
              isOnline={isOnline}
              onSyncNow={onSyncNow}
            />
          )}
        </div>
      </div>
    </div>
  );
}
