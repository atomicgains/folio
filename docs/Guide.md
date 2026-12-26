# Folio 3.6 user guide

## Get started

**Windows.** Run the Folio executable from a permanent folder. The GitHub download is named `Folio-3.6-Windows-x64.exe`. Windows x64 needs the Edge WebView2 Runtime and .NET Framework 4.8. A local build may show an unknown-publisher warning. Check its origin and checksum first. If Folio is already installed, launch it from Start. Close earlier versions after saving your work.

**Mac.** In the Apple menu choose About This Mac. Choose the Apple silicon ZIP for an Apple chip such as M1 or later, or the Intel ZIP for an Intel processor. Transfer the ZIP intact to the Mac. Double-click the ZIP in Finder and drag Folio.app to Applications. Open it from Applications. macOS 13 or newer is required.

The Mac build is ad hoc signed and has no Apple notarization. macOS may block the first launch. Verify the source and checksums before deciding whether to use [Apple’s instructions for an unverified developer](https://support.apple.com/en-nz/guide/mac-help/mh40616/mac). Never disable Gatekeeper or ignore a malware warning. A managed Mac may require an administrator. The release checks launch each package on its native processor. Local installation and Gatekeeper policies can differ.

## iPhone and Android

1. Open [Folio Mobile](https://atomicgains.github.io/folio-docx-pdf-pptx-reader-editor/) online. Use Safari’s **Share → Add to Home Screen** on iPhone. In Chrome on Android choose **Add to Home screen** or **Install app**.
2. Launch the installed icon online and wait for **Offline ready**. Installation needs approximately 99 MiB of app assets plus space for documents. Browser storage may be reclaimed. Reconnect if the status changes.
3. Tap **Open a file**, select a downloaded DOCX, PPTX or PDF up to 24 MiB, or start from a template. Swipe toolbars horizontally to see more controls. The keyboard button opens a native text area for inserting document text or editing speaker notes. Tap **Apply text** to commit.
4. Tap **Save**, then **Download a copy** or **Share or save to Files** when available. The file you originally selected stays unchanged. Keep an exported copy outside Folio. Browser storage and recovery drafts can disappear when site data is cleared or storage is low. Remove individual working copies from the home screen.

Under **On this device**, tap **…** beside a file for **File options**. Download the current file, download the previous version or choose **Open previous as a copy**. Saving that restored copy creates another file. A recovery draft keeps your last manual save available. Each document can have one previous version. Deleting the item removes both versions from the browser.

If two windows save different changes, the later window keeps a separate file marked **(conflict copy)**. Compare the documents before removing either one. An older copy can contain information you removed from the latest version.

The phone version is a web app. It cannot set itself as your phone’s default file handler. Use the desktop app for native file associations. Offline access requires a browser that supports service workers.

## Make Folio the default

Open **Settings → Windows integration** to see the current Windows apps. A check mark means Windows points to this Folio executable. **Another copy** means Windows opens a different Folio executable, which may be older. The list refreshes when you switch back from Windows Settings.

**Mac.** Select a sample file in Finder and press ⌘I. Under **Open with**, choose Folio, click **Change All**, then confirm. Repeat for .docx, .pptx and .pdf as desired. See [Apple’s guide](https://support.apple.com/en-nz/guide/mac-help/mh35597/mac).

**Windows.** On Folio Home choose **Make Folio the default**. Choose Folio in Windows Default apps for each type you want. You can also right-click a file, choose **Open with → Choose another app → Folio → Always**. Registration leaves your existing defaults alone until you choose a new one.

## Open and save

Choose Open file or press Ctrl+O on Windows or ⌘O on Mac. Select one or more local files. Download cloud-only placeholders before going offline. Folio uses one window per document. The logo returns you to Home in another window.

| Task | Windows | Mac |
| --- | --- | --- |
| Open | Ctrl+O | ⌘O |
| Save | Ctrl+S | ⌘S |
| Save a separate copy | Ctrl+Shift+S | ⌘Shift+S |
| Print | Ctrl+P | ⌘P |
| Find | Ctrl+F | ⌘F |
| Replace in documents and slides | Ctrl+H | ⌘Option+F |
| Undo | Ctrl+Z | ⌘Z |
| Close this window | Ctrl+W | ⌘W |
| Get help | F1 | F1 or Fn+F1 |

## PowerPoint presentations

Choose **Blank slides** or **Project update** on Home, or open an existing PPTX file.

1. Double-click text on a slide to edit it. Select an object to expose its formatting controls. Drag it to move it and use the handles to resize it.
2. Use **Insert** for text boxes, pictures, shapes or tables. Use **Arrange** for alignment and stacking. Use **New slide** or the duplicate button to extend the deck.
3. Drag thumbnails to change the order. Right-click a thumbnail for more actions. Use the grid control for the slide sorter. Write speaker notes in the panel below the canvas.
4. Open the sliders icon beside Find for **Slide tools**. Insert a chart, set an effect and timing on the current slide or all slides, or skip a slide in presentation mode.
5. Click **Present** to begin at the current slide, or use the Slide Show menu to start at the beginning. Use the arrows to advance and Escape to finish.
6. Save an editable .pptx with Save As. The image button exports one slide to PNG. The PDF button exports all slides as images without notes or animations. Hidden slides are included. Check the exported file before sharing.

Folio supports common PowerPoint features. Layout masters, diagrams, media, unusual fonts, effects, transitions and embedded charts can behave differently. Very long decks may need to be split for image-based printing. Keep the original when working with complex files.

## PDF tools and saved signatures

Open a PDF and choose **Sign → New signature**. Give the mark a name. Draw it, type it or import a PNG, JPEG or single-page PDF. Add initials if needed and click Save. Select the saved mark, click a field or page, then move and resize it. Use Save as for a separate signed copy.

Saved marks stay on this machine, encrypted through Windows Data Protection or the Mac Keychain. A person using your unlocked account may be able to use them. Delete libraries in the Sign panel. Removing a library leaves earlier signed copies and backups intact. A placed mark can be copied. It does not prove the signer's identity, certify the file or prevent later changes. Editing a previously certified PDF can invalidate its signature.

Click a field to fill an interactive form. Use Add text for a scanned or flat form. Select one word or a single line and choose Replace text to remove the old content in that rectangle and fit a replacement. This clears PDF undo history and can affect nearby artwork. Simple backgrounds and standard Latin text work best. Paragraphs do not reflow.

Choose **Tools** or press Ctrl+K on Windows or ⌘K on Mac. Combine PDFs, split at page boundaries, extract ranges, export a PNG or edit properties.

**Advanced PDF** opens the current PDF, including edits, in a separate local PdfCraft workspace. Use it for layered files, attachments, document inspection, bookmarks, protection, detailed OCR review, multiple tabs and other advanced tools. On smaller screens use landscape and scroll the workspace. Use **File → Save** inside the workspace and then **Download PDF** in the Folio bar. Confirm the copy has been saved before choosing **Back to Folio**. Your regular Folio document stays open separately. Advanced edits are not included in its recovery draft.

**Recognize text** reads English scans offline. Enter page numbers or ranges, choose **All pages**, select several PDFs or choose a desktop folder. Use the cleanup and rotation options to prepare scans. Save the searchable PDF or ZIP. Check the recognized text and download a corrected text file if needed. Exported images and searchable copies lose interactive elements and may lose password protection. See [PDF tools and limits](PDF-tools.md).

Annotate, draw, add stamps or insert images from the toolbar. Use Pages for page insertion, merging, rotation, duplication, extraction, reordering and deletion. Apply redactions before saving a separate copy and checking the result. Backups can contain the original sensitive information.

## Word documents

Choose a template or create a blank document. Use Insert for pictures, tables and links. F9 toggles focus mode. Use the page indicator to jump to a page. File includes page setup, PDF export and a plain-text copy. Check page breaks when fonts differ.

**Word count** stays in the bottom bar. Tap the number of words or choose **Tools → Word count**. Select text first to compare its statistics with the whole document. Folio counts letters and numbers joined by internal apostrophes or hyphens as one word. Counts can differ from Word, especially for languages without spaces.

**Spelling** automatically underlines likely errors after you pause typing. Click the indicator or press F7 to review suggestions, add words to your local dictionary, change between UK and US English, or turn automatic checking off. The count covers all detected matches. The first 1,500 marks are drawn for responsiveness. This check covers Word documents. Phone text-entry fields can also use the device keyboard’s spelling features.

## AI Writing Checker

**Start with text.** Choose **AI Writing Checker** on the Folio home screen. Paste or type an English draft and choose **Check draft**. To check part of it, highlight that passage and choose **Check selection**. **Open .txt or .md** reads a local UTF-8 text or Markdown file and checks it immediately.

**Start with a document.** In Word, use the status bar or **Tools → AI Writing Checker**. In the regular PDF viewer and slide editor, use the top toolbar. Swipe the toolbar sideways on a small screen. Highlighting text before opening the checker starts with **Selected text**. Without a selection it reads the whole file. The source menu switches between the two.

### Understand the report

Pattern Check 3.3 combines three signals. Wording uses individual words and word pairs. Style examines common words and abstract word forms. Rhythm examines sentence lengths, repetition and punctuation. Their underlying values are weighted 56%, 14% and 30% before conversion to a score. Averaging the displayed rounded numbers will give a different result.

- Expand **Which word pairs affected the score?** to see examples in both directions. Longer drafts also have separate passage scores.
- **Structure and punctuation** lists every match in groups of 20. Choose **Review** to highlight an example. In a whole-document Word report, the paragraph link selects the original text. These counts and editing suggestions are independent of the model score.
- **Copy scores** copies numerical readings, labels and counts. The file name, phrases and excerpts stay out of the report.

### Try a revision

1. Choose an example under **Test a wording change** or highlight words in the text panel and choose **Test wording**.
2. Edit **Replacement wording** to see the revised score for the entire sample and which component moved most. Check that the change is accurate and reads naturally.
3. **Apply to draft** updates a working copy. **Undo** reverses an applied edit. Typing directly into the draft clears the edit history. Your source document stays unchanged. **Copy draft** before closing if you want to keep a revision.
4. For a different version, choose **Compare drafts** to hold the current score. Paste or import another draft and check it. The difference is measured in points. Closing clears the draft and comparison.

| Score | Interpretation |
| --- | --- |
| 1–30 | Weak resemblance to the AI writing patterns in the training examples |
| 31–69 | Inconclusive |
| 70–99 | Strong resemblance |

**A score of 87 does not mean that 87% of the text was generated by AI.** The scale measures resemblance. It cannot prove authorship, detect plagiarism or predict another service’s verdict. Human writing can score high and edited AI output can score low. Never use a score alone to penalise someone.

Use English prose of at least 80 counted words, ideally 250 or more. The model counts English word tokens independently of Word count. Numbers, links and some formatting do not count towards the minimum. Very repetitive samples, sparse English and other languages can yield no score or misleading results. Short selections can still show editorial suggestions and punctuation patterns. Checks are limited to 160,000 characters. For a longer file, select a passage at a time.

Whole-file checks read accepted Word text, slide text and speaker notes, or copy-permitted PDF text. For a slide selection, highlight the words inside a text box. Use **Tools → Recognize text** on image-only PDFs and open the searchable copy first. Images and separate chart data are outside the text analysis. No text goes to a detection service.

## AI phrases

In a Word document, click **AI phrases** beside **Spelling** at the bottom of the window, or choose **Tools → AI phrases**. In the slide editor and the regular PDF viewer, use **AI phrases** in the top toolbar. On a small screen, swipe the toolbar sideways if needed.

Folio checks the current text against 627 English phrases on your device. It shows how often each appears, grouped into **1 word**, **2 words**, **3 words** and **4 words**. Five longer entries have their own section when found. On phones, tap a length to switch columns. Each column starts with the most frequent phrase. You can sort alphabetically or filter the results.

Choose a phrase to see it in context. The arrows step through up to 12 examples per phrase. The counts include every match. In Word, **Go to text** selects the passage for editing. If you selected text before opening the report, switch **Document** to **Selection** to check just that excerpt. Reopen the report after an edit to count again.

**Copy report** copies the filtered results as a table you can paste into a spreadsheet. It includes word length, phrase and number of uses. Document excerpts stay out of the table.

- Capitalization, extra spaces and curly apostrophes do not change a match. A hyphenated word counts as one word. Punctuation separates phrases.
- A single sentence can match more than one entry. For example, “take a deep dive” counts toward both “take a deep dive” and “deep dive”. Repeated dictionary entries only count once.
- Word uses the editor’s accepted paragraph text. PowerPoint includes slide text, tables, hidden slides and speaker notes. Images and text in separate chart data are outside the analysis.
- PDFs use the selectable text layer where copying is allowed. Reading order and line breaks can affect the results. For scans, use **Tools → Recognize text** and reopen the searchable PDF. Check any OCR errors before relying on the counts.

Writers commonly use these phrases. A match cannot establish whether a person or an AI wrote something. The report makes no changes to the file.

## Local storage and recovery

Folio tries to save a draft when it moves into the background. A phone can suspend the app before it finishes. Save important edits explicitly and download a file outside the browser.

On desktop, Folio snapshots changed documents about every 15 seconds. After an interruption, choose **Saved copies** on Home. Open the desired version and choose Save As. Discarding changes on close removes that session's recovery copy. Folio keeps up to five earlier versions per document and 100 previous versions overall. Recovery is best effort. Save work regularly.

**Settings → Storage folder** opens the local profile. Clearing the recent list leaves files and backups intact. Recovery files, previous versions and recent paths are ordinary local data. Protect your computer account and use disk encryption when handling sensitive information.

The limit is 64 MiB per input or saved document. Use standard .docx, .pptx and .pdf files. Older binary Office formats, encrypted Office documents and macro-enabled files are unsupported. Some PDFs have passwords or restrictions. Start with a copy of anything important.
