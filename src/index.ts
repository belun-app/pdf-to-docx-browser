/**
 * PDF → DOCX in the browser: `pdfToDocx(bytes)` reads the pages of a PDF, rebuilds paragraphs,
 * headings, lists, tables, columns, pictures, links, headers and footers, and writes them as a
 * Word document. Compression comes from the platform (DecompressionStream, CompressionStream).
 */

import {
  type ConvertError,
  type ConvertOptions,
  type ConvertStats,
  type RgbaImage,
  convertPdf,
} from "./engine/pdf/pdf-to-word.js";
import { deflate, deflateRaw, inflate } from "./streams.js";

/** Why a PDF could not be converted. */
export type PdfToDocxErrorCode = ConvertError;

/** What was found in the PDF and what could not be carried over. */
export type PdfToDocxReport = ConvertStats;

export interface PdfToDocxOptions {
  /** Password of an encrypted PDF (user or owner). */
  password?: string;
  /** Pages to convert, for example "1-3, 5". All pages by default. */
  pages?: string;
  /** "layout" keeps fonts, sizes, tables and pictures; "plain" keeps paragraphs and lists only. */
  mode?: "layout" | "plain";
  /** Keep pictures (default true). */
  images?: boolean;
  /** Repeating headers and footers: real Word ones (default), body text, or dropped. */
  headersFooters?: "word" | "text" | "remove";
  /**
   * Numbers printed beside the lines (bills, court papers): left out, the text flowing as
   * paragraphs (`"drop"`, default), or the lines kept as printed and numbered by Word (`"keep"`).
   * `"keep"` holds only where Word's count is the PDF's; elsewhere the numbers are left out and
   * `report.lineNumbers.kept` is false. `"text"` looks for none: every number stays in the text
   * where it is printed, and `report.lineNumbers` is null.
   */
  lines?: "drop" | "keep" | "text";
  /** New Word page after every PDF page, only where the text stops short (default), or nowhere. */
  pageBreaks?: "auto" | "all" | "none";
  /** Join words split by a hyphen at the end of a line (default true). */
  dehyphenate?: boolean;
  /** Text of scanned pages from an OCR engine of your choice, keyed by 1-based page number. */
  ocr?: ReadonlyMap<number, string>;
  /** Document properties of the .docx; each is left out unless given. */
  title?: string;
  creator?: string;
  application?: string;
  /** Called after every page. Return a promise to give the page time to repaint. */
  onProgress?: (done: number, total: number) => void | Promise<void>;
  /** Stops the conversion at the next page; the promise rejects with the signal's reason. */
  signal?: AbortSignal;
}

export interface PdfToDocxResult {
  /** The .docx file. */
  docx: Uint8Array;
  /** Plain text of the document. */
  text: string;
  report: PdfToDocxReport;
}

/** Media type of the result, for `new Blob([docx], { type: DOCX_MIME_TYPE })`. */
export const DOCX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const MESSAGES: Record<ConvertError, string> = {
  empty: "The file is empty.",
  "not-pdf": "The file is not a PDF.",
  corrupt: "The PDF is damaged: it contains no objects.",
  password: "The PDF is protected: pass options.password.",
  "wrong-password": "The password does not open this PDF.",
  encrypted: "The PDF uses an encryption that is not supported.",
  "no-pages": "The PDF has no pages.",
  range: "options.pages does not name pages of this PDF.",
  "no-text": "Nothing that can be put into a document was found on the selected pages.",
  unreadable: "The PDF could not be read.",
};

/** Thrown by `pdfToDocx` for a file that cannot be converted. */
export class PdfToDocxError extends Error {
  override readonly name = "PdfToDocxError";
  readonly code: PdfToDocxErrorCode;
  /** What was found before the conversion stopped. */
  readonly report: PdfToDocxReport;

  constructor(code: PdfToDocxErrorCode, report: PdfToDocxReport) {
    super(MESSAGES[code]);
    this.code = code;
    this.report = report;
  }
}

/** Pixels of a JPEG, where the platform has a decoder (browsers and their workers). */
async function decodeJpeg(bytes: Uint8Array): Promise<RgbaImage | null> {
  if (typeof createImageBitmap !== "function" || typeof OffscreenCanvas !== "function") return null;
  try {
    const bitmap = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>]));
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
    context?.drawImage(bitmap, 0, 0);
    const image = context?.getImageData(0, 0, bitmap.width, bitmap.height) ?? null;
    bitmap.close();
    return image;
  } catch {
    return null;
  }
}

/**
 * Converts a PDF to a .docx. Rejects with `PdfToDocxError` when the file cannot be converted, with
 * the signal's reason when aborted, and with `TypeError` when the input is not bytes.
 */
export async function pdfToDocx(
  input: Uint8Array | ArrayBuffer | Blob,
  options: PdfToDocxOptions = {},
): Promise<PdfToDocxResult> {
  let bytes: Uint8Array;
  if (input instanceof Uint8Array) bytes = input;
  else if (input instanceof ArrayBuffer) bytes = new Uint8Array(input);
  else if (input instanceof Blob) bytes = new Uint8Array(await input.arrayBuffer());
  else throw new TypeError("pdfToDocx: expected a Uint8Array, an ArrayBuffer or a Blob");

  const { signal, onProgress } = options;
  signal?.throwIfAborted();
  // The engine reports every failure as a code, so what a callback throws is kept here.
  let stopped: { reason: unknown } | null = null;
  const engineOptions: ConvertOptions = {
    password: options.password,
    pages: options.pages,
    mode: options.mode,
    images: options.images,
    running: options.headersFooters,
    lines: options.lines,
    pageBreaks: options.pageBreaks,
    dehyphenate: options.dehyphenate,
    ocr: options.ocr && new Map(options.ocr),
    title: options.title,
    creator: options.creator,
    application: options.application,
    deflate,
    deflateRaw,
    decodeJpeg,
    onPage: async (done, total) => {
      try {
        await onProgress?.(done, total);
        signal?.throwIfAborted();
      } catch (reason) {
        stopped = { reason };
        throw reason;
      }
    },
  };
  const result = await convertPdf(bytes, inflate, engineOptions);
  if (stopped) throw (stopped as { reason: unknown }).reason;
  if (!result.ok) throw new PdfToDocxError(result.error ?? "unreadable", result.stats);
  return { docx: result.docx, text: result.text, report: result.stats };
}
