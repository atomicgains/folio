// One active trie path per possible start word. This counts nested phrases
// independently without searching the document once for every dictionary entry.
export const normalize = (s) => s.toLowerCase().replace(/[’‘ʼ]/gu, "'").replace(/[‐‑]/gu, '-')
export function compilePhrases(list) {
  const root = new Map()
  const keys = new Set()
  for (const text of list) {
    const key = normalize(text.trim()).replace(/\s+/gu, ' ')
    if (!key || keys.has(key)) continue
    keys.add(key)
    let node = root
    const words = key.split(' ')
    for (const word of words) {
      if (!node.has(word)) node.set(word, new Map())
      node = node.get(word)
    }
    node.match = { text, length: words.length }
  }
  return { root, size: keys.size }
}

// Keep source offsets in UTF-16, the same units as the editor. Punctuation
// breaks a phrase. A line wrap in one passage is ordinary whitespace.
const tokens = /(?:https?:\/\/|www\.)\S+|[\p{L}\p{M}\p{N}_]+(?:['’‘\-‐‑][\p{L}\p{M}\p{N}_]+)*/giu
const pause = () => new Promise((resolve) => setTimeout(resolve, 0))
export async function analyze(index, passages, signal) {
  const found = new Map()
  let total = 0,
    checked = 0,
    hasText = false,
    start = performance.now()
  for await (const block of passages) {
    if (signal?.aborted) return null
    const { text, location, select } = block
    let active = [],
      end = 0
    for (const m of text.matchAll(tokens)) {
      hasText = true
      if (active.length && /\S/u.test(text.slice(end, m.index))) active = []
      end = m.index + m[0].length
      if (text[m.index - 1] === '@' || text[end] === '@') {
        active = []
        continue
      }
      const key = normalize(m[0])
      active.push({ node: index.root, from: m.index })
      const next = []
      for (const { node, from } of active) {
        const child = node.get(key)
        if (!child) continue
        if (child.size) next.push({ node: child, from })
        if (!child.match) continue
        const phrase = child.match
        if (!found.has(phrase)) found.set(phrase, { ...phrase, count: 0, examples: [] })
        const row = found.get(phrase)
        row.count++
        total++
        // Only examples are capped. Counts include the whole file. Keep short
        // excerpts, never every PDF page or all offsets in a large manuscript.
        if (row.examples.length < 12) {
          row.examples.push({
            location,
            from,
            to: end,
            select,
            before: (from > 57 ? '…' : '') + text.slice(Math.max(0, from - 57), from),
            match: text.slice(from, Math.min(end, from + 120)),
            after: text.slice(end, end + 65) + (text.length - end > 65 ? '…' : ''),
          })
        }
      }
      active = next
      if (++checked % 1024 === 0 && performance.now() - start > 12) {
        await pause()
        if (signal?.aborted) return null
        start = performance.now()
      }
    }
    if (performance.now() - start > 12) {
      await pause()
      start = performance.now()
    }
  }
  return { rows: [...found.values()], total, hasText }
}

export function groupRows(rows, filter, byName) {
  const groups = [[], [], [], [], []]
  const query = normalize(filter.trim()).replace(/\s+/gu, ' ')
  for (const row of rows) {
    if (normalize(row.text).includes(query)) groups[Math.min(row.length, 5) - 1].push(row)
  }
  for (const group of groups) {
    group.sort((a, b) => (!byName && b.count - a.count) || a.text.localeCompare(b.text, 'en'))
  }
  return groups
}

// Counts only. The clipboard never receives excerpts or file names.
export function copyTable(groups) {
  return [
    'Words\tPhrase\tUses',
    ...groups.flat().map((r) => [r.length, r.text, r.count].join('\t')),
  ].join('\n')
}
