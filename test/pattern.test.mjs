import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createReport, collect, locate, summary, limit } from '../src/pattern/report.mjs'
import { readDraft, movement, previewText } from '../src/pattern/drafts.mjs'
import makeChecker from '../src/pattern/engine.mjs'
import findCues from '../src/pattern/ending.mjs'
import scan from '../src/pattern/rhetoric.mjs'
const file = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const bytes = file('../src/pattern/weights.json')
const model = JSON.parse(bytes)
const analyze = createReport(model)
const sample = file('./pattern-sample.txt')
test('Pattern Check 3.3 retains the supplied weights, boundaries and reference reading', () => {
  assert.equal(
    createHash('sha256').update(bytes).digest('hex'),
    'e06db528ea1152f1627a5ffacc1d38b36558fade403868717590d1ade075a456'
  )
  assert.equal(model.models.rhythm.trees.length, 260)
  const { check, band } = makeChecker(model)
  assert.deepEqual([1, 30, 31, 69, 70, 99].map(band), [
    'Weak AI signal',
    'Weak AI signal',
    'Inconclusive',
    'Inconclusive',
    'Strong AI signal',
    'Strong AI signal',
  ])
  const r = analyze(sample)
  assert.equal(r.score, 98)
  assert.equal(check(sample.replace(/\n/g, ' ')).score, r.score)
  assert.ok(r.sections.length > 1)
  assert.equal(r.sections.map((s) => sample.slice(s.start, s.end)).join(''), sample)
  for (const key of ['lex', 'style', 'rhythm']) assert.ok(r[key] >= 1 && r[key] <= 99)
  assert.ok(r.up.length && r.down.length)
  const report = summary(r)
  assert.match(report, /Strong AI signal/)
  assert.doesNotMatch(report, /dog|digging/i)
  for (const { term } of [...r.up, ...r.down]) assert.ok(!report.includes(term))
})
test('Insufficient, unsupported, repetitive and oversized samples never get a score', () => {
  for (const input of [
    '',
    'Just two.',
    'the same day '.repeat(90),
    '这是一个测试'.repeat(120),
    '124 '.repeat(600),
    'the '.repeat(79),
  ]) {
    const r = analyze(input)
    assert.equal(r.score, null)
    assert.ok(r.reason)
    assert.equal(summary(r), '')
  }
  assert.throws(() => analyze('x'.repeat(limit + 1)), /160,000/)
  assert.equal(
    analyze('the '.repeat(79)).reason,
    'Add 1 more English word to reach the 80-word minimum.'
  )
})
test('The independent writing rules show examples even under 80 words', () => {
  const r = analyze('When your puppy comes to you, praise.')
  assert.equal(r.score, null)
  assert.equal(r.notes.length, 1)
  assert.equal(findCues('When your puppy comes to you, praise him.').length, 0)
  assert.equal(findCues('For a reader already tired or confused, this is difficult.').length, 1)
  assert.equal(
    findCues('For a reader who is already tired or feels confused, this is difficult.').length,
    0
  )
  const examples = [
    'Bring water, snacks and sunscreen.',
    'Your dog needs some time, but your puppy needs some space.',
    'The point is not speed but patience.',
    'We try every day. We try every night.',
    'Give him time, give him space, give him a chance.',
    'Walk. Stop. Breathe.',
    'Both the toys and the treats are ready.',
    'A well-known story – or two — sounds good — really.',
  ]
  examples.forEach((s, i) => {
    const input = 'First.\n   ' + s
    const row = scan(input).rows[i]
    assert.equal(row.count, i === 7 ? 2 : 1)
    const hit = row.examples[0]
    assert.equal(input.slice(hit.start, hit.end), hit.text)
  })
  assert.equal(scan('Bring water and sunscreen.').rows[0].count, 0)
  assert.equal(scan('Re-use a long-term plan – or two.').rows[7].count, 0)
})
test('Text reader maps excerpts back to the correct paragraph, stops on cancellation and never truncates', async () => {
  let selected
  const c = new AbortController()
  const blocks = [
    { text: 'One' },
    { text: ' ' },
    {
      text: 'Two and three.',
      location: 'Paragraph 3',
      select: (...args) => {
        selected = args
      },
    },
  ]
  const { text, ranges } = await collect(blocks, c.signal)
  assert.equal(text, 'One\nTwo and three.')
  const r = locate(ranges, 8, 11)
  assert.equal(r.location, 'Paragraph 3')
  r.go()
  assert.deepEqual(selected, [4, 7])
  await assert.rejects(collect([{ text: 'a'.repeat(limit) }, { text: 'b' }], c.signal), /160,000/)
  c.abort()
  await assert.rejects(collect(blocks, c.signal), { name: 'AbortError' })
})

test('3.3 retains every structure match, skips numeric group commas and locates each dash', () => {
  assert.equal(scan('Light, flexible and tough. '.repeat(47)).rows[0].examples.length, 47)
  assert.equal(
    scan('More than 45,000 people have these shoes, and the 50% discount is still running.').rows[0]
      .count,
    0
  )
  const line = 'The first — the next — the last. One — two — three — four.'
  const hits = scan(line).rows[7].examples
  assert.equal(hits.length, 5)
  assert.equal(new Set(hits.map((h) => h.start)).size, 5)
  for (const hit of hits) assert.equal(line.slice(hit.start, hit.end), '—')
})
test('The wording preview uses the same weighted margins and score as a full scan', () => {
  const text = 'The new shoes, shown above. ' + sample
  const original = analyze(text)
  const caption = original.suggestions.find((i) => i.category === 'Caption fragment')
  assert.equal(caption.suggestion, 'The new shoes are shown above.')
  const revision = previewText(text, caption, caption.suggestion)
  assert.equal(revision, caption.suggestion + ' ' + sample)
  const trial = analyze(revision, true)
  const final = analyze(revision)
  assert.deepEqual(trial.contributions, final.contributions)
  assert.equal(
    trial.contributions.reduce((a, b) => a + b),
    trial.margin
  )
  assert.equal(trial.score, final.score)
  assert.equal(original.score, 98)
  assert.equal(trial.score, 97)
  assert.equal(movement(original, trial), 'Wording moved the underlying signal down most.')
  assert.equal(movement(original, original), 'No measurable change to the three signals.')
  assert.ok(!final.suggestions.some((i) => i.category === 'Caption fragment'))
  assert.equal(analyze('The moment your dog sits, praise.').suggestions[0].suggestion, 'praise your dog')
})
test('A highlighted edit preserves the rest of a draft and refuses stale ranges', () => {
  const source = 'First 👋\nSecond line\nLast'
  const i = source.indexOf('Second')
  const selected = { start: i, end: i + 6, source: 'Second' }
  assert.equal(previewText(source, selected, 'Middle'), 'First 👋\nMiddle line\nLast')
  assert.throws(() => previewText(' ' + source, selected, 'Changed'), /Select the passage/)
  assert.throws(() => previewText(source, selected, 'a'.repeat(limit)), /160,000/)
})
test('Local text and Markdown import handles Windows line endings and rejects invalid inputs', async () => {
  assert.equal(await readDraft(new File(['One\r\nTwo\rThree'], 'test.MD')), 'One\nTwo\nThree')
  await assert.rejects(readDraft(new File(['abc'], 'test.exe')), /txt/)
  await assert.rejects(readDraft(new File([new Uint8Array([0xff, 0xfe])], 'bad.txt')), /UTF-8/)
  await assert.rejects(readDraft(new File(['a\0b'], 'broken.txt')), /UTF-8/)
  await assert.rejects(readDraft(new File(['xyz'.repeat(limit)], 'huge.md')), /160,000/)
  await assert.rejects(readDraft(new File(['  '], 'empty.txt')), /empty/)
})

test('Image placeholders and Windows line breaks do not leak into the review pane', async () => {
  const { text } = await collect(
    [{ text: '\uFFFC' }, { text: 'Left\uFFFCRight' }, { text: 'New\r\nline' }],
    new AbortController().signal
  )
  assert.equal(text, 'Left Right\nNew\nline')
})
