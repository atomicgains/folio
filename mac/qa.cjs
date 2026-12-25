// Bundled only by --mac --qa. Never accept user-provided paths in a test build.
const fs = require('node:fs'),
  path = require('node:path')
exports.start = ({ app, root, create, log }) => {
  const dir = path.dirname(root),
    cases = {
      slides: path.join(dir, 'assets', 'pitch.pptx'),
      reopen: path.join(root, 'Edited slides.pptx'),
      pdf: path.join(dir, 'PDF sample – review.pdf'),
      advanced: path.join(root, 'Advanced check.pdf'),
      signed: path.join(root, 'Edited sample.pdf'),
      word: path.join(root, 'Field notes – test.docx'),
    }
  const id = process.argv.at(-1)
  if (id === 'word') fs.copyFileSync(path.join(dir, 'Field notes – test.docx'), cases.word)
  if (id === 'advanced') fs.copyFileSync(cases.pdf, cases.advanced)
  log('Starting ' + id)
  setTimeout(() => {
    log('TIMEOUT')
    app.exit(1)
  }, 60000)
  create(cases[id] ? { file: cases[id] } : id === 'blank' ? { key: 'slides' } : {})
}
exports.testMessage = async ({ s, m, root, log, send, app }) => {
  if (m.type === 'log') {
    log(m.text)
    return true
  }
  if (m.type === 'capture') {
    const img = await s.win.webContents.capturePage()
    fs.writeFileSync(path.join(root, m.name.replace(/[^a-z0-9]/gi, '') + '.png'), img.toPNG())
    send(s, 'captured')
    return true
  }
  if (m.type === 'finish') {
    log('DONE')
    app.exit(0)
    return true
  }
  return false
}
