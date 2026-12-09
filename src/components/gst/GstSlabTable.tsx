import { useTranslation } from '../../i18n/useTranslation';
import { formatINR } from '../../utils/formatters';
import type { GstDashboardSummary } from '../../utils/gstEngine';

export interface GstSlabTableProps {
  /** Computed GSTR-1 / GSTR-2B reconciliation summary grouped by GST slab. */
  summary: GstDashboardSummary;
}

/**
 * Semantic tax slab reconciliation table with screen-reader caption and column scopes.
 */
export function GstSlabTable({ summary }: GstSlabTableProps) {
  const { t, lang } = useTranslation();

  return (
    <section className="rounded-lg border border-[#DDD6CB] bg-white overflow-hidden shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
      <div className="border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-3">
        <h2 className="text-sm font-bold text-[#1C1917]">{t('slabBreakdownTitle')}</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <caption className="sr-only">{t('tableCaptionGstSlabs')}</caption>
          <thead>
            <tr className="border-b border-[#DDD6CB] bg-white text-[#57534E] font-semibold">
              <th scope="col" className="py-2.5 px-4">
                {t('colGstSlab')}
              </th>
              <th scope="col" className="py-2.5 px-4 text-right">
                {t('colTaxableSales')}
              </th>
              <th scope="col" className="py-2.5 px-4 text-right">
                {t('colOutputCgst')}
              </th>
              <th scope="col" className="py-2.5 px-4 text-right">
                {t('colOutputSgst')}
              </th>
              <th scope="col" className="py-2.5 px-4 text-right">
                {t('colInputItc')}
              </th>
              <th scope="col" className="py-2.5 px-4 text-right">
                {t('colNetTax')}
              </th>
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
  );
}
