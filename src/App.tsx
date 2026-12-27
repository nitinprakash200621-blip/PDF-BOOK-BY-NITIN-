import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Bookmark,
  FileUp,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeft,
  Pause,
  Play,
  ScanText,
  SlidersHorizontal,
  Sun,
  Underline,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ActiveBookController,
  AnnotationTool,
  AppView,
  BookmarkItem,
  BookMeta,
  PageAnnotation,
  PageLayoutMode,
  PaperTheme,
  ReaderPreferences,
  ReadingMode,
  ReadScope,
  SelectionExplainResult,
  SidebarTab,
  SpeechSentence,
} from './types';
import {createPdfBookController, detectLangHint} from './lib/pdfEngine';
import {buildEnglishHindiQueueForPage} from './lib/bilingualReader';
import {
  createSampleBookController,
  getSampleBookMeta,
  SAMPLE_BOOK_ID,
} from './lib/sampleBook';
import {
  deleteBookFromLibrary,
  getBookBlob,
  listLibraryBooks,
  loadAllAnnotations,
  loadAllBookmarks,
  loadPreferences,
  loadSampleLastPage,
  saveAllAnnotations,
  saveAllBookmarks,
  saveBookToLibrary,
  savePreferences,
  updateBookProgress,
} from './lib/storage';
import {playPageFlipSound} from './lib/sound';
import {useVoiceReader} from './hooks/useVoiceReader';
import {LayoutModeToggle} from './components/LayoutModeToggle';
import {FlipBookViewer, normalizeAnchor} from './components/FlipBookViewer';
import {VoiceControlDock} from './components/VoiceControlDock';
import {ReaderSidebar} from './components/ReaderSidebar';
import {LibraryView} from './components/LibraryView';
import {AppInstallControl} from './components/AppInstallControl';
import {
  ANNOTATION_COLORS,
  AnnotationToolbarStrip,
} from './components/AnnotationToolbarStrip';
import {ZoomControl} from './components/ZoomControl';
import {SelectionExplainCard} from './components/SelectionExplainCard';

const PAPER_THEME_OPTIONS: {id: PaperTheme; label: string; swatch: string}[] = [
  {id: 'daylight', label: 'Daylight', swatch: '#FFFFFF'},
  {id: 'ivory', label: 'Ivory', swatch: '#FAF5EA'},
  {id: 'sepia', label: 'Sepia', swatch: '#EBD9B7'},
  {id: 'night', label: 'Night', swatch: '#20242C'},
];

const DESK_BG_MAP: Record<PaperTheme, string> = {
  daylight: '#ECEEF2',
  ivory: '#EAE6DF',
  sepia: '#DFD4BF',
  night: '#14161A',
};

export default function App() {
  const [prefs, setPrefs] = useState<ReaderPreferences>(() => loadPreferences());
  const [view, setView] = useState<AppView>('reader');
  // Book-First default: ONLY the crisp book shows until user clicks Options or taps center of page
  const [controlsOpen, setControlsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('pages');

  const [libraryBooks, setLibraryBooks] = useState<BookMeta[]>([]);
  const [allBookmarks, setAllBookmarks] = useState<BookmarkItem[]>(() =>
    loadAllBookmarks(),
  );
  const [allAnnotations, setAllAnnotations] = useState<PageAnnotation[]>(() =>
    loadAllAnnotations(),
  );
  const [activeTool, setActiveTool] = useState<AnnotationTool>('none');
  const [activeColor, setActiveColor] = useState<string>(
    ANNOTATION_COLORS[0].hex,
  );
  const [readScope, setReadScope] = useState<ReadScope>('both');
  const [targetPage, setTargetPage] = useState<number>(() =>
    loadSampleLastPage(),
  );
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectionLoading, setSelectionLoading] = useState(false);
  const [selectionResult, setSelectionResult] =
    useState<SelectionExplainResult | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [micListening, setMicListening] = useState(false);
  const micRecRef = useRef<{stop: () => void} | null>(null);

  const micSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as {SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown})
        .SpeechRecognition ||
        (window as unknown as {SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown})
          .webkitSpeechRecognition,
    );

  const [book, setBook] = useState<ActiveBookController>(() =>
    createSampleBookController(),
  );
  const [currentPage, setCurrentPage] = useState<number>(() =>
    loadSampleLastPage(),
  );
  const [pageSentences, setPageSentences] = useState<SpeechSentence[]>([]);
  const [isPreparingText, setIsPreparingText] = useState(false);
  const [isLoadingBook, setIsLoadingBook] = useState(false);
  const [toast, setToast] = useState<{text: string; kind: 'info' | 'error'} | null>(
    null,
  );
  const [isDragOver, setIsDragOver] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [flipTrigger, setFlipTrigger] = useState<{
    id: number;
    dir: 'next' | 'prev';
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bookRef = useRef<ActiveBookController>(book);
  bookRef.current = book;
  const pageRef = useRef<number>(currentPage);
  pageRef.current = currentPage;
  const prefsRef = useRef<ReaderPreferences>(prefs);
  prefsRef.current = prefs;
  const dragCounterRef = useRef(0);
  const flipSeqRef = useRef(0);
  const autoTurnPendingRef = useRef(false);

  const showToast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setToast({text, kind});
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist preferences and sync dark theme class on <html>
  useEffect(() => {
    savePreferences(prefs);
    const root = document.documentElement;
    if (prefs.paperTheme === 'night') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.setProperty('--desk-bg', DESK_BG_MAP[prefs.paperTheme]);
  }, [prefs]);

  useEffect(() => {
    saveAllBookmarks(allBookmarks);
  }, [allBookmarks]);

  useEffect(() => {
    saveAllAnnotations(allAnnotations);
  }, [allAnnotations]);

  // Load saved library list from IndexedDB
  useEffect(() => {
    listLibraryBooks().then(setLibraryBooks);
  }, []);

  // Track fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const updatePrefs = useCallback((patch: Partial<ReaderPreferences>) => {
    setPrefs((prev) => ({...prev, ...patch}));
  }, []);

  const visiblePages = useMemo(() => {
    const anchor = normalizeAnchor(currentPage, prefs.layoutMode, book.pageCount);
    if (prefs.layoutMode === 'single') return [anchor];
    return anchor + 1 <= book.pageCount ? [anchor, anchor + 1] : [anchor];
  }, [book.pageCount, currentPage, prefs.layoutMode]);

  const pageRangeLabel = useMemo(() => {
    if (prefs.layoutMode === 'single') return `${currentPage}`;
    const left = currentPage % 2 === 1 ? currentPage : currentPage - 1;
    const right = Math.min(book.pageCount, left + 1);
    return right > left ? `${left}–${right}` : `${left}`;
  }, [book.pageCount, currentPage, prefs.layoutMode]);

  const loadSentencesForAnchor = useCallback(
    async (
      targetBook: ActiveBookController,
      pageNum: number,
      mode: PageLayoutMode,
      options?: {
        allowOcr?: boolean;
        readingMode?: ReadingMode;
        allowExplain?: boolean;
        scopeOverride?: ReadScope;
        specificPage?: number;
      },
    ): Promise<SpeechSentence[]> => {
      const anchor = normalizeAnchor(pageNum, mode, targetBook.pageCount);
      const activeReadingMode = options?.readingMode ?? prefsRef.current.readingMode;
      const allowOcr = Boolean(options?.allowOcr);
      const allowExplain = Boolean(options?.allowExplain);
      const activeScope = options?.scopeOverride ?? readScopeRef.current;

      const loadSinglePage = async (p: number): Promise<SpeechSentence[]> => {
        if (activeReadingMode === 'english-hindi' && allowExplain) {
          const text = await targetBook.getPageText(p, {allowOcr});
          if (!text.trim()) return [];
          return buildEnglishHindiQueueForPage(targetBook.id, p, text);
        }
        return targetBook.getPageSentences(p, {allowOcr});
      };

      // Option 2: Read ONLY one chosen page number (even when 2-page spread is open!)
      if (mode === 'single' || activeScope === 'single-page') {
        const chosen = Math.max(
          1,
          Math.min(targetBook.pageCount, options?.specificPage ?? targetPageRef.current),
        );
        return loadSinglePage(chosen);
      }

      // Option 1: Read BOTH open pages in 2-page book view
      const leftSentences = await loadSinglePage(anchor);
      if (anchor + 1 <= targetBook.pageCount) {
        const rightSentences = await loadSinglePage(anchor + 1);
        return [...leftSentences, ...rightSentences];
      }
      return leftSentences;
    },
    [],
  );

  const readScopeRef = useRef<ReadScope>(readScope);
  readScopeRef.current = readScope;
  const targetPageRef = useRef<number>(targetPage);
  targetPageRef.current = targetPage;

  useEffect(() => {
    setTargetPage((prev) =>
      visiblePages.includes(prev) ? prev : visiblePages[0] ?? currentPage,
    );
  }, [currentPage, visiblePages]);

  const triggerFlip = useCallback((dir: 'next' | 'prev') => {
    flipSeqRef.current += 1;
    setFlipTrigger({id: flipSeqRef.current, dir});
  }, []);

  const handleRequestNextPageForSpeech = useCallback(async () => {
    const activeBook = bookRef.current;
    const mode = prefsRef.current.layoutMode;
    const step = mode === 'double' ? 2 : 1;
    const curAnchor = normalizeAnchor(pageRef.current, mode, activeBook.pageCount);
    const nextAnchor = curAnchor + step;
    if (nextAnchor > activeBook.pageCount) {
      return null;
    }
    autoTurnPendingRef.current = true;
    triggerFlip('next');
    setIsPreparingText(true);
    try {
      return await loadSentencesForAnchor(activeBook, nextAnchor, mode, {
        allowOcr: true,
        readingMode: prefsRef.current.readingMode,
        allowExplain: prefsRef.current.readingMode === 'english-hindi',
      });
    } finally {
      setIsPreparingText(false);
    }
  }, [loadSentencesForAnchor, triggerFlip]);

  const voice = useVoiceReader({
    voiceURI: prefs.voiceURI,
    rate: prefs.rate,
    pitch: prefs.pitch,
    autoTurnPage: prefs.autoTurnPage,
    onRequestNextPage: handleRequestNextPageForSpeech,
  });

  // Track which reading mode produced the current pageSentences queue
  const queueReadingModeRef = useRef<ReadingMode>('english');

  // Pre-extract fast embedded text for visible page(s) (OCR & Hindi explanations run on demand when reading!)
  useEffect(() => {
    let cancelled = false;
    loadSentencesForAnchor(book, currentPage, prefs.layoutMode, {
      allowOcr: false,
      readingMode: 'english',
      allowExplain: false,
    })
      .then((list) => {
        if (cancelled) return;
        if (!autoTurnPendingRef.current) {
          queueReadingModeRef.current = 'english';
          setPageSentences(list);
          if (voice.status === 'idle') {
            voice.loadQueue(list, true);
          }
        }
        autoTurnPendingRef.current = false;
      })
      .catch(() => {
        if (!cancelled) setPageSentences([]);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, currentPage, prefs.layoutMode, loadSentencesForAnchor]);

  // If user opens Text tab on a scanned PDF page (or in English+Hindi mode), prepare text/explanations
  useEffect(() => {
    if (!sidebarOpen || sidebarTab !== 'text') return;
    const needsExplain =
      prefs.readingMode === 'english-hindi' &&
      queueReadingModeRef.current !== 'english-hindi';
    const needsOcr = !book.isSample && pageSentences.length === 0;
    if (!needsExplain && !needsOcr) return;

    let cancelled = false;
    setIsPreparingText(true);
    loadSentencesForAnchor(book, currentPage, prefs.layoutMode, {
      allowOcr: true,
      readingMode: prefs.readingMode,
      allowExplain: prefs.readingMode === 'english-hindi',
    })
      .then((list) => {
        if (cancelled) return;
        queueReadingModeRef.current = prefs.readingMode;
        setPageSentences(list);
        voice.loadQueue(list, true);
      })
      .catch((err) => {
        if (!cancelled) {
          showToast(
            err instanceof Error
              ? err.message
              : 'Hindi explanation taiyar karne mein dikkat aayi.',
            'error',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsPreparingText(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sidebarOpen, sidebarTab, book, currentPage, prefs.layoutMode, prefs.readingMode]);

  const handleChangeReadingMode = useCallback(
    (nextMode: ReadingMode) => {
      if (nextMode === prefsRef.current.readingMode) return;
      voice.stop();
      updatePrefs({readingMode: nextMode});
      queueReadingModeRef.current = 'english';
      showToast(
        nextMode === 'english-hindi'
          ? 'English + हिंदी समझ mode on — Play दबाएं'
          : 'English Only reading mode on',
      );
    },
    [showToast, updatePrefs, voice],
  );

  // Reliable Read Aloud trigger: supports both English Only and English Paragraph + Hindi Explanation!
  const handleToggleReadAloud = useCallback(async () => {
    if (voice.status === 'playing') {
      voice.pause();
      return;
    }
    if (voice.status === 'paused') {
      voice.play();
      return;
    }

    const activeReadingMode = prefsRef.current.readingMode;
    const expectedPages =
      prefsRef.current.layoutMode === 'single' || readScopeRef.current === 'single-page'
        ? [targetPageRef.current]
        : visiblePages;
    const matchesVisibleAndMode =
      pageSentences.length > 0 &&
      queueReadingModeRef.current === activeReadingMode &&
      pageSentences.every((s) => expectedPages.includes(s.page));

    if (matchesVisibleAndMode) {
      voice.play(pageSentences, 0);
      return;
    }

    setIsPreparingText(true);
    try {
      const fresh = await loadSentencesForAnchor(
        bookRef.current,
        pageRef.current,
        prefsRef.current.layoutMode,
        {
          allowOcr: true,
          readingMode: activeReadingMode,
          allowExplain: activeReadingMode === 'english-hindi',
          scopeOverride: readScopeRef.current,
          specificPage: targetPageRef.current,
        },
      );
      if (fresh.length === 0) {
        voice.setErrorMessage(
          'Is page par padhne layak text nahi mila. Kripya agla page dekhein.',
        );
        showToast('Is page par koi readable text nahi mila.', 'error');
        return;
      }
      queueReadingModeRef.current = activeReadingMode;
      setPageSentences(fresh);
      voice.play(fresh, 0);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Is page ka text padhne mein dikkat aayi.';
      voice.setErrorMessage(message);
      showToast(message, 'error');
    } finally {
      setIsPreparingText(false);
    }
  }, [loadSentencesForAnchor, pageSentences, showToast, visiblePages, voice]);

  // Jump straight to ANY chosen page number (e.g. 26 or 27) and read just that page immediately
  const handleReadSpecificPage = useCallback(
    async (pageNum: number) => {
      const clamped = Math.max(1, Math.min(bookRef.current.pageCount, pageNum));
      voice.stop();
      setReadScope('single-page');
      readScopeRef.current = 'single-page';
      setTargetPage(clamped);
      targetPageRef.current = clamped;

      // Navigate visually so the chosen page is on screen
      const targetAnchor = normalizeAnchor(
        clamped,
        prefsRef.current.layoutMode,
        bookRef.current.pageCount,
      );
      if (targetAnchor !== normalizeAnchor(pageRef.current, prefsRef.current.layoutMode, bookRef.current.pageCount)) {
        if (prefsRef.current.flipSoundEnabled) playPageFlipSound(targetAnchor > pageRef.current ? 'next' : 'prev');
        setCurrentPage(targetAnchor);
      }

      setIsPreparingText(true);
      try {
        const activeReadingMode = prefsRef.current.readingMode;
        const fresh = await loadSentencesForAnchor(
          bookRef.current,
          clamped,
          prefsRef.current.layoutMode,
          {
            allowOcr: true,
            readingMode: activeReadingMode,
            allowExplain: activeReadingMode === 'english-hindi',
            scopeOverride: 'single-page',
            specificPage: clamped,
          },
        );
        if (fresh.length === 0) {
          showToast(`Page ${clamped} par koi readable text nahi mila.`, 'error');
          return;
        }
        queueReadingModeRef.current = activeReadingMode;
        setPageSentences(fresh);
        voice.play(fresh, 0);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Page read karne mein dikkat aayi.';
        showToast(msg, 'error');
      } finally {
        setIsPreparingText(false);
      }
    },
    [loadSentencesForAnchor, showToast, voice],
  );

  // Voice Mic command: say "page 26" or "पेज 27" or just "26" to jump & read that page!
  const handleToggleMicCommand = useCallback(() => {
    if (micListening && micRecRef.current) {
      micRecRef.current.stop();
      setMicListening(false);
      return;
    }
    const SpeechRec = (
      window as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          maxAlternatives: number;
          onresult: ((ev: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          maxAlternatives: number;
          onresult: ((ev: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
      }
    );
    const Ctor = SpeechRec.SpeechRecognition || SpeechRec.webkitSpeechRecognition;
    if (!Ctor) {
      showToast('Is browser mein voice command support nahi hai.', 'error');
      return;
    }

    const rec = new Ctor();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    micRecRef.current = rec;
    setMicListening(true);
    showToast('Boliye: "Page 26" ya page number…');

    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
      // Extract digits (also convert Devanagari digits ०-९)
      const ascii = transcript.replace(/[०-९]/g, (d) =>
        String(d.charCodeAt(0) - 0x0966),
      );
      const match = ascii.match(/\d+/);
      if (match) {
        const num = parseInt(match[0], 10);
        if (num >= 1 && num <= bookRef.current.pageCount) {
          handleReadSpecificPage(num);
        } else {
          showToast(`Page ${num} is book mein nahi hai (1–${bookRef.current.pageCount}).`, 'error');
        }
      } else {
        showToast(`Samajh nahi aaya: "${transcript}". Kripya page number boliye.`, 'error');
      }
    };
    rec.onerror = () => {
      setMicListening(false);
    };
    rec.onend = () => {
      setMicListening(false);
      micRecRef.current = null;
    };
    try {
      rec.start();
    } catch {
      setMicListening(false);
    }
  }, [handleReadSpecificPage, micListening, showToast]);

  // Option 3: Handle cropped mouse/touch line selection -> OCR + Hindi explanation + speak aloud!
  const handleStartSelectLines = useCallback(() => {
    voice.stop();
    setActiveTool('none');
    setControlsOpen(false);
    setSelectionError(null);
    setSelectionResult(null);
    setSelectionMode(true);
  }, [voice]);

  const handleCropSelected = useCallback(
    async (pageNumber: number, croppedDataUrl: string) => {
      setSelectionMode(false);
      setSelectionLoading(true);
      setSelectionError(null);
      setSelectionResult(null);

      try {
        const resp = await fetch('/api/explain-crop', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            imageBase64: croppedDataUrl,
            mimeType: 'image/jpeg',
          }),
        });
        if (!resp.ok) {
          const body = (await resp.json().catch(() => ({}))) as {error?: string};
          throw new Error(body.error || 'Selected lines samajhne mein dikkat aayi.');
        }
        const data = (await resp.json()) as {text?: string; hindi?: string};
        const text = (data.text || '').trim();
        const hindi = (data.hindi || '').trim();
        if (!text && !hindi) {
          setSelectionError('Is chune hue hisse mein koi readable line nahi mili.');
          return;
        }
        const resObj: SelectionExplainResult = {
          id: `sel-${Date.now()}`,
          page: pageNumber,
          text,
          hindi,
        };
        setSelectionResult(resObj);

        // Immediately speak aloud based on active ReadingMode!
        const speakQueue: SpeechSentence[] = [];
        if (text) {
          speakQueue.push({
            id: `${resObj.id}-src`,
            page: pageNumber,
            indexInPage: 0,
            text,
            langHint: detectLangHint(text),
            role: 'source',
          });
        }
        if (prefsRef.current.readingMode === 'english-hindi' && hindi) {
          speakQueue.push({
            id: `${resObj.id}-hi`,
            page: pageNumber,
            indexInPage: 1,
            text: hindi,
            langHint: 'hi',
            role: 'hindi-explain',
          });
        }
        if (speakQueue.length > 0) {
          voice.play(speakQueue, 0);
        }
      } catch (err) {
        setSelectionError(
          err instanceof Error
            ? err.message
            : 'Selected lines read karne mein dikkat aayi.',
        );
      } finally {
        setSelectionLoading(false);
      }
    },
    [voice],
  );

  const handlePlaySelectionBoth = useCallback(
    (res: SelectionExplainResult) => {
      const q: SpeechSentence[] = [];
      if (res.text) {
        q.push({
          id: `${res.id}-src`,
          page: res.page,
          indexInPage: 0,
          text: res.text,
          langHint: detectLangHint(res.text),
          role: 'source',
        });
      }
      if (res.hindi) {
        q.push({
          id: `${res.id}-hi`,
          page: res.page,
          indexInPage: 1,
          text: res.hindi,
          langHint: 'hi',
          role: 'hindi-explain',
        });
      }
      if (q.length) voice.play(q, 0);
    },
    [voice],
  );

  const handlePlaySelectionEnglish = useCallback(
    (res: SelectionExplainResult) => {
      if (!res.text) return;
      voice.play(
        [
          {
            id: `${res.id}-src`,
            page: res.page,
            indexInPage: 0,
            text: res.text,
            langHint: detectLangHint(res.text),
            role: 'source',
          },
        ],
        0,
      );
    },
    [voice],
  );

  const handlePlaySelectionHindi = useCallback(
    (res: SelectionExplainResult) => {
      if (!res.hindi) return;
      voice.play(
        [
          {
            id: `${res.id}-hi`,
            page: res.page,
            indexInPage: 0,
            text: res.hindi,
            langHint: 'hi',
            role: 'hindi-explain',
          },
        ],
        0,
      );
    },
    [voice],
  );

  // Persist reading progress whenever page changes
  useEffect(() => {
    updateBookProgress(book.id, currentPage);
  }, [book.id, currentPage]);

  const handleFlipSound = useCallback((dir: 'next' | 'prev') => {
    if (prefsRef.current.flipSoundEnabled) {
      playPageFlipSound(dir);
    }
  }, []);

  const handlePageChange = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, Math.min(book.pageCount, nextPage));
      const fromAutoTurn = autoTurnPendingRef.current;
      if (!fromAutoTurn && voice.status === 'playing') {
        voice.stop();
      }
      setCurrentPage(clamped);
    },
    [book.pageCount, voice],
  );

  const handleJumpToPage = useCallback(
    (targetPage: number) => {
      const clamped = Math.max(1, Math.min(book.pageCount, targetPage));
      const curAnchor = normalizeAnchor(currentPage, prefs.layoutMode, book.pageCount);
      const nextAnchor = normalizeAnchor(clamped, prefs.layoutMode, book.pageCount);
      if (nextAnchor === curAnchor) return;
      const step = prefs.layoutMode === 'double' ? 2 : 1;
      if (nextAnchor === curAnchor + step) {
        triggerFlip('next');
      } else if (nextAnchor === curAnchor - step) {
        triggerFlip('prev');
      } else {
        if (voice.status !== 'idle') voice.stop();
        if (prefs.flipSoundEnabled) {
          playPageFlipSound(nextAnchor > curAnchor ? 'next' : 'prev');
        }
        setCurrentPage(nextAnchor);
      }
    },
    [book.pageCount, currentPage, prefs.flipSoundEnabled, prefs.layoutMode, triggerFlip, voice],
  );

  const swapBook = useCallback(
    (nextController: ActiveBookController, startPage = 1) => {
      voice.stop();
      setPageSentences([]);
      setBook((prev) => {
        if (prev.id !== nextController.id) {
          prev.dispose();
        }
        return nextController;
      });
      setCurrentPage(Math.max(1, Math.min(nextController.pageCount, startPage)));
      setView('reader');
      // Return straight to clean Book-Only view when a new book opens
      setControlsOpen(false);
    },
    [voice],
  );

  const handleOpenPdfFile = useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
        showToast('Please select a valid PDF file.', 'error');
        return;
      }

      setIsLoadingBook(true);
      try {
        const bytes = await file.arrayBuffer();
        const fallbackTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
        const bookId = `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const controller = await createPdfBookController(bookId, bytes, fallbackTitle);
        const thumbnailDataUrl = await controller.renderThumbnail(1).catch(() => undefined);

        const meta: BookMeta = {
          id: bookId,
          title: controller.title || fallbackTitle || file.name,
          author: controller.author,
          fileName: file.name,
          pageCount: controller.pageCount,
          sizeBytes: file.size,
          lastPage: 1,
          lastOpenedAt: Date.now(),
          thumbnailDataUrl,
        };

        await saveBookToLibrary(meta, bytes).catch(() => {});
        const updated = await listLibraryBooks();
        setLibraryBooks(updated);

        swapBook(controller, 1);
        showToast(`Opened “${meta.title}” (${meta.pageCount} pages)`);
      } catch (err) {
        const message =
          err instanceof Error && err.message.toLowerCase().includes('password')
            ? 'This PDF is password-protected and cannot be opened.'
            : 'Could not read this PDF file. Please try another PDF.';
        showToast(message, 'error');
      } finally {
        setIsLoadingBook(false);
      }
    },
    [showToast, swapBook],
  );

  const handleOpenSample = useCallback(() => {
    if (book.id === SAMPLE_BOOK_ID) {
      setView('reader');
      setControlsOpen(false);
      return;
    }
    const sample = createSampleBookController();
    swapBook(sample, loadSampleLastPage());
  }, [book.id, swapBook]);

  const handleOpenSavedBook = useCallback(
    async (meta: BookMeta) => {
      if (book.id === meta.id) {
        setView('reader');
        setControlsOpen(false);
        return;
      }
      setIsLoadingBook(true);
      try {
        const bytes = await getBookBlob(meta.id);
        if (!bytes) {
          showToast('File not found in local storage. Please open it again.', 'error');
          return;
        }
        const controller = await createPdfBookController(meta.id, bytes, meta.title);
        swapBook(controller, meta.lastPage || 1);
      } catch {
        showToast('Could not reopen this PDF from local storage.', 'error');
      } finally {
        setIsLoadingBook(false);
      }
    },
    [book.id, showToast, swapBook],
  );

  const handleDeleteBook = useCallback(
    async (bookId: string) => {
      await deleteBookFromLibrary(bookId).catch(() => {});
      setLibraryBooks((prev) => prev.filter((b) => b.id !== bookId));
      setAllBookmarks((prev) => prev.filter((bm) => bm.bookId !== bookId));
      setAllAnnotations((prev) => prev.filter((a) => a.bookId !== bookId));
      if (book.id === bookId) {
        const sample = createSampleBookController();
        swapBook(sample, loadSampleLastPage());
      }
      showToast('Removed book from your bookshelf.');
    },
    [book.id, showToast, swapBook],
  );

  const bookBookmarks = useMemo(
    () =>
      allBookmarks
        .filter((b) => b.bookId === book.id)
        .sort((a, b) => a.page - b.page),
    [allBookmarks, book.id],
  );

  const isCurrentPageBookmarked = useMemo(
    () => bookBookmarks.some((b) => visiblePages.includes(b.page)),
    [bookBookmarks, visiblePages],
  );

  const handleToggleBookmark = useCallback(
    async (pageNum: number) => {
      const targetPage = Math.max(1, Math.min(book.pageCount, pageNum));
      const existing = allBookmarks.find(
        (b) => b.bookId === book.id && b.page === targetPage,
      );
      if (existing) {
        setAllBookmarks((prev) => prev.filter((b) => b.id !== existing.id));
        showToast(`Removed bookmark from page ${targetPage}`);
        return;
      }
      const rawText = await book.getPageText(targetPage).catch(() => '');
      const snippet = rawText.replace(/\s+/g, ' ').trim().slice(0, 120);
      const item: BookmarkItem = {
        id: `bm-${Date.now()}`,
        bookId: book.id,
        page: targetPage,
        label: `Page ${targetPage}`,
        snippet,
        createdAt: Date.now(),
      };
      setAllBookmarks((prev) => [...prev, item]);
      showToast(`Bookmarked page ${targetPage}`);
    },
    [allBookmarks, book, showToast],
  );

  const handleDeleteBookmark = useCallback((id: string) => {
    setAllBookmarks((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const bookAnnotations = useMemo(
    () => allAnnotations.filter((a) => a.bookId === book.id),
    [allAnnotations, book.id],
  );

  const visiblePageMarkCount = useMemo(
    () => bookAnnotations.filter((a) => visiblePages.includes(a.page)).length,
    [bookAnnotations, visiblePages],
  );

  const handleAddAnnotation = useCallback((item: PageAnnotation) => {
    setAllAnnotations((prev) => [...prev, item]);
  }, []);

  const handleRemoveAnnotation = useCallback((id: string) => {
    setAllAnnotations((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const handleUndoAnnotation = useCallback(() => {
    setAllAnnotations((prev) => {
      const idx = [...prev].reverse().findIndex((a) => a.bookId === book.id);
      if (idx === -1) return prev;
      const removeAt = prev.length - 1 - idx;
      return prev.filter((_, i) => i !== removeAt);
    });
  }, [book.id]);

  const handleClearVisibleAnnotations = useCallback(() => {
    setAllAnnotations((prev) =>
      prev.filter(
        (a) => !(a.bookId === book.id && visiblePages.includes(a.page)),
      ),
    );
    showToast('Cleared marks on this page.');
  }, [book.id, showToast, visiblePages]);

  const handlePlaySentence = useCallback(
    (sentence: SpeechSentence) => {
      const idx = pageSentences.findIndex((s) => s.id === sentence.id);
      if (idx >= 0) {
        voice.play(pageSentences, idx);
      }
    },
    [pageSentences, voice],
  );

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Global drag-and-drop PDF anywhere on window
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragCounterRef.current += 1;
      setIsDragOver(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) setIsDragOver(false);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDragOver(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) handleOpenPdfFile(file);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleOpenPdfFile]);

  // Windows & Desktop Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        fileInputRef.current?.click();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && activeTool !== 'none') {
        e.preventDefault();
        handleUndoAnnotation();
        return;
      }

      if (inInput || view !== 'reader') return;

      if (e.key === 'Escape') {
        if (selectionMode) {
          setSelectionMode(false);
        } else if (activeTool !== 'none') {
          setActiveTool('none');
        } else if (sidebarOpen) {
          setSidebarOpen(false);
        } else if (controlsOpen) {
          setControlsOpen(false);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        triggerFlip('next');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        triggerFlip('prev');
      } else if (e.key === ' ') {
        e.preventDefault();
        handleToggleReadAloud();
      } else if (e.key === '1') {
        updatePrefs({layoutMode: 'single'});
      } else if (e.key === '2') {
        updatePrefs({layoutMode: 'double'});
      } else if (e.key.toLowerCase() === 'u') {
        setActiveTool((t) => (t === 'none' ? 'underline' : 'none'));
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        updatePrefs({
          zoom: Math.min(3.0, Number((prefsRef.current.zoom + 0.15).toFixed(2))),
        });
      } else if (e.key === '-') {
        e.preventDefault();
        updatePrefs({
          zoom: Math.max(0.5, Number((prefsRef.current.zoom - 0.15).toFixed(2))),
        });
      } else if (e.key === '0') {
        e.preventDefault();
        updatePrefs({zoom: 1});
      } else if (e.key.toLowerCase() === 'b') {
        handleToggleBookmark(currentPage);
      } else if (e.key.toLowerCase() === 'f') {
        handleToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTool,
    controlsOpen,
    currentPage,
    handleToggleBookmark,
    handleToggleFullscreen,
    handleToggleReadAloud,
    handleUndoAnnotation,
    sidebarOpen,
    triggerFlip,
    updatePrefs,
    view,
  ]);

  const sampleMeta = useMemo(
    () =>
      getSampleBookMeta(
        book.id === SAMPLE_BOOK_ID ? currentPage : loadSampleLastPage(),
      ),
    [book.id, currentPage],
  );

  return (
    <div className="h-full w-full flex flex-col bg-[var(--desk-bg)] text-[var(--ink)] overflow-hidden relative select-none">
      {/* Hidden native PDF file picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleOpenPdfFile(file);
          e.target.value = '';
        }}
      />

      {view === 'library' ? (
        <>
          {/* Clean Top Bar strictly for Library browsing */}
          <header className="h-13 shrink-0 px-4 sm:px-5 border-b border-[var(--border-hairline)] bg-[var(--surface)] flex items-center justify-between gap-6 z-30">
            <button
              type="button"
              onClick={() => setView('reader')}
              className="text-lg font-bold tracking-tight text-[var(--ink)] whitespace-nowrap shrink-0"
            >
              FolioVoice
            </button>

            <nav className="flex items-center gap-6 text-sm font-medium">
              <button
                type="button"
                onClick={() => {
                  setView('reader');
                  setControlsOpen(false);
                }}
                className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors"
              >
                Reader
              </button>
              <button
                type="button"
                onClick={() => setView('library')}
                className="whitespace-nowrap shrink-0 py-1 border-b-2 border-[var(--accent)] text-[var(--ink)] transition-colors"
              >
                Library
              </button>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <AppInstallControl />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium shadow-xs transition-colors whitespace-nowrap shrink-0"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>Open PDF</span>
              </button>
            </div>
          </header>

          <LibraryView
            books={libraryBooks}
            sampleBook={sampleMeta}
            activeBookId={book.id}
            onOpenSample={handleOpenSample}
            onOpenSavedBook={handleOpenSavedBook}
            onDeleteBook={handleDeleteBook}
            onPickFile={handleOpenPdfFile}
          />
        </>
      ) : (
        /* IMMERSIVE BOOK-FIRST READER CANVAS (97%+ Pure Book on Phone, Tablet, & Laptop) */
        <div className="relative flex-1 min-h-0 flex overflow-hidden">
          {/* Collapsible Sidebar (Pages / Text / Saved) */}
          <ReaderSidebar
            open={sidebarOpen}
            tab={sidebarTab}
            book={book}
            currentPage={currentPage}
            visiblePages={visiblePages}
            bookmarks={bookBookmarks}
            pageSentences={pageSentences}
            activeSentenceId={
              voice.status !== 'idle' ? voice.currentSentence?.id ?? null : null
            }
            onClose={() => setSidebarOpen(false)}
            onChangeTab={setSidebarTab}
            onJumpToPage={handleJumpToPage}
            onToggleBookmark={handleToggleBookmark}
            onDeleteBookmark={handleDeleteBookmark}
            onPlaySentence={handlePlaySentence}
          />

          {/* Full-screen 3D Book Stage */}
          <FlipBookViewer
            book={book}
            currentPage={currentPage}
            layoutMode={prefs.layoutMode}
            paperTheme={prefs.paperTheme}
            zoom={prefs.zoom}
            isNarrating={voice.status === 'playing'}
            narratingPage={voice.currentSentence?.page ?? null}
            flipTrigger={flipTrigger}
            annotations={bookAnnotations}
            annotationTool={activeTool}
            annotationColor={activeColor}
            onAddAnnotation={handleAddAnnotation}
            onRemoveAnnotation={handleRemoveAnnotation}
            onZoomChange={(nextZoom) => updatePrefs({zoom: nextZoom})}
            selectionMode={selectionMode}
            onCropSelected={handleCropSelected}
            onCenterTap={() => {
              if (activeTool === 'none' && !selectionMode) {
                setControlsOpen((o) => !o);
              }
            }}
            showNavChevrons={controlsOpen}
            onPageChange={handlePageChange}
            onFlipSound={handleFlipSound}
          />

          {/* Compact floating guide chip when dragging a line-selection box */}
          {selectionMode && (
            <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full border border-[var(--accent)] bg-[var(--surface-elevated)]/96 backdrop-blur-md shadow-xl flex items-center gap-3 max-w-[92vw]">
              <ScanText className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span className="text-xs font-medium text-[var(--ink)] truncate">
                Drag a box over the lines you want to read & explain
              </span>
              <button
                type="button"
                onClick={() => setSelectionMode(false)}
                className="text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Minimal Corner Controls shown when controlsOpen is FALSE (Pure Book reading mode!) */}
          {!controlsOpen && activeTool === 'none' && !selectionMode && (
            <>
              {/* Top-left: Tiny Options trigger */}
              <button
                type="button"
                onClick={() => setControlsOpen(true)}
                aria-label="Open reading controls"
                title="Options: Zoom, Layout, Underline, Open PDF"
                className="fixed top-2.5 left-2.5 sm:top-3.5 sm:left-3.5 z-40 inline-flex items-center gap-1.5 px-2.5 py-2 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)]/82 backdrop-blur-md text-[var(--ink)] shadow-sm opacity-75 hover:opacity-100 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline text-xs font-medium">Menu</span>
              </button>

              {/* Top-right: Quiet 1-tap Read Aloud button */}
              <button
                type="button"
                onClick={handleToggleReadAloud}
                disabled={isPreparingText}
                aria-label={voice.status === 'playing' ? 'Pause reading' : 'Read aloud'}
                title={voice.status === 'playing' ? 'Pause voice (Space)' : 'Read aloud (Space)'}
                className={`fixed top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 z-40 inline-flex items-center gap-1.5 px-2.5 py-2 rounded-full border backdrop-blur-md shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  voice.status === 'playing' || isPreparingText
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white opacity-100'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)]/82 text-[var(--ink)] opacity-75 hover:opacity-100'
                }`}
              >
                {isPreparingText ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : voice.status === 'playing' ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
              </button>

              {/* Bottom-center: Tiny quiet Page counter pill (tap to open Voice, Speed & Slider) */}
              <button
                type="button"
                onClick={() => setControlsOpen(true)}
                title="Tap to open Voice, Speed & Page Controls"
                className="fixed bottom-2.5 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)]/78 backdrop-blur-md text-[11px] font-mono-num text-[var(--ink-muted)] hover:text-[var(--ink)] hover:opacity-100 opacity-75 shadow-xs transition-all whitespace-nowrap"
              >
                {pageRangeLabel} / {book.pageCount}
              </button>
            </>
          )}

          {/* Subtle Underline Tool Strip when actively drawing marks */}
          {activeTool !== 'none' && (
            <div className="fixed top-2.5 left-1/2 -translate-x-1/2 z-50 max-w-[96vw]">
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)]/96 backdrop-blur-md shadow-2xl overflow-hidden">
                <AnnotationToolbarStrip
                  activeTool={activeTool}
                  activeColor={activeColor}
                  canUndo={bookAnnotations.length > 0}
                  pageMarkCount={visiblePageMarkCount}
                  onSelectTool={setActiveTool}
                  onSelectColor={setActiveColor}
                  onUndo={handleUndoAnnotation}
                  onClearPage={handleClearVisibleAnnotations}
                  onClose={() => setActiveTool('none')}
                />
              </div>
            </div>
          )}

          {/* FLOATING OVERLAY CONTROLS (Opened on click — hides smoothly so ONLY the book shows!) */}
          {controlsOpen && activeTool === 'none' && (
            <>
              {/* Floating Top Control Bar */}
              <div className="fixed top-0 left-0 right-0 z-40 p-2 sm:p-3 pointer-events-none">
                <div className="pointer-events-auto max-w-6xl mx-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)]/95 backdrop-blur-md shadow-2xl px-2.5 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
                  {/* Left: Brand + Open PDF + Library */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setView('library')}
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]/40 whitespace-nowrap"
                    >
                      Library
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium shadow-xs whitespace-nowrap"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      <span>Open PDF</span>
                    </button>
                  </div>

                  {/* Center: Exact 2-option Book Layout Toggle (sketch match!) */}
                  <LayoutModeToggle
                    mode={prefs.layoutMode}
                    onChange={(mode) => updatePrefs({layoutMode: mode})}
                  />

                  {/* Right: Major Reader Options (Zoom, Underline, Sidebar, Theme, Sound, Bookmark, Fullscreen, Install, Close) */}
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    <ZoomControl
                      zoom={prefs.zoom}
                      onChange={(nextZoom) => updatePrefs({zoom: nextZoom})}
                    />

                    <button
                      type="button"
                      onClick={handleStartSelectLines}
                      title="Drag over any lines to read & understand in English + Hindi"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] hover:bg-[var(--accent)] hover:text-white text-xs font-medium text-[var(--accent)] whitespace-nowrap transition-colors"
                    >
                      <ScanText className="w-3.5 h-3.5" />
                      <span className="hidden md:inline">Select Lines</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setControlsOpen(false);
                        setActiveTool('underline');
                      }}
                      title="Underline or highlight lines on the page (U)"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent)]/40 text-xs font-medium text-[var(--ink)] whitespace-nowrap"
                    >
                      <Underline className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span className="hidden md:inline">Underline</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSidebarOpen((o) => !o)}
                      aria-pressed={sidebarOpen}
                      title="Pages, Text & Saved Bookmarks"
                      className={`p-1.5 rounded-lg border transition-colors ${
                        sidebarOpen
                          ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink)]'
                      }`}
                    >
                      <PanelLeft className="w-4 h-4" />
                    </button>

                    {/* Paper theme swatches */}
                    <div
                      role="group"
                      aria-label="Paper theme"
                      className="hidden sm:inline-flex items-center gap-1 px-1.5 py-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)]"
                    >
                      {PAPER_THEME_OPTIONS.map((opt) => {
                        const active = prefs.paperTheme === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updatePrefs({paperTheme: opt.id})}
                            title={`${opt.label} paper`}
                            aria-label={`${opt.label} paper theme`}
                            className={`w-4 h-4 rounded-full border transition-transform ${
                              active
                                ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface-elevated)] scale-110 border-transparent'
                                : 'border-black/20 dark:border-white/25'
                            }`}
                            style={{backgroundColor: opt.swatch}}
                          />
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updatePrefs({
                          paperTheme: prefs.paperTheme === 'night' ? 'ivory' : 'night',
                        })
                      }
                      aria-label="Toggle night mode"
                      className="sm:hidden p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink)]"
                    >
                      {prefs.paperTheme === 'night' ? (
                        <Sun className="w-4 h-4" />
                      ) : (
                        <Moon className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updatePrefs({flipSoundEnabled: !prefs.flipSoundEnabled})
                      }
                      title="Toggle page flip sound"
                      aria-label="Toggle page flip sound"
                      className={`p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] ${
                        prefs.flipSoundEnabled
                          ? 'text-[var(--ink)]'
                          : 'text-[var(--ink-muted)] opacity-60'
                      }`}
                    >
                      {prefs.flipSoundEnabled ? (
                        <Volume2 className="w-4 h-4" />
                      ) : (
                        <VolumeX className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleBookmark(currentPage)}
                      title="Bookmark page (B)"
                      aria-label="Bookmark current page"
                      className={`p-1.5 rounded-lg border ${
                        isCurrentPageBookmarked
                          ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink)]'
                      }`}
                    >
                      <Bookmark
                        className={`w-4 h-4 ${isCurrentPageBookmarked ? 'fill-current' : ''}`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleFullscreen}
                      title={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
                      aria-label="Toggle fullscreen"
                      className="hidden sm:inline-flex p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink)]"
                    >
                      {isFullscreen ? (
                        <Minimize2 className="w-4 h-4" />
                      ) : (
                        <Maximize2 className="w-4 h-4" />
                      )}
                    </button>

                    <AppInstallControl />

                    <button
                      type="button"
                      onClick={() => setControlsOpen(false)}
                      title="Hide controls & read book only"
                      aria-label="Hide controls"
                      className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Floating Bottom Voice & Speed Narration Dock */}
              <div className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
                <div className="pointer-events-auto max-w-5xl mx-auto">
                  <VoiceControlDock
                    currentPage={currentPage}
                    pageCount={book.pageCount}
                    layoutMode={prefs.layoutMode}
                    voices={voice.voices}
                    supported={voice.supported}
                    status={voice.status}
                    currentSentence={voice.currentSentence}
                    currentIndex={voice.currentIndex}
                    totalSentences={voice.totalSentences}
                    isPreparingText={isPreparingText}
                    errorMessage={voice.errorMessage}
                    voiceURI={prefs.voiceURI}
                    rate={prefs.rate}
                    pitch={prefs.pitch}
                    autoTurnPage={prefs.autoTurnPage}
                    readingMode={prefs.readingMode}
                    readScope={readScope}
                    targetPage={targetPage}
                    visiblePages={visiblePages}
                    micSupported={micSupported}
                    micListening={micListening}
                    onTogglePlay={handleToggleReadAloud}
                    onStop={voice.stop}
                    onPrevSentence={voice.prevSentence}
                    onNextSentence={voice.nextSentence}
                    onSelectVoice={(uri) => updatePrefs({voiceURI: uri})}
                    onChangeRate={(rate) => updatePrefs({rate})}
                    onChangePitch={(pitch) => updatePrefs({pitch})}
                    onPreviewVoice={(uri) =>
                      voice.previewVoice(uri, prefs.rate, prefs.pitch)
                    }
                    onToggleAutoTurn={() =>
                      updatePrefs({autoTurnPage: !prefs.autoTurnPage})
                    }
                    onChangeReadingMode={handleChangeReadingMode}
                    onChangeReadScope={(scope) => {
                      voice.stop();
                      setReadScope(scope);
                      readScopeRef.current = scope;
                      showToast(
                        scope === 'both'
                          ? 'Now reads both open pages'
                          : `Now reads only Page ${targetPage}`,
                      );
                    }}
                    onReadSpecificPage={handleReadSpecificPage}
                    onStartSelectLines={handleStartSelectLines}
                    onToggleMicCommand={handleToggleMicCommand}
                    onJumpToPage={handleJumpToPage}
                  />
                </div>
              </div>
            </>
          )}

          {/* Selection OCR + Hindi Explanation Floating Card */}
          <SelectionExplainCard
            loading={selectionLoading}
            result={selectionResult}
            error={selectionError}
            isSpeaking={voice.status === 'playing'}
            onPlayBoth={handlePlaySelectionBoth}
            onPlayEnglish={handlePlaySelectionEnglish}
            onPlayHindi={handlePlaySelectionHindi}
            onStop={voice.stop}
            onSelectAgain={handleStartSelectLines}
            onClose={() => {
              setSelectionResult(null);
              setSelectionError(null);
              setSelectionLoading(false);
            }}
          />
        </div>
      )}

      {/* Full-window PDF Drag & Drop Overlay */}
      {isDragOver && (
        <div className="fixed inset-0 z-50 bg-[var(--accent)]/15 backdrop-blur-xs flex items-center justify-center p-6 pointer-events-none">
          <div className="px-10 py-8 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--surface-elevated)]/95 shadow-2xl text-center">
            <FileUp className="w-10 h-10 text-[var(--accent)] mx-auto mb-3" />
            <p className="text-lg font-semibold text-[var(--ink)] font-serif-book">
              Drop your PDF here
            </p>
            <p className="text-xs text-[var(--ink-muted)] mt-1">
              It opens instantly as a flipbook with voice narration
            </p>
          </div>
        </div>
      )}

      {/* Book Loading Overlay */}
      {isLoadingBook && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="px-6 py-4 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-hairline)] shadow-xl flex items-center gap-3">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--accent)]" />
            <span className="text-sm font-medium text-[var(--ink)]">
              Preparing book pages…
            </span>
          </div>
        </div>
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-12 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg shadow-lg text-xs font-medium border max-w-[90vw] text-center ${
            toast.kind === 'error'
              ? 'bg-red-600 text-white border-red-700'
              : 'bg-[var(--surface-elevated)] text-[var(--ink)] border-[var(--border-hairline)]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
