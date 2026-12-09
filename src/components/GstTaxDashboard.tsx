import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  ReceiptIndianRupee,
} from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';
import type { StoreProfile } from '../types/domain';
import { downloadTextFile, formatINR } from '../utils/formatters';
import { buildGstCsv, computeGstSummary } from '../utils/gstEngine';
import { GstRegisterTable, type GstRegisterFilter } from './gst/GstRegisterTable';
import { GstSlabTable } from './gst/GstSlabTable';

export interface GstTaxDashboardProps {
  /** Active store workspace profile with GST invoice records. */
  store: StoreProfile;
  /** Polite screen-reader and toast announcer callback. */
  onAnnounce: (msg: string) => void;
}

/**
 * GST & Tax Summary dashboard displaying GSTR-1 output tax, GSTR-2B input credit,
 * net payable/carry-forward credit, slab tables, and one-click accountant CSV exports.
 */
export function GstTaxDashboard({ store, onAnnounce }: GstTaxDashboardProps) {
  const { t, lang } = useTranslation();
  const [registerFilter, setRegisterFilter] = useState<GstRegisterFilter>('ALL');

  const summary = useMemo(() => computeGstSummary(store.gstRecords), [store.gstRecords]);
  const filteredRecords = useMemo(() => {
    if (registerFilter === 'ALL') return store.gstRecords;
    return store.gstRecords.filter((r) => r.direction === registerFilter);
  }, [store.gstRecords, registerFilter]);

  const handleExport = (mode: 'GSTR1' | 'GSTR2B' | 'SUMMARY') => {
    const csv = buildGstCsv(store.gstRecords, { name: store.name, gstin: store.gstin }, mode);
    const filename =
      mode === 'GSTR1'
        ? `${store.id}-gstr1-sales.csv`
        : mode === 'GSTR2B'
        ? `${store.id}-gstr2b-purchases.csv`
        : `${store.id}-gst-reconciliation-summary.csv`;
    downloadTextFile(csv, filename);
    onAnnounce(
      lang === 'hi'
        ? `${filename} अकाउंटेंट के लिए निर्यात किया गया।`
        : `Exported ${filename} for accountant filing.`
    );
  };

  const isCreditCarryForward = summary.netGstPayable < 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h1 className="text-xl font-bold tracking-tight text-[#1C1917]">{t('gstTitle')}</h1>
          <span className="text-xs font-mono text-[#57534E]">GSTIN: {store.gstin}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleExport('GSTR1')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
          >
            <Download className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" focusable="false" />
            {t('exportGstr1Btn')}
          </button>
          <button
            type="button"
            onClick={() => handleExport('GSTR2B')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
          >
            <Download className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" focusable="false" />
            {t('exportGstr2bBtn')}
          </button>
          <button
            type="button"
            onClick={() => handleExport('SUMMARY')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            {t('exportFullGstBtn')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#44403C]">{t('gstr1OutputLabel')}</span>
            <ArrowUpRight className="w-4 h-4 text-[#991B1B]" aria-hidden="true" focusable="false" />
          </div>
          <p className="mt-2 text-2xl font-mono font-bold text-[#1C1917] tabular-nums">
            {formatINR(summary.totalOutputTax, true)}
          </p>
          <p className="mt-1 text-xs text-[#57534E] font-mono tabular-nums">
            CGST {formatINR(summary.totalOutputCgst)} · SGST {formatINR(summary.totalOutputSgst)}
          </p>
        </div>

        <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#44403C]">{t('gstr2bItcLabel')}</span>
            <ArrowDownLeft
              className="w-4 h-4 text-[#14532D]"
              aria-hidden="true"
              focusable="false"
            />
          </div>
          <p className="mt-2 text-2xl font-mono font-bold text-[#14532D] tabular-nums">
            {formatINR(summary.totalInputItc, true)}
          </p>
          <p className="mt-1 text-xs text-[#57534E] font-mono tabular-nums">
            {summary.purchaseBillCount}{' '}
            {lang === 'hi' ? 'आपूर्तिकर्ता बिल शामिल' : 'supplier bills reconciled'}
          </p>
        </div>

        <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#44403C]">
              {isCreditCarryForward ? t('netGstCreditLabel') : t('netGstPayableLabel')}
            </span>
            <ReceiptIndianRupee
              className={`w-4 h-4 ${isCreditCarryForward ? 'text-[#14532D]' : 'text-[#92400E]'}`}
              aria-hidden="true"
              focusable="false"
            />
          </div>
          <p
            className={`mt-2 text-2xl font-mono font-bold tabular-nums ${
              isCreditCarryForward ? 'text-[#14532D]' : 'text-[#92400E]'
            }`}
          >
            {formatINR(Math.abs(summary.netGstPayable), true)}
          </p>
          <p className="mt-1 text-xs text-[#57534E]">{t('netGstSub')}</p>
        </div>

        <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#44403C]">
              {t('totalTaxableSalesLabel')}
            </span>
            <span className="text-[11px] font-mono font-semibold text-[#57534E]">GSTR-1</span>
          </div>
          <p className="mt-2 text-2xl font-mono font-bold text-[#1C1917] tabular-nums">
            {formatINR(summary.totalTaxableSales, true)}
          </p>
          <p className="mt-1 text-xs text-[#57534E] font-mono tabular-nums">
            {summary.salesInvoiceCount}{' '}
            {lang === 'hi' ? 'कर चालान दर्ज' : 'sales entries recorded'}
          </p>
        </div>
      </div>

      <GstSlabTable summary={summary} />
      <GstRegisterTable
        records={filteredRecords}
        filter={registerFilter}
        onFilterChange={setRegisterFilter}
      />
    </div>
  );
}
