#!/usr/bin/env node
// Smoke test of the built package in plain Node, through its own exports map: the Node example
// of the README runs on a sample PDF and must write a .docx. Run `npm run build` first.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildSamplePdf } from "../dist/engine/pdf/_pdf-sample.js";

const root = resolve(import.meta.dirname, "..");
const readme = readFileSync(join(root, "README.md"), "utf8");
const blocks = [...readme.matchAll(/^```js\n([\s\S]*?)^```/gm)].map((m) => m[1]);
const example = blocks.find((code) => code.includes("node:fs"));
assert.ok(example, "the README has a Node example");

const dir = mkdtempSync(join(tmpdir(), "pdf-to-docx-"));
const script = join(root, ".smoke-example.mjs"); // in the package, so that its name resolves
try {
  writeFileSync(join(dir, "input.pdf"), buildSamplePdf().bytes);
  writeFileSync(script, example);
  process.chdir(dir);
  await import(pathToFileURL(script).href);
  const docx = readFileSync(join(dir, "output.docx"));
  assert.equal(docx.subarray(0, 2).toString(), "PK");
  assert.ok(docx.includes("word/document.xml"));
  console.log(`smoke: README example OK, ${docx.length} bytes (Node ${process.versions.node})`);
} finally {
  process.chdir(root);
  rmSync(script, { force: true });
  rmSync(dir, { recursive: true, force: true });
}
