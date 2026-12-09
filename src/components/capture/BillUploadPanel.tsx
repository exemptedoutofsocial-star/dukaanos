import { useRef } from 'react';
import { RefreshCw, Upload } from 'lucide-react';
import { ALLOWED_IMAGE_MIME_TYPES } from '../../constants/config';
import { useTranslation } from '../../i18n/useTranslation';
import type { ImageCompressionMetrics } from '../../types/domain';
import { formatCompressionSummary } from '../../utils/imageOptimizer';

export interface BillUploadPanelProps {
  /** Compressed preview data URL, if an invoice is loaded. */
  previewUrl: string;
  /** Client-side Canvas compression savings metadata. */
  compressionMeta: ImageCompressionMetrics | null;
  /** Whether Vision OCR scanning is actively running. */
  isScanning: boolean;
  /** Handles a user-selected or dropped File object. */
  onFileSelected: (file?: File) => void;
  /** Re-runs scanning on the currently loaded preview image. */
  onRescan: () => void;
  /** Loads one of the two built-in canvas sample invoices. */
  onSelectSampleBill: (kind: 'handwritten' | 'gst') => void;
}

/**
 * Left-hand bill upload dropzone with MIME-restricted file picker, compressed
 * preview badge, and 1-click sample invoice triggers.
 */
export function BillUploadPanel({
  previewUrl,
  compressionMeta,
  isScanning,
  onFileSelected,
  onRescan,
  onSelectSampleBill,
}: BillUploadPanelProps) {
  const { t, lang } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="xl:col-span-4 space-y-4">
      <div className="rounded-lg border border-[#DDD6CB] bg-white p-4 space-y-3.5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
        <h2 className="text-sm font-bold text-[#1C1917]">{t('uploadBillTitle')}</h2>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            onFileSelected(e.dataTransfer.files?.[0]);
          }}
          className="rounded-md border-2 border-dashed border-[#DDD6CB] bg-[#FAF9F6] p-5 text-center space-y-3"
        >
          <Upload
            className="w-6 h-6 text-[#14532D] mx-auto"
            aria-hidden="true"
            focusable="false"
          />
          <p className="text-xs text-[#44403C]">{t('dropzoneText')}</p>
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_IMAGE_MIME_TYPES.join(',')}
            aria-label={t('choosePhotoBtn')}
            className="hidden"
            onChange={(e) => {
              onFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
          >
            {t('choosePhotoBtn')}
          </button>
        </div>

        {previewUrl && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1C1917]">
                {lang === 'hi' ? 'संपीड़ित बिल पूर्वावलोकन' : 'Compressed Invoice Preview'}
              </span>
              <button
                type="button"
                onClick={onRescan}
                disabled={isScanning}
                className="inline-flex items-center gap-1 text-[#14532D] font-semibold hover:underline"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" focusable="false" />
                {t('rescanBtn')}
              </button>
            </div>
            <img
              src={previewUrl}
              alt="Supplier invoice preview"
              className="w-full max-h-60 object-contain rounded border border-[#DDD6CB] bg-[#F7F5F0]"
            />
            {compressionMeta && (
              <p className="text-[11px] font-mono text-[#14532D] bg-[#ECFDF5] rounded px-2.5 py-1.5 border border-[#BBF7D0]">
                {formatCompressionSummary(compressionMeta)}
              </p>
            )}
          </div>
        )}

        <div className="pt-2 border-t border-[#EAE5DC] space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
            {t('sampleBillsHeading')}
          </div>
          <button
            type="button"
            disabled={isScanning}
            onClick={() => onSelectSampleBill('handwritten')}
            className="w-full text-left rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-3 hover:border-[#14532D] hover:bg-[#ECFDF5]/60 transition-colors"
          >
            <div className="text-xs font-bold text-[#1C1917]">{t('sampleBill1Title')}</div>
            <div className="text-[11px] text-[#44403C] mt-0.5">{t('sampleBill1Desc')}</div>
          </button>
          <button
            type="button"
            disabled={isScanning}
            onClick={() => onSelectSampleBill('gst')}
            className="w-full text-left rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-3 hover:border-[#14532D] hover:bg-[#ECFDF5]/60 transition-colors"
          >
            <div className="text-xs font-bold text-[#1C1917]">{t('sampleBill2Title')}</div>
            <div className="text-[11px] text-[#44403C] mt-0.5">{t('sampleBill2Desc')}</div>
          </button>
        </div>
      </div>
    </div>
  );
}
