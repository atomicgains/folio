import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createReport, collect, locate, summary, limit } from '../src/pattern/report.mjs'
import makeChecker from '../src/pattern/engine.mjs'
import findCues from '../src/pattern/ending.mjs'
import scan from '../src/pattern/rhetoric.mjs'
const file = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const bytes = file('../src/pattern/weights.json')
const model = JSON.parse(bytes)
const analyze = createReport(model)
const sample = file('./pattern-sample.txt')
test('Pattern Check 3.1 retains the supplied weights, boundaries and reference reading', () => {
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
