import { useMemo } from 'react';
import { Check, Copy, ExternalLink, Loader2, MessageSquare } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type {
  CreditReminderDraft,
  CustomerAccount,
  ReminderTone,
} from '../../types/domain';
import { formatINR } from '../../utils/formatters';
import { isSafeExternalUrl } from '../../utils/security';

export interface ReminderStudioPanelProps {
  /** Currently selected customer account, or null. */
  customer: CustomerAccount | null;
  /** Selected WhatsApp reminder tone. */
  tone: ReminderTone;
  /** Whether Gemini is drafting a reminder. */
  isDrafting: boolean;
  /** Localized drafting error message, if any. */
  draftError: string;
  /** Structured reminder metadata returned by Gemini. */
  draft: CreditReminderDraft | null;
  /** Editable WhatsApp message preview text. */
  messageText: string;
  /** Whether message text was recently copied. */
  copied: boolean;
  /** Whether reminder was logged to the ledger. */
  logged: boolean;
  /** Updates selected reminder tone. */
  onToneChange: (tone: ReminderTone) => void;
  /** Triggers Gemini reminder drafting. */
  onDraftReminder: () => void;
  /** Updates editable message preview text. */
  onMessageChange: (text: string) => void;
  /** Copies reminder text to clipboard. */
  onCopy: () => void;
  /** Marks reminder as sent in the store ledger. */
  onLogSent: () => void;
}

/**
 * Right-hand WhatsApp credit reminder studio with tone calibration,
 * editable message preview, and direct `wa.me` launch.
 */
export function ReminderStudioPanel({
  customer,
  tone,
  isDrafting,
  draftError,
  draft,
  messageText,
  copied,
  logged,
  onToneChange,
  onDraftReminder,
  onMessageChange,
  onCopy,
  onLogSent,
}: ReminderStudioPanelProps) {
  const { t, lang } = useTranslation();

  const whatsappUrl = useMemo(() => {
    if (!customer || !messageText.trim()) return '';
    const digits = customer.phone.replace(/\D/g, '');
    const phone = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${phone}?text=${encodeURIComponent(messageText.trim())}`;
  }, [customer, messageText]);

  const tones: Array<{ id: ReminderTone; label: string }> = [
    { id: 'polite', label: t('tonePolite') },
    { id: 'standard', label: t('toneStandard') },
    { id: 'firm', label: t('toneFirm') },
  ];

  return (
    <section
      aria-busy={isDrafting}
      className="xl:col-span-5 rounded-lg border border-[#DDD6CB] bg-white overflow-hidden shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
    >
      <div className="border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare
            className="w-4 h-4 text-[#14532D]"
            aria-hidden="true"
            focusable="false"
          />
          <h2 className="text-sm font-bold text-[#1C1917]">{t('reminderStudioTitle')}</h2>
        </div>
        {customer && (
          <p className="text-xs text-[#44403C] mt-0.5">
            {t('selectedCustomerPrefix')}:{' '}
            <span className="font-semibold text-[#1C1917]">
              {lang === 'hi' ? customer.nameHi : customer.name}
            </span>{' '}
            · <span className="font-mono">{formatINR(customer.pendingBalance)}</span>
          </p>
        )}
      </div>

      <div className="p-4 space-y-4">
        {!customer || customer.pendingBalance === 0 ? (
          <div className="py-10 text-center space-y-1.5">
            <div className="text-sm font-bold text-[#14532D]">{t('accountSettledTitle')}</div>
            <p className="text-xs text-[#57534E] max-w-xs mx-auto">{t('accountSettledSub')}</p>
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#1C1917]">{t('reminderToneLabel')}</div>
              <div className="grid grid-cols-3 gap-2">
                {tones.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={tone === item.id}
                    onClick={() => onToneChange(item.id)}
                    className={`rounded-md border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      tone === item.id
                        ? 'border-[#14532D] bg-[#ECFDF5] text-[#14532D]'
                        : 'border-[#DDD6CB] bg-white text-[#44403C] hover:bg-[#F7F5F0]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={isDrafting}
              onClick={onDraftReminder}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
            >
              {isDrafting && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" focusable="false" />
              )}
              {isDrafting ? t('draftingReminderBtn') : t('draftReminderBtn')}
            </button>

            {draftError && (
              <div
                role="alert"
                className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
              >
                {draftError}
              </div>
            )}

            {messageText && (
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="wa-preview" className="text-xs font-semibold text-[#1C1917]">
                      {t('whatsappPreviewLabel')}
                    </label>
                    {draft?.bestSendTime && (
                      <span className="text-[11px] font-mono text-[#57534E]">
                        {t('suggestedWindowLabel')}: {draft.bestSendTime}
                      </span>
                    )}
                  </div>
                  <textarea
                    id="wa-preview"
                    rows={5}
                    value={messageText}
                    onChange={(e) => onMessageChange(e.target.value)}
                    className="w-full rounded-md border border-[#DDD6CB] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#1C1917]"
                  />
                </div>

                <div className="space-y-2">
                  {whatsappUrl && isSafeExternalUrl(whatsappUrl) && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                      {t('openWhatsappBtn')}
                    </a>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onCopy}
                      className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                      {copied ? t('copiedBtn') : t('copyMsgBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={onLogSent}
                      className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#14532D] bg-[#ECFDF5] px-3 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#D1FAE5]"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
                      {logged ? t('loggedBtn') : t('logReminderBtn')}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
