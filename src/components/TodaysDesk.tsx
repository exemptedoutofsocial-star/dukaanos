import { useMemo } from 'react';
import { ClipboardList, QrCode } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';
import type {
  AiTraceEntry,
  ModuleId,
  ParsedVoiceAction,
  StoreProfile,
} from '../types/domain';
import { buildPriorityAlerts, computeStoreKPIs } from '../utils/ledgerEngine';
import { DeskActivityColumns } from './desk/DeskActivityColumns';
import { DeskKpiStrip } from './desk/DeskKpiStrip';
import { QuickCaptureBar } from './desk/QuickCaptureBar';

export interface TodaysDeskProps {
  /** Active merchant store workspace profile. */
  store: StoreProfile;
  /** Current network connectivity status. */
  isOnline: boolean;
  /** Commits parsed voice/text ledger actions to live state. */
  onCommitVoiceActions: (actions: ParsedVoiceAction[]) => void;
  /** Enqueues a voice command into IndexedDB while offline. */
  onQueueOfflineVoice: (utterance: string) => void;
  /** Rolls back an undoable ledger entry. */
  onUndoEntry: (entryId: string) => void;
  /** Appends an AI trace entry to diagnostics. */
  onAddTrace: (trace: AiTraceEntry) => void;
  /** Navigates to another module with an optional focused entity ID. */
  onNavigate: (mod: ModuleId, entityId?: string) => void;
  /** Opens the Quick UPI collection modal. */
  onOpenQuickUpi: () => void;
  /** Opens the printable Daily Closing summary modal. */
  onOpenDailyClosing: () => void;
}

/**
 * Primary merchant operations dashboard showing live KPIs, quick voice/text
 * capture, prioritized attention alerts, and recent ledger activity.
 */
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

  const kpis = useMemo(() => computeStoreKPIs(store), [store]);
  const alerts = useMemo(() => buildPriorityAlerts(store, lang), [store, lang]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1C1917]">{t('deskTitle')}</h1>
          <p className="text-sm text-[#44403C]">
            {lang === 'hi' ? store.nameHi : store.name} ·{' '}
            {lang === 'hi' ? store.areaHi : store.area}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenDailyClosing}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0] transition-colors"
          >
            <ClipboardList
              className="w-4 h-4 text-[#14532D]"
              aria-hidden="true"
              focusable="false"
            />
            <span>{t('closeDayBtn')}</span>
          </button>
          <button
            type="button"
            onClick={onOpenQuickUpi}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21] transition-colors"
          >
            <QrCode className="w-4 h-4" aria-hidden="true" focusable="false" />
            <span>{t('quickUpiCollectBtn')}</span>
          </button>
        </div>
      </div>

      <DeskKpiStrip kpis={kpis} onNavigate={onNavigate} />

      <QuickCaptureBar
        store={store}
        isOnline={isOnline}
        onCommitVoiceActions={onCommitVoiceActions}
        onQueueOfflineVoice={onQueueOfflineVoice}
        onAddTrace={onAddTrace}
        onNavigate={onNavigate}
      />

      <DeskActivityColumns
        alerts={alerts}
        ledger={store.ledger}
        onNavigate={onNavigate}
        onUndoEntry={onUndoEntry}
      />
    </div>
  );
}
