# Security and privacy

## Reporting a concern

Use **Security → Report a vulnerability** in the GitHub repository if private reporting is enabled. If it is unavailable, ask the maintainer to enable private reporting without describing the vulnerability publicly. Include the version, platform, expected behavior and a minimal synthetic example. Remove personal documents, signatures, credentials, shared-drive paths and sensitive screenshots.

Only the newest 3.x release is a maintenance target for this source tree. There is no automatic updater. Get fixes through a new build or release. A clean dependency audit is a point-in-time check. This project has not had an independent penetration test or security certification.

## Browser and OCR privacy

Advanced PDF runs pinned third-party application code locally on the Folio origin. The frame is part of the trusted application. Its content security policy restricts connections to packaged resources and blobs. Both desktop hosts limit native file operations to their main frame. Ordinary and advanced workspaces have separate save histories. Keep a separate copy before using tools that can flatten interactive fields, discard signatures or remove security settings.

The mobile app fetches its application assets from the web host. As with other websites, that host can receive connection metadata. Folio does not send document bytes to a document processing service. The service worker caches packaged assets only. IndexedDB holds encrypted copies and visual signatures with a browser-managed, non-exportable key. File names, times, the personal dictionary and preferences remain readable. A person with access to an unlocked session, code running on the same origin or a compromised site update can access this data. Use an isolated HTTPS origin for private deployments. Do not rely on browser storage as a lasting backup.

OCR runs in a local worker. Exports can contain sensitive recognized text or a rendered image. They do not inherit the source file's encryption. Split archives contain generated PDF names. Check the resulting files before sharing. On mobile, device keyboard, sharing and printing services have their own privacy settings.

## What is protected

- Document editing, fonts, dictionaries, PDF rendering and conversion run locally. There is no analytics or cloud editing service. Dependencies and build tools download during setup.
- The UI runs with a restrictive content security policy. Remote resource loading is blocked. WebView2 serves embedded assets under a reserved origin. Electron serves a private scheme with an allowlist, renderer sandbox, context isolation and Node integration disabled. Its main process checks the window and top-level frame before processing a message.
- The Mac package restricts loading to its integrity-checked ASAR. Node environment options, Node command-line inspection, Run as Node and extra file-protocol privileges are disabled. Production builds omit the test driver.
- Native pickers choose output paths. Recent-file clicks must match a path offered by the host. Office package checks limit file size, declared expanded size, part size and entry count. They reject standard macro projects, ActiveX parts, signed XML parts and unsafe part names. These checks do not fully validate arbitrary document contents.
- Standard document saves detect changed originals, stage writes and keep local versions. Exports are separate writes. A storage failure, competing writer or unusual filesystem can still affect the result.
- Saved signature libraries use Windows Data Protection for the current user or Electron safeStorage with macOS Keychain protection. Folio does not need users to send or upload signatures.

## What remains exposed

On phones, the local browser library retains up to one previous manual save per document. It uses the same encrypted storage as the current copy. Names, sizes and timestamps are visible in the local index. Deleting an item removes both records. Separate conflict copies, restored copies, advanced exports and downloads must be managed separately.

Documents, recent paths, application caches, previous versions, recovery copies and exported files may be readable under the local account. Files are under the FolioWriter profile on Windows or the Folio Application Support folder on Mac. Use **Settings → Storage folder** to inspect them. Deleting a saved signature or applying a redaction leaves old versions intact. Disk encryption and a locked session matter.

The editor can load saved marks while the session is unlocked. A placed signature can be copied. A valid document may contain hyperlinks, metadata, hidden slides, attached content or embedded objects. Treat unfamiliar documents with care. The engine does not sanitize files for redistribution. Verify redactions and review saved copies before sharing.

Local packaging checks establish integrity, not publisher identity. Mac builds need a Developer ID signature and notarization for standard public distribution. Windows builds can be signed with Authenticode. Do not ask users to disable operating system security protections. Do not commit certificates, signing keys or passwords.

## Maintainer checks

The optional command-line launcher is separate from the renderer. Only an explicit fetch downloads a package. It pins the release hash, verifies the same archive handle used for extraction, and runs the original utility without a shell. Mac GUI launches use the installed application via Launch Services. Treat CLI arguments, tool scripts and any automation clients as trusted local code. Normal editor use starts no automation service.

Use the [release checklist](docs/Release.md). Review native message handlers, dependent runtimes and remote resource policy after each update. Keep WebView2 current on Windows. Rebuild Mac releases when Electron ships relevant fixes. For source changes run the unit checks and exercise the affected host with synthetic inputs.
