import { deflateRawSync, deflateSync, inflateRawSync } from "node:zlib";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildSamplePdf } from "./engine/pdf/pdf-to-word.js";
import { DOCX_MIME_TYPE, PdfToDocxError, type PdfToDocxOptions, pdfToDocx } from "./index.js";

const sample = () => buildSamplePdf().bytes;

/** The parts of a .docx, unpacked. */
function parts(docx: Uint8Array): Map<string, string> {
  const files = new Map<string, string>();
  const view = new DataView(docx.buffer, docx.byteOffset);
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const size = view.getUint32(at + 18, true);
    const start = at + 30 + view.getUint16(at + 26, true);
    const body = docx.subarray(start, start + size);
    const data = view.getUint16(at + 8, true) === 8 ? inflateRawSync(body) : body;
    files.set(
      new TextDecoder().decode(docx.subarray(at + 30, start)),
      new TextDecoder().decode(data),
    );
    at = start + size;
  }
  return files;
}

const body = (docx: Uint8Array) => parts(docx).get("word/document.xml") ?? "";
const plain = (xml: string) => xml.replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "");

async function failure(input: Uint8Array, options?: PdfToDocxOptions): Promise<PdfToDocxError> {
  const error = await pdfToDocx(input, options).then(
    () => null,
    (e) => e,
  );
  expect(error).toBeInstanceOf(PdfToDocxError);
  return error as PdfToDocxError;
}

async function uniformPages(count: number): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let n = 1; n <= count; n++) {
    const page = pdf.addPage([595, 842]);
    page.drawText(`Sheet ${n}`, { x: 72, y: 780, size: 12, font });
    page.drawText(`Body text of page ${n}.`, { x: 72, y: 760, size: 12, font });
  }
  pdf.getPage(0).drawText("A title only the first page has", { x: 72, y: 500, size: 20, font });
  return pdf.save();
}

/**
 * Two pages of prose that runs on, 30 lines each, with a number left of every line that starts
 * at 1 on each page (as a bill prints them).
 */
async function numberedPages(): Promise<Uint8Array> {
  const prose =
    "the agency shall publish the notice in the register and the committee shall review the rules that apply to every carrier and to every ticket agent that sells travel in the states and the territories within the period the secretary sets by rule after the hearing";
  const openings = ["now", "and then"];
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const size = 11;
  for (const [i, opening] of openings.entries()) {
    // Each page a little narrower, so that no line comes back at one place on both pages.
    const measure = 360 - 7 * i;
    const lines: string[] = [];
    let line = "";
    for (const word of `${opening} ${Array(8).fill(prose).join(" ")}`.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > measure) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    const page = pdf.addPage([595, 842]);
    for (const [k, text] of lines.slice(0, 30).entries()) {
      const y = 780 - 18 * k;
      const label = String(k + 1);
      page.drawText(text, { x: 120, y, size, font });
      page.drawText(label, { x: 100 - font.widthOfTextAtSize(label, size), y, size, font });
    }
  }
  return pdf.save();
}

/** One page whose content is a Flate stream of these bytes. */
function flatePage(packed: Uint8Array): Uint8Array {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R /Resources << /Font << /F1 4 0 R >> >> >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${packed.length} /Filter /FlateDecode >>\nstream\n`,
  ];
  const head = objects.map((o, i) => `${i + 1} 0 obj\n${o}`).join("\nendobj\n");
  return Buffer.concat([
    Buffer.from(`%PDF-1.4\n${head}`),
    packed,
    Buffer.from("\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"),
  ]);
}

describe("pdfToDocx", () => {
  it("writes the structure of the sample as Word elements", async () => {
    const { docx, text, report } = await pdfToDocx(sample());
    const xml = body(docx);
    expect(String.fromCharCode(docx[0], docx[1])).toBe("PK");
    expect(xml).toContain("<w:tbl>");
    expect(xml).toContain("<w:numPr>");
    expect(plain(xml)).toContain("Toner cartridge");
    expect(text).toContain("In the Word file it is one paragraph again");
    expect(report).toMatchObject({
      totalPages: 2,
      pages: 2,
      tables: 1,
      header: true,
      footer: true,
    });
    expect(report.words).toBe(text.match(/\S+/g)?.length);
  });

  it("packs the parts with the platform's DEFLATE", async () => {
    const { docx } = await pdfToDocx(sample());
    const view = new DataView(docx.buffer, docx.byteOffset);
    expect(view.getUint16(8, true)).toBe(8);
    expect(docx.length).toBeLessThan(body(docx).length);
  });

  it("takes a Uint8Array, an ArrayBuffer or a Blob and leaves the input alone", async () => {
    const bytes = sample();
    const copy = bytes.slice();
    const results = await Promise.all([
      pdfToDocx(bytes),
      pdfToDocx(bytes.slice().buffer),
      pdfToDocx(new Blob([bytes.slice()])),
      pdfToDocx(Buffer.from(bytes)),
    ]);
    expect(new Set(results.map((r) => r.text)).size).toBe(1);
    expect(bytes).toEqual(copy);
    await expect(pdfToDocx("%PDF-1.4" as unknown as Uint8Array)).rejects.toThrow(TypeError);
  });

  it("reads compressed object streams and keeps one page of several", async () => {
    const pdf = await uniformPages(3);
    const { text, report } = await pdfToDocx(pdf, { pages: "2", headersFooters: "text" });
    expect(text).toContain("Body text of page 2.");
    expect(text).not.toContain("page 1.");
    expect(report).toMatchObject({ totalPages: 3, pages: 1 });
  });

  it("maps the options", async () => {
    const inText = await pdfToDocx(sample(), { headersFooters: "text" });
    expect(inText.report).toMatchObject({ header: false, footer: false });
    const flat = await pdfToDocx(sample(), { mode: "plain" });
    expect(body(flat.docx)).not.toContain("<w:tbl>");
    const named = await pdfToDocx(sample(), {
      title: "Title & co",
      creator: "Author",
      application: "App",
    });
    const all = [...parts(named.docx).values()].join("\n");
    expect(all).toContain("Title &amp; co");
    expect(all).toContain("<Application>App</Application>");
    expect(all).toContain("Author");
    expect([...parts(inText.docx).values()].join("\n")).not.toContain("belun");
  });

  it("leaves the numbers beside the lines out, keeps the lines for Word to number, or keeps the numbers", async () => {
    const bytes = await numberedPages();
    const dropped = await pdfToDocx(bytes);
    expect(dropped.report.lineNumbers).toMatchObject({ pages: [1, 2], kept: false, failed: [] });
    expect(dropped.text.match(/\b\d+\b/g)).toBeNull();
    expect(body(dropped.docx)).not.toContain("<w:lnNumType");

    const kept = await pdfToDocx(bytes, { lines: "keep" });
    expect(kept.report.lineNumbers).toMatchObject({ pages: [1, 2], kept: true });
    expect(kept.text.match(/\b\d+\b/g)).toBeNull();
    expect(body(kept.docx)).toMatch(/<w:lnNumType w:countBy="1"[^>]* w:restart="newPage"\/>/);

    const text = await pdfToDocx(bytes, { lines: "text" });
    expect(text.report.lineNumbers).toBeNull();
    // Every number taken out by default is in the text.
    const printed = text.text.match(/\b\d+\b/g) ?? [];
    expect(printed.length).toBe(dropped.report.lineNumbers?.labels);
  });

  it("puts recognised text in place of a scan", async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([300, 300]);
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );
    page.drawImage(await pdf.embedPng(png), { x: 0, y: 0, width: 300, height: 300 });
    const bytes = await pdf.save();
    const scan = await pdfToDocx(bytes);
    expect(scan.report).toMatchObject({ scanned: [1], recognized: [], words: 0 });
    const read = await pdfToDocx(bytes, { ocr: new Map([[1, "Recognised words"]]) });
    expect(read.text).toContain("Recognised words");
    expect(read.report.recognized).toEqual([1]);
  });

  it("reports progress, and passes on what the callback throws", async () => {
    const seen: string[] = [];
    await pdfToDocx(sample(), {
      onProgress: (done, total) => {
        seen.push(`${done}/${total}`);
      },
    });
    expect(seen).toEqual(["1/2", "2/2"]);
    const own = new Error("from the callback");
    const run = pdfToDocx(sample(), {
      onProgress: () => {
        throw own;
      },
    });
    await expect(run).rejects.toBe(own);
  });

  it("stops when the signal is aborted", async () => {
    const before = new AbortController();
    before.abort(new Error("early"));
    await expect(pdfToDocx(sample(), { signal: before.signal })).rejects.toThrow("early");
    const during = new AbortController();
    const seen: number[] = [];
    const run = pdfToDocx(sample(), {
      signal: during.signal,
      onProgress: (done) => {
        seen.push(done);
        during.abort();
      },
    });
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
    expect(seen).toEqual([1]);
  });

  it("names what is wrong with a file it cannot convert", async () => {
    expect((await failure(new Uint8Array(0))).code).toBe("empty");
    expect((await failure(new TextEncoder().encode("PK not a pdf"))).code).toBe("not-pdf");
    expect((await failure(sample(), { pages: "7" })).code).toBe("range");
    const error = await failure(sample(), { pages: "x" });
    expect(error.name).toBe("PdfToDocxError");
    expect(error.message).toContain("options.pages");
    expect(error.report.totalPages).toBe(2);
  });

  it("inflates zlib data, raw DEFLATE, and data with the line end counted in", async () => {
    const content = Buffer.from("BT /F1 12 Tf 72 700 Td (Content of the page) Tj ET");
    const zlib = deflateSync(content);
    for (const packed of [
      zlib,
      deflateRawSync(content),
      Buffer.concat([zlib, Buffer.from("\n")]),
      Buffer.concat([zlib, Buffer.from("\r\n")]),
    ]) {
      expect((await pdfToDocx(flatePage(packed))).text).toBe("Content of the page");
    }
  });

  it("survives damaged compressed streams", async () => {
    const bytes = await uniformPages(2);
    for (let i = 600; i < bytes.length; i += 97) bytes[i] ^= 0xff;
    const outcome = await pdfToDocx(bytes).catch((e) => e);
    if (outcome instanceof Error) expect(outcome).toBeInstanceOf(PdfToDocxError);
    else expect(outcome.docx.length).toBeGreaterThan(0);
  });

  it("keeps the text of pages that all have the same few lines", async () => {
    const pages = 30;
    const { docx } = await pdfToDocx(await uniformPages(pages));
    const text = plain(body(docx));
    for (const n of [1, 2, 15, pages]) expect(text).toContain(`Body text of page ${n}.`);
  });

  it("has the media type of Word documents", () => {
    expect(new Blob([], { type: DOCX_MIME_TYPE }).type).toBe(DOCX_MIME_TYPE);
  });
});
