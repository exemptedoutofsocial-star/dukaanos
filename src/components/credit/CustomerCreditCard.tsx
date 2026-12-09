import { Check, Plus, QrCode, Wallet } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type { CustomerAccount } from '../../types/domain';
import { formatINR, formatTimeShort } from '../../utils/formatters';

export interface CustomerCreditCardProps {
  /** Customer credit ledger account. */
  customer: CustomerAccount;
  /** Whether this customer is currently selected in the reminder studio. */
  isSelected: boolean;
  /** Whether the inline cash/credit input tray is open for this customer. */
  isActionOpen: boolean;
  /** Current inline amount input value. */
  actionAmount: string;
  /** Selects this customer in the reminder studio. */
  onSelect: () => void;
  /** Opens the UPI/PayU collection modal for this customer. */
  onOpenUpiCollect: () => void;
  /** Opens the inline cash settlement or add-credit input tray. */
  onStartAction: (kind: 'cash' | 'credit', defaultAmt: string) => void;
  /** Updates the inline amount input value. */
  onActionAmountChange: (val: string) => void;
  /** Confirms the inline cash/credit action. */
  onConfirmAction: () => void;
  /** Cancels the inline action tray. */
  onCancelAction: () => void;
}

/**
 * Single customer credit card displaying pending balance, overdue aging,
 * trust tier, and quick UPI/Cash/Credit settlement actions.
 */
export function CustomerCreditCard({
  customer,
  isSelected,
  isActionOpen,
  actionAmount,
  onSelect,
  onOpenUpiCollect,
  onStartAction,
  onActionAmountChange,
  onConfirmAction,
  onCancelAction,
}: CustomerCreditCardProps) {
  const { t, lang } = useTranslation();
  const name = lang === 'hi' ? customer.nameHi : customer.name;
  const note = lang === 'hi' ? customer.lastTransactionNoteHi : customer.lastTransactionNote;
  const isSettled = customer.pendingBalance === 0;

  const trustLabel =
    customer.trustScore === 'Regular'
      ? t('trustRegular')
      : customer.trustScore === 'Delayed'
      ? t('trustDelayed')
      : t('trustFollowUp');

  return (
    <div
      className={`rounded-lg border bg-white p-4 transition-colors shadow-[0_1px_2px_rgba(28,25,23,0.04)] ${
        isSelected ? 'border-[#14532D] ring-1 ring-[#14532D]/20' : 'border-[#DDD6CB]'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <button type="button" onClick={onSelect} className="text-left flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[#1C1917]">{name}</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                customer.trustScore === 'Needs Follow-up'
                  ? 'bg-[#FEF2F2] text-[#991B1B]'
                  : customer.trustScore === 'Delayed'
                  ? 'bg-[#FFFBEB] text-[#92400E]'
                  : 'bg-[#ECFDF5] text-[#14532D]'
              }`}
            >
              {trustLabel}
            </span>
          </div>
          <div className="text-xs font-mono text-[#57534E] mt-0.5">+91 {customer.phone}</div>
          <p className="text-xs text-[#44403C] mt-1">
            {t('lastTxnPrefix')} ({customer.lastTransactionDate}): {note}
          </p>
          {customer.lastReminderSentAt && (
            <p className="text-[11px] text-[#14532D] font-medium mt-1">
              {t('reminderLoggedAtPrefix')} {formatTimeShort(customer.lastReminderSentAt)}
            </p>
          )}
        </button>

        <div className="text-left sm:text-right shrink-0">
          <div
            className={`text-lg font-mono font-bold tabular-nums ${
              isSettled ? 'text-[#14532D]' : 'text-[#991B1B]'
            }`}
          >
            {isSettled ? t('settledLabel') : formatINR(customer.pendingBalance)}
          </div>
          {!isSettled && (
            <div className="text-[11px] font-mono text-[#991B1B] font-semibold">
              {customer.daysOverdue} {t('daysOverdueSuffix')}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-[#EAE5DC] flex flex-wrap gap-2">
        {!isSettled && (
          <button
            type="button"
            onClick={onOpenUpiCollect}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3D21]"
          >
            <QrCode className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            {t('collectUpiBtn')}
          </button>
        )}
        {!isSettled && (
          <button
            type="button"
            onClick={() => onStartAction('cash', String(customer.pendingBalance))}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
          >
            <Wallet className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" focusable="false" />
            {t('recordCashBtn')}
          </button>
        )}
        <button
          type="button"
          onClick={() => onStartAction('credit', '')}
          className="inline-flex items-center gap-1 rounded-md border border-[#DDD6CB] bg-white px-3 py-1.5 text-xs font-semibold text-[#44403C] hover:bg-[#F7F5F0]"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
          {t('addCreditBtn')}
        </button>
      </div>

      {isActionOpen && (
        <div className="mt-2.5 flex items-center gap-2 rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-2.5">
          <input
            type="number"
            min={1}
            value={actionAmount}
            onChange={(e) => onActionAmountChange(e.target.value)}
            aria-label={lang === 'hi' ? 'राशि ₹' : 'Amount ₹'}
            placeholder={lang === 'hi' ? 'राशि ₹' : 'Amount ₹'}
            className="w-32 rounded border border-[#DDD6CB] bg-white px-2.5 py-1.5 text-xs font-mono"
          />
          <button
            type="button"
            onClick={onConfirmAction}
            className="rounded bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3D21]"
          >
            <Check className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" focusable="false" />
            {lang === 'hi' ? 'पुष्टि करें' : 'Confirm'}
          </button>
          <button
            type="button"
            onClick={onCancelAction}
            className="rounded border border-[#DDD6CB] bg-white px-2.5 py-1.5 text-xs text-[#44403C]"
          >
            {t('cancelBtn')}
          </button>
        </div>
      )}
    </div>
  );
}
