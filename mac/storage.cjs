// File policy is kept separate from Electron so unit tests can exercise it with synthetic files.
const fs = require('node:fs')
const path = require('node:path')
const { createHash, randomUUID } = require('node:crypto')
const max = 64 * 1024 * 1024
function hash(data) {
  return createHash('sha256').update(data).digest('hex')
}
function format(file) {
  const ext = path.extname(file).slice(1).toLowerCase()
  if (!['docx', 'pptx', 'pdf'].includes(ext)) throw Error('Choose a DOCX, PPTX or PDF file.')
  return ext
}
function check(b, ext) {
  if (!Buffer.isBuffer(b) || b.length > max || b.length < 8)
    throw Error('Empty or invalid file, or larger than 64 MB.')
  if (ext === 'pdf') {
    if (!b.subarray(0, 1024).includes('%PDF-')) throw Error('Invalid PDF header.')
    return
  }
  // Inspect the ZIP directory without inflating the document in the privileged process.
  const end = b.lastIndexOf(Buffer.from('504b0506', 'hex'))
  if (
    end < 0 ||
    end + 22 > b.length ||
    end + 22 + b.readUInt16LE(end + 20) !== b.length ||
    b.readUInt32LE(0) !== 0x04034b50
  )
    throw Error('Choose an ordinary, unencrypted Office document.')
  const count = b.readUInt16LE(end + 10),
    names = new Set()
  let at = b.readUInt32LE(end + 16),
    total = 0
  if (
    count > 12000 ||
    at + b.readUInt32LE(end + 12) !== end ||
    b.readUInt32LE(end + 4) !== 0 ||
    b.readUInt16LE(end + 8) !== count
  )
    throw Error('Unsupported ZIP directory.')
  for (let n = 0; n < count; n++) {
    if (at + 46 > end || b.readUInt32LE(at) !== 0x02014b50) throw Error('Broken ZIP directory.')
    const len = b.readUInt16LE(at + 28),
      name = b.toString('utf8', at + 46, at + 46 + len)
    const bytes = b.readUInt32LE(at + 24),
      start = b.readUInt32LE(at + 42)
    total += bytes
    if (total > 384 * 1024 * 1024 || bytes > 128 * 1024 * 1024) throw Error('Too large when unpacked.')
    if (
      b.readUInt16LE(at + 8) & 1 ||
      ![0, 8].includes(b.readUInt16LE(at + 10)) ||
      start + 30 > at ||
      b.readUInt32LE(start) !== 0x04034b50 ||
      b.readUInt16LE(start + 26) !== len ||
      !b.subarray(start + 30, start + 30 + len).equals(b.subarray(at + 46, at + 46 + len))
    )
      throw Error('Invalid or encrypted Office archive.')
    if (
      !name ||
      names.has(name) ||
      /^(?:\/)|[\x00\\:]|(?:^|\/)\.\.(?:\/|$)|vbaProject\.bin$|(?:^|\/)activeX\/|(?:^|\/)_xmlsignatures\//i.test(
        name
      )
    )
      throw Error('Unsupported Office content or unsafe part name.')
    names.add(name)
    at += 46 + len + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32)
  }
  if (
    at !== end ||
    !names.has('[Content_Types].xml') ||
    !names.has(ext === 'pptx' ? 'ppt/presentation.xml' : 'word/document.xml')
  )
    throw Error('The contents do not match the document type.')
}
function read(file, limit = max) {
  const stat = fs.lstatSync(file)
  if (!stat.isFile() || stat.size > limit)
    throw Error('Choose a regular, local file within the size limit.')
  return fs.readFileSync(file)
}
function atomic(file, data, expected) {
  // Write in the destination folder, then compare once more just before the rename.
  const tmp = path.join(path.dirname(file), '.folio-' + randomUUID() + '.tmp')
  try {
    fs.writeFileSync(tmp, data, { flag: 'wx', mode: 0o600, flush: true })
    if (expected !== undefined) {
      const now = fs.existsSync(file) ? hash(read(file)) : null
      if (expected !== now) throw Error('The destination changed during save. Use Save As.')
    }
    fs.renameSync(tmp, file)
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
  }
}
function safe(name) {
  return (
    path
      .parse(name)
      .name.replace(/[^ \p{L}\p{N}_.()-]/gu, '_')
      .slice(0, 55) || 'Untitled'
  )
}
function entries(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile() && /\.(pdf|docx|pptx)$/i.test(f.name))
    .map((f) => path.join(dir, f.name))
    .sort()
    .reverse()
}
function backup(dir, file, data) {
  const key = '__' + hash(file).slice(0, 10) + '__'
  atomic(path.join(dir, Date.now() + key + safe(file) + '.' + format(file)), data)
  let n = 0
  entries(dir).forEach((f, i) => {
    if ((path.basename(f).includes(key) && ++n > 5) || i >= 100) fs.rmSync(f, { force: true })
  })
}
module.exports = { hash, max, format, check, read, atomic, safe, entries, backup }
