import { TrendingUp } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type { ModuleId } from '../../types/domain';
import { formatINR } from '../../utils/formatters';
import type { StoreKPIs } from '../../utils/ledgerEngine';

export interface DeskKpiStripProps {
  /** Computed operational KPI snapshot for the active store. */
  kpis: StoreKPIs;
  /** Navigation callback triggered when clicking actionable KPI tiles. */
  onNavigate: (mod: ModuleId) => void;
}

/**
 * Displays the four primary daily KPI tiles on Today's Desk including
 * cash collected, overdue credit, slow-stock capital, and recovered value / drafted replies.
 */
export function DeskKpiStrip({ kpis, onNavigate }: DeskKpiStripProps) {
  const { t } = useTranslation();

  return (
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
          <TrendingUp className="w-4 h-4 text-[#14532D]" aria-hidden="true" focusable="false" />
        </div>
        <div className="mt-2 text-2xl font-mono font-bold text-[#1C1917] tabular-nums">
          {formatINR(kpis.estimatedSaved)}
        </div>
        <div className="mt-1 text-xs text-[#57534E] font-mono tabular-nums">
          {kpis.supportQueriesDrafted > 0
            ? `${kpis.supportQueriesDrafted} ${t('supportQueriesKpiSuffix')}`
            : t('kpiSavedSub')}
        </div>
      </div>
    </div>
  );
}
