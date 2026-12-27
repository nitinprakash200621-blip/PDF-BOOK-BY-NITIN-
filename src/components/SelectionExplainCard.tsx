import React, {useState} from 'react';
import {
  Check,
  Copy,
  Loader2,
  Play,
  ScanText,
  Square,
  X,
} from 'lucide-react';
import {SelectionExplainResult} from '../types';

interface SelectionExplainCardProps {
  loading: boolean;
  result: SelectionExplainResult | null;
  error: string | null;
  isSpeaking: boolean;
  onPlayBoth: (res: SelectionExplainResult) => void;
  onPlayEnglish: (res: SelectionExplainResult) => void;
  onPlayHindi: (res: SelectionExplainResult) => void;
  onStop: () => void;
  onSelectAgain: () => void;
  onClose: () => void;
}

export const SelectionExplainCard: React.FC<SelectionExplainCardProps> = ({
  loading,
  result,
  error,
  isSpeaking,
  onPlayBoth,
  onPlayEnglish,
  onPlayHindi,
  onStop,
  onSelectAgain,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!loading && !result && !error) return null;

  const handleCopy = async () => {
    if (!result) return;
    const text = result.hindi
      ? `${result.text}\n\nहिंदी समझ:\n${result.hindi}`
      : result.text;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 w-[min(640px,95vw)] rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)]/98 backdrop-blur-md shadow-2xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
          <ScanText className="w-4 h-4 text-[var(--accent)]" />
          <span>
            Selected Lines{result ? ` · Page ${result.page}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {result && (
            <button
              type="button"
              onClick={handleCopy}
              title="Copy text & Hindi meaning"
              className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/[0.05] dark:hover:bg-white/[0.07]"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onSelectAgain}
            className="px-2 py-1 rounded-md text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] whitespace-nowrap"
          >
            Select Again
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close explanation"
            className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/[0.05] dark:hover:bg-white/[0.07]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="px-4 py-3.5 max-h-[42vh] overflow-y-auto thin-scroll space-y-3">
        {loading ? (
          <div className="py-5 flex items-center justify-center gap-2.5 text-sm text-[var(--accent)] font-medium">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Reading selected lines & preparing Hindi meaning…</span>
          </div>
        ) : error ? (
          <p className="text-sm text-amber-700 dark:text-amber-300 text-center py-3">
            {error}
          </p>
        ) : result ? (
          <>
            <div>
              <p className="text-[11px] font-medium text-[var(--ink-muted)] mb-1">
                Selected Text
              </p>
              <p className="text-sm leading-relaxed font-serif-book text-[var(--ink)]">
                {result.text}
              </p>
            </div>
            {result.hindi && (
              <div className="pt-3 border-t border-[var(--border-hairline)]">
                <p className="text-[11px] font-semibold text-[var(--accent)] mb-1">
                  हिंदी समझ
                </p>
                <p className="text-sm leading-relaxed font-serif-book text-[var(--ink)]">
                  {result.hindi}
                </p>
              </div>
            )}
          </>
        ) : null}
      </div>

      {/* Playback Actions */}
      {result && !loading && (
        <div className="px-4 py-2.5 border-t border-[var(--border-hairline)] bg-black/[0.018] dark:bg-white/[0.02] flex flex-wrap items-center gap-2">
          {isSpeaking ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--ink)] text-[var(--surface-elevated)] text-xs font-medium whitespace-nowrap"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onPlayBoth(result)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                EN + हिंदी सुनें
              </button>
              <button
                type="button"
                onClick={() => onPlayEnglish(result)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent)]/40 text-xs font-medium text-[var(--ink)] whitespace-nowrap"
              >
                English Only
              </button>
              {result.hindi && (
                <button
                  type="button"
                  onClick={() => onPlayHindi(result)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent)]/40 text-xs font-medium text-[var(--ink)] whitespace-nowrap"
                >
                  सिर्फ़ हिंदी समझ
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
