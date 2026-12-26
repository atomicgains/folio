# Folio Docx, PDF & PPTX Reader and Editor

Folio is a free, open-source DOCX editor, PDF editor and PPTX editor for Windows, Mac, iPhone and Android. Read and edit Word documents, sign PDFs and present PowerPoint slides offline. Files stay on your device. No account is required.

**[Open on your phone](https://atomicgains.github.io/folio-docx-pdf-pptx-reader-editor/) · [Download for Windows or Mac](https://github.com/atomicgains/folio-docx-pdf-pptx-reader-editor/releases) · [Read the guide](docs/Guide.md) · [Make Folio your default editor](docs/Guide.md#make-folio-the-default)**

This is a public beta. Keep a copy of important files. Windows may show an unknown publisher warning. Mac builds have no Apple notarization.

![Folio showing an editable presentation with a slide rail and speaker notes](docs/presentation.png)

## Review repeated AI phrases

Choose **AI phrases** next to Spelling in Word or in the PDF and presentation toolbars. Compare counts for one- to four-word phrases, inspect examples and copy a table. The check runs offline. The results are writing prompts and cannot determine authorship. [How the report works](docs/Guide.md#ai-phrases)

![A sample AI phrases report with four columns and a highlighted example](docs/phrases.png)

## On your phone

In **On this device**, tap **…** beside a file to download the current version or open the previous save as a new copy. When two tabs edit the same file, Folio keeps both versions. In Advanced PDF, use **File → Save → Keep on device** for a separate PDF in your list.

Open [Folio Mobile](https://atomicgains.github.io/folio-docx-pdf-pptx-reader-editor/) in Safari on iPhone or Chrome on Android. Use **Add to Home Screen** or **Install app**. Launch the installed app once while connected, then wait for **Offline ready**. Use **Save → Download a copy** to keep your changes in Files. [Phone instructions](docs/Guide.md#iphone-and-android)

## On your computer

In **Settings → Windows integration**, check which app will open DOCX, PDF and PPTX files. A check mark means this copy of Folio is the default. Choose **Open Default Apps** to change it in Windows.

Open [Releases](https://github.com/atomicgains/folio-docx-pdf-pptx-reader-editor/releases) and choose the file for your computer under **Assets**. The source code archives are for developers.

| Platform | File | Getting started |
| --- | --- | --- |
| Windows x64 | `Folio-3.4-Windows-x64.exe` | Keep the executable in a permanent folder. Open it and select **Make Folio the default** to register it. |
| Mac with Apple silicon | `Folio-3.4-macOS-Apple-Silicon.zip` | Expand the ZIP in Finder and move Folio.app to Applications. |
| Mac with Intel | `Folio-3.4-macOS-Intel.zip` | Expand the ZIP in Finder and move Folio.app to Applications. |

Windows uses .NET Framework 4.8 and the Microsoft Edge WebView2 Runtime. The Mac build includes Electron and targets macOS 13 or newer. Check **Apple menu → About This Mac** for the processor. The Mac builds use ad hoc signatures without a Developer ID or Apple notarization. The Windows executable has no publisher certificate. Read [the installation guide](docs/Guide.md) before using a downloaded build.

## What you can do

- **DOCX** — Write, format, insert pictures and tables, find and replace text and export to PDF. Folio underlines spelling mistakes in UK or US English as you type. Select **Word count** for document and selection statistics.
- **PPTX** — Edit text, pictures, shapes, tables and notes. Insert charts, set transitions, organise slides, present, export one slide as PNG or print a deck to PDF.
- **PDF** — Fill and sign forms, replace short text, annotate, redact, combine, split, extract pages, edit properties and recognise text in a page range or batch. **Tools → Advanced PDF** opens the embedded [PdfCraft](https://github.com/storytold/pdfcraft) workbench with your current document. See [PDF tools and limits](docs/PDF-tools.md).

Folio keeps desktop versions and recovery files locally. Desktop signature libraries use the operating system's encryption service. On a phone, the browser stores working copies and saved marks. Exported documents may contain readable signatures.

![Automatic spelling suggestions and live word count on Windows](docs/spelling.png)

<p align="center"><img src="docs/home.png" width="30%" alt="Phone home screen"> <img src="docs/word-count.png" width="30%" alt="Document and selection counts"> <img src="docs/mobile-slides.png" width="30%" alt="Editing a presentation on a phone"></p>

## Compatibility

The input limit is 64 MiB on desktop and 24 MiB on phones. Start with a copy of an important file. Fonts, complex layouts, embedded objects, advanced animation, charts and unsupported Office features can render or save differently. PPTX PDF export creates one image per slide, including hidden slides. Folio does not run Office macros. Review OCR output for errors. PDF signatures are visual marks without certificate-based identity protection. See [the full guide](docs/Guide.md) for details.

## Build from source

Install Node.js 22.12 or newer with npm and Python 3.12 or 3.13. Use a clean folder and a Python virtual environment. Installation of the build tools needs internet access. The built application works offline.

### Windows x64

From PowerShell in the project root, run

```powershell
python -m pip install -r requirements.txt
.\Rebuild.ps1
npm.cmd test
```

The executable is `build/Folio.exe`. This uses the .NET Framework C# compiler shipped with Windows, plus a checksum-pinned WebView2 SDK.

### macOS

From Terminal in the project root, run

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm ci --ignore-scripts
python src/assets.py
npm run build:mac
npm test
python tools/package_mac.py --arch both
```

The two ZIPs appear under `build/release/`. Use `--arch arm64` or `--arch x64` for a single build. Native builds use Apple's codesign tool. See [release checks](docs/Release.md) for testing, cross-build details, signing and distribution.

### Mobile and self-hosting

Install the Python requirements, run `npm ci --ignore-scripts`, `python src/assets.py` and `npm run build:mobile`. Serve only `build/phone/` over HTTPS or loopback. Use a dedicated origin if possible. The release ZIP also contains the static site. Opening index.html directly from a file manager cannot install the offline cache.

### Advanced PDF and offline commands

The first build downloads the official PdfCraft web archive and verifies its SHA-256. To build offline after installing dependencies, keep the verified `build/pdfcraft-web-0.23.2.zip` in place. Folio includes the application, English OCR data and the additional OCR models locally. See [third-party terms](NOTICE.md).

After installing the Python requirements, run `python tools/folio_pdf.py --help`. The [command examples](docs/PDF-tools.md#command-line) include batch operations that require no desktop session.

For native OCR with system Tesseract, page rendering, text extraction, scripted edits and opt-in agent tools, see the [optional Windows and Mac launcher](docs/PDF-tools.md#optional-native-tools). It verifies separate upstream packages and works offline after setup.

## Contribute

Start with the [code map](docs/Architecture.md) and [contributing guide](CONTRIBUTING.md). See [security and privacy](SECURITY.md) before sharing a report. Please use synthetic files when reporting issues.

## Commercial use and licence

You can use Folio commercially, fork it, modify it, sell copies and include its code in open-source or closed-source products. The [ISC licence](LICENSE) lets you do this without paying us or asking for permission. Keep the copyright and permission notices in every copy.

The ISC licence covers Folio's own code. Third-party editors, runtimes, fonts, dictionaries and other components retain their own terms. Keep the applicable [third-party notices](NOTICE.md) with your distribution.
