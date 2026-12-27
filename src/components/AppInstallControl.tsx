import React, {useState} from 'react';
import {Download, Monitor, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const AppInstallControl: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install FolioVoice as a Windows desktop app"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent)]/40 text-xs font-medium text-[var(--ink)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
        ) : (
          <Monitor className="w-3.5 h-3.5 text-[var(--accent)]" />
        )}
        <span className="hidden md:inline">Install App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] shadow-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-semibold text-[var(--ink)]">
                  {isIOS ? 'Add to Home Screen' : 'Install on Windows Desktop'}
                </h3>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  Run FolioVoice in its own standalone app window, offline ready.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="p-1 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/[0.05]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-[var(--ink)] space-y-2.5 list-decimal list-inside leading-relaxed">
                <li>Tap the <strong>Share</strong> button in Safari.</li>
                <li>Choose <strong>Add to Home Screen</strong>.</li>
              </ol>
            ) : (
              <ol className="text-sm text-[var(--ink)] space-y-2.5 list-decimal list-inside leading-relaxed">
                <li>
                  Open this page in <strong>Microsoft Edge</strong> or{' '}
                  <strong>Google Chrome</strong> on Windows.
                </li>
                <li>
                  Click the <strong>Install app</strong> icon on the right side
                  of the address bar (or open browser menu → <strong>Apps</strong>{' '}
                  → <strong>Install FolioVoice</strong>).
                </li>
                <li>
                  Pin <strong>FolioVoice</strong> to your Windows Taskbar or
                  Start Menu for instant one-click PDF reading.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
