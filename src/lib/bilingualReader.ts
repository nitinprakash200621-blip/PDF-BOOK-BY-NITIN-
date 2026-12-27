import {SpeechSentence} from '../types';
import {detectLangHint, splitIntoParagraphs} from './pdfEngine';

const explainCache = new Map<string, string[]>();

/**
 * Fetches clear spoken Hindi explanations for an array of paragraphs via our
 * server-side /api/explain-paragraphs endpoint, cached per book+page.
 */
export async function fetchHindiExplanations(
  cacheKey: string,
  paragraphs: string[],
): Promise<string[]> {
  const cached = explainCache.get(cacheKey);
  if (cached && cached.length === paragraphs.length) {
    return cached;
  }

  const response = await fetch('/api/explain-paragraphs', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({paragraphs}),
  });

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as {error?: string};
    throw new Error(
      errBody.error || 'Could not generate Hindi explanation for this page.',
    );
  }

  const data = (await response.json()) as {explanations?: string[]};
  const list = Array.isArray(data.explanations) ? data.explanations : [];
  const normalized = paragraphs.map((_, idx) => (list[idx] || '').trim());
  explainCache.set(cacheKey, normalized);
  return normalized;
}

/**
 * Builds an interleaved bilingual narration queue for a page:
 * [English Paragraph 1] -> [Hindi Explanation 1] -> [English Paragraph 2] -> [Hindi Explanation 2] ...
 */
export async function buildEnglishHindiQueueForPage(
  bookId: string,
  pageNumber: number,
  rawPageText: string,
): Promise<SpeechSentence[]> {
  const paragraphs = splitIntoParagraphs(rawPageText);
  if (paragraphs.length === 0) return [];

  const cacheKey = `${bookId}::p${pageNumber}::${paragraphs.length}::${paragraphs[0].slice(0, 32)}`;
  const explanations = await fetchHindiExplanations(cacheKey, paragraphs);

  const queue: SpeechSentence[] = [];
  paragraphs.forEach((para, idx) => {
    queue.push({
      id: `p${pageNumber}-par${idx}-en`,
      page: pageNumber,
      indexInPage: idx * 2,
      text: para,
      langHint: detectLangHint(para),
      role: 'source',
    });

    const hindi = explanations[idx];
    if (hindi) {
      queue.push({
        id: `p${pageNumber}-par${idx}-hi`,
        page: pageNumber,
        indexInPage: idx * 2 + 1,
        text: hindi,
        langHint: 'hi',
        role: 'hindi-explain',
      });
    }
  });

  return queue;
}
