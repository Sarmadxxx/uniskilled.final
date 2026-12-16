# pdf.js 6.5.438 (self-hosted)

Mozilla's PDF reader, from the npm package `pdfjs-dist@6.5.438` (Apache 2.0, see LICENSE). Used by the
Study Campus library (`studyhq-reader.js`) to read PDFs, make covers from the first page and read their text.
Loaded only when a student adds or opens a PDF.

- `build/pdf.min.mjs` and `build/pdf.worker.min.mjs`, unchanged; only the extension is now `.js` so every
  web server sends them as JavaScript.
- The part that runs scripts inside PDFs (`pdf.sandbox`) is left out on purpose. Links and forms inside PDFs are not active.
- Checked on 16 Dec 2026: the download matches npm's published sha512, no install scripts, `npm audit` clean.
  Keep it at 6.2.108 or newer: older 5.6+ versions have CVE-2026-16633 (a harmful PDF could run code on the page).

sha256:

```
3a88402882cfa3e7e72c2c9b5149f52f0f88baf1c5b62aa11a41abdbc2072440  pdf.min.js
1e64c8240e54735ec5913b37acd5134747799cb8c6bb3777c70adbc01232d2aa  pdf.worker.min.js
```
