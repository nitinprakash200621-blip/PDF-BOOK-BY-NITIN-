import React from 'react';
import {
  Eraser,
  Highlighter,
  PenLine,
  Trash2,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import {AnnotationTool} from '../types';

export const ANNOTATION_COLORS = [
  {hex: '#E11D48', label: 'Crimson Red'},
  {hex: '#D97706', label: 'Amber Gold'},
  {hex: '#1B5E5A', label: 'Teal Ink'},
  {hex: '#2563EB', label: 'Royal Blue'},
];

interface AnnotationToolbarStripProps {
  activeTool: AnnotationTool;
  activeColor: string;
  canUndo: boolean;
  pageMarkCount: number;
  onSelectTool: (tool: AnnotationTool) => void;
  onSelectColor: (hex: string) => void;
  onUndo: () => void;
  onClearPage: () => void;
  onClose: () => void;
}

export const AnnotationToolbarStrip: React.FC<AnnotationToolbarStripProps> = ({
  activeTool,
  activeColor,
  canUndo,
  pageMarkCount,
  onSelectTool,
  onSelectColor,
  onUndo,
  onClearPage,
  onClose,
}) => {
  const toolBtn = (
    tool: AnnotationTool,
    label: string,
    Icon: React.FC<{className?: string}>,
  ) => {
    const active = activeTool === tool;
    return (
      <button
        type="button"
        onClick={() => onSelectTool(tool)}
        aria-pressed={active}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          active
            ? 'bg-[var(--accent)] text-white shadow-xs'
            : 'text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/[0.05] dark:hover:bg-white/[0.07]'
        }`}
      >
        <Icon className="w-3.5 h-3.5" />
        <span>{label}</span>
      </button>
    );
  };

  return (
    <div className="shrink-0 px-3 sm:px-5 py-1.5 border-b border-[var(--border-hairline)] bg-[var(--accent-soft)]/55 backdrop-blur-sm flex items-center justify-center gap-3 overflow-x-auto thin-scroll z-20">
      <div className="inline-flex items-center gap-1 shrink-0">
        {toolBtn('underline', 'Underline', Underline)}
        {toolBtn('highlight', 'Highlight', Highlighter)}
        {toolBtn('pen', 'Pen', PenLine)}
        {toolBtn('eraser', 'Eraser', Eraser)}
      </div>

      <span className="w-px h-5 bg-[var(--border-hairline)] shrink-0" aria-hidden="true" />

      {/* Color swatches */}
      <div className="inline-flex items-center gap-1.5 shrink-0" role="group" aria-label="Mark color">
        {ANNOTATION_COLORS.map((c) => {
          const active = activeColor === c.hex;
          return (
            <button
              key={c.hex}
              type="button"
              onClick={() => {
                onSelectColor(c.hex);
                if (activeTool === 'eraser') onSelectTool('underline');
              }}
              title={c.label}
              aria-label={c.label}
              aria-pressed={active}
              className={`w-5 h-5 rounded-full transition-transform ${
                active
                  ? 'ring-2 ring-offset-2 ring-offset-[var(--surface)] ring-[var(--ink)] scale-110'
                  : 'hover:scale-110 opacity-85'
              }`}
              style={{backgroundColor: c.hex}}
            />
          );
        })}
      </div>

      <span className="w-px h-5 bg-[var(--border-hairline)] shrink-0" aria-hidden="true" />

      {/* Undo / Clear / Done */}
      <div className="inline-flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo last mark (Ctrl+Z)"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-[var(--ink)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-35 whitespace-nowrap"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Undo</span>
        </button>

        <button
          type="button"
          onClick={onClearPage}
          disabled={pageMarkCount === 0}
          title="Clear marks on visible page"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-[var(--ink-muted)] hover:text-red-600 hover:bg-red-500/10 disabled:opacity-35 whitespace-nowrap"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Clear</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          title="Return to page flipping mode"
          className="inline-flex items-center gap-1 ml-1 px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border-hairline)] text-[var(--ink)] hover:border-[var(--accent)]/40 whitespace-nowrap"
        >
          <X className="w-3.5 h-3.5" />
          <span>Done</span>
        </button>
      </div>
    </div>
  );
};
