import React, {useRef} from 'react';
import {BookOpen, FileUp, Trash2} from 'lucide-react';
import {BookMeta} from '../types';
import {formatBytes} from '../lib/storage';

interface LibraryViewProps {
  books: BookMeta[];
  sampleBook: BookMeta;
  activeBookId: string | null;
  onOpenSample: () => void;
  onOpenSavedBook: (meta: BookMeta) => void;
  onDeleteBook: (bookId: string) => void;
  onPickFile: (file: File) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  books,
  sampleBook,
  activeBookId,
  onOpenSample,
  onOpenSavedBook,
  onDeleteBook,
  onPickFile,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onPickFile(file);
    e.target.value = '';
  };

  return (
    <div className="flex-1 overflow-y-auto thin-scroll px-6 py-10">
      <div className="max-w-5xl mx-auto space-y-10">
        {/* Drop zone hero */}
        <section className="rounded-xl border border-dashed border-[var(--accent)]/40 bg-[var(--surface)] px-8 py-12 text-center flex flex-col items-center">
          <div className="w-12 h-12 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mb-4">
            <FileUp className="w-6 h-6" />
          </div>
          <h1
            className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink)] font-serif-book"
            style={{textWrap: 'balance'}}
          >
            Drop any PDF to read like a real book
          </h1>
          <p className="mt-2.5 text-sm text-[var(--ink-muted)] max-w-lg leading-relaxed">
            Turn pages in 2-page book spread or single-page view and listen with your chosen voice and reading speed. Your books stay saved privately on this device.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium shadow-sm transition-colors whitespace-nowrap"
            >
              <FileUp className="w-4 h-4" />
              Open PDF from Computer
            </button>
            <button
              type="button"
              onClick={onOpenSample}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent)]/40 text-sm font-medium text-[var(--ink)] transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              Read Sample Book
            </button>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleFileChange}
            className="hidden"
          />
        </section>

        {/* Bookshelf Grid */}
        <section>
          <div className="flex items-baseline justify-between mb-5 border-b border-[var(--border-hairline)] pb-2.5">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Your Bookshelf
            </h2>
            <span className="text-xs font-mono-num text-[var(--ink-muted)]">
              {books.length + 1} {books.length === 0 ? 'book' : 'books'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-6">
            {/* Built-in sample book */}
            <div className="group flex flex-col">
              <button
                type="button"
                onClick={onOpenSample}
                className={`relative aspect-[1/1.38] rounded-md overflow-hidden border transition-all shadow-sm hover:-translate-y-0.5 hover:shadow-md text-left flex flex-col justify-between p-5 bg-gradient-to-br from-[#1B5E5A] to-[#113E3B] text-[#FAF6EE] ${
                  activeBookId === sampleBook.id
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30'
                    : 'border-black/15'
                }`}
              >
                <span className="text-[10px] tracking-wide text-[#E8BE86] font-medium">
                  Sample Edition
                </span>
                <div>
                  <h3 className="font-serif-book text-lg font-semibold leading-snug">
                    {sampleBook.title}
                  </h3>
                  <p className="text-[11px] text-[#FAF6EE]/75 mt-1">
                    English & हिन्दी
                  </p>
                </div>
                <span className="text-[10px] font-mono-num text-[#FAF6EE]/70">
                  {sampleBook.pageCount} pages
                </span>
              </button>
              <div className="mt-2.5">
                <p className="text-sm font-medium text-[var(--ink)] truncate">
                  {sampleBook.title}
                </p>
                <p className="text-xs text-[var(--ink-muted)] font-mono-num">
                  Page {sampleBook.lastPage} of {sampleBook.pageCount}
                </p>
              </div>
            </div>

            {/* User saved PDFs */}
            {books.map((book) => {
              const progress = Math.round(
                (Math.min(book.lastPage, book.pageCount) / Math.max(1, book.pageCount)) * 100,
              );
              return (
                <div key={book.id} className="group flex flex-col relative">
                  <button
                    type="button"
                    onClick={() => onOpenSavedBook(book)}
                    className={`relative aspect-[1/1.38] rounded-md overflow-hidden border bg-white transition-all shadow-sm hover:-translate-y-0.5 hover:shadow-md ${
                      activeBookId === book.id
                        ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30'
                        : 'border-[var(--border-hairline)]'
                    }`}
                  >
                    {book.thumbnailDataUrl ? (
                      <img
                        src={book.thumbnailDataUrl}
                        alt={book.title}
                        className="w-full h-full object-contain bg-white"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-4 bg-[#FAF6EE] text-[#1C1B19]">
                        <span className="font-serif-book text-sm font-medium text-center line-clamp-4">
                          {book.title}
                        </span>
                      </div>
                    )}
                    {/* Bottom thin reading progress track */}
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/10">
                      <div
                        className="h-full bg-[var(--accent)]"
                        style={{width: `${progress}%`}}
                      />
                    </div>
                  </button>

                  <div className="mt-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--ink)] truncate">
                        {book.title}
                      </p>
                      <p className="text-xs text-[var(--ink-muted)] font-mono-num">
                        P{book.lastPage}/{book.pageCount} · {formatBytes(book.sizeBytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteBook(book.id)}
                      title="Remove from bookshelf"
                      aria-label={`Remove ${book.title}`}
                      className="p-1 text-[var(--ink-muted)] hover:text-red-600 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
