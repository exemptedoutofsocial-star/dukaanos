import { useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { OVERDUE_DAYS_THRESHOLD } from '../constants/config';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useTranslation } from '../i18n/useTranslation';
import { draftCreditReminder } from '../services/geminiService';
import { buildNpciUpiUri } from '../services/upiService';
import type {
  AiTraceEntry,
  CreditReminderDraft,
  CustomerAccount,
  ReminderTone,
  StoreProfile,
} from '../types/domain';
import { formatINR } from '../utils/formatters';
import { CustomerCreditCard } from './credit/CustomerCreditCard';
import { ReminderStudioPanel } from './credit/ReminderStudioPanel';

export interface CreditLedgerProps {
  /** Active store workspace profile. */
  store: StoreProfile;
  /** Whether online connectivity is available for Gemini drafting. */
  isOnline: boolean;
  /** Optional customer ID pre-focused from a Today's Desk alert. */
  initialCustomerId?: string;
  /** Adds a manual credit charge to a customer account. */
  onAddCredit: (customerId: string, amount: number, note: string) => void;
  /** Records a cash credit settlement. */
  onRecordCashPayment: (customerId: string, amount: number) => void;
  /** Opens the UPI / PayU collection modal for a customer. */
  onOpenUpiCollect: (customer: CustomerAccount) => void;
  /** Logs a sent WhatsApp reminder in the store ledger. */
  onLogReminderSent: (customerId: string, message: string) => void;
  /** Appends an AI trace entry to diagnostics. */
  onAddTrace: (trace: AiTraceEntry) => void;
}

/**
 * Customer Credit Ledger module with debounced search, WAI-ARIA overdue filter
 * tabs, inline cash/credit entry, UPI collection launch, and WhatsApp Reminder Studio.
 */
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
  const debouncedSearch = useDebouncedValue(search.trim().toLowerCase());
  const [filter, setFilter] = useState<'all' | 'overdue'>('all');
  const [selectionState, setSelectionState] = useState<{
    focusKey: string;
    id: string;
  }>({
    focusKey: `${store.id}:${initialCustomerId ?? ''}`,
    id: initialCustomerId || store.customers[0]?.id || '',
  });
  const focusKey = `${store.id}:${initialCustomerId ?? ''}`;
  const rawSelectedId =
    selectionState.focusKey === focusKey
      ? selectionState.id
      : initialCustomerId || store.customers[0]?.id || '';
  const selectedId = store.customers.some((c) => c.id === rawSelectedId)
    ? rawSelectedId
    : store.customers[0]?.id || '';
  const setSelectedId = (id: string) => setSelectionState({ focusKey, id });

  const allTabRef = useRef<HTMLButtonElement | null>(null);
  const overdueTabRef = useRef<HTMLButtonElement | null>(null);

  const [tone, setTone] = useState<ReminderTone>('polite');
  const [isDrafting, setIsDrafting] = useState(false);
  const draftContextKey = `${selectedId}:${store.id}:${lang}`;
  const [draftState, setDraftState] = useState<{
    key: string;
    error: string;
    draft: CreditReminderDraft | null;
    messageText: string;
    logged: boolean;
  }>({ key: draftContextKey, error: '', draft: null, messageText: '', logged: false });
  const [copied, setCopied] = useState(false);

  const activeDraft =
    draftState.key === draftContextKey
      ? draftState
      : { key: draftContextKey, error: '', draft: null, messageText: '', logged: false };
  const draftError = activeDraft.error;
  const draft = activeDraft.draft;
  const messageText = activeDraft.messageText;
  const logged = activeDraft.logged;
  const setMessageText = (text: string) =>
    setDraftState({ ...activeDraft, key: draftContextKey, messageText: text });
  const setLogged = (val: boolean) =>
    setDraftState({ ...activeDraft, key: draftContextKey, logged: val });

  const [actionMode, setActionMode] = useState<{
    customerId: string;
    kind: 'credit' | 'cash';
  } | null>(null);
  const [actionAmount, setActionAmount] = useState('');

  const filteredCustomers = useMemo(() => {
    return store.customers.filter((c) => {
      if (filter === 'overdue' && !(c.pendingBalance > 0 && c.daysOverdue > OVERDUE_DAYS_THRESHOLD)) {
        return false;
      }
      if (!debouncedSearch) return true;
      return (
        c.name.toLowerCase().includes(debouncedSearch) ||
        c.nameHi.toLowerCase().includes(debouncedSearch) ||
        c.phone.includes(debouncedSearch)
      );
    });
  }, [store.customers, filter, debouncedSearch]);

  const totalReceivable = useMemo(
    () => store.customers.reduce((sum, c) => sum + c.pendingBalance, 0),
    [store.customers]
  );
  const selectedCustomer = store.customers.find((c) => c.id === selectedId) || null;

  const handleDraftReminder = async () => {
    if (!selectedCustomer || selectedCustomer.pendingBalance <= 0) return;
    setDraftState({ key: draftContextKey, error: '', draft: null, messageText: '', logged: false });
    if (!isOnline) {
      setDraftState({
        key: draftContextKey,
        error:
          lang === 'hi'
            ? 'ऑफ़लाइन मोड में Gemini संदेश तैयार नहीं किया जा सकता। कृपया ऑनलाइन होने पर पुनः प्रयास करें।'
            : 'Reconnect to generate a custom Gemini reminder message.',
        draft: null,
        messageText: '',
        logged: false,
      });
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
      setDraftState({
        key: draftContextKey,
        error: '',
        draft: res.data,
        messageText: res.data.message,
        logged: false,
      });
    } catch (err) {
      setDraftState({
        key: draftContextKey,
        error: err instanceof Error ? err.message : 'Failed to draft reminder.',
        draft: null,
        messageText: '',
        logged: false,
      });
    } finally {
      setIsDrafting(false);
    }
  };

  const handleCopy = async () => {
    if (!messageText.trim()) return;
    try {
      await navigator.clipboard.writeText(messageText.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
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

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = filter === 'all' ? 'overdue' : 'all';
      setFilter(next);
      (next === 'all' ? allTabRef.current : overdueTabRef.current)?.focus();
    }
  };

  return (
    <div className="space-y-5">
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
        <div className="xl:col-span-7 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
                focusable="false"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label={t('searchCustomerPlaceholder')}
                placeholder={t('searchCustomerPlaceholder')}
                className="w-full rounded-md border border-[#DDD6CB] bg-white pl-9 pr-3 py-2 text-xs text-[#1C1917]"
              />
            </div>
            <div
              role="tablist"
              aria-label={t('creditTitle')}
              className="inline-flex rounded-md border border-[#DDD6CB] bg-white p-0.5 text-xs shrink-0"
            >
              <button
                ref={allTabRef}
                id="credit-tab-all"
                type="button"
                role="tab"
                aria-selected={filter === 'all'}
                aria-controls="credit-list-panel"
                tabIndex={filter === 'all' ? 0 : -1}
                onClick={() => setFilter('all')}
                onKeyDown={handleTabKeyDown}
                className={`rounded px-3 py-1.5 font-semibold ${
                  filter === 'all' ? 'bg-[#14532D] text-white' : 'text-[#44403C]'
                }`}
              >
                {t('filterAllCustomers')}
              </button>
              <button
                ref={overdueTabRef}
                id="credit-tab-overdue"
                type="button"
                role="tab"
                aria-selected={filter === 'overdue'}
                aria-controls="credit-list-panel"
                tabIndex={filter === 'overdue' ? 0 : -1}
                onClick={() => setFilter('overdue')}
                onKeyDown={handleTabKeyDown}
                className={`rounded px-3 py-1.5 font-semibold ${
                  filter === 'overdue' ? 'bg-[#991B1B] text-white' : 'text-[#44403C]'
                }`}
              >
                {t('filterOverdueCustomers')}
              </button>
            </div>
          </div>

          <div
            id="credit-list-panel"
            role="tabpanel"
            aria-labelledby={`credit-tab-${filter}`}
            className="space-y-2.5"
          >
            {filteredCustomers.map((cust) => (
              <CustomerCreditCard
                key={cust.id}
                customer={cust}
                isSelected={cust.id === selectedId}
                isActionOpen={actionMode?.customerId === cust.id}
                actionAmount={actionAmount}
                onSelect={() => setSelectedId(cust.id)}
                onOpenUpiCollect={() => onOpenUpiCollect(cust)}
                onStartAction={(kind, defaultAmt) => {
                  setActionMode({ customerId: cust.id, kind });
                  setActionAmount(defaultAmt);
                }}
                onActionAmountChange={setActionAmount}
                onConfirmAction={handleConfirmInlineAction}
                onCancelAction={() => setActionMode(null)}
              />
            ))}
          </div>
        </div>

        <ReminderStudioPanel
          customer={selectedCustomer}
          tone={tone}
          isDrafting={isDrafting}
          draftError={draftError}
          draft={draft}
          messageText={messageText}
          copied={copied}
          logged={logged}
          onToneChange={setTone}
          onDraftReminder={() => void handleDraftReminder()}
          onMessageChange={setMessageText}
          onCopy={() => void handleCopy()}
          onLogSent={() => {
            if (!selectedCustomer) return;
            onLogReminderSent(selectedCustomer.id, messageText);
            setLogged(true);
          }}
        />
      </div>
    </div>
  );
}
