import { limit, tooLong } from './report.mjs'

// Browser textarea offsets are always LF-based, including files imported on Windows.
export const normalized = (text) => text.replace(/\r\n?/g, '\n').replace(/\uFFFC/g, ' ')
export async function readDraft(file) {
  if (!/\.(txt|md)$/i.test(file.name)) throw Error('Choose a .txt or .md file.')
  if (file.size > limit * 4 + 3) throw Error(tooLong)
  let text
  try {
    text = normalized(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
  } catch {
    throw Error('Unable to read this file. Save it as UTF-8 text first.')
  }
  if (text.includes('\0')) throw Error('Choose a plain UTF-8 text file.')
  if (text.length > limit) throw Error(tooLong)
  if (!text.trim()) throw Error('The selected file is empty.')
  return text
}
export function previewText(original, range, replacement) {
  if (
    !range ||
    range.start < 0 ||
    range.end <= range.start ||
    range.end > original.length ||
    original.slice(range.start, range.end) !== range.source
  )
    throw Error('The text has changed. Select the passage again.')
  const revised = original.slice(0, range.start) + replacement + original.slice(range.end)
  if (revised.length > limit) throw Error(tooLong)
  return revised
}
export function movement(before, after) {
  // Compare the weighted margins before conversion to the rounded 1–99 scale.
  const changes = after.contributions.map((x, i) => x - before.contributions[i])
  const largest = Math.max(...changes.map(Math.abs))
  if (largest <= 1e-10) return 'No measurable change to the three signals.'
  const i = changes.findIndex((x) => Math.abs(x) === largest)
  return (
    ['Wording', 'Style', 'Rhythm'][i] +
    ' moved the underlying signal ' +
    (changes[i] > 0 ? 'up' : 'down') +
    ' most.'
  )
}
