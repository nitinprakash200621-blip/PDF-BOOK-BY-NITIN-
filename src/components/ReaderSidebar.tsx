import React, {useEffect, useState} from 'react';
import {Bookmark, BookOpen, FileText, Trash2, X} from 'lucide-react';
import {
  ActiveBookController,
  BookmarkItem,
  SidebarTab,
  SpeechSentence,
} from '../types';

interface ReaderSidebarProps {
  open: boolean;
  tab: SidebarTab;
  book: ActiveBookController;
  currentPage: number;
  visiblePages: number[];
  bookmarks: BookmarkItem[];
  pageSentences: SpeechSentence[];
  activeSentenceId: string | null;
  onClose: () => void;
  onChangeTab: (tab: SidebarTab) => void;
  onJumpToPage: (page: number) => void;
  onToggleBookmark: (page: number) => void;
  onDeleteBookmark: (id: string) => void;
  onPlaySentence: (sentence: SpeechSentence) => void;
}

export const ReaderSidebar: React.FC<ReaderSidebarProps> = ({
  open,
  tab,
  book,
  currentPage,
  visiblePages,
  bookmarks,
  pageSentences,
  activeSentenceId,
  onClose,
  onChangeTab,
  onJumpToPage,
  onToggleBookmark,
  onDeleteBookmark,
  onPlaySentence,
}) => {
  const [thumbs, setThumbs] = useState<Record<number, string>>({});

  useEffect(() => {
    setThumbs({});
  }, [book.id]);

  useEffect(() => {
    if (!open || tab !== 'pages') return;
    let cancelled = false;
    const maxThumbs = Math.min(book.pageCount, 48);

    const loadBatch = async () => {
      for (let p = 1; p <= maxThumbs; p++) {
        if (cancelled) break;
        if (thumbs[p]) continue;
        try {
          const url = await book.renderThumbnail(p);
          if (!cancelled && url) {
            setThumbs((prev) => ({...prev, [p]: url}));
          }
        } catch {
          // Ignore individual thumbnail failure
        }
      }
    };

    loadBatch();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, book]);

  if (!open) return null;

  const isCurrentBookmarked = bookmarks.some((b) =>
    visiblePages.includes(b.page),
  );

  return (
    <>
      <div
        className="fixed inset-0 bg-black/25 backdrop-blur-[1px] z-40 lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="fixed lg:relative inset-y-0 left-0 w-[min(310px,86vw)] shrink-0 h-full border-r border-[var(--border-hairline)] bg-[var(--surface)] shadow-2xl lg:shadow-none flex flex-col z-50 lg:z-30">
      {/* Drawer header & tab switcher */}
      <div className="px-3 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06]">
          <button
            type="button"
            onClick={() => onChangeTab('pages')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'pages'
                ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Pages
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('text')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'text'
                ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Text
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('bookmarks')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'bookmarks'
                ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            Saved
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto thin-scroll p-3">
        {tab === 'pages' && (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({length: book.pageCount}, (_, i) => i + 1).map((pageNum) => {
              const isActive = visiblePages.includes(pageNum);
              const thumb = thumbs[pageNum];
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => onJumpToPage(pageNum)}
                  className={`group flex flex-col items-center gap-1.5 p-1.5 rounded-lg transition-all ${
                    isActive
                      ? 'bg-[var(--accent-soft)] ring-1.5 ring-[var(--accent)]'
                      : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="w-full aspect-[1/1.38] rounded overflow-hidden bg-white border border-black/[0.08] shadow-xs flex items-center justify-center">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={`Thumbnail page ${pageNum}`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-[11px] font-mono-num text-neutral-400">
                        {pageNum}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-mono-num ${
                      isActive
                        ? 'text-[var(--accent)] font-semibold'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    Page {pageNum}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {tab === 'text' && (
          <div className="space-y-1.5">
            <p className="text-xs text-[var(--ink-muted)] mb-2.5">
              Click any sentence below to read aloud from that line.
            </p>
            {pageSentences.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--ink-muted)]">
                No selectable text detected on this page.
              </div>
            ) : (
              pageSentences.map((sentence) => {
                const isActive = sentence.id === activeSentenceId;
                return (
                  <button
                    key={sentence.id}
                    type="button"
                    onClick={() => onPlaySentence(sentence)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-[13px] leading-relaxed font-serif-book transition-colors ${
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--ink)] font-medium ring-1 ring-[var(--accent)]/35'
                        : 'text-[var(--ink)]/90 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span
                      className={`font-mono-num text-[10px] mr-1.5 ${
                        sentence.role === 'hindi-explain'
                          ? 'text-[var(--accent)] font-semibold'
                          : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      P{sentence.page}
                      {sentence.role === 'hindi-explain' ? ' · हिंदी समझ' : ''}
                    </span>
                    {sentence.text}
                  </button>
                );
              })
            )}
          </div>
        )}

        {tab === 'bookmarks' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => onToggleBookmark(currentPage)}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent)]/50 text-xs font-medium text-[var(--ink)] transition-colors"
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${
                  isCurrentBookmarked ? 'fill-[var(--accent)] text-[var(--accent)]' : ''
                }`}
              />
              {isCurrentBookmarked
                ? `Remove Bookmark (Page ${currentPage})`
                : `Bookmark Page ${currentPage}`}
            </button>

            {bookmarks.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--ink-muted)]">
                No bookmarks yet. Press B or click above to save a page.
              </div>
            ) : (
              <div className="space-y-2">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="group p-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] flex items-start justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onJumpToPage(bm.page)}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink)]">
                        <span className="font-mono-num text-[var(--accent)]">
                          Page {bm.page}
                        </span>
                      </div>
                      {bm.snippet && (
                        <p className="text-[11px] text-[var(--ink-muted)] mt-1 line-clamp-2 font-serif-book">
                          {bm.snippet}
                        </p>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteBookmark(bm.id)}
                      title="Delete bookmark"
                      aria-label="Delete bookmark"
                      className="p-1 text-[var(--ink-muted)] hover:text-red-600 opacity-60 hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
    </>
  );
};
