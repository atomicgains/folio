# Folio 3.0 user guide

## Get started

**Windows.** Run the Folio executable from a permanent folder. The GitHub download is named `Folio-3.0-Windows-x64.exe`. Windows x64 needs the Edge WebView2 Runtime and .NET Framework 4.8. A local build may show an unknown-publisher warning. Check its origin and checksum first. If Folio is already installed, launch it from Start. Close earlier versions after saving your work.

**Mac.** In the Apple menu choose About This Mac. Choose the Apple silicon ZIP for an Apple chip such as M1 or later, or the Intel ZIP for an Intel processor. Transfer the ZIP intact to the Mac. Double-click the ZIP in Finder and drag Folio.app to Applications. Open it from Applications. macOS 13 or newer is required.

The Mac build is ad hoc signed and has no Apple notarization. macOS may block the first launch. Verify the source and checksums before deciding whether to use [Apple’s instructions for an unverified developer](https://support.apple.com/en-nz/guide/mac-help/mh40616/mac). Never disable Gatekeeper or ignore a malware warning. A managed Mac may require an administrator. The initial Mac release still needs a physical Mac launch test.

## Make Folio the default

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

Click a field to fill an interactive form. Use Add text for a scanned or flat form. Select one word or a single line and choose Replace text to remove the old content in that rectangle and fit a replacement. This clears PDF undo history and can affect nearby artwork. Simple backgrounds and standard Latin text work best. Folio does not recognise scanned text or reflow paragraphs in a PDF.

Annotate, draw, add stamps or insert images from the toolbar. Use Pages for page insertion, merging, rotation, duplication, extraction, reordering and deletion. Apply redactions before saving a separate copy and checking the result. Backups can contain the original sensitive information.

## Word documents

Choose a template or create a blank document. Use Insert for pictures, tables and links. F7 checks spelling and F9 toggles focus mode. Use the page indicator to jump to a page. File includes page setup, PDF export and a plain-text copy. Check page breaks when fonts differ.

## Local storage and recovery

Folio snapshots changed documents about every 15 seconds. After an interruption, choose **Saved copies** on Home. Open the desired version and choose Save As. Discarding changes on close removes that session's recovery copy. Folio keeps up to five earlier versions per document and 100 previous versions overall. Recovery is best effort. Save work regularly.

**Settings → Storage folder** opens the local profile. Clearing the recent list leaves files and backups intact. Recovery files, previous versions and recent paths are ordinary local data. Protect your computer account and use disk encryption when handling sensitive information.

The limit is 64 MiB per input or saved document. Use standard .docx, .pptx and .pdf files. Older binary Office formats, encrypted Office documents and macro-enabled files are unsupported. Some PDFs have passwords or restrictions. Start with a copy of anything important.
