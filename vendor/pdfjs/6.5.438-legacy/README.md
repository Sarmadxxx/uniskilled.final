pdf.js 6.5.438 (Mozilla, Apache-2.0), the official **legacy** build from the npm package `pdfjs-dist`.

- `poly.js`: small additions for browsers from 2023 that the legacy build still expects (for example `Promise.withResolvers`). The same text is at the top of `pdf.min.js` and `pdf.worker.min.js`; the rest of those files is unchanged.
- `pdf-cmaps.json`, `pdf-fonts.json`, `pdf-wasm.json`: the package's `cmaps`, `standard_fonts` and `wasm` files, packed as base64. Loaded only when a PDF needs them (Asian text, missing fonts, some scans).
- `../6.5.438` is the standard build still used by Study Campus.
