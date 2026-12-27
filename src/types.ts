export type PageLayoutMode = 'double' | 'single';

export type PaperTheme = 'daylight' | 'ivory' | 'sepia' | 'night';

export type AppView = 'reader' | 'library';

export type SidebarTab = 'pages' | 'bookmarks' | 'text';

export interface BookmarkItem {
  id: string;
  bookId: string;
  page: number;
  label: string;
  snippet: string;
  createdAt: number;
}

export interface BookMeta {
  id: string;
  title: string;
  author?: string;
  fileName: string;
  pageCount: number;
  sizeBytes: number;
  lastPage: number;
  lastOpenedAt: number;
  thumbnailDataUrl?: string;
  isSample?: boolean;
}

export type ReadingMode = 'english' | 'english-hindi';

export type ReadScope = 'both' | 'single-page';

export interface SelectionExplainResult {
  id: string;
  page: number;
  text: string;
  hindi: string;
}

export interface SpeechSentence {
  id: string;
  page: number;
  indexInPage: number;
  text: string;
  langHint: 'hi' | 'en';
  role?: 'source' | 'hindi-explain';
}

export interface ReaderPreferences {
  layoutMode: PageLayoutMode;
  paperTheme: PaperTheme;
  zoom: number;
  voiceURI: string; // '' means auto-match language
  rate: number;
  pitch: number;
  autoTurnPage: boolean;
  flipSoundEnabled: boolean;
  readingMode: ReadingMode;
}

export const DEFAULT_PREFERENCES: ReaderPreferences = {
  layoutMode: 'double',
  paperTheme: 'ivory',
  zoom: 1,
  voiceURI: '',
  rate: 1.0,
  pitch: 1.0,
  autoTurnPage: true,
  flipSoundEnabled: true,
  readingMode: 'english',
};

export interface PageRenderResult {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

export type AnnotationTool = 'none' | 'underline' | 'highlight' | 'pen' | 'eraser';

export interface NormalizedPoint {
  x: number; // 0..1 relative to page width
  y: number; // 0..1 relative to page height
}

export interface PageAnnotation {
  id: string;
  bookId: string;
  page: number;
  kind: 'underline' | 'highlight' | 'pen';
  color: string;
  points: NormalizedPoint[];
  thickness?: number;
  createdAt: number;
}

export interface ActiveBookController {
  id: string;
  title: string;
  author?: string;
  pageCount: number;
  isSample?: boolean;
  aspectRatio: number; // height / width
  renderPage: (pageNumber: number, targetWidth: number) => Promise<PageRenderResult>;
  renderThumbnail: (pageNumber: number) => Promise<string>;
  getPageText: (pageNumber: number, options?: {allowOcr?: boolean}) => Promise<string>;
  getPageSentences: (
    pageNumber: number,
    options?: {allowOcr?: boolean},
  ) => Promise<SpeechSentence[]>;
  dispose: () => void;
}
