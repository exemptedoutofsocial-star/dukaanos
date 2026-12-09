import { Check } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type { PasswordStrengthResult } from '../../utils/authValidation';

export interface PasswordStrengthMeterProps {
  /** Element ID referenced by the password input's aria-describedby attribute. */
  id: string;
  /** Evaluated 5-rule password strength result. */
  strength: PasswordStrengthResult;
  /** Whether to show the numeric score header row. */
  showScoreHeader?: boolean;
}

/**
 * Displays a 5-bar password strength gauge and per-rule checklist.
 */
export function PasswordStrengthMeter({
  id,
  strength,
  showScoreHeader = true,
}: PasswordStrengthMeterProps) {
  const { t } = useTranslation();

  const rules: Array<{ key: keyof PasswordStrengthResult['rules']; label: string }> = [
    { key: 'minLength', label: t('authRuleMinLen') },
    { key: 'hasUpper', label: t('authRuleUpper') },
    { key: 'hasLower', label: t('authRuleLower') },
    { key: 'hasNumber', label: t('authRuleNumber') },
    { key: 'hasSpecial', label: t('authRuleSpecial') },
  ];

  const strengthColor =
    strength.score <= 2
      ? 'bg-[#991B1B]'
      : strength.score <= 4
      ? 'bg-[#B45309]'
      : 'bg-[#14532D]';

  return (
    <div id={id} className="mt-2.5 space-y-1.5">
      {showScoreHeader && (
        <div className="flex items-center justify-between text-[11px] text-[#57534E]">
          <span>{t('authStrengthLabel')}</span>
          <span className="font-mono tabular-nums">{strength.score}/5</span>
        </div>
      )}
      <div className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((idx) => (
          <div
            key={idx}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              idx <= strength.score ? strengthColor : 'bg-[#E7E2D8]'
            }`}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {rules.map((rule) => {
          const met = strength.rules[rule.key];
          return (
            <span
              key={rule.key}
              className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                met ? 'text-[#14532D]' : 'text-[#78716C]'
              }`}
            >
              <Check className="w-3 h-3" aria-hidden="true" focusable="false" />
              {rule.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
