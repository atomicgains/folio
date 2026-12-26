/* Pattern Check 3 | Local scoring engine. No remote services.
 * MODEL is the exported file of numeric weights. Each entry = [IDF, coefficient].
 * Word/punctuation features and abstract word patterns share the same tokens.
 */
// Calculate writing statistics independently of page layout or document length.
function rhythm(ts, common) {
  const words = ts.filter((t) => /^[a-z]/.test(t)),
    n = words.length || 1
  const count = new Map(),
    marks = new Map(),
    first = new Map(),
    last = new Map()
  const inc = (m, k) => m.set(k, (m.get(k) || 0) + 1)
  const sum = (a) => a.reduce((x, y) => x + y, 0)
  const avg = (a) => sum(a) / (a.length || 1)
  const sd = (a) => {
    const u = avg(a)
    return Math.sqrt(avg(a.map((v) => (v - u) ** 2)))
  }
  const ratio = (a, fn) => a.filter(fn).length / (a.length || 1)
  const out = [],
    lengths = [],
    clauses = [],
    commonRates = [],
    commas = [],
    wl = [],
    newTerms = [],
    sames = [],
    starts = []
  let sent = [],
    clause = 0,
    comma = 0,
    known = 0,
    prev = null,
    content = new Set(),
    seen = new Set(),
    repeat = 0
  function finishClause() {
    if (clause) clauses.push(clause)
    clause = 0
  }
  function finish() {
    finishClause()
    if (!sent.length) return
    lengths.push(sent.length)
    inc(first, sent[0])
    inc(last, sent[sent.length - 1])
    starts.push(sent[0])
    commas.push(comma)
    commonRates.push(known / sent.length)
    wl.push(avg(sent.map((x) => x.length)))
    if (prev && content.size) sames.push(ratio([...content], (w) => prev.has(w)))
    if (content.size) newTerms.push(ratio([...content], (w) => !seen.has(w)))
    for (const w of content) seen.add(w)
    prev = content
    content = new Set()
    sent = []
    comma = known = 0
  }
  let before = ''
  for (const t of ts) {
    if (/^[a-z]/.test(t)) {
      if (t === before) repeat++
      inc(count, t)
      sent.push(t)
      clause++
      if (common.has(t)) known++
      else content.add(t)
    } else {
      inc(marks, t)
      if (t === ',') comma++
      if ('.?!'.includes(t)) finish()
      else if (',;:-'.includes(t)) finishClause()
    }
    before = t
  }
  finish()
  for (const w of [lengths, clauses, words.map((w) => w.length)]) {
    const mu = avg(w),
      s = sd(w)
    out.push(mu, s, s / (mu || 1), avg(w.slice(1).map((x, i) => Math.abs(x - w[i]))) / (mu || 1))
    const sorted = w.slice().sort((a, b) => a - b)
    for (const f of [0.1, 0.5, 0.9]) out.push(sorted[Math.floor(sorted.length * f)] || 0)
  }
  out.push(
    ratio(lengths, (l) => l <= 5),
    ratio(lengths, (l) => l >= 28),
    ratio(clauses, (l) => l < 4),
    ratio(clauses, (l) => l > 15)
  )
  out.push(
    sd(wl),
    avg(commas),
    sd(commas),
    ratio(commas, (l) => l > 1),
    avg(commonRates),
    sd(commonRates),
    avg(sames),
    avg(newTerms),
    sd(newTerms)
  )
  for (const m of [count, first, last]) {
    const v = [...m.values()].sort((a, b) => b - a),
      total = sum(v) || 1
    out.push(
      (v[0] || 0) / total,
      sum(v.slice(0, 5)) / total,
      ratio(v, (l) => l === 1),
      sum(v.map((k) => k * (k - 1))) / (total * Math.max(1, total - 1))
    )
  }
  for (const ch of ['.', ',', '?', '!', ':', ';', '-', '(', '#']) out.push((marks.get(ch) || 0) / n)
  const big = new Set(),
    tri = new Set(),
    forms = new Set()
  let r2 = 0,
    r3 = 0,
    distinct = 0
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    if (i % 50 === 0) forms.clear()
    if (!forms.has(w)) {
      forms.add(w)
      distinct++
    }
    if (i > 0) {
      const p = words[i - 1] + ' ' + w
      if (big.has(p)) r2++
      else big.add(p)
      if (i > 1) {
        const t = words[i - 2] + ' ' + p
        if (tri.has(t)) r3++
        else tri.add(t)
      }
    }
  }
  out.push(
    r2 / n,
    r3 / n,
    distinct / n,
    repeat / n,
    ratio(starts.slice(1), (w, i) => w === starts[i])
  )
  for (const re of [
    /^(i|we|our|my|me|us)$/,
    /^(you|your|yourself)$/,
    /^(they|he|she|her|his|them|their)$/,
    /^(it|this|that|those|these)$/,
    /^(is|am|are|was|were|be|been|being)$/,
    /^(a|an|the)$/,
    /^(and|or|but|so)$/,
    /^(not|no|never|nothing|without)$/,
    /^(can|could|may|might|should|would|will|must)$/,
    /^(if|when|as|while|since|because|unless|before|after|until|whether|although|though)$/,
    /^(than|more|less|most|even|only|just|also|too|very|really|still|then)$/,
    /^(of|by|on|at|in|for|to|from|with|into|out|up|about|over)$/,
    /'/,
    /n't$/,
    /ing$/,
    /ed$/,
    /ly$/,
    /s$/,
    /(?:ion|ment|ness|ity|ance|ence|ism)$/,
    /^(what|why|who|where|how|which)$/,
  ]) {
    out.push(
      ratio(words, (w) => re.test(w)),
      ratio(starts, (w) => re.test(w))
    )
  }
  return out
}

function makeChecker(MODEL) {
  'use strict'
  const common = new Set(MODEL.fun)
  const suffixes = ['ing', 'ed', 'ly', 'ous', 'ive', 'ion', 'ity', 'al', 'er', 'es', 's']
  const keepWord = /^[a-z]/
  const norm = (s) =>
    s
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/^[ \t]*(?:[-+*•‣]|\d{1,3}[.)]|#{1,6})[ \t]+/gm, '')
      .replace(/[“”„]/g, '"')
      .replace(/[‘’‛]/g, "'")
      .replace(/[–—−]/g, '-')
      .replace(/[_\x60*#~]/g, '')
      .toLowerCase()
  function tokensOf(s) {
    return Array.from(norm(s).matchAll(/[a-z]+(?:'[a-z]+)*|[0-9]+|[.,?!:;()\-]/g), (m) =>
      /^\d/.test(m[0]) ? '#' : m[0]
    )
  }
  function form(w) {
    if (common.has(w) || !keepWord.test(w)) return w
    if (w.length < 4) return '@'
    for (const s of suffixes) if (w.endsWith(s)) return '@' + s
    return w.length <= 6 ? '@' : '@+'
  }
  function branch(ts, model, order, explain = false) {
    const counts = new Map(),
      dict = model.dict
    for (let n = 1; n <= order; n++) {
      for (let i = 0; i <= ts.length - n; i++) {
        const key =
          n === 1 ? ts[i] : n === 2 ? ts[i] + ' ' + ts[i + 1] : ts[i] + ' ' + ts[i + 1] + ' ' + ts[i + 2]
        if (Object.hasOwn(dict, key)) counts.set(key, (counts.get(key) || 0) + 1)
      }
    }
    let ss = 0,
      dot = 0
    const evidence = []
    for (const [key, count] of counts) {
      const [idf, wt] = dict[key],
        v = (1 + Math.log(count)) * idf
      ss += v * v
      dot += wt * v
      if (explain && /[a-z]/.test(key) && key.length > 2 && !key.includes('#') && key.includes(' ')) {
        evidence.push({ term: key, count, impact: wt * v })
      }
    }
    const len = Math.sqrt(ss) || 1
    if (explain) evidence.sort((a, b) => b.impact - a.impact)
    return { margin: model.bias + dot / len, evidence }
  }
  // The rescaled margin indicates resemblance, never a probability of authorship.
  const scale = (x) =>
    Math.max(1, Math.min(99, Math.round(100 / (1 + Math.exp(-2.840690716 * (x + 0.15))))))
  const band = (n) => (n >= 70 ? 'Strong AI signal' : n <= 30 ? 'Weak AI signal' : 'Inconclusive')
  function classify(ts, explain) {
    const a = branch(ts, MODEL.models.lex, 2, explain)
    const b = branch(ts.map(form), MODEL.models.style, 3)
    const features = Float32Array.from(rhythm(ts, common))
    const rhythmModel = MODEL.models.rhythm
    let tempo = rhythmModel.bias
    for (const tree of rhythmModel.trees) {
      let node = tree[0]
      while (Array.isArray(node)) node = tree[features[node[0]] <= node[1] ? node[2] : node[3]]
      tempo += node
    }
    const contributions = [0.56 * a.margin, 0.14 * b.margin, 0.3 * tempo]
    const margin = contributions[0] + contributions[1] + contributions[2]
    const score = scale(margin)
    return {
      score,
      margin,
      contributions,
      band: band(score),
      lex: scale(a.margin),
      style: scale(b.margin),
      rhythm: scale(tempo),
      up: a.evidence.filter((v) => v.impact > 0).slice(0, 4),
      down: a.evidence
        .slice()
        .reverse()
        .filter((v) => v.impact < 0)
        .slice(0, 4),
    }
  }
  function parts(s, n) {
    // Balanced, non-overlapping sections of about 190 words. Avoid a tiny last section.
    const num = Math.max(1, Math.floor(n / 185 + 0.5))
    const words = [...s.matchAll(/[A-Za-z]+(?:['’‘‛][A-Za-z]+)*/g)]
    const limits = [0]
    for (let i = 1; i < num; i++) {
      const want = Math.round((i * words.length) / num)
      let k = want,
        best = 1e9
      for (let j = want - 32; j <= want + 32; j++) {
        if (j <= 0 || !words[j]) continue
        const gap = s.slice(words[j - 1].index + words[j - 1][0].length, words[j].index)
        const cost = Math.abs(j - want) + (gap.includes('\n') ? 0 : /[.!?]/.test(gap) ? 6 : 40)
        if (cost < best) {
          k = j
          best = cost
        }
      }
      if (words[k] && words[k].index > limits[limits.length - 1]) limits.push(words[k].index)
    }
    limits.push(s.length)
    return limits.slice(1).map((end, i) => {
      const start = limits[i]
      const text = s.slice(start, end).trim()
      const tokens = tokensOf(text)
      const size = tokens.filter((t) => keepWord.test(t)).length
      return { start, end, text, n: size, score: size >= 80 ? classify(tokens, false).score : null }
    })
  }
  function check(raw, details = true) {
    if (raw.length > 160000)
      return {
        n: 0,
        score: null,
        reason: 'This document is too long. Split it into sections under 160,000 characters.',
      }
    const ts = tokensOf(raw)
    const words = ts.filter((t) => keepWord.test(t)),
      n = words.length
    const refuse = (reason) => ({ n, score: null, reason })
    if (!raw.trim()) return refuse('Select or paste some English prose to check.')
    const letters = raw.match(/\p{L}/gu) || []
    if (letters.length > 60 && (raw.match(/[a-z]/gi) || []).length / letters.length < 0.76)
      return refuse(
        'This version is designed for English prose. Other languages can give misleading scores.'
      )
    if (n < 80)
      return refuse(
        'Add ' +
          (80 - n) +
          ' more English ' +
          (n === 79 ? 'word' : 'words') +
          ' to reach the 80-word minimum.'
      )
    if (words.filter((w) => common.has(w)).length / n < 0.105)
      return refuse(
        'Too little recognisable English prose. Check the language or remove code and tables.'
      )
    if (new Set(words).size < 22 || (n >= 200 && new Set(words).size < 36))
      return refuse('Too much repeated text for a useful reading. Try a more varied sample.')
    const r = classify(ts, details)
    if (details) r.sections = parts(raw, n)
    return Object.assign({ n }, r)
  }
  return { check, band }
}
export default makeChecker
