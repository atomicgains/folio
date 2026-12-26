# Third-party components

Folio 3.6 embeds the [PdfCraft 0.23.2 web release](https://github.com/storytold/pdfcraft/releases/tag/v0.23.2), copyright 2026 ArtCraft Team and the PdfCraft contributors. The application is provided under MIT or Apache-2.0 terms. The compiled application, scripts, OCR worker and model contents are retained. Folio supplies its own host page and transport compression. The embedded component retains its branding. ArtCraft trademarks remain with their owners. No endorsement is implied.

The unmodified Ocrs detection and recognition models by Robert Knight are distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Their attribution, provenance and full licence texts, the PdfCraft NOTICE, licences and dependency attributions are included in the bundled notices. Keep those terms with redistributed copies. PDF assembly for local OCR uses pdf-lib under its MIT licence.

Folio includes the Pattern Check 3.3 scoring engine and the [original learned parameters and attribution](src/pattern/CREDITS.txt). The parameters are distributed unchanged under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) to the extent protected. Keep the credits and licence link with the model, indicate any changes and share adapted parameters under compatible terms. Folio adapts the interface, module packaging, input handling and editorial scan. The source datasets are not distributed with Folio.

The ISC licence covers Folio's own code. Third-party components keep their respective licences. A distribution must retain their notices and applicable source or redistribution terms.

- [EigenPal DOCX Editor](https://github.com/eigenpal/docx-editor) and [PPTX Editor](https://github.com/eigenpal/pptx-editor) provide the open-source React adapters and Office engines. Folio does not use the Pro editing, collaboration or PDF conversion packages. Their notices include ECMA geometry, font and text-shaping terms.
- [EmbedPDF](https://github.com/embedpdf/embed-pdf-viewer) supplies the PDF viewer, PDFium runtime, worker, local font assets and stamp libraries. The bundled viewer is modified at build time to send the stamp store through Folio's encrypted native bridge. No CloudPDF server is included.
- React, Lucide, nspell, the English dictionaries, HarfBuzz and supporting packages are listed with the licence texts shipped by their packages. Fonts and dictionaries have their own terms. No Windows or Mac system fonts are redistributed by Folio.
- The Windows build includes Microsoft WebView2 SDK components and their notices. It uses an installed WebView2 runtime.
- [Tesseract.js](https://github.com/naptha/tesseract.js) and its WebAssembly core run OCR locally. The English model is distributed through @tesseract.js-data/eng. The mobile build includes fallback faces from @docx-editor.dev/fonts.
- Mac distributions include Electron and Chromium. See the Electron licence and Chromium notices under Folio.app/Contents/Resources.

The renderer and Windows bundle include a generated notices file, accessible through **Settings → View third-party notices**. The build collects package notices from the locked dependency tree and the applicable SDK. The source archive excludes dependency directories. Check licence changes on each dependency update, including embedded third-party files. The project does not claim affiliation with Microsoft, Apple or Adobe.
