# PDF tools and compatibility

Folio 3.3 includes the [PdfCraft 0.23.2 web workbench](https://github.com/storytold/pdfcraft/releases/tag/v0.23.2) alongside its regular viewer. This provides a local path to the [advanced PDF workflows](https://github.com/storytold/pdfcraft#highlights). It runs on demand. A capable desktop is recommended for large documents or OCR.

## Choose a workspace

**Regular PDF** has Folio's saved visual signatures, native Save and recovery drafts. Use **Tools → Advanced PDF** for a separate working copy. On first entry, an unedited file goes through as its original bytes. A file with changes goes through as a current viewer export. For protected or complex documents, start from the original and enter Advanced PDF before editing.

Inside Advanced PDF use **File → Save**, then **Download PDF** in the top Folio bar. Check the saved copy before leaving the workspace. Advanced changes do not propagate back to the regular viewer or its recovery history.

On phones, **Keep on device** saves the finished PDF directly in **On this device** under a new name ending in `-advanced.pdf`. This is a separate working copy. Use **Download PDF** as well for storage outside the browser.

| Task | How to do it in Folio 3.3 | Limits |
| --- | --- | --- |
| Reading and navigation | Use either viewer for reading and search. Open Advanced PDF for tabs, layer controls, document inspection and bookmark navigation. | The advanced workspace uses desktop controls. Use landscape on a phone. |
| Organise pages | Open **Pages**. Select, rotate, duplicate, insert, reorder or remove pages. | Review the result, especially after editing a form. |
| Combine | **Tools → Combine PDFs** appends in order. **Advanced PDF → Combine files** offers the upstream workflow for complex documents. | In the regular viewer, each file has its own undo step. Use up to 30 per batch. Check document-level structures after combining. |
| Extract and split | **Extract pages** accepts lists such as `1, 3-5`. **Split PDF** accepts a fixed interval or a list of starting pages. Save the resulting ZIP. | Up to 100 parts. Input batches and extracted archives have memory limits of 24 MiB on mobile and 96 MiB on desktop. |
| Document information | Edit title, author, subject and keywords with **Document properties**. Use the advanced inspector for fonts, layers, attachments and security details. | Removing metadata fields does not erase previous revisions. |
| Markup, forms and signatures | Add text, comments, shapes, highlights, redactions, form controls or saved visual signatures. | A placed signature is an image. This release does not certify signatures. |
| Protected documents | The viewer can prompt for a password. Commands check the viewer's permissions. | No guarantee of identical encryption, revision or attachment preservation. Exported copies may be unencrypted. Keep originals and independently check sensitive files. |
| Scans and images | **Recognize text** runs local Tesseract OCR on page ranges or batches. **Advanced PDF → Scan & OCR** uses the embedded Ocrs engine with its own cleanup and verification workflows. | Folio supports 25 pages per mobile batch or 100 on desktop. A batch yields a ZIP. Plain text corrections in the regular tool do not alter its PDF. The two engines run independently. |
| Finding tools | Use **Tools**, Ctrl+K on Windows or ⌘K on Mac. Search built-in actions and available viewer commands. | Results depend on the document and allowed actions. |
| Recovery and saving | Native hosts keep local backups. The PDF engine normally exports incrementally. Redactions or text replacement force a rewrite. | Previous versions may contain information removed from the final copy. Mobile storage is temporary. |
| Platforms and automation | On desktop, **Tools → Show in File Explorer** or **Show in Finder** selects the saved PDF. Use Home → Recent to reopen saved documents. The optional launcher below provides native PDF tools. | The phone and self-hosted web apps cannot access desktop programs. The native companion runs separately and opens the last saved document. |

Check a separate saved copy before distributing a complex PDF. Reopen it and verify forms, navigation, attachments, appearance, access restrictions and any required signatures.


## Verification and limitations

The offline integration test fills a live form, enters Advanced PDF, saves a copy and reopens the output with an independent PDF parser. It checks the edited form value, a nested outline, attachment contents, a named destination, an internal link and a layer. This checks a specific document and save path. It does not establish universal preservation after every transformation.

The native combine test merges two copies of a form. It checks both sets of fields and layers, both attachments, outlines and the destination of each internal link. The native engine can replace named destinations with direct page references and omit unused layers. The OCR tests check the searchable text and physical page size of single, multiple and rescanned pages.

## Command line

Install the project's Python requirements. Run these from the source root. Each output path must be new.

```sh
python tools/folio_pdf.py info report.pdf
python tools/folio_pdf.py combine report.pdf appendix.pdf --out combined.pdf
python tools/folio_pdf.py extract report.pdf --pages 1,3-5 --out selection.pdf
python tools/folio_pdf.py split report.pdf --every 5 --out parts
python tools/folio_pdf.py split report.pdf --before 3,7 --out sections
python tools/folio_pdf.py rotate report.pdf --degrees 90 --pages 1-2 --out rotated.pdf
```

The command tool requires unencrypted inputs. Combine imports outlines, groups fields by document and assigns distinct names to attachments. It is designed for local files and batch scripts. For interactive protection settings use Advanced PDF. These operations can affect document signatures, layers and references.

## Optional native tools

Most readers can use **Tools → Advanced PDF** entirely within Folio. For operating system integration, combined Ocrs and system Tesseract recognition, native tab recovery, full scripting or agent tools, the source includes a separate [native launcher](https://github.com/atomicgains/folio-docx-pdf-pptx-reader-editor/blob/main/tools/native_pdf.py). It uses the original [PdfCraft 0.23.2 desktop and CLI packages](https://github.com/storytold/pdfcraft/releases/tag/v0.23.2). They keep their own branding, settings, notices and licences. The launcher does not change your default PDF reader.

Use Python 3.11 or later in the extracted Folio source folder on Windows x64 or Mac. Run the first command online once. It saves a versioned package in `~/.folio-pdf-tools` and checks its SHA-256. Windows gets both programs in one package. Mac gets the universal command-line package. To add the desktop app on Mac, also run `python tools/native_pdf.py fetch --desktop`, open the verified disk image in the printed location and install PdfCraft in Applications using the normal macOS process. Keep system security checks enabled.

```sh
python tools/native_pdf.py fetch
python tools/native_pdf.py open --two-paged report.pdf
python tools/native_pdf.py cli text report.pdf --page 2
python tools/native_pdf.py cli render report.pdf --page 2 --out preview.png
python tools/native_pdf.py cli edit report.pdf --title "Annual report" --out titled.pdf
python tools/native_pdf.py cli --help
```

After setup these commands work offline. Save changes in Folio before opening a file in the companion. Keep a separate output copy to avoid simultaneous edits. In the native app use **Scan & OCR** with Tesseract installed to compare engines. The CLI includes structured automation and an optional MCP server. No server starts during normal use. Review automation scripts and restrict access to a dedicated folder before enabling them.

Linux and FreeBSD users can host Folio's browser build and use the upstream native packages separately. Folio does not ship native Linux, FreeBSD or Windows ARM applications.
