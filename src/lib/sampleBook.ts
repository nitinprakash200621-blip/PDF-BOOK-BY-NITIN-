import {
  ActiveBookController,
  BookMeta,
  PageRenderResult,
  SpeechSentence,
} from '../types';
import {splitIntoSentences} from './pdfEngine';

export const SAMPLE_BOOK_ID = 'sample-quiet-shelf';

interface SamplePageDef {
  number: number;
  kind: 'cover' | 'chapter' | 'prose' | 'colophon';
  runningHeader?: string;
  kicker?: string;
  title?: string;
  subtitle?: string;
  paragraphs: string[];
  quote?: string;
  accentColor?: string;
  motif?: 'sun' | 'waves' | 'bookmark' | 'pages';
}

const SAMPLE_PAGES: SamplePageDef[] = [
  {
    number: 1,
    kind: 'cover',
    kicker: 'Sample Illustrated Edition',
    title: 'The Quiet Shelf',
    subtitle: 'Reading, Listening & the Craft of Turning Pages',
    paragraphs: [
      'The Quiet Shelf. Reading, Listening and the Craft of Turning Pages. A bilingual sample book ready to flip in two-page or single-page view and read aloud in your preferred voice.',
    ],
    accentColor: '#1B5E5A',
    motif: 'sun',
  },
  {
    number: 2,
    kind: 'prose',
    runningHeader: 'The Quiet Shelf',
    kicker: 'Note to the Reader',
    title: 'Welcome to FolioVoice',
    paragraphs: [
      'Drop any PDF from your Windows computer into this window and it immediately opens like a bound book on your desk. You can drag the edge of a page, click the corners, or press your left and right arrow keys to flip naturally.',
      'Choose between the two layouts right in the top toolbar: the open two-page book spread with a central binding fold, or the focused single-page portrait view.',
      'Press Play below to listen to every sentence read aloud. You can pick any installed system voice and adjust reading speed smoothly from half speed up to two and a half times faster.',
    ],
    quote: 'A good book deserves quiet light, crisp pages, and a voice that keeps pace with your thoughts.',
  },
  {
    number: 3,
    kind: 'chapter',
    runningHeader: 'Chapter One',
    kicker: 'Chapter 1',
    title: 'The Geometry of Paper',
    paragraphs: [
      'Long before glowing rectangles, readers understood ideas through space and touch. The left page held what you had just learned; the right page held what came next. That quiet balance across the central spine made complex chapters feel calmer and easier to remember.',
      'When you turn a sheet by hand, your mind receives a tiny physical pause between thoughts. Even in a digital reader, that brief sweeping motion gives your eyes time to rest before the next paragraph begins.',
      'Try switching between the two-page book spread and single-page view as you read. Both layouts keep the exact same book page numbers and seamlessly preserve your place.',
    ],
    motif: 'pages',
  },
  {
    number: 4,
    kind: 'prose',
    runningHeader: 'Chapter One · Listening',
    kicker: 'Section 1.2',
    title: 'Reading With Your Ears',
    paragraphs: [
      'Listening transforms dense manuals, textbooks, and novels into effortless companions. While your eyes rest from screen fatigue, steady narration carries long arguments forward without losing nuance.',
      'Every reader prefers a different cadence. For technical PDFs or careful study, try slowing down to 0.85x so every formula and term settles clearly. For familiar stories or quick review, raise the speed to 1.25x or 1.5x.',
      'Turn on Auto-Turn so that the moment the narrator finishes the final line of a page, the book gently flips itself to the next chapter and continues uninterrupted.',
    ],
    quote: 'Pace is the secret ingredient of comprehension.',
  },
  {
    number: 5,
    kind: 'chapter',
    runningHeader: 'अध्याय दो · हिन्दी',
    kicker: 'हिन्दी नमूना पृष्ठ',
    title: 'किताब पढ़ने का असली आनंद',
    paragraphs: [
      'जब कोई PDF फाइल असली किताब की तरह पन्ने पलटती है, तो पढ़ने का अनुभव बिल्कुल बदल जाता है। स्क्रीन पर केवल एक लंबी पट्टी स्क्रॉल करने के बजाय, दो पन्नों का खुला स्वरूप आंखों को सुकून देता है।',
      'नीचे दिए गए प्ले बटन को दबाकर आप इस पृष्ठ को आवाज़ में सुन सकते हैं। अपनी पसंद की आवाज़ चुनें और बोलने की गति को धीरे या तेज़ करें।',
      'ऑटो-टर्न चालू रखने पर जैसे ही एक पन्ना पूरा होता है, अगला पन्ना अपने आप पलट जाता है ताकि आपका ध्यान पढ़ाई पर बना रहे।',
    ],
    motif: 'waves',
  },
  {
    number: 6,
    kind: 'prose',
    runningHeader: 'अध्याय दो · सुविधाएँ',
    kicker: 'सरल नियंत्रण',
    title: 'दोनों व्यू आपकी पसंद के अनुसार',
    paragraphs: [
      'ऊपर टूलबार में आपको किताब देखने के ठीक दो विकल्प मिलते हैं। पहला है टू-पेज बुक व्यू, जिसमें बीच की सिलाई के साथ एक तरफ़ पहला पन्ना और दूसरी तरफ़ दूसरा पन्ना खुला दिखता है।',
      'दूसरा विकल्प है सिंगल-पेज व्यू, जिसमें एक बड़ा और साफ़ पन्ना स्क्रीन के बिल्कुल बीच में खुलता है। छोटे लैपटॉप या ध्यान से नोट्स पढ़ने के लिए यह मोड बेहद आरामदायक है।',
      'आप अपनी कोई भी पसंदीदा हिन्दी या अंग्रेज़ी PDF यहाँ सीधे ड्रैग करके छोड़ सकते हैं। आपकी फाइलें आपके ही कंप्यूटर पर सुरक्षित सेव रहती हैं।',
    ],
    quote: 'सही गति और साफ़ आवाज़, हर किताब को और रोचक बना देती है।',
  },
  {
    number: 7,
    kind: 'prose',
    runningHeader: 'Chapter Three · Shortcuts',
    kicker: 'Desktop Guide',
    title: 'Keyboard Shortcuts & Paper Themes',
    paragraphs: [
      'Designed for Windows keyboards, FolioVoice puts everyday controls right at your fingertips. Press the right arrow key to turn forward and the left arrow key to turn back. Press Space at any moment to play or pause voice narration.',
      'Tap 2 to open the two-page book spread, or tap 1 to center a single portrait page. Press B to drop a bookmark on the current page, and press F to expand into distraction-free fullscreen reading.',
      'When daylight fades, switch from Daylight or Warm Ivory to Soft Sepia or Midnight Dark mode to keep your eyes relaxed through late-night study sessions.',
    ],
    quote: 'Small comforts turn daily reading into a lasting habit.',
  },
  {
    number: 8,
    kind: 'colophon',
    runningHeader: 'Colophon',
    kicker: 'Ready for Your Library',
    title: 'Open Your Own PDF',
    paragraphs: [
      'This sample edition is bundled locally inside FolioVoice so you can explore page turns, bookmarks, reading themes, and narration immediately.',
      'Click Open PDF in the top bar or drop any PDF file anywhere on the desk to start reading your own books, textbooks, or research papers.',
    ],
    motif: 'bookmark',
  },
];

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawMotif(
  ctx: CanvasRenderingContext2D,
  motif: SamplePageDef['motif'],
  cx: number,
  cy: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, size * 0.032);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (motif === 'sun') {
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.24, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * size * 0.34, cy + Math.sin(a) * size * 0.34);
      ctx.lineTo(cx + Math.cos(a) * size * 0.48, cy + Math.sin(a) * size * 0.48);
      ctx.stroke();
    }
  } else if (motif === 'pages') {
    ctx.globalAlpha = 0.85;
    // Open book line illustration
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.25);
    ctx.quadraticCurveTo(cx - size * 0.22, cy - size * 0.36, cx - size * 0.48, cy - size * 0.24);
    ctx.lineTo(cx - size * 0.48, cy + size * 0.26);
    ctx.quadraticCurveTo(cx - size * 0.22, cy + size * 0.16, cx, cy + size * 0.28);
    ctx.quadraticCurveTo(cx + size * 0.22, cy + size * 0.16, cx + size * 0.48, cy + size * 0.26);
    ctx.lineTo(cx + size * 0.48, cy - size * 0.24);
    ctx.quadraticCurveTo(cx + size * 0.22, cy - size * 0.36, cx, cy - size * 0.25);
    ctx.moveTo(cx, cy - size * 0.25);
    ctx.lineTo(cx, cy + size * 0.28);
    ctx.stroke();
  } else if (motif === 'waves') {
    ctx.globalAlpha = 0.85;
    const heights = [0.16, 0.32, 0.46, 0.28, 0.38, 0.2, 0.34, 0.14];
    const gap = (size * 0.9) / (heights.length - 1);
    const startX = cx - size * 0.45;
    heights.forEach((h, idx) => {
      const x = startX + idx * gap;
      ctx.strokeStyle = idx === 2 || idx === 4 ? '#C47528' : color;
      ctx.beginPath();
      ctx.moveTo(x, cy - size * h);
      ctx.lineTo(x, cy + size * h);
      ctx.stroke();
    });
  } else if (motif === 'bookmark') {
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.16, cy - size * 0.32);
    ctx.lineTo(cx + size * 0.16, cy - size * 0.32);
    ctx.lineTo(cx + size * 0.16, cy + size * 0.3);
    ctx.lineTo(cx, cy + size * 0.14);
    ctx.lineTo(cx - size * 0.16, cy + size * 0.3);
    ctx.closePath();
    ctx.stroke();
  }

  ctx.restore();
}

function renderSamplePageCanvas(def: SamplePageDef, widthPx: number): string {
  const heightPx = Math.round(widthPx * 1.414);
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const padX = widthPx * 0.11;
  const contentW = widthPx - padX * 2;
  const s = widthPx / 620;

  if (def.kind === 'cover') {
    // Classic linen bookbinder cover
    const grad = ctx.createLinearGradient(0, 0, widthPx, heightPx);
    grad.addColorStop(0, '#1B5E5A');
    grad.addColorStop(1, '#113E3B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, widthPx, heightPx);

    // Subtle hairline blind-debossed border
    ctx.strokeStyle = 'rgba(250, 246, 238, 0.28)';
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.strokeRect(widthPx * 0.07, heightPx * 0.055, widthPx * 0.86, heightPx * 0.89);
    ctx.strokeStyle = 'rgba(250, 246, 238, 0.14)';
    ctx.strokeRect(widthPx * 0.088, heightPx * 0.068, widthPx * 0.824, heightPx * 0.864);

    // Kicker
    ctx.fillStyle = '#E8BE86';
    ctx.font = `500 ${Math.round(14 * s)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(def.kicker || '', widthPx / 2, heightPx * 0.18);

    // Sunburst emblem
    drawMotif(ctx, 'sun', widthPx / 2, heightPx * 0.36, 120 * s, '#FAF6EE');

    // Title
    ctx.fillStyle = '#FAF6EE';
    ctx.font = `600 ${Math.round(52 * s)}px "Lora", Georgia, serif`;
    const titleLines = wrapText(ctx, def.title || '', widthPx * 0.72);
    let ty = heightPx * 0.56;
    for (const line of titleLines) {
      ctx.fillText(line, widthPx / 2, ty);
      ty += 62 * s;
    }

    // Rule
    ctx.strokeStyle = '#E8BE86';
    ctx.lineWidth = Math.max(1.5, 2 * s);
    ctx.beginPath();
    ctx.moveTo(widthPx * 0.4, ty - 8 * s);
    ctx.lineTo(widthPx * 0.6, ty - 8 * s);
    ctx.stroke();

    // Subtitle
    ctx.fillStyle = 'rgba(250, 246, 238, 0.82)';
    ctx.font = `italic 400 ${Math.round(18 * s)}px "Lora", Georgia, serif`;
    const subLines = wrapText(ctx, def.subtitle || '', widthPx * 0.68);
    let sy = ty + 32 * s;
    for (const line of subLines) {
      ctx.fillText(line, widthPx / 2, sy);
      sy += 27 * s;
    }

    // Bottom imprint
    ctx.fillStyle = 'rgba(250, 246, 238, 0.65)';
    ctx.font = `500 ${Math.round(13 * s)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('FolioVoice Edition · English & हिन्दी', widthPx / 2, heightPx * 0.87);

    return canvas.toDataURL('image/jpeg', 0.92);
  }

  // Interior warm white page
  ctx.fillStyle = '#FFFEFC';
  ctx.fillRect(0, 0, widthPx, heightPx);

  // Subtle top running header
  ctx.fillStyle = '#878177';
  ctx.font = `400 ${Math.round(12 * s)}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
  ctx.textAlign = def.number % 2 === 0 ? 'left' : 'right';
  ctx.fillText(
    def.runningHeader || '',
    def.number % 2 === 0 ? padX : widthPx - padX,
    heightPx * 0.068,
  );
  ctx.strokeStyle = 'rgba(28, 27, 25, 0.09)';
  ctx.lineWidth = Math.max(1, 1 * s);
  ctx.beginPath();
  ctx.moveTo(padX, heightPx * 0.084);
  ctx.lineTo(widthPx - padX, heightPx * 0.084);
  ctx.stroke();

  let cursorY = heightPx * 0.145;

  if (def.motif) {
    drawMotif(ctx, def.motif, widthPx / 2, cursorY + 26 * s, 96 * s, '#1B5E5A');
    cursorY += 108 * s;
  }

  if (def.kicker) {
    ctx.textAlign = def.kind === 'chapter' || def.kind === 'colophon' ? 'center' : 'left';
    ctx.fillStyle = '#1B5E5A';
    ctx.font = `600 ${Math.round(13 * s)}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
    ctx.fillText(
      def.kicker,
      def.kind === 'chapter' || def.kind === 'colophon' ? widthPx / 2 : padX,
      cursorY,
    );
    cursorY += 34 * s;
  }

  if (def.title) {
    ctx.textAlign = def.kind === 'chapter' || def.kind === 'colophon' ? 'center' : 'left';
    ctx.fillStyle = '#1C1B19';
    ctx.font = `600 ${Math.round((def.kind === 'chapter' ? 30 : 26) * s)}px "Lora", "Noto Sans Devanagari", Georgia, serif`;
    const tLines = wrapText(ctx, def.title, contentW);
    for (const line of tLines) {
      ctx.fillText(
        line,
        def.kind === 'chapter' || def.kind === 'colophon' ? widthPx / 2 : padX,
        cursorY,
      );
      cursorY += 38 * s;
    }
    cursorY += 16 * s;
  }

  // Body paragraphs
  ctx.textAlign = 'left';
  ctx.fillStyle = '#2A2824';
  ctx.font = `400 ${Math.round(17.5 * s)}px "Lora", "Noto Sans Devanagari", Georgia, serif`;
  const lineH = 29 * s;
  for (const para of def.paragraphs) {
    const lines = wrapText(ctx, para, contentW);
    for (const line of lines) {
      ctx.fillText(line, padX, cursorY);
      cursorY += lineH;
    }
    cursorY += 18 * s;
  }

  // Pull quote if present
  if (def.quote) {
    cursorY += 8 * s;
    ctx.strokeStyle = 'rgba(27, 94, 90, 0.25)';
    ctx.lineWidth = Math.max(1, 1.2 * s);
    ctx.beginPath();
    ctx.moveTo(padX, cursorY);
    ctx.lineTo(widthPx - padX, cursorY);
    ctx.stroke();
    cursorY += 28 * s;

    ctx.fillStyle = '#1B5E5A';
    ctx.font = `italic 500 ${Math.round(16.5 * s)}px "Lora", "Noto Sans Devanagari", Georgia, serif`;
    const qLines = wrapText(ctx, `“${def.quote}”`, contentW - 12 * s);
    for (const line of qLines) {
      ctx.fillText(line, padX + 6 * s, cursorY);
      cursorY += 26 * s;
    }
  }

  // Page folio number
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7A746A';
  ctx.font = `500 ${Math.round(13 * s)}px "JetBrains Mono", monospace`;
  ctx.fillText(String(def.number), widthPx / 2, heightPx * 0.942);

  return canvas.toDataURL('image/jpeg', 0.92);
}

export function getSampleBookMeta(lastPage = 1): BookMeta {
  return {
    id: SAMPLE_BOOK_ID,
    title: 'The Quiet Shelf',
    author: 'FolioVoice Sample Edition',
    fileName: 'The-Quiet-Shelf-Sample.pdf',
    pageCount: SAMPLE_PAGES.length,
    sizeBytes: 0,
    lastPage,
    lastOpenedAt: Date.now(),
    isSample: true,
  };
}

export function createSampleBookController(): ActiveBookController {
  const bitmapCache = new Map<string, PageRenderResult>();
  const thumbCache = new Map<number, string>();

  const getPageDef = (pageNumber: number): SamplePageDef => {
    const idx = Math.max(0, Math.min(SAMPLE_PAGES.length - 1, pageNumber - 1));
    return SAMPLE_PAGES[idx];
  };

  return {
    id: SAMPLE_BOOK_ID,
    title: 'The Quiet Shelf',
    author: 'Sample Bilingual Edition',
    pageCount: SAMPLE_PAGES.length,
    isSample: true,
    aspectRatio: 1.414,
    renderPage: async (pageNumber: number, targetWidth: number) => {
      const def = getPageDef(pageNumber);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const widthPx = Math.max(620, Math.min(2200, Math.round((targetWidth * dpr) / 100) * 100));
      const key = `${def.number}@${widthPx}`;
      const cached = bitmapCache.get(key);
      if (cached) return cached;
      const dataUrl = renderSamplePageCanvas(def, widthPx);
      const result: PageRenderResult = {
        pageNumber: def.number,
        dataUrl,
        width: widthPx,
        height: Math.round(widthPx * 1.414),
      };
      bitmapCache.set(key, result);
      return result;
    },
    renderThumbnail: async (pageNumber: number) => {
      const def = getPageDef(pageNumber);
      const cached = thumbCache.get(def.number);
      if (cached) return cached;
      const url = renderSamplePageCanvas(def, 280);
      thumbCache.set(def.number, url);
      return url;
    },
    getPageText: async (pageNumber: number) => {
      const def = getPageDef(pageNumber);
      const parts = [...def.paragraphs];
      if (def.quote) parts.push(def.quote);
      return parts.join('\n\n');
    },
    getPageSentences: async (pageNumber: number): Promise<SpeechSentence[]> => {
      const def = getPageDef(pageNumber);
      const parts = [...def.paragraphs];
      if (def.quote) parts.push(def.quote);
      return splitIntoSentences(parts.join('\n\n'), def.number);
    },
    dispose: () => {
      bitmapCache.clear();
      thumbCache.clear();
    },
  };
}
