# pdf-to-docx-browser

[![CI](https://github.com/belun-app/pdf-to-docx-browser/actions/workflows/ci.yml/badge.svg)](https://github.com/belun-app/pdf-to-docx-browser/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/pdf-to-docx-browser)](https://www.npmjs.com/package/pdf-to-docx-browser)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Converts a PDF to an editable Word document (.docx) in the browser or in Node, without a server
and without dependencies. Paragraphs are rebuilt so that they reflow, and headings, lists, tables,
columns, pictures, links, footnotes, contents lists, formulas, headers and footers become native
Word structures.

**Live demo:** [belun.app/pdf/pdf-to-word-converter](https://belun.app/pdf/pdf-to-word-converter/)
(the same engine, plus OCR and drawings).

- About 690 kB minified, 256 kB gzipped (esbuild, code splitting), no WebAssembly, no worker
  file, no fonts to host. The CJK character tables and the JPEG 2000 decoder (another 225 kB
  minified, 109 kB gzipped) load only when a PDF needs them.
- The file stays on the device: nothing is uploaded. The only requests the package can make are
  for its own on-demand modules, when it is loaded from a CDN.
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
| `lines` | `"drop" \| "keep" \| "text"` | `"drop"` | Numbers printed beside the lines (bills, court papers): left out so that the text flows, or the lines kept as printed and numbered by Word where its count can match the PDF's (`report.lineNumbers.kept`); `"text"` looks for none and leaves every number in the text. `report.lineNumbers.labels` counts the numbers taken out, `failed` lists the pages whose numbers stayed |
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
  /**
   * Those glyphs by font and reason (`LostReason`, _pdf-font-decode.ts), largest count first;
   * the counts add up to `lostGlyphs`.
   */
  lostBy: LostGlyphs[];
  /**
   * Characters left out because they lie wholly outside the clip path, as a viewer hides them
   * (a page drawn again under a band of it, labels past a chart's plot). `missingPercent` does
   * not count them: they are not part of the text read.
   */
  clippedGlyphs: number;
  /**
   * 1-based numbers of pages where the clip path would have left out every character: their
   * text is written whole, though a viewer may show none or part of it.
   */
  unclippedPages: number[];
  /**
   * Glyphs of symbol and icon fonts (Wingdings, FontAwesome) that no character names, written at
   * the private-use value their font draws them at, in that font by name: shown where Word has
   * the font, else as empty boxes. Not in `lostGlyphs`; a symbol font Word cannot be given by name
   * loses its glyphs there instead.
   */
  symbolGlyphs: number;
  /**
   * Pictures in a compression this reader cannot decode, or whose data is broken or holds under
   * half their rows (`PARTIAL_MIN_ROWS`).
   */
  skippedImages: number;
  /**
   * Pictures written from damaged data, part of them missing: rows past the end of a stream cut
   * short, or a JPEG 2000 picture whose decoding stopped.
   */
  partialImages: number;
  /**
   * Pictures left out because they only paint again text that is written as text: the masks a
   * word processor draws over the entries of a contents list.
   */
  omittedImages: number;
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
  /**
   * Numbers printed beside the lines (bills, court papers), left out of the text: the 1-based
   * pages that had them, how they count (Word's `restart` and `countBy`, null when neither every
   * page starts afresh nor each goes on from the one before), and whether they are pleading
   * paper's, printed whatever the text (`furniture`). Null for none.
   */
  lineNumbers: {
    pages: number[];
    restart: "newPage" | "continuous" | null;
    countBy: number;
    furniture: boolean;
    /** The lines were kept and Word numbers them (`lines: "keep"`). */
    kept: boolean;
    /** The numbers that left the text, on all the pages. */
    labels: number;
    /** 1-based pages whose numbers stay in the text: their column failed the document's tests. */
    failed: number[];
  } | null;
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

Measured on public files with Node 22.17 on a laptop (Intel Core i7-8750H) with nothing else of
ours running, version 0.2.0:

| File | Pages | Time | Memory of the process (RSS) | Words kept |
| --- | --- | --- | --- | --- |
| IRS Form W-9 | 6 | 0.2 s | 167 MB | 99.4% |
| "Attention Is All You Need" (LaTeX) | 15 | 0.5 s | 193 MB | 99.2% |
| IRS Publication 505 (three columns) | 48 | 2.0 s | 598 MB | 99.3% |
| RFC 9110 | 194 | 2.2 s | 739 MB | 99.8% |

Each file was converted three times in one process, twice: time is the best run, memory the
process's RSS after its three runs, the higher of the two. "Words kept": words of the PDF, as MuPDF extracts them (words
divided at line ends joined again), that are in the body, notes and picture descriptions of the
.docx, with `headersFooters: "text"`. Most of the others are list numbers, which become Word
numbering, and formula pieces, which become Word equations. The figure says nothing about
appearance: look at the result before sending it on.

The table was measured with 0.2.0. Version 0.2.1 was measured against 0.2.0 on 69 public
documents on another laptop (Intel Core Ultra 7 255H, Node 22.17, five runs each): the total
time is 0.2% lower, and the sum of the documents' peak memory is 1.5% lower with the package's
bundle. IRS Publication 596,
a document of many ruled tables, takes 6% less time than with 0.2.0 and still about 1.2 times as
long as with the converter before the readers that 0.2.0 added.

- **Scans have no text.** They go in as pictures and are listed in `report.scanned`. There is no
  OCR inside; run one and pass its text as `options.ocr`.
- **Vector drawings are left out.** Charts and diagrams drawn with lines and curves are not
  carried over; text inside them is kept as text. (The demo draws them on a canvas.)
- Pictures compressed as JBIG2 cannot be decoded and are counted in `report.skippedImages`
  (on scans made by Acrobat Paper Capture the recognised text is kept). A picture whose data
  breaks off is written as far as it goes and counted in `report.partialImages`.
- **Pages larger than Word's largest page** (22 inches a side, such as A0) are written at their
  size, and Word does not lay them out again.
- **Large documents need a lot of memory:** over a gigabyte for the largest we have tried (about
  1.2 GB; 1.35 to 1.46 GB with 0.2.0). In a browser, convert long documents in a worker.
- **Some PDFs store their text as glyph numbers only.** Acrobat Distiller embeds MS Mincho and
  MS Gothic as fonts named like `MS-Mincho-90ms-RKSJ-H` whose codes are numbers of the font's
  glyphs, with no ToUnicode map, no `cmap` and no glyph names. Nothing in such a file says which
  character a glyph is, so no converter can read that text: it is written as U+FFFD and counted
  in `report.lostBy` with the reason `glyph-ids`. The same holds for Type 3 fonts without glyph
  names and for ligatures (`fi`, `ti`) in font subsets that name none of their glyphs.
  Chinese, Japanese and Korean fonts whose codes belong to Adobe's collections are read without
  a map; the predefined byte-coded CMaps of those collections (`ETenms-B5-H` and the like) are
  not, and 29 characters of the Adobe-CNS1 collection that have only a private-use value come
  out as U+FFFD.
- **Icons and symbols** from symbol fonts (Wingdings, FontAwesome and the like) are written in
  that font and show in Word only where it is installed, as empty boxes elsewhere. They are
  counted in `report.symbolGlyphs`, not as lost.
- A picture that only paints the lines of a contents list again (the masks some word processors
  draw over each entry) is left out, as the entries are written as text, and counted in
  `report.omittedImages`.
- Tables without rules of fewer than five lines stay text. Tables in tagged PDFs whose head rows
  the tags leave out can lose a column edge. A table of two columns of short codes beside
  wrapped text can become numbered paragraphs.
- Word's fonts can be wider than the PDF's (Arial or Times New Roman for a narrower font), so
  text in a narrow table cell can wrap where the PDF keeps it on one line. Tables set in very
  small type stay that small.
- In a page of columns a table takes the width of its own column, but pictures and paragraphs
  are fitted to the narrowest column of the page.
- Headings set in the margin beside their paragraph are, in some layouts, read after the
  paragraph's first line.
- Paragraphs: one cut at a page or column break whose second part opens with a capital stays in
  two, and so does one cut by a box without a caption or by a caption that does not end in a
  stop; text wrapped beside a picture is not joined around it. In mathematics papers a paragraph
  can still break at a line cut by integral limits or a subscript row set apart. A word divided
  at a line end is joined by the document's own words; where the document writes neither the
  whole word nor its second part anywhere else, a short second part in lower case loses the
  hyphen (`high-` / `level` → `highlevel`).
- Line numbers: numbered code listings, tables numbered every fifth row and the line numbers of
  poetry are not told apart from them, so their numbers can be left out; use `lines: "text"` to
  keep every number in the text, and see `report.lineNumbers`. With `lines: "keep"` Word numbers
  every line it sets, so where the PDF leaves a title, an author line or blank lines
  unnumbered, Word's count runs ahead of the printed one; pleading paper is numbered from 1
  where the paper prints its own start. Line numbers that Word set above the baseline of
  double-spaced text can stay in the text.
- Prose set in a monospaced font is kept line by line, as code is. Code set in TeX's typewriter
  font comes out 1.5–2 pt smaller, at the pitch of Courier New, which is wider. Scanned
  typewritten pages are written at their typewriter's pitch but single-spaced whatever their
  leading, so a double-spaced typescript comes out shorter, and words recognised in
  proportional faces can still wrap a line.
- Right-to-left text: Hebrew presentation forms are not mapped to letters, a Latin line inside a
  right-to-left paragraph can be chained in the wrong place, and a raised number of several
  digits can be read in the wrong order.
- Chinese and Japanese: white of up to 0.6 em between Han and Latin letters or digits is taken
  for typesetting, not a space, so a real gap of that size is joined (`第1条 総則` →
  `第1条総則`); a space that is drawn is always kept. Spacing is decided line by line. Korean
  keeps a space where Word's autospace put white between Hangul and a Latin letter or a digit.
- Chinese, Japanese and Korean fonts are given to Word by the names Word knows them by; fonts
  outside the converter's table of those names keep their own, and Word substitutes for them.
  The document grid's line pitch is not written, so a Chinese or Japanese document of many
  tables can take two to three times its PDF's pages in Word.
- Text in fonts that write downward (vertical Japanese or Chinese) is laid out as horizontal
  lines, and a few of its glyphs that this places past the edge of the page are lost.
- Text clip modes are not applied, and a clip path that is no rectangle clips by its bounding
  box (it keeps more, never less). Text a clip hides is counted in `report.clippedGlyphs`.
- Form fields and comments are not rebuilt; the PDF's bookmarks are not copied, but they set the
  levels of the headings. Formulas become Word equations; a structure the reader does not know
  (an under-brace, for example) stays as characters.
- Fonts are named, not embedded: Word substitutes a font that is not installed, and lines break
  elsewhere.
- Transparent JPEGs lose their transparency in Node, which has no JPEG decoder.
- Header detection is a heuristic. If text is missing at the top or bottom of pages, use
  `headersFooters: "text"`. A running title that the PDF prints on fewer than 60% of its pages
  stays out of the header.
- On a server, cap the size of files from other people and set a timeout; see
  [SECURITY.md](SECURITY.md).

## Source

Comments in the engine name documents as the evidence for a rule (`irs-p505`, `tw-gov-174568-0`,
`egusphere-2026-5090`). They are the ids of the author's test sets of public PDFs, which are not
part of this repository.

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

[MIT](LICENSE) © 2026 Dmitriy Semenkevich, for the package's own code. The package also carries
code ported from pdf.js (Apache-2.0) and jpeg-js (BSD-3-Clause), and data from Adobe's Glyph
List and CMap resources (BSD-3-Clause), Adobe's core font metrics (Adobe's notice), Computer
Modern font metrics (OFL-1.1), the code positions of esint and latexsym (LPPL-1.3c), MathTime
Professional 2's tables (0BSD) and the Unicode Character Database (Unicode License v3); see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
