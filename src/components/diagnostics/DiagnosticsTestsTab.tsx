import { Check, CheckCircle2, Copy, Play, XCircle } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type { TestCaseResult } from '../../tests/verificationSuite';

export interface DiagnosticsTestsTabProps {
  /** Results returned by the live verification suite runner. */
  testResults: TestCaseResult[];
  /** Number of passing assertions. */
  passCount: number;
  /** Aggregate execution time in milliseconds. */
  totalDurationMs: number;
  /** Whether the JSON report was just copied to clipboard. */
  copiedReport: boolean;
  /** Copies the structured JSON report to clipboard. */
  onCopyReport: () => void;
  /** Re-runs the full in-app automated verification suite. */
  onRunTests: () => void;
}

/**
 * Displays live automated test execution results and JSON report export inside Diagnostics.
 */
export function DiagnosticsTestsTab({
  testResults,
  passCount,
  totalDurationMs,
  copiedReport,
  onCopyReport,
  onRunTests,
}: DiagnosticsTestsTabProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-3">
        <div className="text-xs font-semibold text-[#14532D] font-mono tabular-nums">
          {passCount}/{testResults.length} {t('testsPassedSummary')} · {t('totalTimeLabel')}{' '}
          {totalDurationMs}ms
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCopyReport}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#14532D] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-[#F7F5F0]"
          >
            {copiedReport ? (
              <Check className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            )}
            {copiedReport ? t('reportCopiedMsg') : t('copyJsonReportBtn')}
          </button>
          <button
            type="button"
            onClick={onRunTests}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3D21]"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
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
                focusable="false"
              />
            ) : (
              <XCircle
                className="w-4 h-4 text-[#991B1B] shrink-0 mt-0.5"
                aria-hidden="true"
                focusable="false"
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
  );
}
