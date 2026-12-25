# Building and publishing a release

## Start with a clean checkout

Follow [the build instructions](../README.md). Use the package lockfile, a fresh virtual environment and a clean build folder. Never distribute the QA executable, a WebView profile, development dependencies, signing keys, test documents or logs. Only the designated release artifacts belong on the Releases page.

## Run the checks

The release workflow collects four artifacts from a single successful main build. Each Mac job checks the runner CPU, builds only its native architecture, verifies its bundle and launches the extracted ZIP. The Apple silicon artifact comes from `macos-15`, and the Intel artifact comes from `macos-15-intel`. A launch test does not establish notarization or interactive editing coverage.

For 3.3 the Apple silicon runner [launched the exact ZIP in pull request 8](https://github.com/atomicgains/folio-docx-pdf-pptx-reader-editor/actions/runs/51763765687/job/160024780826). GitHub subsequently reported a shortage of hosted ARM runners. The package planning job can carry that ZIP forward after checking the repository, successful run, commit, artifact identity and both SHA-256 digests. It verifies the Mac bundle again. The source fingerprint covers every tracked file, path and mode except this release guide and the scheduling workflow. The published package must match the native-tested ZIP byte for byte.

Changed inputs or an unavailable artifact select a fresh native build. A digest or bundle verification failure stops the workflow. Remove the 3.3-specific promotion step and restore the three-platform matrix during the next version bump. Never change the pinned hashes to silence a mismatch.

```sh
npm test
npm audit
python test/pdf_input.py
```

Run these after the first build. The unit suite checks Office structure, unexpected content, size limits, changed-file protection, version retention, template shape IDs and the renderer boundary. The PDF command creates a synthetic form with no customer data.

For Windows, run the following from the project root after preparing the SDK. The QA app uses a separate profile. It automatically edits its inputs. The driver accepts no personal document paths.

```powershell
python src/assets.py
npm.cmd run build:qa
python test/pdf_input.py
python test/desktop.py
npm.cmd run build
```

For the Electron host, generate the same fixtures and run

```sh
node build.cjs --mac --qa
python test/desktop.py --electron "/path/to/Electron.app/Contents/MacOS/Electron"
node build.cjs --mac
python tools/package_mac.py --arch both
```

Supply the unpacked Electron version pinned in `tools/package_mac.py`. A matching Windows electron.exe can test the same host code. That run cannot validate Finder, Mac keyboard dispatch, Keychain prompts, macOS printing or Gatekeeper. On a Mac, `python test/mac_launch.py` expands the native ZIP, checks Apple's code signatures and checks that the isolated process stays open. Follow up with an interactive test.

The Windows suite checks a new DOCX, spelling and recovery, rich DOCX editing, PDF export, typed dummy signatures, forms, saved marks and page operations. Both host drivers check a new deck with a chart, an imported or templated presentation, replacement text, speaker notes, slide duplication, a slideshow, PNG and PDF output, and reopening. The Python verifier reads the resulting packages independently. Tests use separate mutable fixtures so running one host cannot change the other's input.

### Cross-build details

The Mac packaging script accepts an optional `--cache` folder containing the two official Electron ZIPs. It checks the pinned SHA-256 values. On Windows pass `--signer` with the path to the official rcodesign 0.29.0 executable from [apple-platform-rs](https://github.com/indygreg/apple-platform-rs/releases/tag/apple-codesign%2F0.29.0). The x86_64 Windows utility ZIP used here had SHA-256 `54bb500e2da7a8de02fcae0f331d1cac6e6d7173b4281042ff9c528ba3159aaa`.

Both builds preserve framework links and executable permissions in ZIP metadata. `tools/verify_mac.py` checks the ZIP, CPU type, Mach-O page digests, bundle resource hashes, ASAR entries, production fuses and Finder types. These are integrity checks. The initial cross-build has no Apple Developer ID, notarization or native Mac test result.

## Before a public binary release

1. Review changes to direct and transitive licences and security advisories. Check the pinned Electron and WebView2 SDK separately from the npm lockfile. The runtime ZIPs are separate build inputs.
2. Run the workflow on a trusted branch and inspect the results. Test both Mac CPU targets and a clean Windows profile. Double-click each file type. Test non-ASCII paths, opening from Finder while already running, offline editing, signing with a dummy mark, printing, save cancellation, read-only files, a competing save, recovery, and quitting with two dirty windows.
3. Inspect a complex deck in PowerPoint and Word output in Word. Check fonts, notes, images, comments and embedded objects. Inspect exported PDFs for missing or blank pages. Confirm all hidden material is appropriate to share.
4. For broad distribution, use a trusted Windows publisher certificate and an Apple Developer ID with hardened runtime, suitable Electron entitlements and Apple notarization. Follow [Electron's signing guidance](https://www.electronjs.org/docs/latest/tutorial/code-signing). Sign from a trusted release environment with protected credentials. The build workflow does not use publisher signing secrets. Release publication is a separate manual action.
5. Recompute SHA-256 checksums after the final signing or packaging step. Include the support matrix and known limitations alongside the files. An ad hoc signature or checksum cannot authenticate a publisher.

## Publish the source

Extract the source ZIP. Open the folder containing README.md and the hidden .github directory. In GitHub Desktop choose **File → Add Local Repository**. If the folder has no repository, choose the option to create one there. Confirm that README.md, LICENSE, the lockfile, the workflows and the source folders are present at the root. Review the initial file list, commit, then choose **Publish repository** and select public visibility when ready.

Review the Windows, Mac, mobile and Pages jobs before publishing. The mobile job installs Playwright and runs `python test/mobile.py` against a loopback origin with synthetic inputs. It withholds the origin after the offline cache is ready. It checks spelling, word statistics, file round trips, split PDFs and searchable OCR output. Also test installation and file pickers on physical devices when available.

For this beta, run **Publish checked Folio beta** on main with the successful **Build and check Folio** run ID. The release job requires a successful main build of the same commit, checks the three ZIP files and attaches the four application packages and checksums to a new prerelease. Update versioned names, release tag and notes together for future releases. Never reuse an existing release tag.
