# Changelog

All notable changes to this package are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/) (before 1.0, minor versions may break the API).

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
