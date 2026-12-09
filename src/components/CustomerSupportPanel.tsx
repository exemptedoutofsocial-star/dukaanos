import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  MessageSquareText,
  PackageCheck,
  Send,
} from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';
import { draftCustomerSupportReply } from '../services/geminiService';
import type { AiTraceEntry, CustomerSupportReply, StoreProfile } from '../types/domain';
import { isSafeExternalUrl } from '../utils/security';

export interface CustomerSupportPanelProps {
  /** Active store profile providing live inventory, prices, and UPI ID. */
  store: StoreProfile;
  /** Whether network connectivity is available for Gemini calls. */
  isOnline: boolean;
  /** Callback to log an AI trace entry for diagnostics. */
  onAddTrace: (trace: AiTraceEntry) => void;
  /** Callback invoked when a customer reply is drafted to update store KPIs and ledger. */
  onLogSupportReply: (queryPreview: string, reply: CustomerSupportReply) => void;
}

/**
 * Interactive AI Customer Support Auto-Responder panel that grounds WhatsApp
 * replies in live store stock counts, selling prices, and merchant UPI details.
 */
export function CustomerSupportPanel({
  store,
  isOnline,
  onAddTrace,
  onLogSupportReply,
}: CustomerSupportPanelProps) {
  const { lang, t } = useTranslation();
  const [customerQuery, setCustomerQuery] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<CustomerSupportReply | null>(null);
  const [copied, setCopied] = useState(false);

  const sampleQueries = [t('supportSample1'), t('supportSample2'), t('supportSample3')];

  const handleDraft = async (overrideQuery?: string) => {
    const queryText = (overrideQuery ?? customerQuery).trim();
    if (!queryText) return;
    if (!isOnline) {
      setError(
        lang === 'hi'
          ? 'उत्तर तैयार करने के लिए ऑनलाइन कनेक्शन आवश्यक है।'
          : 'An online connection is required to draft live replies.'
      );
      return;
    }

    setCustomerQuery(queryText);
    setError(null);
    setIsDrafting(true);
    setCopied(false);

    try {
      const res = await draftCustomerSupportReply({
        store,
        customerQuery: queryText,
        lang,
      });
      setReply(res.data);
      onAddTrace(res.trace);
      onLogSupportReply(queryText, res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to draft customer reply.');
    } finally {
      setIsDrafting(false);
    }
  };

  const handleCopy = async () => {
    if (!reply) return;
    try {
      await navigator.clipboard.writeText(reply.replyMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted environments
    }
  };

  const whatsappUrl = reply
    ? `https://wa.me/?text=${encodeURIComponent(reply.replyMessage)}`
    : '';
  const safeWhatsappUrl = isSafeExternalUrl(whatsappUrl, ['https:']) ? whatsappUrl : '#';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5" aria-busy={isDrafting}>
      {/* Left: Customer Query Input & Sample Chips */}
      <div className="lg:col-span-5 rounded-lg border border-[#DDD6CB] bg-white p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#1C1917]">{t('supportTitle')}</h3>
          <p className="text-xs text-[#57534E] mt-0.5">{t('supportSub')}</p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="customer-support-query"
            className="block text-xs font-semibold text-[#1C1917]"
          >
            {t('supportQueryLabel')}
          </label>
          <textarea
            id="customer-support-query"
            rows={4}
            value={customerQuery}
            onChange={(e) => setCustomerQuery(e.target.value)}
            placeholder={t('supportQueryPlaceholder')}
            className="w-full rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-3 py-2 text-xs text-[#1C1917] placeholder:text-[#78716C] focus:border-[#14532D] focus:outline-none"
          />
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#57534E]">
            {t('supportSamplesHeading')}
          </p>
          <div className="space-y-1.5">
            {sampleQueries.map((sample, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => void handleDraft(sample)}
                disabled={isDrafting}
                className="w-full text-left rounded-md border border-[#E5E0D8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#1C1917] hover:border-[#14532D] hover:bg-[#ECFDF5]/40 transition-colors disabled:opacity-50"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" focusable="false" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          disabled={isDrafting || !customerQuery.trim()}
          onClick={() => void handleDraft()}
          className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
        >
          {isDrafting ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" focusable="false" />
          ) : (
            <MessageSquareText className="w-4 h-4" aria-hidden="true" focusable="false" />
          )}
          <span>{isDrafting ? t('supportDraftingBtn') : t('supportDraftBtn')}</span>
        </button>
      </div>

      {/* Right: Stock-Grounded Reply Preview */}
      <div className="lg:col-span-7 rounded-lg border border-[#DDD6CB] bg-white p-5 flex flex-col justify-between">
        {reply ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E0D8] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#1C1917]">{t('supportReplyPreviewTitle')}</h3>
                <p className="text-xs text-[#14532D] font-medium mt-0.5 flex items-center gap-1.5">
                  <PackageCheck className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                  <span>
                    {t('supportStockCheckLabel')}: {reply.stockStatusSummary}
                  </span>
                </p>
              </div>
              <span className="font-mono text-[11px] text-[#57534E] bg-[#F7F5F0] border border-[#E5E0D8] px-2 py-1 rounded">
                UPI: {store.upiId}
              </span>
            </div>

            <div className="rounded-md border border-[#BBF7D0] bg-[#ECFDF5]/60 p-4 text-sm text-[#1C1917] leading-relaxed whitespace-pre-wrap">
              {reply.replyMessage}
            </div>

            {reply.matchedItems.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#57534E]">
                  {t('supportMatchedItemsLabel')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {reply.matchedItems.map((item) => (
                    <span
                      key={item}
                      className="rounded border border-[#DDD6CB] bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-medium text-[#1C1917]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-md border border-[#E5E0D8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#44403C]">
              <span className="font-semibold text-[#1C1917]">{t('supportFollowUpLabel')}: </span>
              {reply.suggestedFollowUp}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={safeWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                <span>{t('openWhatsappBtn')}</span>
              </a>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" focusable="false" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                )}
                <span>{copied ? t('copiedBtn') : t('copyMsgBtn')}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4">
            <MessageSquareText
              className="w-9 h-9 text-[#A8A29E] mb-3"
              aria-hidden="true"
              focusable="false"
            />
            <p className="text-sm font-bold text-[#1C1917]">{t('supportEmptyTitle')}</p>
            <p className="text-xs text-[#57534E] mt-1 max-w-md">{t('supportEmptySub')}</p>
          </div>
        )}
      </div>
    </div>
  );
}
