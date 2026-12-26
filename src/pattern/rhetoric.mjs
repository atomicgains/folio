// English surface patterns for review. These rules do not infer the author's intentions.
function structureScan(raw, examples = true) {
  const labels = [
    'Three-part lists',
    'Balanced clauses',
    'Contrast frames',
    'Parallel openings',
    'Repeated clause starts',
    'Three short sentences',
    'Paired constructions',
    'Em dashes',
  ]
  const rows = labels.map((label) => ({ label, count: 0, examples: [] }))
  const normal = (t) =>
    t
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/[\u201c\u201d"]/g, '')
      .trim()
  const words = (t) => t.match(/[a-z]+(?:'[a-z]+)*/g) || []
  const ranged = (a, b) => Math.min(a, b) / Math.max(1, a, b)
  const mark = (i, part, num = 1) => {
    const r = rows[i]
    r.count += num
    if (examples)
      r.examples.push({ start: part.start, end: part.end, text: raw.slice(part.start, part.end) })
  }
  const sentences = []
  const re = /[^.!?\r\n]+[.!?]*/g
  let n = 0
  for (const match of raw.matchAll(re)) {
    const s = match[0].trim(),
      start = match.index + match[0].indexOf(s)
    if (!s) continue
    const t = normal(s)
        .replace(/^[^a-z0-9]+/, '')
        .trim(),
      w = words(t),
      size = w.length
    const rec = { t, w, size, start, end: start + s.length }
    const dash = (s.match(/—/g) || []).length
    if (dash) {
      rows[7].count += dash
      // Keep offsets for each mark, without allocating a context string per dash.
      if (examples)
        for (const hit of s.matchAll(/—/g)) {
          const at = start + hit.index
          rows[7].examples.push({
            start: at,
            end: at + 1,
            text: '—',
            spot: Math.min(hit.index, 155),
            after: Math.min(rec.end - at - 1, 155),
          })
        }
    }
    n += size
    if (!size) continue
    sentences.push(rec)
    if (size > 300 || s.length > 4000) continue
    const groups = t.replace(/(\d),(?=\d)/g, '$1').split(/[:;—]/)
    for (const group of groups) {
      const parts = group
        .trim()
        .split(',')
        .map((x) => x.trim())
      if (
        !group.includes(',') ||
        /^(?:for example|recently|meanwhile|then|later|today|first|in |with |during |on |at |before |after |as |if |once |when |although |while |whenever |unless |because )\b/.test(
          group.trim()
        )
      )
        continue
      let b = '',
        c = ''
      if (parts.length === 3 && /^(?:and|or|nor)\s+/.test(parts[2])) {
        b = parts[1]
        c = parts[2].replace(/^\S+\s+/, '')
      } else if (parts.length === 2) {
        const tail = parts[1].split(/\s+(?:and|or|nor)\s+/)
        if (tail.length === 2) [b, c] = tail
      }
      const nb = words(b).length,
        nc = words(c).length
      if (
        nb &&
        nc &&
        Math.max(nb, nc) <= 10 &&
        ranged(nb, nc) >= 0.33 &&
        words(parts[0]).length &&
        (parts.length === 3 || (nb <= 5 && nc <= 7 && words(parts[0]).length <= 14)) &&
        !/^(?:with|by|for|since|because|as|including|such as|before|after|where|whenever|although|while|unless|if|leading to)\b/.test(
          b
        ) &&
        !/^(?:whenever|because|which|who|if|they|he|she|it|you|we|i)\b/.test(c) &&
        !/^(?:if|when|although|while|before|after|once|unless|as soon as|because)\b/.test(parts[0]) &&
        !/^(?:but|and|or|so|yet|which|who|that|then|if|when|you|i|he|she|we|they|it)\b/.test(b)
      ) {
        mark(0, rec)
        break
      }
    }
    const halves = t.split(/\s*(?:;|—|,\s+(?:and|but|yet|while|whereas)\s+|\s+(?:but|whereas)\s+)\s*/)
    if (halves.length === 2 && !(halves[0].includes(',') && /,\s+and\b/.test(t))) {
      const [a, b] = halves.map((x) => words(x).length)
      if (Math.min(a, b) >= 4 && ranged(a, b) >= 0.8) mark(1, rec)
    }
    const prev = sentences.at(-2)
    const shift =
      prev &&
      /\b(?:isn't|aren't|wasn't|weren't|don't|doesn't|is not|are not|not about|not a|never)\b/.test(
        prev.t
      ) &&
      /^(?:it(?:'s| is)|they(?:'re| are)|that(?:'s| is)|you (?:do|need|want)|instead|rather|we (?:do|need|want)|the (?:point|goal|answer|key) is)\b/.test(
        t
      )
    if (shift) mark(2, { start: prev.start, end: rec.end })
    else if (
      /\b(?:not(?! only\b)|isn't|aren't|wasn't|don't|doesn't|never|less)\b.{1,125}?\b(?:but|instead|rather|more about)\b|[,;—]\s*not (?!only\b|just\b)\w|\b(?:rather than|instead of)\b/.test(
        t
      )
    )
      mark(2, rec)
    if (
      /\b(?:not (?:only|just)\b.{2,130}?\bbut\b|both\b.{2,90}?\band\b|either\b.{2,90}?\bor\b|neither\b.{2,90}?\bnor\b|the more\b.{2,130}?\bthe (?:less|more|better|easier)\b|whether\b.{2,90}?\bor\b)/.test(
        t
      )
    )
      mark(6, rec)
    const clauses = t
      .split(/[,;:—]/)
      .map((p) => words(p.replace(/^\s*(?:and|or|but)\s+/, '')))
      .filter((a) => a.length >= 2)
    const seen = new Set()
    for (const a of clauses) {
      const key = a[0] + ' ' + a[1]
      if (seen.has(key)) {
        mark(4, rec)
        break
      }
      seen.add(key)
    }
  }
  function shape(w) {
    if (/^(?:they|you|i|he|she|it|we)$/.test(w)) return '$P'
    if (/^(?:this|that|the|a|an|my|your|our|his|her|their|each|every)$/.test(w)) return '$D'
    if (
      /^(?:has|have|had|is|was|are|were|will|must|can|would|could|should|did|do|does|may|might)$/.test(w)
    )
      return '$V'
    if (
      /^(?:but|and|on|for|as|when|if|with|because|in|at|to|by|of|from|so|not|or|without|out|about|into)$/.test(
        w
      )
    )
      return w
    if (w.length > 4 && w.endsWith('ing')) return '$G'
    if (w.length > 4 && w.endsWith('ed')) return '$T'
    return '*'
  }
  let shortRun = 0
  for (let i = 0; i < sentences.length; i++) {
    const r = sentences[i],
      p = sentences[i - 1]
    const a = r.w,
      b = p?.w
    shortRun = r.size <= 7 && /[.!?]$/.test(r.t) ? shortRun + 1 : 0
    if (shortRun === 3) {
      mark(5, { start: sentences[i - 2].start, end: r.end })
      shortRun = 0
    }
    if (!p || Math.min(r.size, p.size) < 3) continue
    const exact = a[0] === b[0] && a[1] === b[1]
    let structural = false
    if (ranged(r.size, p.size) >= 0.65 && Math.min(r.size, p.size) >= 4) {
      const u = a.slice(0, 4).map(shape),
        v = b.slice(0, 4).map(shape)
      structural =
        u.filter((w) => w !== '*').length >= 2 &&
        u.every((w, k) => v[k] === w) &&
        (a[0] === b[0] || a[1] === b[1] || a[2] === b[2] || a[3] === b[3])
    }
    if (exact || structural) mark(3, { start: p.start, end: r.end })
  }
  return { rows, n, sentences: sentences.length }
}
export default structureScan
