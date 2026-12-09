import { AlertCircle, ArrowRight, RotateCcw } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type { LedgerEntry, ModuleId } from '../../types/domain';
import { formatINR, formatTimeShort } from '../../utils/formatters';
import type { PriorityAlert } from '../../utils/ledgerEngine';

export interface DeskActivityColumnsProps {
  /** Ranked urgent credit, stockout, and dead-stock alerts. */
  alerts: PriorityAlert[];
  /** Recent ledger entries for the active store. */
  ledger: LedgerEntry[];
  /** Callback to navigate to the target module for an alert. */
  onNavigate: (mod: ModuleId, entityId?: string) => void;
  /** Callback to roll back an undoable ledger entry. */
  onUndoEntry: (entryId: string) => void;
}

/**
 * Two-column workspace summary showing the Needs Attention priority queue
 * alongside the auditable Recent Activity ledger feed.
 */
export function DeskActivityColumns({
  alerts,
  ledger,
  onNavigate,
  onUndoEntry,
}: DeskActivityColumnsProps) {
  const { t, lang } = useTranslation();

  return (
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
                    focusable="false"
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
                    <ArrowRight className="w-3 h-3" aria-hidden="true" focusable="false" />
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
            {ledger.length}
          </span>
        </div>

        <div className="divide-y divide-[#EAE5DC] max-h-[380px] overflow-y-auto">
          {ledger.map((entry) => (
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
                    <RotateCcw className="w-3 h-3" aria-hidden="true" focusable="false" />
                    {t('undoBtn')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
