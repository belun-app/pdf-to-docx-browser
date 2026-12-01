// npm run build && node examples/node.mjs input.pdf output.docx
import { readFile, writeFile } from "node:fs/promises";
import { PdfToDocxError, pdfToDocx } from "pdf-to-docx-browser";

const [input = "input.pdf", output = "output.docx"] = process.argv.slice(2);
try {
  const started = performance.now();
  const { docx, report } = await pdfToDocx(await readFile(input), {
    onProgress: (done, total) => {
      process.stderr.write(`\rpage ${done} of ${total}`);
    },
  });
  await writeFile(output, docx);
  const ms = Math.round(performance.now() - started);
  console.error(`\n${output}: ${docx.length} bytes in ${ms} ms`);
  console.log(report);
} catch (error) {
  if (!(error instanceof PdfToDocxError)) throw error;
  console.error(`\n${input}: ${error.message} (${error.code})`);
  process.exitCode = 1;
}
