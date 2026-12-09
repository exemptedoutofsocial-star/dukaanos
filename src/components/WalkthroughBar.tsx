import { CheckCircle2, Circle, Compass, X } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';

export interface WalkthroughProgress {
  billScanned: boolean;
  voiceParsed: boolean;
  upiTested: boolean;
  testsOpened: boolean;
}

interface WalkthroughBarProps {
  progress: WalkthroughProgress;
  onSelectStep: (step: 1 | 2 | 3 | 4) => void;
  onDismiss: () => void;
}

export function WalkthroughBar({ progress, onSelectStep, onDismiss }: WalkthroughBarProps) {
  const { t } = useTranslation();

  const steps: Array<{ id: 1 | 2 | 3 | 4; label: string; done: boolean }> = [
    { id: 1, label: t('walkthroughStep1'), done: progress.billScanned },
    { id: 2, label: t('walkthroughStep2'), done: progress.voiceParsed },
    { id: 3, label: t('walkthroughStep3'), done: progress.upiTested },
    { id: 4, label: t('walkthroughStep4'), done: progress.testsOpened },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const allDone = completedCount === steps.length;

  return (
    <div
      role="region"
      aria-label={t('walkthroughBarTitle')}
      className="no-print border-b border-[#DDD6CB] bg-[#FAF8F3] px-4 py-2"
    >
      <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14532D] shrink-0 mr-1">
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('walkthroughBarTitle')}</span>
            <span className="font-mono text-[11px] text-[#57534E] tabular-nums">
              ({completedCount}/4)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {steps.map((step) => (
              <button
                key={step.id}
                type="button"
                onClick={() => onSelectStep(step.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  step.done
                    ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#14532D]'
                    : 'border-[#DDD6CB] bg-white text-[#44403C] hover:border-[#14532D] hover:text-[#14532D]'
                }`}
              >
                {step.done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#14532D] shrink-0" aria-hidden="true" />
                ) : (
                  <Circle className="w-3 h-3 text-[#8A847A] shrink-0" aria-hidden="true" />
                )}
                <span>{step.label}</span>
              </button>
            ))}
          </div>

          {allDone && (
            <span className="text-[11px] font-semibold text-[#14532D]">
              {t('walkthroughDoneMsg')}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('walkthroughDismissAria')}
          className="rounded p-1 text-[#57534E] hover:bg-[#EAE5DC] hover:text-[#1C1917] shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
