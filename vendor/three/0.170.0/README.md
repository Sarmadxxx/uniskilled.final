# three.js 0.170.0 (self-hosted)

Used only by `studyhq-brain.js` (the living brain on the Study Campus home page). Loaded on demand, from this
folder, when a student opens Home on a device that can draw 3D. Nothing is loaded from a CDN.

- Source: npm package `three@0.170.0` (MIT licence, see `LICENSE`).
- Tarball checked on 2026-12-01: sha1 `6087f97aab79e9e9312f9c89fcef6808642dfbb7`,
  integrity `sha512-FQK+LEpYc0fBD+J8g6oSEyyNzjp+Q7Ks1C568WWaoMRLW+TkNNWmenWeGgJjV105Gd+p/2ql1ZcjYvNiPZBhuQ==`
  (both match `npm view three@0.170.0 dist`). The package has no install scripts.
- Files are copied unchanged from the tarball: `build/three.module.min.js` and ten files from
  `examples/jsm/` (the glow effect: EffectComposer, RenderPass, UnrealBloomPass, OutputPass and what they import).
- The brain uses no loaders, so nothing here fetches files from other sites.

| File | sha256 |
|---|---|
| three.module.min.js | 08fd7545d13d2c7fb65ab691530a802dafefd638596501854f267d0fb13c39e7 |
| addons/postprocessing/EffectComposer.js | d234e578618fa816955ebdc059c049c577e203e650e33cf22bde3f232c29e669 |
| addons/postprocessing/MaskPass.js | 328cf7db0da5d9be83ffe39d54b01d5ac1fddf108cc98182ddbb056f5c8b537f |
| addons/postprocessing/OutputPass.js | 32f879d2179087676631c799857a885586b3cdd13b9731bd3b13f06428bd58b7 |
| addons/postprocessing/Pass.js | b3c6128340eaa37e40a6a2f1b738e894c855239417d50959759b34a2b5e89f92 |
| addons/postprocessing/RenderPass.js | 6c9b8a539ea16e898f65e4760f14937ef9ea94043bd9842c141e0301f41903e8 |
| addons/postprocessing/ShaderPass.js | 3b28a1ee27e0eb96c0eab137a1f442ccf127a926904eced2d51e125ec44af781 |
| addons/postprocessing/UnrealBloomPass.js | 3bd23a1097af75c7002d0ffc21a6c14f45c4dd701dbaf737030dfc61fb7c64d9 |
| addons/shaders/CopyShader.js | 4e3346db194db56a596cd074e9bdb39fb5eb52040c333e0d29dc4eb1324d3b1d |
| addons/shaders/LuminosityHighPassShader.js | 9f4866f9abb2d96fd83eec46ba4bf2165b22155a7a37ff425c0f60eba18007cb |
| addons/shaders/OutputShader.js | 4944cecd49c0d4d1520a4d927bde8a590fd43f041ee913252b9451855a01d0f0 |

To update: download the new tarball with `npm pack three@<version>`, compare its `dist.integrity`, copy the same
files into a new version folder, update the importmap in `studyhq.html` and the service-worker list.
