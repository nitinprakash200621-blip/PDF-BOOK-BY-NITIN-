import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ActiveBookController,
  PageRenderResult,
  SpeechSentence,
} from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const DEVANAGARI_RE = /[\u0900-\u097F]/;

export function detectLangHint(text: string): 'hi' | 'en' {
  const devanagariMatches = text.match(/[\u0900-\u097F]/g)?.length ?? 0;
  const latinMatches = text.match(/[a-zA-Z]/g)?.length ?? 0;
  if (devanagariMatches > 0 && devanagariMatches >= latinMatches * 0.25) {
    return 'hi';
  }
  return DEVANAGARI_RE.test(text) && latinMatches === 0 ? 'hi' : 'en';
}

/**
 * Detects whether extracted PDF.js text is missing, too sparse (e.g., scanned
 * image PDF with just a page number), or garbled (broken legacy font/KrutiDev).
 */
export function needsOcrFallback(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 18) return true;

  // Strip digits, punctuation, and whitespace to check actual readable letters
  const lettersOnly = trimmed.replace(/[\d\s.,;:!?'"()[\]{}\-_/\\|@#$%^&*+=<>~`]/g, '');
  if (lettersOnly.length < 10) return true;

  // Excessive Unicode replacement chars or private-use-area glyphs mean broken font CMaps
  const badGlyphs =
    (trimmed.match(/[\uFFFD\uE000-\uF8FF\u0000-\u0008\u000B\u000C\u000E-\u001F]/g)
      ?.length ?? 0);
  if (badGlyphs > 0 && badGlyphs / Math.max(1, trimmed.length) > 0.04) {
    return true;
  }

  return false;
}

export function splitIntoSentences(
  text: string,
  pageNumber: number,
): SpeechSentence[] {
  const cleaned = text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();

  if (!cleaned) return [];

  // Split on English sentence boundaries, Hindi danda (।), double danda (॥), or explicit paragraph breaks
  const rawParts = cleaned
    .split(/(?<=[.!?।॥])\s+|\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  // Break excessively long sentences (>280 chars) cleanly on commas/semicolons for smoother TTS pacing
  const finalParts: string[] = [];
  for (const part of rawParts) {
    if (part.length <= 280) {
      finalParts.push(part);
      continue;
    }
    const subChunks = part.split(/(?<=[,;:])\s+/);
    let current = '';
    for (const chunk of subChunks) {
      if ((current + ' ' + chunk).trim().length > 260 && current) {
        finalParts.push(current.trim());
        current = chunk;
      } else {
        current = current ? `${current} ${chunk}` : chunk;
      }
    }
    if (current.trim()) finalParts.push(current.trim());
  }

  return finalParts.map((sentence, idx) => ({
    id: `p${pageNumber}-s${idx}`,
    page: pageNumber,
    indexInPage: idx,
    text: sentence,
    langHint: detectLangHint(sentence),
    role: 'source',
  }));
}

/**
 * Splits extracted PDF page text into natural readable paragraphs so
 * "English + Hindi" mode reads one full paragraph and then explains it in Hindi.
 */
export function splitIntoParagraphs(text: string): string[] {
  const normalized = text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();

  if (!normalized) return [];

  let blocks = normalized
    .split(/\n\s*\n+/)
    .map((b) => b.replace(/\n+/g, ' ').trim())
    .filter((b) => b.length > 0);

  // If a PDF had only single newlines or one giant wall of text, group sentences gently (2-3 per chunk)
  if (blocks.length === 1 && blocks[0].length > 380) {
    const sentences = blocks[0]
      .split(/(?<=[.!?।॥])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const grouped: string[] = [];
    let current = '';
    for (const s of sentences) {
      if (current && (current.length + s.length > 340)) {
        grouped.push(current.trim());
        current = s;
      } else {
        current = current ? `${current} ${s}` : s;
      }
    }
    if (current.trim()) grouped.push(current.trim());
    blocks = grouped;
  }

  // Filter out pure page-number junk while keeping all real prose paragraphs
  return blocks.filter((b) => {
    const letters = b.replace(/[\d\s.,;:!?'"()[\]{}\-_/\\]/g, '');
    return letters.length >= 4;
  });
}

interface TextItemLike {
  str: string;
  transform: number[];
  width?: number;
  hasEOL?: boolean;
}

export async function createPdfBookController(
  id: string,
  bytes: ArrayBuffer,
  fallbackTitle: string,
): Promise<ActiveBookController> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(bytes.slice(0)),
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
  });

  const pdfDoc = await loadingTask.promise;

  let metaTitle = fallbackTitle;
  let metaAuthor: string | undefined;
  try {
    const metadata = await pdfDoc.getMetadata();
    const info = metadata.info as Record<string, unknown> | undefined;
    if (info && typeof info.Title === 'string' && info.Title.trim()) {
      metaTitle = info.Title.trim();
    }
    if (info && typeof info.Author === 'string' && info.Author.trim()) {
      metaAuthor = info.Author.trim();
    }
  } catch {
    // Fallback title is fine
  }

  const firstPage = await pdfDoc.getPage(1);
  const firstVp = firstPage.getViewport({scale: 1});
  const aspectRatio =
    firstVp.width > 0 ? firstVp.height / firstVp.width : 1.414;

  const pageBitmapCache = new Map<string, PageRenderResult>();
  const thumbCache = new Map<number, string>();
  const textCache = new Map<number, string>();
  const ocrAttempted = new Set<number>();
  const sentenceCache = new Map<number, SpeechSentence[]>();
  const inFlightRenders = new Map<string, Promise<PageRenderResult>>();
  const inFlightOcr = new Map<number, Promise<string>>();

  const evictOldBitmaps = () => {
    if (pageBitmapCache.size <= 24) return;
    const oldestKey = pageBitmapCache.keys().next().value;
    if (oldestKey) pageBitmapCache.delete(oldestKey);
  };

  const renderPage = async (
    pageNumber: number,
    targetWidth: number,
  ): Promise<PageRenderResult> => {
    const clampedPage = Math.max(1, Math.min(pdfDoc.numPages, pageNumber));
    const bucketWidth = Math.max(480, Math.min(2400, Math.round(targetWidth / 120) * 120));
    const cacheKey = `${clampedPage}@${bucketWidth}`;

    const cached = pageBitmapCache.get(cacheKey);
    if (cached) {
      pageBitmapCache.delete(cacheKey);
      pageBitmapCache.set(cacheKey, cached);
      return cached;
    }

    const existingPromise = inFlightRenders.get(cacheKey);
    if (existingPromise) return existingPromise;

    const promise = (async () => {
      const page = await pdfDoc.getPage(clampedPage);
      const baseViewport = page.getViewport({scale: 1});
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const scale = (bucketWidth * dpr) / Math.max(1, baseViewport.width);
      const viewport = page.getViewport({scale});

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not initialize canvas context for PDF page.');
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvas,
        canvasContext: ctx,
        viewport,
      }).promise;

      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      const result: PageRenderResult = {
        pageNumber: clampedPage,
        dataUrl,
        width: viewport.width,
        height: viewport.height,
      };
      evictOldBitmaps();
      pageBitmapCache.set(cacheKey, result);
      return result;
    })();

    inFlightRenders.set(cacheKey, promise);
    try {
      return await promise;
    } finally {
      inFlightRenders.delete(cacheKey);
    }
  };

  const renderOcrSnapshot = async (pageNumber: number): Promise<string> => {
    const page = await pdfDoc.getPage(pageNumber);
    const baseVp = page.getViewport({scale: 1});
    // Optimal ~1300px wide crisp snapshot for fast, accurate Hindi/English OCR
    const scale = 1300 / Math.max(1, baseVp.width);
    const viewport = page.getViewport({scale});

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({canvas, canvasContext: ctx, viewport}).promise;
    return canvas.toDataURL('image/jpeg', 0.85);
  };

  const runServerOcr = async (pageNumber: number): Promise<string> => {
    const existing = inFlightOcr.get(pageNumber);
    if (existing) return existing;

    const promise = (async () => {
      try {
        ocrAttempted.add(pageNumber);
        const imageBase64 = await renderOcrSnapshot(pageNumber);
        if (!imageBase64) return '';

        const response = await fetch('/api/ocr-page', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            imageBase64,
            mimeType: 'image/jpeg',
            pageNumber,
          }),
        });

        if (!response.ok) return '';
        const data = (await response.json()) as {text?: string};
        return (data.text || '').trim();
      } catch {
        return '';
      } finally {
        inFlightOcr.delete(pageNumber);
      }
    })();

    inFlightOcr.set(pageNumber, promise);
    return promise;
  };

  const renderThumbnail = async (pageNumber: number): Promise<string> => {
    const clampedPage = Math.max(1, Math.min(pdfDoc.numPages, pageNumber));
    const cached = thumbCache.get(clampedPage);
    if (cached) return cached;

    const page = await pdfDoc.getPage(clampedPage);
    const baseVp = page.getViewport({scale: 1});
    const scale = 220 / Math.max(1, baseVp.width);
    const viewport = page.getViewport({scale});

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({canvas, canvasContext: ctx, viewport}).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    thumbCache.set(clampedPage, dataUrl);
    return dataUrl;
  };

  const getEmbeddedText = async (pageNumber: number): Promise<string> => {
    try {
      const page = await pdfDoc.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const items = textContent.items as TextItemLike[];

      let output = '';
      let lastY: number | null = null;
      for (const item of items) {
        if (!item || typeof item.str !== 'string') continue;
        const str = item.str;
        const y = Array.isArray(item.transform) ? item.transform[5] : null;
        if (lastY !== null && y !== null) {
          const yDiff = Math.abs(y - lastY);
          if (yDiff > 22) {
            output += '\n\n';
          } else if (yDiff > 5) {
            output += ' ';
          } else if (
            output &&
            !output.endsWith(' ') &&
            !output.endsWith('\n') &&
            str.trim()
          ) {
            output += ' ';
          }
        }
        output += str;
        if (item.hasEOL) output += '\n';
        if (y !== null) lastY = y;
      }

      return output
        .replace(/[ \t]+/g, ' ')
        .replace(/\n[ \t]+/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    } catch {
      return '';
    }
  };

  const getPageText = async (
    pageNumber: number,
    options?: {allowOcr?: boolean},
  ): Promise<string> => {
    const clampedPage = Math.max(1, Math.min(pdfDoc.numPages, pageNumber));
    const cached = textCache.get(clampedPage);
    if (
      cached !== undefined &&
      (!options?.allowOcr || !needsOcrFallback(cached) || ocrAttempted.has(clampedPage))
    ) {
      return cached;
    }

    const baseText = cached ?? (await getEmbeddedText(clampedPage));
    if (options?.allowOcr && needsOcrFallback(baseText) && !ocrAttempted.has(clampedPage)) {
      const ocrText = await runServerOcr(clampedPage);
      if (ocrText) {
        textCache.set(clampedPage, ocrText);
        sentenceCache.delete(clampedPage);
        return ocrText;
      }
    }

    textCache.set(clampedPage, baseText);
    return baseText;
  };

  const getPageSentences = async (
    pageNumber: number,
    options?: {allowOcr?: boolean},
  ): Promise<SpeechSentence[]> => {
    const clampedPage = Math.max(1, Math.min(pdfDoc.numPages, pageNumber));
    const existing = sentenceCache.get(clampedPage);
    if (
      existing &&
      (!options?.allowOcr || existing.length > 0 || ocrAttempted.has(clampedPage))
    ) {
      return existing;
    }

    const text = await getPageText(clampedPage, options);
    const sentences = splitIntoSentences(text, clampedPage);
    sentenceCache.set(clampedPage, sentences);
    return sentences;
  };

  return {
    id,
    title: metaTitle,
    author: metaAuthor,
    pageCount: pdfDoc.numPages,
    isSample: false,
    aspectRatio,
    renderPage,
    renderThumbnail,
    getPageText,
    getPageSentences,
    dispose: () => {
      pageBitmapCache.clear();
      thumbCache.clear();
      textCache.clear();
      sentenceCache.clear();
      ocrAttempted.clear();
      inFlightOcr.clear();
      loadingTask.destroy().catch(() => {});
    },
  };
}
