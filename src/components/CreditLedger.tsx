import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquare,
  Plus,
  QrCode,
  Search,
  Wallet,
} from 'lucide-react';
import type {
  AiTraceEntry,
  CreditReminderDraft,
  CustomerAccount,
  ReminderTone,
  StoreProfile,
} from '../types/domain';
import { useTranslation } from '../i18n/useTranslation';
import { formatINR, formatTimeShort } from '../utils/formatters';
import { buildNpciUpiUri } from '../services/upiService';
import { draftCreditReminder } from '../services/geminiService';
import { isSafeExternalUrl } from '../utils/security';

interface CreditLedgerProps {
  store: StoreProfile;
  isOnline: boolean;
  initialCustomerId?: string;
  onAddCredit: (customerId: string, amount: number, note: string) => void;
  onRecordCashPayment: (customerId: string, amount: number) => void;
  onOpenUpiCollect: (customer: CustomerAccount) => void;
  onLogReminderSent: (customerId: string, message: string) => void;
  onAddTrace: (trace: AiTraceEntry) => void;
}

export function CreditLedger({
  store,
  isOnline,
  initialCustomerId,
  onAddCredit,
  onRecordCashPayment,
  onOpenUpiCollect,
  onLogReminderSent,
  onAddTrace,
}: CreditLedgerProps) {
  const { t, lang } = useTranslation();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'overdue'>('all');
  const [selectedId, setSelectedId] = useState<string>(
    initialCustomerId || store.customers[0]?.id || ''
  );

  // Reminder Studio state
  const [tone, setTone] = useState<ReminderTone>('polite');
  const [isDrafting, setIsDrafting] = useState(false);
  const [draftError, setDraftError] = useState('');
  const [draft, setDraft] = useState<CreditReminderDraft | null>(null);
  const [messageText, setMessageText] = useState('');
  const [copied, setCopied] = useState(false);
  const [logged, setLogged] = useState(false);

  // Inline quick add credit / cash settle
  const [actionMode, setActionMode] = useState<{
    customerId: string;
    kind: 'credit' | 'cash';
  } | null>(null);
  const [actionAmount, setActionAmount] = useState('');

  useEffect(() => {
    if (initialCustomerId) {
      setSelectedId(initialCustomerId);
    } else if (!store.customers.some((c) => c.id === selectedId)) {
      setSelectedId(store.customers[0]?.id || '');
    }
  }, [initialCustomerId, store.customers, selectedId]);

  useEffect(() => {
    setDraft(null);
    setMessageText('');
    setDraftError('');
    setLogged(false);
  }, [selectedId, store.id, lang]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.customers.filter((c) => {
      if (filter === 'overdue' && !(c.pendingBalance > 0 && c.daysOverdue > 7)) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.nameHi.toLowerCase().includes(q) ||
        c.phone.includes(q)
      );
    });
  }, [store.customers, filter, search]);

  const totalReceivable = useMemo(
    () => store.customers.reduce((sum, c) => sum + c.pendingBalance, 0),
    [store.customers]
  );

  const selectedCustomer = store.customers.find((c) => c.id === selectedId) || null;

  const handleDraftReminder = async () => {
    if (!selectedCustomer || selectedCustomer.pendingBalance <= 0) return;
    setDraftError('');
    setLogged(false);

    if (!isOnline) {
      setDraftError(
        lang === 'hi'
          ? 'ऑफ़लाइन मोड में Gemini संदेश तैयार नहीं किया जा सकता। कृपया ऑनलाइन होने पर पुनः प्रयास करें।'
          : 'Reconnect to generate a custom Gemini reminder message.'
      );
      return;
    }

    setIsDrafting(true);
    try {
      const custName = lang === 'hi' ? selectedCustomer.nameHi : selectedCustomer.name;
      const { uri: upiLink } = buildNpciUpiUri({
        merchantVpa: store.upiId,
        merchantName: store.name,
        amount: selectedCustomer.pendingBalance,
        note: `Credit settlement - ${selectedCustomer.name}`,
      });
      const res = await draftCreditReminder({
        store,
        customerName: custName,
        pendingBalance: selectedCustomer.pendingBalance,
        daysOverdue: selectedCustomer.daysOverdue,
        tone,
        lang,
        upiLink,
      });
      onAddTrace(res.trace);
      setDraft(res.data);
      setMessageText(res.data.message);
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Failed to draft reminder.');
    } finally {
      setIsDrafting(false);
    }
  };

  const whatsappUrl = useMemo(() => {
    if (!selectedCustomer || !messageText.trim()) return '';
    const digits = selectedCustomer.phone.replace(/\D/g, '');
    const phone = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${phone}?text=${encodeURIComponent(messageText.trim())}`;
  }, [selectedCustomer, messageText]);

  const handleCopy = async () => {
    if (!messageText.trim()) return;
    try {
      await navigator.clipboard.writeText(messageText.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleConfirmInlineAction = () => {
    if (!actionMode) return;
    const amt = Math.round(Number(actionAmount) || 0);
    if (amt <= 0) return;
    if (actionMode.kind === 'credit') {
      onAddCredit(
        actionMode.customerId,
        amt,
        lang === 'hi' ? 'मैन्युअल उधार प्रविष्टि' : 'Manual credit entry'
      );
    } else {
      onRecordCashPayment(actionMode.customerId, amt);
    }
    setActionMode(null);
    setActionAmount('');
  };

  const trustLabel = (score: CustomerAccount['trustScore']) => {
    if (score === 'Regular') return t('trustRegular');
    if (score === 'Delayed') return t('trustDelayed');
    return t('trustFollowUp');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-[#1C1917]">{t('creditTitle')}</h1>
        <div className="rounded-lg border border-[#DDD6CB] bg-white px-4 py-2.5 text-right shrink-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            {t('totalReceivableLabel')}
          </div>
          <div className="text-xl font-mono font-bold text-[#991B1B] tabular-nums">
            {formatINR(totalReceivable)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Customer List */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label={t('searchCustomerPlaceholder')}
                placeholder={t('searchCustomerPlaceholder')}
                className="w-full rounded-md border border-[#DDD6CB] bg-white pl-9 pr-3 py-2 text-xs text-[#1C1917]"
              />
            </div>
            <div className="inline-flex rounded-md border border-[#DDD6CB] bg-white p-0.5 text-xs shrink-0">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`rounded px-3 py-1.5 font-semibold ${
                  filter === 'all' ? 'bg-[#14532D] text-white' : 'text-[#44403C]'
                }`}
              >
                {t('filterAllCustomers')}
              </button>
              <button
                type="button"
                onClick={() => setFilter('overdue')}
                className={`rounded px-3 py-1.5 font-semibold ${
                  filter === 'overdue' ? 'bg-[#991B1B] text-white' : 'text-[#44403C]'
                }`}
              >
                {t('filterOverdueCustomers')}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredCustomers.map((cust) => {
              const isSelected = cust.id === selectedId;
              const name = lang === 'hi' ? cust.nameHi : cust.name;
              const note = lang === 'hi' ? cust.lastTransactionNoteHi : cust.lastTransactionNote;
              const isSettled = cust.pendingBalance === 0;
              const isActionOpen = actionMode?.customerId === cust.id;

              return (
                <div
                  key={cust.id}
                  className={`rounded-lg border bg-white p-4 transition-colors shadow-[0_1px_2px_rgba(28,25,23,0.04)] ${
                    isSelected ? 'border-[#14532D] ring-1 ring-[#14532D]/20' : 'border-[#DDD6CB]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedId(cust.id)}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#1C1917]">{name}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            cust.trustScore === 'Needs Follow-up'
                              ? 'bg-[#FEF2F2] text-[#991B1B]'
                              : cust.trustScore === 'Delayed'
                              ? 'bg-[#FFFBEB] text-[#92400E]'
                              : 'bg-[#ECFDF5] text-[#14532D]'
                          }`}
                        >
                          {trustLabel(cust.trustScore)}
                        </span>
                      </div>
                      <div className="text-xs font-mono text-[#57534E] mt-0.5">+91 {cust.phone}</div>
                      <p className="text-xs text-[#44403C] mt-1">
                        {t('lastTxnPrefix')} ({cust.lastTransactionDate}): {note}
                      </p>
                      {cust.lastReminderSentAt && (
                        <p className="text-[11px] text-[#14532D] font-medium mt-1">
                          {t('reminderLoggedAtPrefix')} {formatTimeShort(cust.lastReminderSentAt)}
                        </p>
                      )}
                    </button>

                    <div className="text-left sm:text-right shrink-0">
                      <div
                        className={`text-lg font-mono font-bold tabular-nums ${
                          isSettled ? 'text-[#14532D]' : 'text-[#991B1B]'
                        }`}
                      >
                        {isSettled ? t('settledLabel') : formatINR(cust.pendingBalance)}
                      </div>
                      {!isSettled && (
                        <div className="text-[11px] font-mono text-[#991B1B] font-semibold">
                          {cust.daysOverdue} {t('daysOverdueSuffix')}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Action Row */}
                  <div className="mt-3 pt-3 border-t border-[#EAE5DC] flex flex-wrap gap-2">
                    {!isSettled && (
                      <button
                        type="button"
                        onClick={() => onOpenUpiCollect(cust)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                      >
                        <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                        {t('collectUpiBtn')}
                      </button>
                    )}
                    {!isSettled && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionMode({ customerId: cust.id, kind: 'cash' });
                          setActionAmount(String(cust.pendingBalance));
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
                      >
                        <Wallet className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
                        {t('recordCashBtn')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setActionMode({ customerId: cust.id, kind: 'credit' });
                        setActionAmount('');
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#DDD6CB] bg-white px-3 py-1.5 text-xs font-semibold text-[#44403C] hover:bg-[#F7F5F0]"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      {t('addCreditBtn')}
                    </button>
                  </div>

                  {isActionOpen && (
                    <div className="mt-2.5 flex items-center gap-2 rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-2.5">
                      <input
                        type="number"
                        min={1}
                        value={actionAmount}
                        onChange={(e) => setActionAmount(e.target.value)}
                        placeholder={lang === 'hi' ? 'राशि ₹' : 'Amount ₹'}
                        className="w-32 rounded border border-[#DDD6CB] bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleConfirmInlineAction}
                        className="rounded bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                      >
                        <Check className="w-3.5 h-3.5 inline mr-1" />
                        {lang === 'hi' ? 'पुष्टि करें' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActionMode(null)}
                        className="rounded border border-[#DDD6CB] bg-white px-2.5 py-1.5 text-xs text-[#44403C]"
                      >
                        {t('cancelBtn')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: WhatsApp Payment Reminder Studio */}
        <section className="xl:col-span-5 rounded-lg border border-[#DDD6CB] bg-white overflow-hidden shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="border-b border-[#DDD6CB] bg-[#F7F5F0] px-4 py-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#1C1917]">{t('reminderStudioTitle')}</h2>
            </div>
            {selectedCustomer && (
              <p className="text-xs text-[#44403C] mt-0.5">
                {t('selectedCustomerPrefix')}:{' '}
                <span className="font-semibold text-[#1C1917]">
                  {lang === 'hi' ? selectedCustomer.nameHi : selectedCustomer.name}
                </span>{' '}
                · <span className="font-mono">{formatINR(selectedCustomer.pendingBalance)}</span>
              </p>
            )}
          </div>

          <div className="p-4 space-y-4">
            {!selectedCustomer || selectedCustomer.pendingBalance === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <div className="text-sm font-bold text-[#14532D]">{t('accountSettledTitle')}</div>
                <p className="text-xs text-[#57534E] max-w-xs mx-auto">{t('accountSettledSub')}</p>
              </div>
            ) : (
              <>
                {/* Tone selector */}
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#1C1917]">{t('reminderToneLabel')}</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ['polite', t('tonePolite')],
                        ['standard', t('toneStandard')],
                        ['firm', t('toneFirm')],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setTone(val)}
                        className={`rounded-md border px-2.5 py-2 text-xs font-semibold transition-colors ${
                          tone === val
                            ? 'border-[#14532D] bg-[#ECFDF5] text-[#14532D]'
                            : 'border-[#DDD6CB] bg-white text-[#44403C] hover:bg-[#F7F5F0]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isDrafting}
                  onClick={handleDraftReminder}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
                >
                  {isDrafting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {isDrafting ? t('draftingReminderBtn') : t('draftReminderBtn')}
                </button>

                {draftError && (
                  <div role="alert" className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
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
                        onChange={(e) => setMessageText(e.target.value)}
                        className="w-full rounded-md border border-[#DDD6CB] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#1C1917]"
                      />
                    </div>

                    {/* Stacked clean CTA buttons (no cramped 3-column squeeze) */}
                    <div className="space-y-2">
                      {whatsappUrl && isSafeExternalUrl(whatsappUrl) && (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          {t('openWhatsappBtn')}
                        </a>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={handleCopy}
                          className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          {copied ? t('copiedBtn') : t('copyMsgBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onLogReminderSent(selectedCustomer.id, messageText);
                            setLogged(true);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#14532D] bg-[#ECFDF5] px-3 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#D1FAE5]"
                        >
                          <Check className="w-3.5 h-3.5" />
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
      </div>
    </div>
  );
}
