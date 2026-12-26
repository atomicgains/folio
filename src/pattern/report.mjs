import wordingOptions from './wording.mjs'
import makeChecker from './engine.mjs'
import structureScan from './rhetoric.mjs'
import findCues from './ending.mjs'

export const limit = 160000
export const tooLong =
  'Pattern Check accepts up to 160,000 characters. Select a shorter passage or paste a section.'
export function createReport(model) {
  const checker = makeChecker(model)
  return (text, preview = false) => {
    if (text.length > limit) throw Error(tooLong)
    if (preview) return checker.check(text, false)
    const result = checker.check(text)
    // Run the independent copy-editing rules even on short passages.
    // Keep their findings out of the model's inputs and its numerical score.
    const notes = findCues(text)
    const structure = structureScan(text)
    const suggestions = wordingOptions(text, result, notes, structure)
    return { ...result, structure, notes, suggestions }
  }
}

// Retain source offsets only for the current dialog so a Word match can be
// selected in the editor without a case-insensitive search or clipboard access.
export async function collect(blocks, signal) {
  const pieces = [],
    ranges = []
  let size = 0
  for await (const block of blocks) {
    signal.throwIfAborted()
    // Match textarea line endings. A Word image occupies one position, so
    // use one space to hide its object marker without shifting later offsets.
    const content = block.text?.replace(/\r\n?/g, '\n').replace(/\uFFFC/g, ' ')
    if (!content?.trim()) continue
    if (size) size++
    if (size + content.length > limit) throw Error(tooLong)
    ranges.push({ ...block, text: content, start: size, end: size + content.length })
    pieces.push(content)
    size += content.length
    if (ranges.length % 400 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return { text: pieces.join('\n'), ranges }
}

export function locate(ranges, start, end) {
  const r = ranges.find((part) => part.end > start && part.start < end)
  if (!r) return null
  return {
    location: r.location,
    go: r.select && (() => r.select(Math.max(0, start - r.start), Math.min(end, r.end) - r.start)),
  }
}

// This is an allowlist. Do not put excerpts, matched phrases, document names,
// file paths or pasted drafts on the clipboard when exporting a score.
export function summary(r) {
  if (r.score == null) return ''
  return [
    'Pattern Check 3.3 · ' + r.n + ' counted words',
    r.band + ' · ' + r.score + ' on a 1–99 scale',
    'Wording ' + r.lex + ' · Style ' + r.style + ' · Rhythm ' + r.rhythm,
    ...r.sections.map(
      (part, i) => 'Passage ' + (i + 1) + ' · ' + part.n + ' words · ' + (part.score ?? 'Unscored')
    ),
    ...r.structure.rows.map((row) => row.label + ' · ' + row.count),
    'Resemblance to AI writing patterns only. This cannot identify an author.',
  ].join('\n')
}
