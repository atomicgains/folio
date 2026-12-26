const esbuild = require('esbuild'),
  fs = require('fs'),
  path = require('path'),
  cp = require('child_process')
const mac = process.argv.includes('--mac')
const qa = process.argv.includes('--qa')
const mobile = process.argv.includes('--mobile')
if (mobile && (mac || qa)) throw Error('Mobile must be built separately.')
const target = mobile ? ['safari17', 'chrome120'] : 'chrome120'
const assets = 'build/assets/'
fs.mkdirSync(assets, { recursive: true })
// Only remove earlier compiled chunks from this build directory.
for (const name of fs.readdirSync(assets))
  if (/^(chunk-|Editor-|PdfEditor-|Slides-|main\.|word\.|deck\.)/.test(name) && /\.(js|css)$/.test(name))
    fs.unlinkSync(assets + name)
cp.execFileSync(process.execPath, ['tools/templates.cjs'], { stdio: 'inherit' })
if (
  !fs
    .readFileSync('node_modules/@docx-editor.dev/core/dist/harfbuzz.wasm')
    .equals(fs.readFileSync('node_modules/@pptx-editor.dev/core/dist/harfbuzz.wasm'))
)
  throw Error('Check HarfBuzz versions before sharing the shaper.')
for (const [name, pkg] of [
  ['word', 'docx'],
  ['deck', 'pptx'],
]) {
  esbuild.buildSync({
    entryPoints: [require.resolve('@' + pkg + '-editor.dev/core/styles/editor.css')],
    bundle: true,
    outfile: assets + name + '.css',
    minify: true,
    loader: { '.woff2': 'dataurl', '.svg': 'dataurl', '.png': 'dataurl' },
  })
}

const copy = (file, n) => fs.copyFileSync(file, assets + n)
const advancedFiles = cp
  .execFileSync(process.env.PYTHON || 'python', ['tools/advanced.py'], { encoding: 'utf8' })
  .trim()
  .split(/\r?\n/)
for (const name of ['advanced.js', 'advanced.html']) copy('src/' + name, name)
// Recognize scans without fetching code, models or document text from a CDN.
// Expand the model here so static hosts cannot transparently decompress it twice.
copy('node_modules/tesseract.js/dist/worker.min.js', 'ocr-worker.js')
copy('node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'ocr-core.js')
fs.writeFileSync(
  assets + 'eng.traineddata',
  require('node:zlib').gunzipSync(
    fs.readFileSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')
  )
)
copy('src/index.html', 'index.html')
copy('node_modules/@docx-editor.dev/core/dist/harfbuzz.wasm', 'harfbuzz.wasm')
for (const [code, name] of [
  ['gb', 'dictionary-en-gb'],
  ['us', 'dictionary-en'],
])
  for (const ext of ['dic', 'aff']) copy('node_modules/' + name + '/index.' + ext, code + '.' + ext)
// Bundle the local viewer separately so opening a Word document does not start the PDF engine.
const pdfDir = 'node_modules/@embedpdf/viewer/dist/'
for (const file of ['embedpdf-worker.js', 'encoder-worker.js', 'embedpdf.wasm'])
  copy(pdfDir + file, file)
const pdfBundle = esbuild.buildSync({
  entryPoints: [pdfDir + 'embedpdf.js'],
  bundle: true,
  platform: 'browser',
  target,
  format: 'esm',
  legalComments: 'inline',
  write: false,
  minify: false,
})
let replacements = 0
const viewer = pdfBundle.outputFiles[0].text.replace(
  /\b[\w$]+\("embedpdf-stamps",\s*\{\s*storeName:\s*"libraries"\s*\}\)/g,
  () => {
    replacements++
    return 'globalThis.folioMarkStore'
  }
)
if (replacements !== 1) throw Error('Signature store integration changed: ' + replacements)
fs.writeFileSync(
  assets + 'viewer.js',
  '// Local Folio build of EmbedPDF 3.7.0. Modified stamp storage uses the native host.\n' +
    esbuild.transformSync(viewer, {
      minify: true,
      legalComments: 'inline',
      format: 'esm',
      target,
    }).code
)
// Keep the classifier in a separate worker. It is packaged for offline use
// but never parsed at startup, and closing a report releases its model and text.
esbuild.buildSync({
  entryPoints: ['src/pattern/worker.mjs'],
  bundle: true,
  minify: true,
  target,
  platform: 'browser',
  outfile: assets + 'pattern-worker.js',
  loader: { '.json': 'text' },
})
const bundle = esbuild.buildSync({
  external: ['./viewer.js'],
  entryPoints: ['src/main.jsx'],
  bundle: true,
  splitting: true,
  chunkNames: 'chunk-[hash]',
  format: 'esm',
  platform: 'browser',
  target,
  legalComments: 'inline',
  outdir: assets,
  minify: true,
  metafile: true,
  define: { __QA__: String(qa), __MOBILE__: String(mobile), 'process.env.NODE_ENV': '"production"' },
  loader: { '.woff2': 'dataurl', '.svg': 'dataurl', '.png': 'dataurl', '.wasm': 'binary' },
})
// Fail closed if a new static import accidentally preloads a whole editor on Home.
const initial = new Set()
function visit(name) {
  if (initial.has(name)) return
  initial.add(name)
  for (const imp of bundle.metafile.outputs[name].imports)
    if (imp.kind === 'import-statement' && !imp.external) visit(imp.path)
}
visit('build/assets/main.js')
const cost = [...initial].reduce((total, id) => total + bundle.metafile.outputs[id].bytes, 0)
console.log('Home JS before opening a file:', cost, 'bytes')
if (!qa && cost > 600000) throw Error('Home exceeds its startup budget. Inspect new imports.')
let notices =
  'Folio 3.6 · Third-party notices\n\nFolio combines the following components in a local build. JavaScript and styles are bundled and minified.\n'
notices += '\n' + fs.readFileSync('LICENSE', 'utf8') + '\n'
notices +=
  '\n\n======== Pattern Check 3.3 / unchanged learned parameters ========\n' +
  fs.readFileSync('src/pattern/CREDITS.txt', 'utf8')
const names = new Set(['dictionary-en-gb', 'dictionary-en'])
names.add('tesseract.js-core')
names.add('@tesseract.js-data/eng')
notices +=
  '\nEnglish traineddata from Tesseract (Apache-2.0), redistributed via @tesseract.js-data/eng.\n'
for (const f of Object.keys(bundle.metafile.inputs)) {
  const m = f.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)
  if (m) names.add(m[1])
}
for (const p of fs.readdirSync('node_modules/@embedpdf')) names.add('@embedpdf/' + p)
names.add('preact')
notices +=
  '\nEmbedPDF 3.7.0 (Apache-2.0) has been bundled locally and modified to protect saved libraries through the Folio host.\n'
for (const p of [...names].sort()) {
  const dir = 'node_modules/' + p,
    pkg = JSON.parse(fs.readFileSync(dir + '/package.json'))
  notices +=
    '\n\n======== ' +
    p +
    ' ' +
    pkg.version +
    '  ' +
    JSON.stringify(pkg.license || 'See included package licence') +
    ' ========\n'
  for (const f of fs
    .readdirSync(dir)
    .filter((x) => /^(licen[sc]e|copying|third_party_notices|notice)([.-].*)?$/i.test(x)))
    if (fs.statSync(dir + '/' + f).isFile()) notices += fs.readFileSync(dir + '/' + f, 'utf8') + '\n'
  if (fs.existsSync(dir + '/licenses'))
    for (const f of fs.readdirSync(dir + '/licenses'))
      notices += fs.readFileSync(dir + '/licenses/' + f, 'utf8') + '\n'
}
if (!mac && !mobile)
  for (const f of ['LICENSE.txt', 'NOTICE.txt'])
    notices += '\n\n======== Microsoft WebView2 ========\n' + fs.readFileSync('build/sdk/' + f, 'utf8')
notices += '\n\n' + fs.readFileSync(assets + 'craft-notices.txt', 'utf8')
fs.writeFileSync(assets + 'notices.txt', notices)
// Do not silently redistribute extra files from a working directory.
const approved = new Set(
  'pattern-worker.js blank.docx brief.docx deck.css embedpdf-worker.js embedpdf.wasm encoder-worker.js gb.aff gb.dic harfbuzz.wasm index.html letter.docx logo.png main.css main.js meeting.docx notices.txt pitch.pptx resume.docx slides.pptx us.aff us.dic viewer.js word.css'.split(
    ' '
  )
)
for (const key of Object.keys(bundle.metafile.outputs)) approved.add(path.basename(key))
for (const name of [...advancedFiles, 'craft-notices.txt', 'advanced.js', 'advanced.html'])
  approved.add(name)
for (const name of ['ocr-worker.js', 'ocr-core.js', 'eng.traineddata']) approved.add(name)
for (const name of fs.readdirSync(assets)) {
  if (!approved.has(name) || !fs.lstatSync(assets + name).isFile())
    throw Error('Unexpected file in build/assets: ' + name)
}
if (mobile) {
  require('./mobile/package.cjs')(assets)
  process.exit(0)
}
if (mac) {
  const dest = 'build/' + (qa ? 'MacQA' : 'MacApp')
  fs.mkdirSync(dest, { recursive: true })
  for (const src of ['main', 'preload'])
    esbuild.buildSync({
      entryPoints: ['mac/' + src + '.cjs'],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node22',
      minifySyntax: true,
      external: ['electron'],
      define: { __QA__: String(qa) },
      outfile: dest + '/' + src + '.cjs',
    })
  fs.writeFileSync(
    dest + '/package.json',
    JSON.stringify({ name: 'folio', productName: 'Folio', main: 'main.cjs', version: '3.6.0' })
  )
  fs.mkdirSync(dest + '/assets', { recursive: true })
  for (const f of fs.readdirSync(dest + '/assets'))
    if (!fs.existsSync(assets + f)) fs.unlinkSync(dest + '/assets/' + f)
  fs.cpSync(assets, dest + '/assets', { recursive: true })
  console.log('Mac resources ready in ' + dest)
  process.exit(0)
}
const refs = [
  'System.Security.dll',
  'System.Web.Extensions.dll',
  'System.IO.Compression.dll',
  'Microsoft.CSharp.dll',
]
const flags = [
  '/nologo',
  '/target:winexe',
  '/platform:x64',
  '/optimize+',
  '/win32icon:build/Folio.ico',
  '/win32manifest:src/app.manifest',
  '/out:build/' + (qa ? 'FolioQA' : 'Folio') + '.exe',
]
if (qa) flags.push('/define:QA')
for (const lib of ['Core', 'WinForms']) {
  const file = 'Microsoft.Web.WebView2.' + lib + '.dll',
    src = 'build/sdk/lib/net462/' + file
  refs.push(src)
  flags.push('/resource:' + src + ',' + file)
}
flags.push('/resource:build/sdk/runtimes/win-x64/native/WebView2Loader.dll,WebView2Loader.dll')
for (const f of fs.readdirSync(assets)) flags.push('/resource:' + assets + f + ',app.' + f)
for (const r of refs) flags.push('/r:' + r)
flags.push('src/Desktop.cs')
cp.execFileSync(
  path.join(process.env.WINDIR, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
  flags.map((f) =>
    f[0] === '/'
      ? '/' + f.slice(1).replaceAll('/', String.fromCharCode(92))
      : f.replaceAll('/', String.fromCharCode(92))
  ),
  { stdio: 'inherit' }
)
console.log(qa ? 'QA build ready.' : 'Release build ready.')
