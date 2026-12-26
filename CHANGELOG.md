# Changelog

All notable changes to this package are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/) (before 1.0, minor versions may break the API).

## [0.2.1] - 2026-12-26

Repairs of 0.2.0's output, and less time and memory for the same output. These come out
differently: tables in pages of columns; typewritten scans and code set in a fixed-pitch font;
paragraphs cut by a proof's end mark, a bibliography label, a stack of scripts or a figure; a
line whose last piece is a lone square (a form's "text … □"), now set at a right tab; some words
divided at a line end; headings found from bookmark titles; and the fonts Word is given for
Chinese, Japanese and Korean text. Other documents convert as with 0.2.0 (byte for byte on
Node 22, where this was measured; Node 26 gives the same output as Node 22). The API does not
change.

### Fixed

- A table in a page of columns keeps the width of the column it stands in. 0.2.0 fitted it to
  the narrowest column of the page, so a table could come out far narrower than in the PDF and
  Word set its cells one character to a line (0.2.0's Limits put this down to the PDF; the cause
  was the converter). NIST FIPS 197: 60 → 51 Word pages; with this repair alone (50 pages) none
  of its table cells is narrower than 12 pt, where 0.2.0 had 493. A table scaled down to its
  column scales its cell margins, decimal tab stops and indents with it. A page whose table Word
  would run across the next column is written column after column, the table at its own width.
- Scanned typewritten pages are written at the size of their typewriter's pitch, so their lines
  no longer wrap in Word. Code or typescript that a page break cuts goes on line by line, not
  joined into one long line. Code of several lines set in TeX's typewriter font comes out 1.5–2
  pt smaller than printed, since Courier New is wider than that font: its lines stay whole.
- The last line of a proof with its end mark at the right edge stays in its paragraph, also
  across a page break, and the mark keeps its place. Two-line bibliography entries with labels
  such as "[8]" or "[BS94]" stay one paragraph. A line containing a stack of sub- and
  superscripts no longer breaks its paragraph or turns into tabs.
- A paragraph that a figure or a table with its caption cuts in two (at a page break, a column
  break or in the middle of a page) is one paragraph again, with the figure after it.
- A word divided at a line end whose second part the document never writes on its own is
  joined when the document writes a whole word that runs on into it ("Commentarii Math-" /
  "ematici" beside "mathematical"); it had kept its hyphen, read as a compound of two words.
- Chinese, Japanese and Korean fonts are given to Word by the names Word knows them by
  (MingLiU, PMingLiU, DFKai-SB, SimSun, SimHei, KaiTi, Microsoft YaHei and JhengHei, MS Mincho
  and Gothic, Yu, Meiryo, BIZ UD, Batang, Gulim, Dotum, Malgun Gothic, Noto and Source Han CJK,
  Kozuka, Adobe's Asian fonts), not split at the capitals ("Ming Li U"), so Word sets CJK text
  in the PDF's typeface where the font is installed. Names spelled in GBK, Big5, Shift JIS or
  EUC-KR are read too. CJK text is never given a Latin font as its East Asian face, and CJK
  text of two CJK fonts in one line keeps each font. Paragraphs in Microsoft JhengHei,
  Microsoft YaHei, Malgun Gothic, Yu Gothic or Meiryo are spaced for Word's own line height of
  those fonts. A document set in Microsoft JhengHei can take more Word pages than with 0.2.0,
  which Word set in a substitute face.
- Bookmark titles are read in the PDF's own text encoding (PDFDocEncoding), so a heading whose
  bookmark title holds typographic quotes or dashes is found in every browser and Node version,
  and the output is the same on all of them (0.2.0 read such titles by the runtime's decoder).

### Changed

- Faster: documents with many ruled tables convert in less time (IRS Publication 596: 6% less
  than with 0.2.0), and JPEG 2000 pictures decode about 8% faster; the output is unchanged.
- Lower peak memory: the parsed file, pages, fonts and decoded pictures are let go before the
  .docx is written, and the document XML is no longer copied whole when it is; the output is
  unchanged. The largest document of the benchmark's wild set peaks at 1,211 MB instead of
  1,349 MB, and the development set's sum of peaks is 1.5% lower. The formula reader empties its
  caches when a conversion ends.

## [0.2.0] - 2026-12-25

Much more of a PDF comes out as Word structure, and the default output changes with it: numbers
printed beside the lines leave the text, text a clip path hides is left out, and tables, contents
lists and reading order are read anew. A converted document can differ from 0.1.0's anywhere, so
compare outputs before upgrading if you keep them. The API only grows: one option, `lines`, and
new report fields. The work costs time, memory and size; see **Changed**.

### Added

- Formulas are written as Word equations (Office Math). A displayed formula is a paragraph of
  its own, its number at the right margin; a formula set in a line of text stays in that line.
  Fractions, roots, scripts, operators with limits, delimiters, matrices, cases and accents are
  read from where the glyphs stand on the page. A structure the reader does not know (an
  under-brace, for example) is written as text.
- Numbers printed beside the lines (bills, court papers, pleading paper, preprints numbered every
  fifth line) are found and left out, so the text flows as paragraphs and lists. The new option
  `lines` chooses: `"drop"` (the default) leaves them out; `"keep"` keeps the lines as printed
  and lets Word number them, where Word's count can be the PDF's (every page numbered afresh or
  on from the page before, every line counted), and leaves them out elsewhere; `"text"` looks
  for none and leaves every number in the text. `report.lineNumbers` gives the pages that had
  them, how they count, whether they were kept, how many numbers left the text (`labels`) and
  the pages whose numbers stayed because their column failed the tests (`failed`). Pleading
  paper needs the paper's own evidence (a page's worth of numbers on every page, set at the
  pitch of the text, with its margin rule or running text beside them), so a scale down a
  drawing, chart ticks, an answer key or an unruled numbered form keeps its numbers.
- Contents lists become Word contents entries: one paragraph an entry, its page number after a
  right tab with the list's dot leader, a link to its heading (a bookmark there), the number a
  `PAGEREF` field, in the styles `TOC 1`–`TOC 4` and `TOC Heading`. Where the PDF has no
  bookmarks, the entries set the levels of the headings they name.
- Running titles that change with the chapter are written as `STYLEREF` fields of the heading
  they repeat; page numbers are `PAGE` fields that start where the PDF's numbering starts (roman
  front matter included), with a section for each numbering.
- Pictures compressed as CCITT fax (Group 3 and 4) or JPEG 2000 are decoded. Photos go into Word
  as JPEG, so a document of photos is several times smaller. A picture whose data breaks off is
  written as far as it goes and counted in `report.partialImages`, or skipped when under half of
  its rows are there.
- Chinese, Japanese and Korean fonts without a ToUnicode map are read through Adobe's tables of
  the Japan1, CNS1, GB1 and Korea1 collections, each loaded only when such a font is met; fonts
  under Adobe's predefined Unicode CMaps read their codes as UTF-16.
- `report.lostBy`: the glyphs with no character, by font and reason. `report.omittedImages`:
  pictures that only paint again text written as text, left out.
- `report.clippedGlyphs`: characters left out because a clip path hides them, as a viewer does;
  they are not counted in `missingPercent`. `report.unclippedPages`: pages where the clip would
  have hidden every character, whose text is written whole instead.
- `report.symbolGlyphs`: glyphs of symbol and icon fonts (Wingdings, FontAwesome and the like)
  kept at their private-use values in that font, which Word shows only where the font is
  installed; they are not counted in `lostGlyphs`.

### Changed

- Slower, larger and hungrier than 0.1.0, for the reading above. On the four files of the
  README's Limits table, converted with both versions side by side (Node 22.17, the README's
  method), a conversion takes 1.25 to 3.3 times as long (0.1–1.0 s → 0.2–2.2 s) and the
  process's memory is 28–83% higher (122–568 MB → 167–739 MB); IRS Publication 505, a
  three-column document full of tables, costs the most. On a set of 69 public documents, the last of these readers
  (tables, formulas, Chinese, Japanese and Korean, fonts) raise peak memory by up to about 23% on
  one document and by 9–10% over the set, against the converter before them. The bundle grows from 175 kB minified (67 kB gzipped) to
  688 kB (256 kB gzipped), and the CJK character tables, the JPEG 2000 decoder and the JPEG
  encoder add 225 kB (109 kB gzipped) loaded only when a PDF needs them.
- Tables: rows and columns are read from the white between them as well as from the rules;
  tables without rules are told from text set in columns; a table carries over a page; cell
  margins and widths follow the PDF, each cell's own where the PDF leaves it less white, so a
  number that fills its cell keeps it; tables of right-to-left text are laid out from the right.
- Reading order: regions are read in a reading-order walk, gutters with a ragged side are
  measured as such, and headings in the margin are read before their sections.
- Figures are found from their captions and keep their labels and keys; text inside a chart
  stays with the chart as its alternative text.
- Headings in the size of the text, run-in heads, and roman and lettered list items are found.
- Running lines are found on more evidence; a footnote that runs over a page is joined and its
  "(continued)" notice left out.
- Right-to-left text is read by the Unicode bidi algorithm; Arabic drawn as presentation forms
  becomes its letters and can be searched in Word.
- Chinese and Japanese lines get no spaces in the white that typesetting leaves between their
  characters and Latin letters or digits, nor between tracked Han characters; CJK fonts flagged
  fixed-pitch no longer turn prose into code lines. Korean keeps its spaces.
- More fonts are read: mathematics fonts (STIX, CMEX, MathTime Pro 2, esint, lasy), ligatures
  from a TrueType font's own records, Symbol and Zapf Dingbats; symbol and icon fonts
  (Wingdings, FontAwesome and the like) keep their glyphs, written in that font by its Word
  name even in plain mode; a symbol font with no name Word knows loses them (`lostGlyphs`).
- Text that a clip path hides is left out, as a viewer shows the page, and counted in
  `report.clippedGlyphs`; a page that the clip would leave without text keeps all of it.
- Lines of code that fill the measure reach a little into the right margin, so Word, whose
  monospaced fonts can be a hair wider than the PDF's, keeps their last word on the line.
- `report.skippedImages` also counts pictures whose data holds under half of their rows.

### Fixed

- A page whose content stream breaks off keeps its text up to the break (and is still listed in
  `report.unreadable`).

## [0.1.0] - 2026-12-01

### Added

- First public release: `pdfToDocx(bytes, options)` with a report of what was found, for browsers
  and Node.

[0.2.0]: https://github.com/belun-app/pdf-to-docx-browser/releases/tag/v0.2.0
[0.1.0]: https://github.com/belun-app/pdf-to-docx-browser/releases/tag/v0.1.0
