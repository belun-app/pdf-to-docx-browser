# Security policy

## Supported versions

Security fixes are released for the latest published version only.

## Scope

The converter is written for one user working on their own files in a browser tab. It sends
nothing over the network (it loads only its own on-demand modules), evaluates no code from the
PDF and does not touch the DOM. It is not hardened
for unbounded, untrusted input on a server: memory grows with the decompressed size of the
document, and a crafted PDF can still take noticeable time. For files from other people (a
server, a queue worker, a shared service), cap the input size first, run the conversion in a
worker or a separate process with a timeout and a memory limit, and treat the .docx as untrusted:
links of the PDF (`http`, `https`, `mailto`, `ftp`, `tel`) are kept.

Reports about hangs or quadratic slowdowns on moderately sized input, crashes, XML that is not
escaped in the .docx, or prototype pollution are in scope and welcome.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's private vulnerability reporting: open
the **Security** tab of this repository and choose **Report a vulnerability** (direct link:
<https://github.com/belun-app/pdf-to-docx-browser/security/advisories/new>).

Do not open a public issue for a security problem. Useful details: the version, a file that
triggers the problem, and what an attacker could achieve.

You should get a first reply within 7 days. Once a fix is released, the advisory is published
with credit to the reporter unless you ask otherwise.
