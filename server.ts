import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
});

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function createServer() {
  const app = express();
  app.use(express.json({limit: '8mb'}));

  // Server-side OCR endpoint for scanned or legacy-font PDF pages so voice reading works on ANY PDF
  app.post('/api/ocr-page', async (req, res) => {
    try {
      const {imageBase64, mimeType} = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
      };

      if (typeof imageBase64 !== 'string' || imageBase64.length < 100) {
        res.status(400).json({error: 'Missing or invalid page image data.'});
        return;
      }

      if (imageBase64.length > 7 * 1024 * 1024) {
        res.status(413).json({error: 'Page image is too large for OCR.'});
        return;
      }

      const safeMime =
        typeof mimeType === 'string' && ALLOWED_IMAGE_TYPES.has(mimeType)
          ? mimeType
          : 'image/jpeg';

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'OCR service is not configured. Please check your GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const cleanBase64 = imageBase64.includes(',')
        ? imageBase64.split(',')[1]
        : imageBase64;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        generation_config: {
          thinking_level: 'minimal',
        },
        system_instruction:
          'You are a high-accuracy book OCR transcription engine. Transcribe ALL readable text from the provided book/PDF page image verbatim in its original language (Hindi/Devanagari, English, or mixed). Follow natural reading order (top to bottom; if two columns exist, finish column 1 then column 2). Keep natural paragraph breaks. Omit isolated page numbers, decorative borders, and watermarks. Output ONLY the transcribed plain text with zero commentary, markdown fences, or explanations.',
        input: [
          {
            type: 'image',
            mime_type: safeMime,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: 'Transcribe the readable text from this PDF page exactly as printed so it can be read aloud accurately.',
          },
        ],
      });

      const extracted = (interaction.output_text ?? '').trim();
      res.json({text: extracted});
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unexpected OCR extraction error.';
      console.error('[ocr-page] error:', msg);
      res.status(502).json({
        error: 'Could not extract text from this scanned PDF page right now.',
      });
    }
  });

  // Explains English paragraphs in simple, clear spoken Hindi (Devanagari) for English + Hindi reading mode
  app.post('/api/explain-paragraphs', async (req, res) => {
    try {
      const {paragraphs} = req.body as {paragraphs?: unknown};

      if (!Array.isArray(paragraphs) || paragraphs.length === 0) {
        res.status(400).json({error: 'Please provide at least one paragraph.'});
        return;
      }

      if (paragraphs.length > 30) {
        res.status(400).json({error: 'Too many paragraphs in one request.'});
        return;
      }

      const cleanParagraphs = paragraphs.map((p) =>
        typeof p === 'string' ? p.trim().slice(0, 1800) : '',
      );

      if (cleanParagraphs.every((p) => p.length === 0)) {
        res.json({explanations: cleanParagraphs});
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'Hindi explanation service is not configured. Please check GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const numberedInput = cleanParagraphs
        .map((text, idx) => `[${idx + 1}] ${text}`)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        generation_config: {
          thinking_level: 'minimal',
        },
        system_instruction:
          'You are a warm, clear Indian teacher explaining a book paragraph by paragraph in simple everyday spoken Hindi (Devanagari script only, no Roman Hinglish). For each numbered paragraph, explain its complete meaning naturally in clear Hindi so a listener easily understands the idea when read aloud. Keep explanations concise, natural, and faithful to the original text (no meta phrases like "is paragraph mein" unless helpful). Return a JSON object with an "explanations" string array matching the exact count and order of the input paragraphs.',
        input: `Explain each of these ${cleanParagraphs.length} paragraphs in simple spoken Hindi:\n\n${numberedInput}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              explanations: {
                type: 'array',
                items: {type: 'string'},
                description:
                  'One clear spoken Hindi explanation per input paragraph, in the exact same order.',
              },
            },
            required: ['explanations'],
          },
        },
      });

      const rawJson = (interaction.output_text ?? '').trim();
      const parsed = JSON.parse(rawJson || '{}') as {explanations?: unknown};
      const arr = Array.isArray(parsed.explanations)
        ? parsed.explanations.map((item) =>
            typeof item === 'string' ? item.trim() : '',
          )
        : [];

      const normalized = cleanParagraphs.map((_, i) => arr[i] || '');
      res.json({explanations: normalized});
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unexpected Hindi explanation error.';
      console.error('[explain-paragraphs] error:', msg);
      res.status(502).json({
        error: 'Could not generate Hindi explanation right now. Please try again.',
      });
    }
  });

  // Transcribes a user-selected cropped region from any PDF page and explains it in simple spoken Hindi
  app.post('/api/explain-crop', async (req, res) => {
    try {
      const {imageBase64, mimeType} = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
      };

      if (typeof imageBase64 !== 'string' || imageBase64.length < 100) {
        res.status(400).json({error: 'Selected area image is empty or too small.'});
        return;
      }

      if (imageBase64.length > 7 * 1024 * 1024) {
        res.status(413).json({error: 'Selected area image is too large.'});
        return;
      }

      const safeMime =
        typeof mimeType === 'string' && ALLOWED_IMAGE_TYPES.has(mimeType)
          ? mimeType
          : 'image/jpeg';

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'Explanation service is not configured. Please check GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const cleanBase64 = imageBase64.includes(',')
        ? imageBase64.split(',')[1]
        : imageBase64;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        generation_config: {
          thinking_level: 'minimal',
        },
        system_instruction:
          'You are a careful reading tutor. Given a cropped image of lines selected by a reader from a book/PDF page: (1) transcribe the visible text verbatim into "text" in its original language, in natural reading order; (2) write a warm, clear, simple spoken Hindi explanation (Devanagari script only, no Roman Hinglish) of its complete meaning into "hindi". If there is no readable text in the crop, return empty strings for both.',
        input: [
          {
            type: 'image',
            mime_type: safeMime,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: 'Extract the text from this selected portion and explain it in simple spoken Hindi.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              text: {
                type: 'string',
                description: 'Exact readable text inside the cropped selection.',
              },
              hindi: {
                type: 'string',
                description:
                  'Simple, clear everyday spoken Hindi explanation (Devanagari) of the selected text.',
              },
            },
            required: ['text', 'hindi'],
          },
        },
      });

      const rawJson = (interaction.output_text ?? '').trim();
      const parsed = JSON.parse(rawJson || '{}') as {
        text?: unknown;
        hindi?: unknown;
      };
      res.json({
        text: typeof parsed.text === 'string' ? parsed.text.trim() : '',
        hindi: typeof parsed.hindi === 'string' ? parsed.hindi.trim() : '',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unexpected crop explanation error.';
      console.error('[explain-crop] error:', msg);
      res.status(502).json({
        error: 'Could not read the selected lines right now. Please try selecting again.',
      });
    }
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('App build not found. Run npm run build first.');
      }
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FolioVoice server running on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
