# How Folio works

## Follow a file through the code

1. The desktop host receives an OS file-open request or shows a native picker. The Windows entry point is **Boot.Main** in `src/Desktop.cs`. On Mac, **create** and **load** in `mac/main.cjs` handle Finder events queued before the runtime is ready.
2. The host checks the extension, header, document size and Office package directory. The host keeps the current path and a SHA-256 baseline. Paths from Recent and Saved copies must be on the list offered to this window.
3. The top-level renderer signals **ready**. The host sends **home** or **doc**. Document bytes cross the host boundary as base64. The renderer decodes them into a Uint8Array once. Each window has one editor and one owning host session.
4. `src/main.jsx` mounts Home or dynamically loads the selected editor. The browser cannot call general-purpose filesystem functions. Both native implementations use the same message names in `src/bridge.js`. WebView2 supplies the Windows port. On Mac, `mac/preload.cjs` forwards only structured requests and replies through a context-isolated bridge.
5. The document engine owns the content, selection and undo history. React owns the toolbar, dialogs and small status fields. Each content change increments a revision number. Selection and zoom changes should leave the document clean.
6. Saving captures the revision and serializes the document. The host chooses the destination, checks the previous content, makes a version copy when replacing different content and stages a write beside the destination. A save acknowledgement clears the dirty flag only when its revision is still current. A queued close waits for that acknowledgement.

## AI Writing Checker

`src/PatternCheck.jsx` uses the same three readers as the phrase report. Selection text is captured before the modal takes focus. The PDF reader checks copy permission for selected and full text. In `src/pattern/report.mjs`, **collect** keeps offsets and editor callbacks on the main thread. Only text and a preview flag cross into a disposable worker. Switching sources or closing the dialog cancels the page reader and terminates the worker. A deadline bounds CPU time for unusual inputs. No model is loaded by the home screen.

`build.cjs` bundles `src/pattern/worker.mjs` with the original Pattern Check 3.3 weights into a local asset. The phone service worker caches it with the app. The classifier blends wording, abstract token patterns and sentence rhythm. The structure and editing rules run separately and never change that score. The score export uses an explicit list of fields to exclude source text.

The home screen uses the same dialog without an editor reader. `drafts.mjs` checks file size, encoding and extension before the draft enters the UI. It also checks the original range before splicing a revision into a highlighted draft. The preview uses the same three raw margins as a complete check, including the 0.56, 0.14 and 0.30 weights. It skips the slower explanation pass. `wording.mjs` supplies suggested edits and the structure scanner stores compact offsets for individual dashes. These suggestions cannot influence the classifier until the user chooses to check changed wording.

Keep the [model credits](../src/pattern/CREDITS.txt) with distributions. If changing the classifier, evaluate the new version independently and document any change in score meaning. `test/pattern.test.mjs` checks the original model digest, synthetic reference result and boundary conditions. `test/phrase_ui.py` exercises all editors with the origin offline.

## Phrase report

Each editor supplies passages to `src/PhraseReport.jsx` on demand. DOCX maps accepted offsets back through `acceptedTextRanges`. PPTX reads the current package in presentation order. PDF reads pages one at a time through the selection API after checking copy permission. No document is sent to a service.

`src/phrases.json` is the shared English list. `src/phrases.mjs` builds a prefix tree once and advances matching prefixes as it scans each passage. A path may end at one dictionary entry and continue to another. The scan yields periodically to keep the UI responsive and stops when the dialog closes. Only the first 12 contexts per phrase are retained. Totals are independent of this limit. Keep dictionary entries as plain phrases and update the inventory test when changing the list.

Run `npm test` for normalization and coverage. `test/phrase_ui.py` exercises the report in the offline mobile suite with generated files. The desktop QA build checks that inspecting the report preserves the undo history.

## Browser host and proofing

Each editor opening has a fresh session ID. The browser rejects late drafts from an earlier session, even when a user returns to the same file. The shared scheduler in `src/bridge.js` requests recovery on a 15-second timer and on visibility loss. It prevents overlapping draft exports.

In `mobile/vault.js`, compare the expected version and write the new file and index in one IndexedDB transaction. Pre-3.3 records use the old timestamp until the first update. A previous manual save uses the array key `[id, 'previous']` in the existing files store. The encrypted bytes retain the original file ID for decryption. Repeated drafts keep that same backup. Stale saves use a fresh ID and encryption operation, while stale renames and deletes fail. Opening the previous version never modifies either stored copy. The browser integration suite checks both tabs offline.

The mobile build substitutes a scoped, in-process channel for the native bridge. `mobile/Mobile.jsx` owns navigation and serialises writes. The editor receives a stable file object, so UI status updates cannot remount it and discard edits. `mobile/files.js` checks incoming files. `mobile/vault.js` keeps sealed payloads and a separate index. `mobile/package.cjs` packages a production web root and creates a content-versioned service worker from `mobile/sw.js`. Never deploy the parent build directory.

`src/Spelling.jsx` checks accepted paragraph text after typing pauses. It yields between batches, reuses dictionary results, cancels stale revisions and maps accepted offsets to view-only proofing ranges. `src/Editor.jsx` holds the live word count and computes detailed statistics when the dialog opens. Print clones hide proofing marks.

`src/PdfTools.jsx` uses the active viewer's page, rendering and metadata capabilities. `src/pageRanges.mjs` converts one-based input to zero-based indexes. The OCR worker and English model are packaged locally. Each recognition request releases its worker when finished. Export links are temporary blob URLs. The native hosts require a user-selected path and check the extension.

## Message contract

| Direction | Message | Meaning |
| --- | --- | --- |
| UI to host | ready, open, openPdf, new, recent, home | Start or choose a document. New uses a fixed template key. |
| Host to UI | home, doc | Recent paths and copies, or one checked file with its type, name and initial state. |
| UI to host | changed, draft | Record a revision or send its recovery snapshot. |
| UI to host | saveStart, save, failed | Begin a save, submit bytes and an As flag, or release the pending operation. |
| Host to UI | saveNow, saved, cancel, drafted | Request a save before close or report the outcome. |
| UI to host | pdf, txt, image | Export through an explicit destination picker. |
| Both | marks, marksResult | Store, remove or list encrypted signature libraries. Responses use a random request token. |
| Host to UI | printDone, toast, shortcut | Restore print layout, notify the user or handle a native Mac menu command. |

## Where to make changes

| Feature | Source | Check after changing it |
| --- | --- | --- |
| Home, recent files, settings | `src/Home.jsx`, `src/folio.css` | Test empty, populated and recovery states on a small screen. |
| Word editing | `src/Editor.jsx`, `wordFonts.js`, `Find.jsx`, `Spelling.jsx` | Save and reopen styled text, an image and a table. Check pagination. |
| PDF | `src/PdfEditor.jsx`, `src/pdf.css` | Fill a form, place a dummy mark, replace text, save, close and reopen. |
| Slides | `src/Slides.jsx`, `src/slides.css` | Test an imported deck and a new deck. Check notes, duplicate slide, charts, slideshow, PNG and PDF. |
| Templates and icons | `src/assets.py`, `tools/templates.cjs` | Generate the assets and run npm test. Keep slide shape IDs unique. |
| Native host policy | `src/Desktop.cs`, `mac/main.cjs`, `mac/storage.cjs` | Mirror format and file-policy changes across hosts. Test disk conflicts and canceled saves. |
| Packaging | `build.cjs`, `Rebuild.ps1`, `tools/package_mac.py`, `tools/seal.mjs` | Inspect notices, bundle size and generated resource lists. Verify both CPU targets. |

A new document type needs a matching host filter, format check, OS file association, serializer, recovery path, React route and integration fixture. Keep picker confirmation and file writes inside the native host.

## Performance and fidelity

Home loads about 270 KB of uncompressed JavaScript. The build checks the static import graph and flags Home above 600,000 bytes. All three editors load on demand. The advanced PDF frame starts only when requested.

## Advanced PDF and batch processing

`tools/advanced.py` verifies the entire upstream release against a pinned SHA-256 before selecting named assets. Its static WebAssembly module is stored with deflate compression. `src/advanced.js` streams it into WebAssembly on demand. Both desktop hosts map the three nested upstream paths to exact packaged resources. The phone build keeps the original directory structure. Refresh the archive digest, hashed filenames, path mappings, worker metadata and licence tests together when changing versions.

`src/AdvancedPdf.jsx` opens a separate working copy in a same-origin frame. It passes the original PDF when untouched and obtains a fresh snapshot after edits. The bridge is attached to the frame and canvas elements. Advanced saves become explicit PDF downloads. Native window-close requests return to the copy guard while this workspace is open. Treat the pinned frame as trusted application code. It shares the origin and receives no native preload bridge.

`src/scan.js` processes one page at a time with a shared Tesseract worker. It creates a disposable viewer for each additional input, checks copying permissions and builds multi-page results from newly rendered OCR pages. Output archive names are generated independently of the source paths. Test with `python test/mobile.py` after generating fixtures. `test/cli.py` covers the separate Python command interface.

Editor JavaScript, separate editor styles, spelling dictionaries and the PDF worker load on demand. Both Office engines use a byte-identical HarfBuzz module. The build verifies equality before sharing it. An idle dirty editor writes a recovery snapshot about every 15 seconds only when the revision changes. Large files still incur memory costs for base64, editor state and temporary exports. File checks and some writes are synchronous.

Word printing clones rendered pages at normal zoom and restores the original view. Slides are rasterized in order with a pixel budget, sized from Office units at 9,525 EMU per CSS pixel. Printing cleans up object URLs. PDF edits use incremental output when possible. Applying a redaction or replacing text forces a rewrite. This cannot remove data already stored in earlier backups.

The PDF build redirects the component's default stamp store to Folio's encrypted library. The build stops unless exactly one expected integration point matches. Keep the PDF version pinned until the signature tests and licence checks pass again.
