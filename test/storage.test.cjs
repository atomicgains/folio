const test = require('node:test')
const assert = require('node:assert/strict')
const { zipSync, strToU8, unzipSync, strFromU8 } = require('fflate')
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path')
const { format, check, hash, read, atomic, backup, entries } = require('../mac/storage.cjs')
const part = strToU8('<xml/>')
function office(extra = {}) {
  return Buffer.from(zipSync({ '[Content_Types].xml': part, 'ppt/presentation.xml': part, ...extra }))
}
function scratch(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'folio-check-'))
  t.after(() => {
    for (const file of fs.readdirSync(folder)) fs.unlinkSync(path.join(folder, file))
    fs.rmdirSync(folder)
  })
  return folder
}
test('supported extensions and file types agree', () => {
  assert.equal(format('Roadmap.PPTX'), 'pptx')
  assert.equal(format('Design.PdF'), 'pdf')
  assert.throws(() => format('draft.docm'))
  assert.throws(() => format('report.pdf.exe'))
  check(office(), 'pptx')
  assert.throws(() => check(office(), 'docx'))
  assert.throws(() => check(office(), 'pdf'))
  check(Buffer.from('%PDF-1.7\n%%EOF'), 'pdf')
})
test('unsafe, active and signed Office parts are refused', () => {
  for (const name of [
    '../outside.xml',
    'ppt/../unsafe.xml',
    'ppt/vbaProject.bin',
    'ppt/activeX/control.xml',
    '_xmlsignatures/sig1.xml',
    'ppt\\bad.xml',
    '/root.xml',
  ])
    assert.throws(() => check(office({ [name]: part }), 'pptx'), name)
})
test('truncated or inconsistent ZIP and large expanded sizes are refused', () => {
  const original = office()
  assert.throws(() => check(original.subarray(0, original.length - 7), 'pptx'))
  const changed = Buffer.from(original)
  const header = changed.indexOf(Buffer.from('504b0102', 'hex'))
  changed.writeUInt32LE(140 * 1024 * 1024, header + 24)
  assert.throws(() => check(changed, 'pptx'), /large when unpacked/)
})
test('conflicting saves preserve outside changes and leave no temporary files', (t) => {
  const dir = scratch(t),
    dest = path.join(dir, 'sample.docx')
  atomic(dest, 'first', null)
  const base = hash(read(dest))
  atomic(dest, 'new', base)
  assert.throws(() => atomic(dest, 'stale', base), /changed during save/)
  assert.equal(read(dest).toString(), 'new')
  assert.deepEqual(fs.readdirSync(dir), ['sample.docx'])
  assert.throws(() => read(dest, 2))
})
test('version limits preserve unrelated files', async (t) => {
  const dir = scratch(t)
  fs.writeFileSync(path.join(dir, 'leave.txt'), 'other')
  for (let i = 0; i < 7; i++) {
    backup(dir, 'one.pdf', Buffer.from('v' + i))
    await new Promise((resolve) => setTimeout(resolve, 4))
  }
  backup(dir, 'two.pptx', Buffer.from('another deck'))
  assert.equal(entries(dir).length, 6)
  assert.equal(entries(dir).filter((f) => f.endsWith('.pdf')).length, 5)
  assert.equal(fs.readFileSync(path.join(dir, 'leave.txt'), 'utf8'), 'other')
})
test('all starter documents pass the native file checks', () => {
  for (const file of [
    'brief.docx',
    'blank.docx',
    'letter.docx',
    'meeting.docx',
    'resume.docx',
    'slides.pptx',
    'pitch.pptx',
  ]) {
    const bytes = fs.readFileSync('build/assets/' + file)
    check(bytes, format(file))
    if (!file.endsWith('.pptx')) continue
    const zip = unzipSync(bytes)
    for (const [name, content] of Object.entries(zip)) {
      if (!/^ppt\/slides\/slide\d+\.xml$/.test(name)) continue
      const ids = [...strFromU8(content).matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1])
      assert.equal(new Set(ids).size, ids.length, 'unique shape IDs in ' + name)
    }
  }
})
test('public renderer is isolated and all generated scripts are local', () => {
  const html = fs.readFileSync('src/index.html', 'utf8')
  assert.match(html, /default-src 'none'/)
  assert.match(html, /object-src 'none'/)
  assert.doesNotMatch(html, /unsafe-eval' '/)
  assert.doesNotMatch(html, /https?:\/\//)
  const host = fs.readFileSync('mac/main.cjs', 'utf8')
  for (const flag of [
    'contextIsolation: true',
    'sandbox: true',
    'nodeIntegration: false',
    'webSecurity: true',
    'webviewTag: false',
    'event.senderFrame !== event.sender.mainFrame',
  ])
    assert.ok(host.includes(flag), flag)
})
