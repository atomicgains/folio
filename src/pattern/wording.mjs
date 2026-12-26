// Local alternatives are optional. No article is changed until the reader presses Apply.
export default function wordingOptions(text, result, editingCues, scan) {
  const items = [],
    seen = new Set()
  const push = (start, end, category, explanation, suggestion = null) => {
    if (end <= start || start < 0 || end > text.length || seen.has(start + '-' + end)) return
    seen.add(start + '-' + end)
    items.push({ start, end, category, explanation, suggestion, source: text.slice(start, end) })
  }
  const cap =
    /(?:^|[.!?\n]\s*)([ \t]*(?:the|a|an|this|these|our|your|his|her|their|its|my)\s+[^\n.!?,;:]{1,82}?)(?:,\s+|\.\s+)((?:shown|pictured|photographed|seen)\s+(?:here|above|below|in|on|at|with|from|next to)\b[^\n.!?]{0,125})([.!?]|$)/gim
  for (const m of text.matchAll(cap)) {
    const subject = m[1].trim(),
      tail = m[2]
    if (
      /\b(?:is|are|was|were|am|be|being|has|have|had|do|does|did|will|can|should|looks?|comes?|seems?|says?|shows?|wears?|fits?|wants?|likes?|makes?|uses?|needs?|works?|wear|make|see|saw|feel|feels|bought|wore|can|that|who|which)\b/i.test(
        subject
      ) ||
      /\b\w+(?:ed|ing)$/i.test(subject)
    )
      continue
    const start = m.index + m[0].indexOf(subject)
    const plural =
      /^(?:these|those)\b/i.test(subject) ||
      (/\b(?:people|children|men|women|feet|shoes|boots|trainers|trousers|clothes|[a-z]{2,}s)$/i.test(
        subject
      ) &&
        !/(?:ss|us|is)$/i.test(subject))
    const full = subject + (plural ? ' are ' : ' is ') + tail[0].toLowerCase() + tail.slice(1) + m[3]
    push(
      start,
      m.index + m[0].length,
      'Caption fragment',
      'A caption can be a fragment. In running prose, add a verb to connect the description to its subject. Check singular or plural.',
      full
    )
  }
  for (const cue of editingCues) {
    const i = cue.focus,
      j = i + cue.word.length
    if (cue.proposal)
      push(
        i,
        j,
        'Condensed description',
        'A relative clause can make the description easier to follow.',
        cue.proposal
      )
    else if (cue.word.toLowerCase() === 'praise' && /\b(?:dog|puppy)\b/i.test(cue.text))
      push(
        i,
        j,
        'Clipped instruction',
        'Say who receives the praise. Choose the wording that fits the surrounding pronouns.',
        cue.word + ' your dog'
      )
    else
      push(
        cue.start,
        cue.end,
        'Clipped instruction',
        'Check whether the reader can tell whom or what the instruction refers to.'
      )
  }
  for (const m of text.matchAll(/\b([a-z]{3,})\.([A-Z][a-z]{2,})\b/g)) {
    const start = m.index + m[1].length
    push(
      start,
      start + 2,
      'Possible missing space',
      'Two sentences may have run together when pasted. Keep website addresses and names intact.',
      '. ' + m[2][0]
    )
  }
  for (const m of text.matchAll(
    /\b(?:[Ii]t(?:’s|'s| is) (?:important|worthwhile) to (?:note|remember) that|[Ii]t(?:’s|'s| is) worth (?:remembering|noting) that|[Aa]t the end of the day,|[Ii]n conclusion,)[ \t]+([a-z])[^.?!\n]{12,300}[.?!]/g
  )) {
    const cut = m[0].search(/[ \t]+[a-z][^ \t]*/)
    const after = m[0].replace(/^.*?(?: that|,)[ \t]+/, '')
    if (cut >= 0)
      push(
        m.index,
        m.index + m[0].length,
        'Long lead-in',
        'Check that starting with the main point keeps the same meaning and emphasis.',
        after[0].toUpperCase() + after.slice(1)
      )
  }
  for (const r of scan.rows.filter((r) => r.count > 1)) {
    const slots = new Set()
    let lastLineEnd = -1
    for (const ex of r.examples) {
      if (ex.spot != null && ex.start < lastLineEnd) continue
      const start = ex.spot != null ? Math.max(0, text.lastIndexOf('\n', ex.start) + 1) : ex.start
      if (slots.has(start)) continue
      slots.add(start)
      const stop = ex.spot != null ? text.indexOf('\n', ex.end) : ex.end
      if (ex.spot != null) lastLineEnd = stop < 0 ? text.length : stop
      push(
        start,
        stop < 0 ? text.length : stop,
        r.label,
        'This structure recurs. Keep it if it helps the reader. Try an alternative only if it sounds mechanical.'
      )
    }
  }
  const terms = (result.up || []).map((x) => x.term)
  const raw = (t) =>
    t
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .match(/[a-z]+(?:'[a-z]+)*|[.,?!:;()-]/g) || []
  for (const m of text.matchAll(/[^.!?\n]+[.!?]*/g)) {
    const s = m[0].trim()
    if (s.length < 12 || s.length > 900) continue
    const words = raw(s),
      keys = new Set(words.slice(1).map((a, i) => words[i] + ' ' + a))
    const found = terms.filter((k) => keys.has(k))
    if (!found.length) continue
    const start = m.index + m[0].indexOf(s)
    push(
      start,
      start + s.length,
      'Word-pair signal',
      'Contains ' +
        found.map((k) => '“' + k + '”').join(' and ') +
        '. These pairs raised the word signal across the article. They are common in human writing too. Try a clearer version of the sentence.'
    )
  }
  for (const p of (result.sections || [])
    .filter((s) => s.score >= 70)
    .sort((a, b) => b.score - a.score)) {
    const pos = p.start + text.slice(p.start, p.end).indexOf(p.text)
    push(
      pos,
      pos + p.text.length,
      'Passage · score ' + p.score,
      'Read this passage in context. It may include a boundary in the middle of a sentence. A passage score does not measure how much removing it would change the complete article.'
    )
  }
  return items
}
