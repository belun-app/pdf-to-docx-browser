# pdf-to-docx-browser

[![CI](https://github.com/belun-app/pdf-to-docx-browser/actions/workflows/ci.yml/badge.svg)](https://github.com/belun-app/pdf-to-docx-browser/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/pdf-to-docx-browser)](https://www.npmjs.com/package/pdf-to-docx-browser)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Converts a PDF to an editable Word document (.docx) in the browser or in Node, without a server
and without dependencies. Paragraphs are rebuilt so that they reflow, and headings, lists, tables,
columns, pictures, links, headers and footers become native Word structures.

**Live demo:** [belun.app/pdf/pdf-to-word-converter](https://belun.app/pdf/pdf-to-word-converter/)
(the same engine, plus OCR and drawings).

- About 175 kB minified, 67 kB gzipped (one bundle with esbuild), no WebAssembly, no worker
  file, no fonts to host.
- The file stays on the device: the package makes no network requests.
- A report next to the result says what was found and what could not be carried over.

## Install

```sh
npm install pdf-to-docx-browser
```

Browser:

```js
import { DOCX_MIME_TYPE, pdfToDocx } from "pdf-to-docx-browser";

document.querySelector("input[type=file]").addEventListener("change", async (event) => {
  const { docx, report } = await pdfToDocx(event.target.files[0]);
  console.log(report);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([docx], { type: DOCX_MIME_TYPE }));
  link.download = "document.docx";
  link.click();
});
```

Node 20.12 or newer:

```js
import { readFile, writeFile } from "node:fs/promises";
import { pdfToDocx } from "pdf-to-docx-browser";

const { docx, report } = await pdfToDocx(await readFile("input.pdf"));
await writeFile("output.docx", docx);
console.log(`${report.pages} pages, ${report.words} words, ${report.tables} tables`);
```

Without a bundler, import the file from a CDN: every file in `dist/` is an ES module with relative
imports. [examples/browser.html](examples/browser.html) is a complete page.

```html
<script type="module">
  import { pdfToDocx } from "https://cdn.jsdelivr.net/npm/pdf-to-docx-browser/dist/index.js";
</script>
```

## API

### `pdfToDocx(input, options?): Promise<{ docx, text, report }>`

`input` is a `Uint8Array` (a Node `Buffer` is one), an `ArrayBuffer` or a `Blob`/`File`; it is not
modified. `docx` is a `Uint8Array`, `text` the plain text of the document.

| Option | Type | Default | |
| --- | --- | --- | --- |
| `password` | `string` | | Password of an encrypted PDF |
| `pages` | `string` | all | For example `"1-3, 5"` |
| `mode` | `"layout" \| "plain"` | `"layout"` | `plain` keeps paragraphs and lists only |
| `images` | `boolean` | `true` | Keep pictures |
| `headersFooters` | `"word" \| "text" \| "remove"` | `"word"` | Repeating lines at the top and bottom: real Word headers and footers, body text, or dropped |
| `pageBreaks` | `"auto" \| "all" \| "none"` | `"auto"` | New Word page after every PDF page, only where the text stops short, or nowhere |
| `dehyphenate` | `boolean` | `true` | Join words split at the end of a line |
| `ocr` | `Map<number, string>` | | Text of scanned pages from an OCR engine, by 1-based page number |
| `title`, `creator`, `application` | `string` | left out | Document properties |
| `onProgress` | `(done, total) => void \| Promise<void>` | | Called after every page; return a promise to let the page repaint |
| `signal` | `AbortSignal` | | Stops at the next page |

### `PdfToDocxError`

A file that cannot be converted rejects with `PdfToDocxError`. Its `code` is one of `empty`,
`not-pdf`, `corrupt`, `password` (needs one), `wrong-password`, `encrypted` (unsupported
encryption), `no-pages`, `range`, `no-text` and `unreadable`; `error.report` holds what was found
so far.

```js
import { PdfToDocxError, pdfToDocx } from "pdf-to-docx-browser";

try {
  await pdfToDocx(bytes, { password });
} catch (error) {
  if (error instanceof PdfToDocxError && error.code === "wrong-password") askAgain();
  else throw error;
}
```

### `report`

Exported as `PdfToDocxReport`. `drawings` stays 0 here: see [Limits](#limits).

```ts
export interface ConvertStats {
  /** Pages in the PDF and pages converted. */
  totalPages: number;
  pages: number;
  words: number;
  headings: number;
  footnotes: number;
  /** 1-based numbers of pages whose notes had no mark in the text and stayed in it. */
  looseNotes: number[];
  lists: number;
  tables: number;
  images: number;
  drawings: number;
  links: number;
  columns: number;
  header: boolean;
  footer: boolean;
  /** 1-based numbers of pages with no text layer, OCR'd or not. */
  scanned: number[];
  /** Scanned pages whose text came from `ocr`. */
  recognized: number[];
  /** Glyphs with no character code behind them: those letters are missing. */
  lostGlyphs: number;
  /** Pictures in a compression this reader cannot decode. */
  skippedImages: number;
  /** Words inside charts and drawings: they are part of the pictures, not text. */
  drawnWords: number;
  /** Percent of the text that went into the Word header and footer. */
  movedPercent: number;
  /** Repeating lines that are nowhere in the document, each wording once. */
  dropped: string[];
  /** 1-based numbers of pages with diagonal or margin text, which is left out. */
  edgePages: number[];
  /** Percent of the text read that is in neither the document nor the lines above. */
  missingPercent: number;
  /** 1-based numbers of pages with content in a damaged stream: part of them is missing. */
  unreadable: number[];
}
```

`DOCX_MIME_TYPE` is the media type for a `Blob` of the result.

## Where it runs

The package needs `DecompressionStream` and `CompressionStream` with `deflate-raw` (Chrome and
Edge 103, Firefox 113, Safari 16.4, Node 20.12), and Web Crypto for PDFs encrypted with AES, which
browsers offer on HTTPS pages and localhost only. It does not use the DOM and works in a Web
Worker.

The work happens on the thread that calls it. For long documents call it in a worker, or return
a promise from `onProgress` so that the page can repaint between pages.

## Limits

Measured on public files with Node 22 on a laptop (Intel Core i7-8750H), version 0.1.0:

| File | Pages | Time | Memory of the process (RSS) | Words kept |
| --- | --- | --- | --- | --- |
| IRS Form W-9 | 6 | 0.2 s | 133 MB | 99.4% |
| "Attention Is All You Need" (LaTeX) | 15 | 0.9 s | 159 MB | 99.1% |
| IRS Publication 505 (three columns) | 48 | 1.4 s | 410 MB | 99.3% |
| RFC 9110 | 194 | 2.1 s | 552 MB | 99.8% |

Time is the best of three runs. "Words kept": words of the PDF, as MuPDF extracts them (words
divided at line ends joined again), that are in the body and notes of the .docx, with
`headersFooters: "text"`. Most of the others are list numbers, which become Word numbering. The
figure says nothing about appearance: look at the result before sending it on.

- **Scans have no text.** They go in as pictures and are listed in `report.scanned`. There is no
  OCR inside; run one and pass its text as `options.ocr`.
- **Vector drawings are left out.** Charts and diagrams drawn with lines and curves are not
  carried over; text inside them is kept as text. (The demo draws them on a canvas.)
- Pictures compressed as JPEG 2000, JBIG2 or CCITT fax cannot be decoded and are counted in
  `report.skippedImages`.
- Form fields, comments, bookmarks and formulas are not rebuilt. Text of a formula stays as
  characters.
- Fonts are named, not embedded: Word substitutes a font that is not installed, and lines break
  elsewhere.
- Transparent JPEGs lose their transparency in Node, which has no JPEG decoder.
- Header detection is a heuristic. If text is missing at the top or bottom of pages, use
  `headersFooters: "text"`.
- On a server, cap the size of files from other people and set a timeout; see
  [SECURITY.md](SECURITY.md).

## Other packages

- [`reamkit`](https://www.npmjs.com/package/reamkit) reads and writes many office formats, PDF to
  DOCX among them, in the browser and in Node. It is the wider choice; `import { Ream }` is about
  1.5 MB minified, 508 kB gzipped (version 1.36.1).
- [`handlemyfile`](https://www.npmjs.com/package/handlemyfile) converts PDF to DOCX in Rust
  compiled to WebAssembly (a 1.5 MB module in version 0.2.1).
- [`pdf-parse`](https://www.npmjs.com/package/pdf-parse) and
  [`unpdf`](https://www.npmjs.com/package/unpdf) extract text and images when a Word file is not
  needed.
- Commercial SDKs such as Adobe PDF Services and Apryse are the choice when the exact look of
  complex pages matters most.

## Versions

Before 1.0 a minor version may change the API; `report` may gain fields in a patch. See the
[changelog](CHANGELOG.md).

## License

[MIT](LICENSE) © 2026 Dmitriy Semenkevich. Some font metrics and glyph names come from Adobe; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
