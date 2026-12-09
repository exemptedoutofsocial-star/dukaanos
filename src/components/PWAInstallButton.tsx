import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useTranslation } from '../i18n/useTranslation';

export function PWAInstallButton() {
  const { canInstall, isInstalled, isIOS, install } = usePWAInstall();
  const { t, lang } = useTranslation();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (canInstall) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 rounded-md border border-[#14532D] bg-[#ECFDF5] px-2.5 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-[#D1FAE5] transition-colors"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{t('installAppBtn')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F7F5F0]"
        >
          <Download className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
          <span>{t('installIosBtn')}</span>
        </button>
        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('installIosBtn')}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          >
            <div className="w-full max-w-sm rounded-lg border border-[#DDD6CB] bg-white p-5 shadow-lg">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-[#1C1917]">{t('installIosBtn')}</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={t('closeBtn')}
                  className="p-1 rounded text-[#57534E] hover:bg-[#F7F5F0]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#44403C] leading-relaxed">
                {lang === 'hi'
                  ? 'Safari में शेयर आइकन दबाएँ और फिर "होम स्क्रीन पर जोड़ें" चुनें।'
                  : 'Tap the Share button in Safari, then choose "Add to Home Screen" for offline desktop-like access.'}
              </p>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
