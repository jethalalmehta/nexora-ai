import * as pdfjsLib from 'pdfjs-dist';
// Bundle PDF.js worker locally with Vite so PDF extraction works offline with zero CDN dependency
// @ts-ignore - Vite ?url import
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface DocumentExtractionResult {
  text: string;
  method: 'pdfjs' | 'tesseract_ocr' | 'plain_text';
  pages?: number;
  fileName: string;
}

/**
 * Extract text from a PDF file locally in the browser using PDF.js.
 * No files leave the user's device and zero API keys are required.
 */
export async function extractTextFromPdf(
  file: File,
  onProgress?: (pct: number, label: string) => void
): Promise<DocumentExtractionResult> {
  onProgress?.(10, `Opening ${file.name}...`);
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const pageTexts: string[] = [];

  for (let p = 1; p <= pageCount; p++) {
    onProgress?.(
      10 + Math.round((p / pageCount) * 85),
      `Extracting text from page ${p} of ${pageCount}...`
    );
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const lines = content.items
      .map((item: any) => (typeof item.str === 'string' ? item.str : ''))
      .filter(Boolean);
    pageTexts.push(lines.join(' '));
  }

  onProgress?.(100, `Extracted ${pageCount} page(s) locally with PDF.js`);
  return {
    text: pageTexts.join('\n\n').trim(),
    method: 'pdfjs',
    pages: pageCount,
    fileName: file.name,
  };
}

/**
 * Extract text from a screenshot / image locally in the browser using Tesseract.js OCR.
 * No images leave the user's device and zero API keys are required.
 */
export async function extractTextFromImage(
  file: File,
  onProgress?: (pct: number, label: string) => void
): Promise<DocumentExtractionResult> {
  onProgress?.(5, 'Initializing local Tesseract.js OCR engine...');
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (typeof m.progress === 'number') {
        const pct = Math.round(m.progress * 100);
        onProgress?.(Math.max(5, pct), `${m.status || 'OCR'} — ${pct}%`);
      }
    },
  });

  try {
    const result = await worker.recognize(file);
    onProgress?.(100, 'Image OCR complete (local Tesseract.js)');
    return {
      text: (result?.data?.text || '').trim(),
      method: 'tesseract_ocr',
      fileName: file.name,
    };
  } finally {
    await worker.terminate();
  }
}

/**
 * Automatically route uploaded file (PDF, PNG/JPG/WEBP screenshot, TXT/MD) to the right local extractor.
 */
export async function extractTextFromDocument(
  file: File,
  onProgress?: (pct: number, label: string) => void
): Promise<DocumentExtractionResult> {
  const mime = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();

  if (mime === 'application/pdf' || name.endsWith('.pdf')) {
    return extractTextFromPdf(file, onProgress);
  }
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/i.test(name)) {
    return extractTextFromImage(file, onProgress);
  }
  onProgress?.(50, `Reading ${file.name}...`);
  const text = await file.text();
  onProgress?.(100, `Loaded ${file.name}`);
  return { text: text.trim(), method: 'plain_text', fileName: file.name };
}
