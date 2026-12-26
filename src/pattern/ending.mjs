// Independent editorial review. These cues never change the authorship signal.
function findCues(text) {
  const cues = []
  const start =
    /^(?:(?:and|but|then)\s+)?(?:if|when(?:ever)?|once|after|before|unless|until|while|should|as soon as|as long as|every time|any time|the (?:moment|second|instant|minute)|by the time|now that|in case|provided that|immediately after)\b/i
  // Object-taking command verbs. Exclude ordinary short commands like "wait" or "stop".
  const verbs = new Set(
    'praise reward redirect reassure encourage acknowledge recognise recognize reinforce correct support guide thank congratulate comfort forgive remind help invite notify inform remind tell ask explain demonstrate teach show describe repeat practise practice review verify confirm consider address adjust apply remove replace discard cover secure release protect store inspect rinse drain combine mix fold transfer serve arrange insert attach connect upload select save submit record report share update document measure assess improve clean tighten prepare increase reduce avoid maintain monitor check choose recommend'.split(
      ' '
    )
  )
  const blocks = /[^.!?\n\r]+[.!?]*["”’')\]]*/g
  for (const m of text.matchAll(blocks)) {
    const s = m[0].trim()
    const u = s.replace(/^(?:[-•*]|\d+[.)])?\s*["“‘']?/, '')
    const tail = /,\s*([a-z]+)[.!?]+["”’')\]]*$/i.exec(u)
    if (
      !tail ||
      !start.test(u) ||
      !verbs.has(tail[1].toLowerCase()) ||
      u.slice(0, tail.index).trim().split(/\s+/).length < 4
    )
      continue
    const i = m.index + m[0].indexOf(u),
      word = tail[1],
      end = i + u.length
    cues.push({
      type: 'Shortened instruction',
      start: i,
      end,
      word,
      focus: i + tail.index + tail[0].indexOf(word),
      text: u,
    })
  }
  // Reduced descriptions after a singular noun, limited to coordinated states.
  // E.g. “a reader already tired or confused”. A full relative clause disqualifies it.
  const states = new Set(
    'excited anxious uneasy afraid unsure tense nervous confused worried overwhelmed uncomfortable frustrated stressed distracted tired exhausted frightened impatient uncertain distressed concerned scared restless lost upset intimidated reluctant insecure ill wary hungry shy angry agitated frightened embarrassed apprehensive alert sensitive exhausted busy reluctant bored struggling vulnerable unfamiliar unhappy overstimulated unwell irritated suspicious engaged injured upset depressed hesitant eager confident fearful curious startled'.split(
      ' '
    )
  )
  const compressed =
    /\b((?:a|an|the|any|each|every|one|your|our|my|his|her|their|this|that)\s+(?:[a-z][a-z-]*[ \t]+){1,3})(already|still|currently|particularly|especially)[ \t]+([a-z]+)[ \t]+(or|and)[ \t]+([a-z]+)\b/gi
  for (const m of text.matchAll(compressed)) {
    const head = m[1].trim()
    if (
      !states.has(m[3].toLowerCase()) ||
      !states.has(m[5].toLowerCase()) ||
      /\b(who|which|that|is|are|was|were|has|have|gets?|felt|feels?|looks?|becomes?|seems?|being|be|remains?|got|can|will|might|and|or|but|not|to|finds?)\b/i.test(
        head
      )
    )
      continue
    const focus = m.index + m[1].length
    const left = text
      .slice(Math.max(0, m.index - 120), m.index)
      .split(/[.!?\n]/)
      .pop()
    const right = text
      .slice(m.index + m[0].length, m.index + m[0].length + 160)
      .split(/(?<=[.?!])|\n/)[0]
    const start = m.index - left.trimStart().length
    const end = m.index + m[0].length + right.length
    const suffix = m[5].toLowerCase() === 'uneasy' ? 'a bit unsure' : m[5]
    const proposal = head + ' that’s ' + m[2] + ' ' + m[3] + ' ' + m[4] + ' feels ' + suffix
    cues.push({
      type: 'Compressed description',
      start,
      end,
      word: m[0].slice(m[1].length),
      focus,
      text: text.slice(start, end),
      proposal,
    })
  }
  return cues.sort((a, b) => a.start - b.start)
}
export default findCues
