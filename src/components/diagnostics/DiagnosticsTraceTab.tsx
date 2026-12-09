import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { AiTraceEntry } from '../../types/domain';
import { useTranslation } from '../../i18n/useTranslation';
import { formatTimeShort } from '../../utils/formatters';

export interface DiagnosticsTraceTabProps {
  /** Recorded Gemini API execution trace entries. */
  traces: AiTraceEntry[];
  /** Clears all recorded trace entries. */
  onClearTraces: () => void;
}

/**
 * Displays live Gemini JSON trace payloads, latency, cache hits, and Vision compression logs.
 */
export function DiagnosticsTraceTab({ traces, onClearTraces }: DiagnosticsTraceTabProps) {
  const { t, lang } = useTranslation();
  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[#44403C]">
          {lang === 'hi'
            ? 'लाइव Gemini JSON स्कीमा प्रतिक्रिया, विलंबता, कैश और छवि संपीड़न विवरण।'
            : 'Live Gemini structured JSON telemetry, model latency, session cache hits, and Vision compression.'}
        </p>
        {traces.length > 0 && (
          <button
            type="button"
            onClick={onClearTraces}
            className="inline-flex items-center gap-1 rounded border border-[#DDD6CB] px-2.5 py-1 text-xs font-medium text-[#57534E] hover:bg-[#F7F5F0]"
          >
            <Trash2 className="w-3 h-3" aria-hidden="true" focusable="false" />
            {t('clearTracesBtn')}
          </button>
        )}
      </div>

      {traces.length === 0 ? (
        <div className="rounded-md border border-dashed border-[#DDD6CB] p-8 text-center text-xs text-[#57534E]">
          {t('noTracesMsg')}
        </div>
      ) : (
        <div className="space-y-2.5">
          {traces.map((tr) => {
            const isExpanded = expandedTraceId === tr.id;
            const payloadId = `trace-payload-${tr.id}`;
            return (
              <div key={tr.id} className="rounded-md border border-[#DDD6CB] bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-[#1C1917]">{tr.feature}</span>
                    <span className="ml-2 text-[11px] font-mono text-[#57534E]">{tr.model}</span>
                    {tr.cached && (
                      <span className="ml-2 rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#14532D]">
                        CACHED
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[#44403C] tabular-nums">
                    {tr.latencyMs}ms · {formatTimeShort(tr.timestamp)}
                  </div>
                </div>
                <p className="text-xs text-[#44403C] mt-1">{tr.inputSummary}</p>
                {tr.compressionSummary && (
                  <p className="text-[11px] font-mono text-[#14532D] mt-1">
                    {tr.compressionSummary}
                  </p>
                )}
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={payloadId}
                  onClick={() => setExpandedTraceId(isExpanded ? null : tr.id)}
                  className="mt-2 text-xs font-semibold text-[#14532D] hover:underline"
                >
                  {isExpanded
                    ? lang === 'hi'
                      ? 'JSON छुपाएँ'
                      : 'Hide JSON Payload'
                    : lang === 'hi'
                    ? 'JSON स्कीमा देखें'
                    : 'Inspect JSON Payload'}
                </button>
                {isExpanded && (
                  <pre
                    id={payloadId}
                    className="mt-2 max-h-64 overflow-auto rounded bg-[#1C1917] p-3 text-[11px] font-mono text-[#F7F5F0]"
                  >
                    {JSON.stringify(tr.rawJsonOutput, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
