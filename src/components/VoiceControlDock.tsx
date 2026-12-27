import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ChevronDown,
  Gauge,
  Loader2,
  Mic,
  Pause,
  Play,
  Repeat2,
  ScanText,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
} from 'lucide-react';
import {PageLayoutMode, ReadingMode, ReadScope, SpeechSentence} from '../types';

const SPEED_PRESETS = [0.75, 1, 1.25, 1.5, 1.75, 2];

interface VoiceControlDockProps {
  currentPage: number;
  pageCount: number;
  layoutMode: PageLayoutMode;
  voices: SpeechSynthesisVoice[];
  supported: boolean;
  status: 'idle' | 'playing' | 'paused';
  currentSentence: SpeechSentence | null;
  currentIndex: number;
  totalSentences: number;
  isPreparingText?: boolean;
  errorMessage: string | null;
  voiceURI: string;
  rate: number;
  pitch: number;
  autoTurnPage: boolean;
  readingMode: ReadingMode;
  readScope: ReadScope;
  targetPage: number;
  visiblePages: number[];
  micSupported: boolean;
  micListening: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  onPrevSentence: () => void;
  onNextSentence: () => void;
  onSelectVoice: (uri: string) => void;
  onChangeRate: (rate: number) => void;
  onChangePitch: (pitch: number) => void;
  onPreviewVoice: (uri: string) => void;
  onToggleAutoTurn: () => void;
  onChangeReadingMode: (mode: ReadingMode) => void;
  onChangeReadScope: (scope: ReadScope) => void;
  onReadSpecificPage: (page: number) => void;
  onStartSelectLines: () => void;
  onToggleMicCommand: () => void;
  onJumpToPage: (page: number) => void;
}

export const VoiceControlDock: React.FC<VoiceControlDockProps> = ({
  currentPage,
  pageCount,
  layoutMode,
  voices,
  supported,
  status,
  currentSentence,
  currentIndex,
  totalSentences,
  isPreparingText = false,
  errorMessage,
  voiceURI,
  rate,
  pitch,
  autoTurnPage,
  readingMode,
  readScope,
  targetPage,
  visiblePages,
  micSupported,
  micListening,
  onTogglePlay,
  onStop,
  onPrevSentence,
  onNextSentence,
  onSelectVoice,
  onChangeRate,
  onChangePitch,
  onPreviewVoice,
  onToggleAutoTurn,
  onChangeReadingMode,
  onChangeReadScope,
  onReadSpecificPage,
  onStartSelectLines,
  onToggleMicCommand,
  onJumpToPage,
}) => {
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [voiceSearch, setVoiceSearch] = useState('');
  const [pageInput, setPageInput] = useState(String(currentPage));
  const [targetPageInput, setTargetPageInput] = useState(String(targetPage));

  const voiceMenuRef = useRef<HTMLDivElement>(null);
  const speedMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  useEffect(() => {
    setTargetPageInput(String(targetPage));
  }, [targetPage]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        voiceMenuOpen &&
        voiceMenuRef.current &&
        !voiceMenuRef.current.contains(e.target as Node)
      ) {
        setVoiceMenuOpen(false);
      }
      if (
        speedMenuOpen &&
        speedMenuRef.current &&
        !speedMenuRef.current.contains(e.target as Node)
      ) {
        setSpeedMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [speedMenuOpen, voiceMenuOpen]);

  const selectedVoiceLabel = useMemo(() => {
    if (!voiceURI) return 'Auto Voice';
    const found = voices.find((v) => v.voiceURI === voiceURI);
    if (!found) return 'Auto Voice';
    // Strip verbose "Microsoft " prefix for tidy desktop toolbar readability
    return found.name.replace(/^Microsoft\s+/i, '').replace(/\s*Online\s*\(Natural\)\s*/i, ' ');
  }, [voiceURI, voices]);

  const filteredVoices = useMemo(() => {
    const q = voiceSearch.trim().toLowerCase();
    if (!q) return voices;
    return voices.filter(
      (v) =>
        v.name.toLowerCase().includes(q) || v.lang.toLowerCase().includes(q),
    );
  }, [voiceSearch, voices]);

  const pageRangeLabel = useMemo(() => {
    if (layoutMode === 'single') return `${currentPage}`;
    const left = currentPage % 2 === 1 ? currentPage : currentPage - 1;
    const right = Math.min(pageCount, left + 1);
    return right > left ? `${left}–${right}` : `${left}`;
  }, [currentPage, layoutMode, pageCount]);

  const submitPageInput = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(pageInput, 10);
    if (Number.isFinite(num) && num >= 1 && num <= pageCount) {
      onJumpToPage(num);
    } else {
      setPageInput(String(currentPage));
    }
  };

  return (
    <footer className="relative z-40 shrink-0 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)]/95 backdrop-blur-md shadow-2xl overflow-visible mx-2 mb-2 sm:mx-4 sm:mb-3">
      {/* Live Read-Along Caption Strip (appears cleanly only when actively narrating or showing an error) */}
      {(status !== 'idle' && currentSentence) || errorMessage || isPreparingText ? (
        <div className="px-4 py-2 border-b border-[var(--border-hairline)] flex items-center justify-center gap-2 text-center bg-black/[0.02] dark:bg-white/[0.02] rounded-t-2xl">
          {isPreparingText ? (
            <p className="text-xs text-[var(--accent)] font-medium inline-flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {readingMode === 'english-hindi'
                ? 'Preparing paragraph & Hindi explanation…'
                : 'Reading text from this PDF page…'}
            </p>
          ) : errorMessage ? (
            <p className="text-xs text-amber-700 dark:text-amber-300 font-medium truncate max-w-4xl">
              {errorMessage}
            </p>
          ) : (
            <p className="text-sm font-serif-book text-[var(--ink)] line-clamp-2 max-w-4xl">
              <span
                className={`font-mono-num text-[11px] mr-2 ${
                  currentSentence?.role === 'hindi-explain'
                    ? 'text-[var(--accent)] font-semibold'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                P{currentSentence?.page} ·{' '}
                {currentSentence?.role === 'hindi-explain'
                  ? 'हिंदी समझ'
                  : 'English'}{' '}
                · {currentIndex + 1}/{totalSentences}
              </span>
              {currentSentence?.text}
            </p>
          )}
        </div>
      ) : null}

      {/* Compact Reading Mode + 3-Option Scope Bar */}
      <div className="px-3 sm:px-5 py-2 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2.5">
        {/* 2-Option Language Mode */}
        <div
          role="group"
          aria-label="Reading language mode"
          className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07]"
        >
          <button
            type="button"
            onClick={() => onChangeReadingMode('english')}
            aria-pressed={readingMode === 'english'}
            title="Sirf English reading karega"
            className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              readingMode === 'english'
                ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            English Only
          </button>
          <button
            type="button"
            onClick={() => onChangeReadingMode('english-hindi')}
            aria-pressed={readingMode === 'english-hindi'}
            title="Pehle 1 English paragraph padhega, phir uska Hindi samjhayega"
            className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              readingMode === 'english-hindi'
                ? 'bg-[var(--accent)] text-white shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            EN + हिंदी समझ
          </button>
        </div>

        {/* 3-Option Reading Scope: Both Pages / Specific Page # / Select Lines */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            role="group"
            aria-label="What to read"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07]"
          >
            <button
              type="button"
              onClick={() => onChangeReadScope('both')}
              aria-pressed={readScope === 'both'}
              disabled={layoutMode === 'single'}
              title="2-page mode mein dono open page padhega"
              className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-40 ${
                readScope === 'both' && layoutMode === 'double'
                  ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              Both Pages
            </button>
            <button
              type="button"
              onClick={() => onChangeReadScope('single-page')}
              aria-pressed={readScope === 'single-page'}
              title="Sirf chuna hua ek page number padhega"
              className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                readScope === 'single-page' || layoutMode === 'single'
                  ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              One Page
            </button>
          </div>

          {/* Direct specific page chooser (e.g. Page 26 or 27) + quick pills when 2 pages open */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const num = parseInt(targetPageInput, 10);
              if (Number.isFinite(num) && num >= 1 && num <= pageCount) {
                onReadSpecificPage(num);
              }
            }}
            className="inline-flex items-center gap-1"
          >
            {layoutMode === 'double' &&
              visiblePages.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onReadSpecificPage(p)}
                  title={`Sirf Page ${p} padhein`}
                  className={`px-2 py-1 rounded-md border text-[11px] font-mono-num whitespace-nowrap transition-colors ${
                    readScope === 'single-page' && targetPage === p
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  P{p}
                </button>
              ))}
            <input
              type="text"
              inputMode="numeric"
              aria-label="Specific page number to read"
              value={targetPageInput}
              onChange={(e) => setTargetPageInput(e.target.value)}
              placeholder="#"
              title="Page number likhein (e.g. 26)"
              className="w-10 px-1.5 py-1 text-center text-[11px] font-mono-num rounded-md border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            <button
              type="submit"
              className="px-2 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent)]/40 text-[11px] font-medium text-[var(--ink)] whitespace-nowrap"
            >
              Read
            </button>
          </form>

          {/* Optional Voice Mic Command ("page 26" / "पेज 27") */}
          {micSupported && (
            <button
              type="button"
              onClick={onToggleMicCommand}
              title="Bol kar page number chunein (e.g. 'page 26')"
              aria-label="Speak page number"
              aria-pressed={micListening}
              className={`p-1.5 rounded-md border transition-colors ${
                micListening
                  ? 'border-red-500 bg-red-500 text-white'
                  : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[var(--accent)]'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Option 3: Drag-select exact lines on the book page */}
          <button
            type="button"
            onClick={onStartSelectLines}
            title="Mouse ya ungli se koi bhi line select karein aur English + Hindi samjhein"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--accent)]/40 bg-[var(--accent-soft)] hover:bg-[var(--accent)] hover:text-white text-xs font-medium text-[var(--accent)] whitespace-nowrap transition-colors"
          >
            <ScanText className="w-3.5 h-3.5" />
            <span>Select Lines</span>
          </button>
        </div>
      </div>

      {/* Main single-row Windows narration & navigation dock */}
      <div className="px-3 sm:px-5 py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
        {/* Left Zone: Page Progress Scrubber */}
        <div className="flex items-center gap-2.5 min-w-[180px] flex-1 max-w-[300px]">
          <form onSubmit={submitPageInput} className="flex items-center gap-1.5 shrink-0">
            <input
              type="text"
              inputMode="numeric"
              aria-label="Go to page number"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={submitPageInput}
              className="w-10 px-1.5 py-1 text-center text-xs font-mono-num rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            <span className="text-xs font-mono-num text-[var(--ink-muted)] whitespace-nowrap">
              ({pageRangeLabel} / {pageCount})
            </span>
          </form>
          <input
            type="range"
            aria-label="Book page progress"
            min={1}
            max={Math.max(1, pageCount)}
            value={currentPage}
            onChange={(e) => onJumpToPage(Number(e.target.value))}
            className="reader-slider flex-1 min-w-[60px]"
          />
        </div>

        {/* Center Zone: Primary Voice Playback Controls */}
        <div className="flex items-center gap-1.5 shrink-0 order-first sm:order-none mx-auto">
          <button
            type="button"
            onClick={onPrevSentence}
            disabled={!supported || totalSentences === 0 || status === 'idle'}
            title="Previous sentence"
            aria-label="Previous sentence"
            className="p-2 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!supported || isPreparingText}
            title={status === 'playing' ? 'Pause reading (Space)' : 'Read aloud (Space)'}
            aria-label={status === 'playing' ? 'Pause reading' : 'Read aloud'}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium shadow-sm transition-all disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--accent)]"
          >
            {isPreparingText ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Reading…</span>
              </>
            ) : status === 'playing' ? (
              <>
                <Pause className="w-4 h-4 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>{status === 'paused' ? 'Resume' : 'Read Aloud'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNextSentence}
            disabled={!supported || totalSentences === 0 || status === 'idle'}
            title="Next sentence"
            aria-label="Next sentence"
            className="p-2 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onStop}
            disabled={status === 'idle'}
            title="Stop reading"
            aria-label="Stop reading"
            className="p-2 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        </div>

        {/* Right Zone: Voice Picker, Speed Control, Auto-Turn */}
        <div className="flex items-center gap-2 shrink-0 justify-end">
          {/* Voice selector popover */}
          <div className="relative" ref={voiceMenuRef}>
            <button
              type="button"
              onClick={() => {
                setVoiceMenuOpen((v) => !v);
                setSpeedMenuOpen(false);
              }}
              title="Choose narration voice"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent)]/40 text-xs font-medium text-[var(--ink)] max-w-[170px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <Volume2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span className="truncate">{selectedVoiceLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
            </button>

            {voiceMenuOpen && (
              <div className="absolute bottom-full right-0 mb-2 w-80 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] shadow-xl overflow-hidden z-50">
                <div className="p-3 border-b border-[var(--border-hairline)]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-[var(--ink)]">
                      Voice Selection
                    </span>
                    <button
                      type="button"
                      onClick={() => onPreviewVoice(voiceURI)}
                      className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
                    >
                      Test Voice
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={voiceSearch}
                      onChange={(e) => setVoiceSearch(e.target.value)}
                      placeholder="Filter by voice or language (e.g. hi, en)..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto thin-scroll p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectVoice('');
                      setVoiceMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-center justify-between ${
                      voiceURI === ''
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'text-[var(--ink)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span>Auto Match (Hindi / English)</span>
                    <span className="font-mono-num text-[10px] opacity-70">Auto</span>
                  </button>

                  {filteredVoices.length === 0 ? (
                    <p className="px-2.5 py-4 text-xs text-center text-[var(--ink-muted)]">
                      No matching voices installed on this system.
                    </p>
                  ) : (
                    filteredVoices.map((v) => {
                      const active = v.voiceURI === voiceURI;
                      return (
                        <button
                          key={v.voiceURI}
                          type="button"
                          onClick={() => {
                            onSelectVoice(v.voiceURI);
                            setVoiceMenuOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                              : 'text-[var(--ink)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                          }`}
                        >
                          <span className="truncate">{v.name}</span>
                          <span className="font-mono-num text-[10px] text-[var(--ink-muted)] shrink-0">
                            {v.lang}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Pitch adjustment slider */}
                <div className="px-3 py-2.5 border-t border-[var(--border-hairline)] bg-black/[0.015] dark:bg-white/[0.02]">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[var(--ink-muted)]">Voice Pitch</span>
                    <span className="font-mono-num text-[var(--ink)]">{pitch.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Voice pitch"
                    min={0.7}
                    max={1.4}
                    step={0.05}
                    value={pitch}
                    onChange={(e) => onChangePitch(Number(e.target.value))}
                    className="reader-slider w-full"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Speed selector popover */}
          <div className="relative" ref={speedMenuRef}>
            <button
              type="button"
              onClick={() => {
                setSpeedMenuOpen((v) => !v);
                setVoiceMenuOpen(false);
              }}
              title="Adjust reading speed"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent)]/40 text-xs font-mono-num font-medium text-[var(--ink)] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <Gauge className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{rate.toFixed(rate % 0.25 === 0 && rate % 1 === 0 ? 1 : 2).replace(/\.00$/, '.0')}x</span>
            </button>

            {speedMenuOpen && (
              <div className="absolute bottom-full right-0 mb-2 w-64 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] shadow-xl p-3.5 z-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[var(--ink)]">
                    Reading Speed
                  </span>
                  <span className="text-xs font-mono-num font-semibold text-[var(--accent)]">
                    {rate.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Reading speed"
                  min={0.5}
                  max={2.5}
                  step={0.05}
                  value={rate}
                  onChange={(e) => onChangeRate(Number(e.target.value))}
                  className="reader-slider w-full mb-3"
                />
                <div className="grid grid-cols-3 gap-1.5">
                  {SPEED_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onChangeRate(preset)}
                      className={`py-1.5 rounded-md text-xs font-mono-num transition-colors ${
                        Math.abs(rate - preset) < 0.01
                          ? 'bg-[var(--accent)] text-white font-semibold'
                          : 'bg-black/[0.04] dark:bg-white/[0.06] text-[var(--ink)] hover:bg-black/[0.08] dark:hover:bg-white/[0.1]'
                      }`}
                    >
                      {preset}x
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Auto-turn page when voice finishes page */}
          <button
            type="button"
            onClick={onToggleAutoTurn}
            aria-pressed={autoTurnPage}
            title="Automatically turn page when narration finishes"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              autoTurnPage
                ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Repeat2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Auto-Turn</span>
          </button>
        </div>
      </div>
    </footer>
  );
};
