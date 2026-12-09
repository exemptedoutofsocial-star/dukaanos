import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, ReceiptIndianRupee, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import type { StoreProfile } from '../types/domain';
import { useTranslation } from '../i18n/useTranslation';
import { buildGstCsv, computeGstSummary } from '../utils/gstEngine';
import { downloadTextFile, formatINR } from '../utils/formatters';

interface GstTaxDashboardProps {
  store: StoreProfile;
  onAnnounce: (msg: string) => void;
}

export function GstTaxDashboard({ store, onAnnounce }: GstTaxDashboardProps) {
  const { t, lang } = useTranslation();
  const [registerFilter, setRegisterFilter] = useState<'ALL' | 'OUTPUT_SALE' | 'INPUT_PURCHASE'>('ALL');

  const summary = useMemo(() => computeGstSummary(store.gstRecords), [store.gstRecords]);

  const filteredRecords = useMemo(() => {
    if (registerFilter === 'ALL') return store.gstRecords;
    return store.gstRecords.filter((r) => r.direction === registerFilter);
  }, [store.gstRecords, registerFilter]);

  const handleExport = (mode: 'GSTR1' | 'GSTR2B' | 'SUMMARY') => {
    const csv = buildGstCsv(
      store.gstRecords,
      { name: store.name, gstin: store.gstin },
      mode
    );
    const slug = store.id;
    const filename =
      mode === 'GSTR1'
        ? `${slug}-gstr1-sales.csv`
        : mode === 'GSTR2B'
        ? `${slug}-gstr2b-purchases.csv`
        : `${slug}-gst-reconciliation-summary.csv`;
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
      {/* Header & Accountant Exports */}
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
            <Download className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
            {t('exportGstr1Btn')}
          </button>
          <button
            type="button"
            onClick={() => handleExport('GSTR2B')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
          >
            <Download className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
            {t('exportGstr2bBtn')}
          </button>
          <button
            type="button"
            onClick={() => handleExport('SUMMARY')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            {t('exportFullGstBtn')}
          </button>
        </div>
      </div>

      {/* 4 KPI Ledger Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#44403C]">{t('gstr1OutputLabel')}</span>
            <ArrowUpRight className="w-4 h-4 text-[#991B1B]" aria-hidden="true" />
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
            <ArrowDownLeft className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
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
            <span className="text-xs font-semibold text-[#44403C]">{t('totalTaxableSalesLabel')}</span>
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

      {/* Slab-Wise Tax Reconciliation Table */}
      <section className="rounded-lg border border-[#DDD6CB] bg-white overflow-hidden shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
        <div className="border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-3">
          <h2 className="text-sm font-bold text-[#1C1917]">{t('slabBreakdownTitle')}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DDD6CB] bg-white text-[#57534E] font-semibold">
                <th className="py-2.5 px-4">{t('colGstSlab')}</th>
                <th className="py-2.5 px-4 text-right">{t('colTaxableSales')}</th>
                <th className="py-2.5 px-4 text-right">{t('colOutputCgst')}</th>
                <th className="py-2.5 px-4 text-right">{t('colOutputSgst')}</th>
                <th className="py-2.5 px-4 text-right">{t('colInputItc')}</th>
                <th className="py-2.5 px-4 text-right">{t('colNetTax')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE5DC]">
              {summary.slabs.map((slab) => (
                <tr key={slab.rate} className="hover:bg-[#FAF8F4]">
                  <td className="py-2.5 px-4 font-mono font-bold text-[#1C1917]">{slab.rate}%</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#1C1917]">
                    {formatINR(slab.taxableSales, true)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#44403C]">
                    {formatINR(slab.outputCgst, true)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#44403C]">
                    {formatINR(slab.outputSgst, true)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#14532D]">
                    {formatINR(slab.inputTotalItc, true)}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums font-bold ${
                      slab.netTaxLiability > 0
                        ? 'text-[#92400E]'
                        : slab.netTaxLiability < 0
                        ? 'text-[#14532D]'
                        : 'text-[#57534E]'
                    }`}
                  >
                    {formatINR(slab.netTaxLiability, true)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#DDD6CB] bg-[#F7F5F0] font-bold text-[#1C1917]">
                <td className="py-2.5 px-4">{lang === 'hi' ? 'कुल योग' : 'TOTAL'}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                  {formatINR(summary.totalTaxableSales, true)}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                  {formatINR(summary.totalOutputCgst, true)}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                  {formatINR(summary.totalOutputSgst, true)}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#14532D]">
                  {formatINR(summary.totalInputItc, true)}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#92400E]">
                  {formatINR(summary.netGstPayable, true)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* GST Invoice & Supplier Bill Register */}
      <section className="rounded-lg border border-[#DDD6CB] bg-white overflow-hidden shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-3">
          <h2 className="text-sm font-bold text-[#1C1917]">{t('taxRegisterTitle')}</h2>
          <div className="inline-flex rounded-md border border-[#DDD6CB] bg-white p-0.5 text-xs">
            {(
              [
                ['ALL', t('tabRegisterAll')],
                ['OUTPUT_SALE', t('tabRegisterSales')],
                ['INPUT_PURCHASE', t('tabRegisterPurchases')],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRegisterFilter(val)}
                className={`rounded px-2.5 py-1 font-semibold transition-colors ${
                  registerFilter === val
                    ? 'bg-[#14532D] text-white'
                    : 'text-[#44403C] hover:text-[#1C1917]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DDD6CB] bg-white text-[#57534E] font-semibold">
                <th className="py-2.5 px-4">{t('colInvDate')}</th>
                <th className="py-2.5 px-4">{t('colParty')}</th>
                <th className="py-2.5 px-4">{t('colType')}</th>
                <th className="py-2.5 px-4 text-right">{t('colTaxableVal')}</th>
                <th className="py-2.5 px-4 text-right">{t('colTaxAmt')}</th>
                <th className="py-2.5 px-4 text-right">{t('colGrossTotal')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE5DC]">
              {filteredRecords.map((rec) => {
                const isSale = rec.direction === 'OUTPUT_SALE';
                return (
                  <tr key={rec.id} className="hover:bg-[#FAF8F4]">
                    <td className="py-2.5 px-4">
                      <div className="font-mono font-semibold text-[#1C1917]">{rec.invoiceNo}</div>
                      <div className="text-[11px] font-mono text-[#57534E]">{rec.date}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-[#1C1917]">
                        {lang === 'hi' && rec.counterpartyHi ? rec.counterpartyHi : rec.counterparty}
                      </div>
                      <div className="text-[11px] text-[#57534E]">
                        {lang === 'hi' && rec.itemSummaryHi ? rec.itemSummaryHi : rec.itemSummary}
                        {rec.counterpartyGstin ? ` · ${rec.counterpartyGstin}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-block rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          isSale
                            ? 'bg-[#FEF2F2] text-[#991B1B]'
                            : 'bg-[#ECFDF5] text-[#14532D]'
                        }`}
                      >
                        {isSale ? 'GSTR-1' : 'GSTR-2B'} ({rec.gstRate}%)
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#1C1917]">
                      {formatINR(rec.taxableValue, true)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#44403C]">
                      {formatINR(rec.cgstAmount + rec.sgstAmount, true)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-[#1C1917]">
                      {formatINR(rec.totalAmount, true)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
