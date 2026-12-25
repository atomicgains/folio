# PDF tools and compatibility

This comparison uses the [PDFCraft feature overview](https://github.com/storytold/pdfcraft#highlights). It describes workflows, without assuming identical PDF engines or output. Folio uses EmbedPDF, PDFium and local Tesseract OCR. Each file opens in its own desktop window.

| Task | How to do it in Folio 3.1 | Limits |
| --- | --- | --- |
| Reading and navigation | Zoom, search, select text, open bookmarks, rotate the view, change layout or switch to dark mode. | Layout and text order depend on the PDF. File tabs, closed-tab restoration and bookmark filtering differ. |
| Organise pages | Open **Pages**. Select, rotate, duplicate, insert, reorder or remove pages. | Review the result, especially after editing a form. |
| Combine | **Tools → Combine PDFs** lets you add PDFs to the end of the open file. Check the order, use **Move up**, then save a new copy. | One undo step per file. Up to 30 files per batch. Document-level bookmarks, named destinations, layers, attachments, scripts, signatures and form relationships may change or be lost. |
| Extract and split | **Extract pages** accepts lists such as `1, 3-5`. **Split PDF** accepts a fixed interval or a list of starting pages. Save the resulting ZIP. | Up to 100 parts. Input batches and extracted archives have memory limits of 24 MiB on mobile and 96 MiB on desktop. |
| Document information | **Document properties** shows page count and first-page dimensions. Edit title, author, subject and keywords. | Changing metadata does not erase revision history. Detailed font, security and layer inspection differs. |
| Markup, forms and signatures | Add text, comments, shapes, highlights, redactions, form controls or saved visual signatures. | A placed signature is an image. This release does not certify signatures. |
| Protected documents | The viewer can prompt for a password. Commands check the viewer's permissions. | No guarantee of identical encryption, revision or attachment preservation. Exported copies may be unencrypted. Keep originals and independently check sensitive files. |
| Scans and images | **Recognize text** reads one English page locally and produces a searchable PDF or editable plain text. **Export page image** saves PNG. | Corrections affect the text download. The searchable PDF contains a rasterized page with OCR text. No folder OCR, dual-engine merging, region verification or automatic scan cleanup. |
| Finding tools | Use **Tools**, Ctrl+K on Windows or ⌘K on Mac. Search built-in actions and available viewer commands. | Results depend on the document and allowed actions. |
| Recovery and saving | Native hosts keep local backups. The PDF engine normally exports incrementally. Redactions or text replacement force a rewrite. | Previous versions may contain information removed from the final copy. Mobile storage is temporary. |
| Platforms and automation | Windows, macOS and an installable phone web app. | No dedicated Linux or FreeBSD builds, equivalent command-line suite, or agent control interface. |

Check a separate saved copy before distributing a complex PDF. Reopen it and verify forms, navigation, attachments, appearance, access restrictions and any required signatures.
