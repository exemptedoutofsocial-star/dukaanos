import { Database, ShieldCheck } from 'lucide-react';
import type { OfflineQueueItem } from '../../types/domain';
import { useTranslation } from '../../i18n/useTranslation';

export interface DiagnosticsSecurityTabProps {
  /** Pending IndexedDB offline operations waiting to sync. */
  offlineQueue: OfflineQueueItem[];
  /** Current online/offline connectivity status. */
  isOnline: boolean;
  /** Manually triggers synchronization of the IndexedDB queue. */
  onSyncNow: () => void;
}

/**
 * Displays IndexedDB offline synchronization status and active security/WCAG safeguards.
 */
export function DiagnosticsSecurityTab({
  offlineQueue,
  isOnline,
  onSyncNow,
}: DiagnosticsSecurityTabProps) {
  const { t, lang } = useTranslation();

  const securityChecks = [
    {
      title: lang === 'hi' ? 'शून्य ब्राउज़र कुंजी (Zero Exposed Secrets)' : 'Zero Exposed Client Secrets',
      detail:
        lang === 'hi'
          ? 'Gemini API कुंजी और PayU मर्चेंट सॉल्ट केवल सर्वर पर्यावरण में सुरक्षित हैं।'
          : 'Gemini API key & PayU Merchant Salt stay strictly server-side; Supabase uses public PKCE anon key only.',
    },
    {
      title: lang === 'hi' ? 'प्रॉम्प्ट-इंजेक्शन सुरक्षा' : 'XML Prompt-Injection Guardrails',
      detail:
        lang === 'hi'
          ? 'सभी उपयोगकर्ता इनपुट <user_input> टैग के भीतर सुरक्षित किए जाते हैं।'
          : 'All voice, customer, and invoice metadata are wrapped in XML <user_input> delimiters.',
    },
    {
      title: lang === 'hi' ? 'CSV फ़ॉर्मूला इंजेक्शन बचाव' : 'CSV Formula-Injection Escaping',
      detail:
        lang === 'hi'
          ? 'अकाउंटेंट CSV निर्यात में =, +, -, @ प्रीफ़िक्स को निष्क्रिय किया जाता है।'
          : 'Leading =, +, -, and @ prefixes are neutralized in all inventory, daily closing, and GST CSV downloads.',
    },
    {
      title: lang === 'hi' ? 'बिल अपलोड MIME और 5 MB सीमा' : 'Bill Upload MIME & 5 MB Guardrail',
      detail:
        lang === 'hi'
          ? 'बिल स्कैनर केवल 5 MB तक की JPEG, PNG या WebP छवियाँ स्वीकार करता है।'
          : 'Bill scanner strictly validates JPEG, PNG, and WebP MIME types with a 5 MB file-size ceiling.',
    },
    {
      title: lang === 'hi' ? 'ऑफ़लाइन-प्रथम IndexedDB + Service Worker' : 'Offline-First IndexedDB & Service Worker',
      detail:
        lang === 'hi'
          ? 'नेटवर्क न होने पर वॉइस और बिल स्थानीय कतार में सहेजे जाते हैं और ऑनलाइन होते ही सिंक होते हैं।'
          : 'Voice entries and compressed bill photos queue in IndexedDB offline and auto-sync on reconnect.',
    },
    {
      title: lang === 'hi' ? 'WCAG 2.1 AA सुलभता मानक' : 'WCAG 2.1 AA Accessibility',
      detail:
        lang === 'hi'
          ? 'उच्च-कंट्रास्ट A+ मोड, बोलकर सुनाना (वाचन), 2px फ़ोकस रिंग और Escape संवाद बंद।'
          : 'A+ large-text mode, SpeechSynthesis voice readout, focus-trapped dialogs, and aria-live announcements.',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-4 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
            <Database className="w-4 h-4 text-[#14532D]" aria-hidden="true" focusable="false" />
            <span>
              IndexedDB Sync Queue ({offlineQueue.length}) ·{' '}
              {isOnline ? t('onlineStatus') : t('offlineStatus')}
            </span>
          </div>
          {offlineQueue.length > 0 && isOnline && (
            <button
              type="button"
              onClick={onSyncNow}
              className="rounded bg-[#14532D] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0F3D21]"
            >
              {t('syncNowBtn')}
            </button>
          )}
        </div>
        {offlineQueue.length === 0 ? (
          <p className="text-xs text-[#57534E]">
            {lang === 'hi'
              ? 'ऑफ़लाइन कतार खाली है — सभी प्रविष्टियाँ सिंक हैं।'
              : 'Offline sync queue is empty — all local entries are synchronized.'}
          </p>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {offlineQueue.map((q) => (
              <li
                key={q.id}
                className="rounded border border-[#DDD6CB] bg-white px-2.5 py-1.5 flex items-center justify-between gap-2"
              >
                <span className="truncate text-[#1C1917]">
                  {q.kind === 'VOICE_COMMAND' ? q.utterance : q.label}
                </span>
                <span className="font-mono text-[11px] uppercase text-[#92400E]">{q.status}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="divide-y divide-[#EAE5DC] rounded-md border border-[#DDD6CB] bg-white">
        {securityChecks.map((item) => (
          <div key={item.title} className="p-3.5 flex items-start gap-3">
            <ShieldCheck
              className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5"
              aria-hidden="true"
              focusable="false"
            />
            <div>
              <div className="text-xs font-bold text-[#1C1917]">{item.title}</div>
              <p className="text-xs text-[#44403C] mt-0.5">{item.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
