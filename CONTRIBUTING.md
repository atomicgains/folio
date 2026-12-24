# Contributing to Folio

Start with the [build instructions](README.md) and [code map](docs/Architecture.md). Open a focused change against the default branch. Describe the user-visible change and the tests you ran. Add a test that would have caught the issue and include a before-and-after screenshot for a visual change. Use synthetic data only.

## Development loop

1. Work in a clean checkout with Node 22.12 or newer and a Python virtual environment. Keep the package lockfile in sync.
2. Generate assets once with `python src/assets.py`. The Windows rebuild script also prepares the WebView2 SDK.
3. Run `npm run build` on Windows or `npm run build:mac` for the Mac app resources. Run `npm test` after the build. Use `npm run format` for JavaScript and CSS. Follow the surrounding C# and Python conventions.
4. Run the relevant [desktop integration tests](docs/Release.md). Verify that a change to one format leaves the others usable.
5. For dependency changes, run `npm audit`, check package licences and review the new lockfile. Keep optional commercial modules out of production builds.

Never put personal files, production signatures, QA profiles, release binaries or signing material in a source change. Use [private reporting](SECURITY.md) for security-sensitive issues. Contributions to first-party code are accepted under the project ISC licence.
