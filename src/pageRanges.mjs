// Public page numbers are one-based. EmbedPDF takes zero-based indexes.
export function pageList(input, total) {
  const pages = new Set()
  if (input.length > 2048) throw Error('Use a shorter list of pages.')
  for (const part of input.split(',')) {
    const match = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/)
    if (!match) throw Error('Enter page numbers or ranges, such as 1, 3-5.')
    const first = Number(match[1]),
      last = Number(match[2] || match[1])
    if (first < 1 || last > total || last < first)
      throw Error('Choose pages between 1 and ' + total + ' in ascending ranges.')
    for (let n = first; n <= last; n++) pages.add(n - 1)
  }
  return Array.from(pages)
}
export function partsOf(total, interval, before) {
  const starts = [0]
  if (before.trim()) {
    starts.push(
      ...pageList(before, total)
        .filter((n) => n > 0)
        .sort((a, b) => a - b)
    )
  } else {
    if (!Number.isInteger(interval) || interval < 1)
      throw Error('Choose a whole number of pages per file.')
    if (Math.ceil(total / interval) > 100)
      throw Error('Choose larger groups for a maximum of 100 files.')
    for (let n = interval; n < total; n += interval) starts.push(n)
  }
  if (starts.length < 2 || starts.length > 100)
    throw Error('Choose split points that make between 2 and 100 files.')
  return starts.map((first, i) =>
    Array.from({ length: (starts[i + 1] ?? total) - first }, (_, j) => first + j)
  )
}
