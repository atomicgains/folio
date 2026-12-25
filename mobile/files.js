// Never use a supplied filename as a URL, path, HTML, or an IndexedDB key.
export const formats = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pdf: 'application/pdf',
  txt: 'text/plain',
  png: 'image/png',
}
export const limit = 24 * 1024 * 1024
export function extension(name) {
  const ext = /\.(docx|pptx|pdf)$/i.exec(name)?.[1].toLowerCase()
  if (!ext) throw Error('Choose a DOCX, PDF or PPTX file.')
  return ext
}
export function titleOf(name) {
  return (
    name
      .replace(/\.(docx|pptx|pdf|txt|png)$/i, '')
      .replace(/[\/\\:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '')
      .trim()
      .slice(0, 110) || 'Untitled'
  )
}
// Bound both compressed and expanded sizes before a layout engine opens a file.
// Inspect names in the central directory and the corresponding local headers.
export function validate(data, ext) {
  if (data.byteLength < 8 || data.byteLength > limit)
    throw Error('Choose a file up to 24 MB. Empty files cannot be opened.')
  const decode = new TextDecoder()
  if (ext === 'pdf') {
    if (!decode.decode(data.subarray(0, 1024)).includes('%PDF-'))
      throw Error('This file does not have a PDF header.')
    return
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const u16 = (i) => view.getUint16(i, true),
    u32 = (i) => view.getUint32(i, true)
  const bad = () => {
    throw Error('Choose a valid, unencrypted DOCX or PPTX file without macros or digital signatures.')
  }
  let end = data.length - 22
  while (end >= 0 && end >= data.length - 65557 && u32(end) !== 0x06054b50) end--
  if (
    end < 0 ||
    end < data.length - 65557 ||
    u32(0) !== 0x04034b50 ||
    end + 22 + u16(end + 20) !== data.length ||
    u32(end + 4) !== 0
  )
    bad()
  const count = u16(end + 10),
    names = new Set()
  let i = u32(end + 16),
    total = 0
  if (count > 6500 || i + u32(end + 12) !== end || u16(end + 8) !== count) bad()
  for (let item = 0; item < count; item++) {
    if (i + 46 > end || u32(i) !== 0x02014b50) bad()
    const start = u32(i + 42),
      len = u16(i + 28),
      expanded = u32(i + 24),
      name = decode.decode(data.subarray(i + 46, i + 46 + len))
    if (
      !name ||
      names.has(name) ||
      /(^\/|[\0\\:]|(?:^|\/)\.\.?(?:\/|$)|vbaProject\.bin$|(?:^|\/)(?:activeX|_xmlsignatures)\/)/i.test(
        name
      )
    )
      bad()
    names.add(name)
    if (
      u16(i + 8) & 1 ||
      ![0, 8].includes(u16(i + 10)) ||
      start + 30 > i ||
      u32(start) !== 0x04034b50 ||
      u16(start + 26) !== len ||
      u16(start + 6) & 1 ||
      u16(start + 8) !== u16(i + 10) ||
      start + 30 + len + u16(start + 28) + u32(i + 20) > i ||
      decode.decode(data.subarray(start + 30, start + 30 + len)) !== name
    )
      bad()
    total += expanded
    if (total > 112 * 1024 * 1024 || expanded > 40 * 1024 * 1024)
      throw Error('This file is too large when unpacked. Try the desktop app.')
    i += 46 + len + u16(i + 30) + u16(i + 32)
  }
  if (
    i !== end ||
    !names.has('[Content_Types].xml') ||
    !names.has(ext === 'docx' ? 'word/document.xml' : 'ppt/presentation.xml')
  )
    bad()
}
export function download(file) {
  const link = document.createElement('a'),
    url = URL.createObjectURL(file)
  link.href = url
  link.download = file.name
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
