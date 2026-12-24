# Folio Docx, PDF & PPTX editor (Free and Open Source for Windows and Mac)

Open a Word document, PDF or PowerPoint presentation from File Explorer or Finder. Edit it offline and save it in its original format. Folio works without an account or a cloud conversion service.

**[Download Folio 3.0 beta](https://github.com/atomicgains/folio/releases) · [Read the guide](docs/Guide.md) · [Make Folio your default editor](docs/Guide.md#make-folio-the-default)**

This is a public beta. Keep a copy of important files. Windows may show an unknown publisher warning. The Mac builds still need testing on a Mac and have no Apple notarization.

![Folio showing an editable presentation with a slide rail and speaker notes](docs/presentation.png)

## Install Folio

Open [Releases](https://github.com/atomicgains/folio/releases) and choose the file for your computer under **Assets**. The source code archives are for developers.

| Platform | File | Getting started |
| --- | --- | --- |
| Windows x64 | `Folio-3.0-Windows-x64.exe` | Keep the executable in a permanent folder. Open it and select **Make Folio the default** to register it. |
| Mac with Apple silicon | `Folio-3.0-macOS-Apple-Silicon.zip` | Expand the ZIP in Finder and move Folio.app to Applications. |
| Mac with Intel | `Folio-3.0-macOS-Intel.zip` | Expand the ZIP in Finder and move Folio.app to Applications. |

Windows uses .NET Framework 4.8 and the Microsoft Edge WebView2 Runtime. The Mac build includes Electron and targets macOS 13 or newer. Check **Apple menu → About This Mac** for the processor. The initial Mac builds were packaged and integrity-checked on Windows and still need native Mac testing. They use ad hoc signatures without a Developer ID or Apple notarization. The Windows executable has no publisher certificate. Read [the installation guide](docs/Guide.md) before using a downloaded build.

## What you can do

- **DOCX** — Write from scratch or use a template, style paragraphs, insert images and tables, find and replace, check spelling in UK or US English and export to PDF.
- **PPTX** — Edit text, pictures, shapes, tables and notes. Insert charts, set transitions, organise slides, present, export one slide as PNG or print a deck to PDF.
- **PDF** — Fill forms, add text, replace a short selection, annotate, redact, reorganise pages and place saved signatures or initials.

Folio keeps recent paths, recovery files and previous versions on the local computer. The signature library uses the operating system's encryption service. Saved documents and recovery files can contain signatures in readable form.

![Folio Home with document and presentation templates](docs/home.png)

## Compatibility

The input limit is 64 MiB. Start with a copy of an important file. Fonts, complex layouts, embedded objects, advanced animation, charts and unsupported Office features can render or save differently. PPTX PDF export creates one image per slide, including hidden slides. Folio does not run Office macros or provide OCR. PDF signatures are visual marks without certificate-based identity protection. See [the full guide](docs/Guide.md) for details.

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

## Contribute

Start with the [code map](docs/Architecture.md) and [contributing guide](CONTRIBUTING.md). See [security and privacy](SECURITY.md) before sharing a report. Please use synthetic files when reporting issues.

## Licence

Folio's own code is released under the [ISC licence](LICENSE). Third-party editors, runtimes, fonts, dictionaries and other components retain their own terms. See [third-party notices](NOTICE.md).
