import React from 'react';
import {PageLayoutMode} from '../types';

interface LayoutModeToggleProps {
  mode: PageLayoutMode;
  onChange: (mode: PageLayoutMode) => void;
}

/**
 * Exact 2-option page layout selector modeled directly after the user's sketch:
 * 1) Double-page open book spread ("1 Page | 2 Page" with center spine crease)
 * 2) Single-page portrait view ("1 Page")
 */
export const LayoutModeToggle: React.FC<LayoutModeToggleProps> = ({
  mode,
  onChange,
}) => {
  return (
    <div
      role="group"
      aria-label="Book page layout"
      className="inline-flex items-center gap-1 p-1 rounded-lg bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.08] shrink-0"
    >
      {/* Option 1: 2-Page Open Book Spread (matching top sketch: 1 Page | spine | 2 Page) */}
      <button
        type="button"
        onClick={() => onChange('double')}
        aria-pressed={mode === 'double'}
        title="2-Page Book View (Shortcut: 2)"
        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          mode === 'double'
            ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-sm ring-1 ring-black/[0.08] dark:ring-white/[0.12]'
            : 'text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
        }`}
      >
        <svg
          width="34"
          height="22"
          viewBox="0 0 34 22"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          {/* Left page ("1 Page") */}
          <rect
            x="1"
            y="1.5"
            width="14.5"
            height="19"
            rx="1.2"
            fill={mode === 'double' ? 'var(--accent-soft)' : 'transparent'}
            stroke="currentColor"
            strokeWidth="1.4"
          />
          {/* Right page ("2 Page") */}
          <rect
            x="18.5"
            y="1.5"
            width="14.5"
            height="19"
            rx="1.2"
            fill={mode === 'double' ? 'var(--accent-soft)' : 'transparent'}
            stroke="currentColor"
            strokeWidth="1.4"
          />
          {/* Center book spine binding */}
          <path
            d="M15.5 2C16.3 1.2 17.7 1.2 18.5 2M15.5 20C16.3 20.8 17.7 20.8 18.5 20"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <line x1="17" y1="1.8" x2="17" y2="20.2" stroke="currentColor" strokeWidth="1" opacity="0.55" />
          {/* Tiny 1 / 2 labels echoing user's sketch */}
          <text
            x="8.25"
            y="13.8"
            textAnchor="middle"
            fontSize="7.5"
            fontWeight="700"
            fill="currentColor"
            fontFamily="var(--font-mono)"
          >
            1
          </text>
          <text
            x="25.75"
            y="13.8"
            textAnchor="middle"
            fontSize="7.5"
            fontWeight="700"
            fill="currentColor"
            fontFamily="var(--font-mono)"
          >
            2
          </text>
        </svg>
        <span className="hidden sm:inline">2 Page</span>
      </button>

      {/* Option 2: 1-Page Single View (matching bottom sketch: centered single 1 Page) */}
      <button
        type="button"
        onClick={() => onChange('single')}
        aria-pressed={mode === 'single'}
        title="1-Page Single View (Shortcut: 1)"
        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          mode === 'single'
            ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-sm ring-1 ring-black/[0.08] dark:ring-white/[0.12]'
            : 'text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
        }`}
      >
        <svg
          width="18"
          height="22"
          viewBox="0 0 18 22"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect
            x="1.5"
            y="1.5"
            width="15"
            height="19"
            rx="1.2"
            fill={mode === 'single' ? 'var(--accent-soft)' : 'transparent'}
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <text
            x="9"
            y="13.8"
            textAnchor="middle"
            fontSize="7.5"
            fontWeight="700"
            fill="currentColor"
            fontFamily="var(--font-mono)"
          >
            1
          </text>
        </svg>
        <span className="hidden sm:inline">1 Page</span>
      </button>
    </div>
  );
};
