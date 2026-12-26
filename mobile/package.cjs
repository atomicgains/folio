// The mobile site is an allowlisted copy of the production assets, never the repository.
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
module.exports = function buildSite(assets) {
  const root = 'build/phone'
  fs.mkdirSync(root, { recursive: true })
  const files = new Map()
  const route = {
    'craft-inline.js': 'snippets/eframe-d31a8450ea12dfc1/inline0.js',
    'text-detection.onnx': 'models/text-detection.onnx',
    'text-recognition.onnx': 'models/text-recognition.onnx',
  }
  for (const name of fs.readdirSync(assets))
    files.set(route[name] || name, fs.readFileSync(path.join(assets, name)))
  // esbuild flattens the library into the app folder. Relocate package-relative
  // font URLs so they remain inside this site's scope when it is mounted below /.
  const fontDir = 'node_modules/@docx-editor.dev/fonts/assets'
  for (const [name, buf] of files) {
    if (!name.endsWith('.js')) continue
    const code = buf.toString().replace(/\.\.\/assets\/([\w-]+\.(?:ttf|otf))/g, (_, file) => {
      files.set(file, fs.readFileSync(path.join(fontDir, file)))
      return './' + file
    })
    files.set(name, Buffer.from(code))
  }
  if (!files.has('LiberationSans-Regular.ttf')) throw Error('Packaged fonts missing')
  for (const size of [180, 192, 512]) {
    const name = 'icon-' + size + '.png'
    files.set(name, fs.readFileSync('build/' + name))
  }
  files.set('manifest.webmanifest', fs.readFileSync('mobile/manifest.webmanifest'))
  const html = files
    .get('index.html')
    .toString()
    .replace('initial-scale=1', 'initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content')
    .replace("default-src 'none';", "default-src 'none'; manifest-src 'self';")
    .replace(
      '<title>Folio</title>',
      '<title>Folio · Mobile editor</title><meta name="theme-color" content="#f5f7fc"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Folio"><meta name="referrer" content="no-referrer"><link rel="icon" href="./icon-192.png"><link rel="apple-touch-icon" href="./icon-180.png"><link rel="manifest" href="./manifest.webmanifest">'
    )
  files.set('index.html', Buffer.from(html))
  const hash = createHash('sha256')
  for (const [name, buf] of files) hash.update(name).update(buf)
  const worker = fs.readFileSync('mobile/sw.js', 'utf8')
  const version = hash.update(worker).digest('hex').slice(0, 22)
  files.set(
    'sw.js',
    Buffer.from(
      worker
        .replace('/* precache */[]', JSON.stringify([...files.keys()]))
        .replace('BUILD_VERSION', version)
    )
  )
  for (const name of fs.readdirSync(root, { recursive: true })) {
    const file = path.join(root, name)
    const relative = name.split(path.sep).join('/')
    if (
      fs.lstatSync(file).isDirectory() &&
      ['models', 'snippets', 'snippets/eframe-d31a8450ea12dfc1'].includes(relative)
    )
      continue
    if (!fs.lstatSync(file).isFile()) throw Error('Unexpected directory or link in phone build')
    if (!files.has(relative)) {
      // Rebuilds can leave a previous, hashed CSS chunk as well as JS.
      if (!/^(chunk-|Slides-|Editor-|PdfEditor-)[A-Z0-9]{8}\.(js|css)$/.test(name))
        throw Error('Unknown file in phone build: ' + name)
      fs.unlinkSync(file)
    }
  }
  for (const [name, buf] of files) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), buf)
  }
  console.log(
    'Mobile offline build',
    version,
    files.size,
    'files',
    Math.ceil([...files.values()].reduce((n, b) => n + b.length, 0) / 1048576),
    'MiB'
  )
}
