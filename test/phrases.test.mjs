import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compilePhrases, analyze, groupRows, copyTable } from '../src/phrases.mjs'

const phrases = JSON.parse(readFileSync(new URL('../src/phrases.json', import.meta.url)))
const index = compilePhrases(phrases)
test('all supplied phrases are recognizable, including the five longer entries', async () => {
  assert.equal(index.size, 627)
  const r = await analyze(
    index,
    phrases.map((text) => ({ text }))
  )
  assert.deepEqual(
    groupRows(r.rows, '', false).map((g) => g.length),
    [103, 63, 295, 161, 5]
  )
  assert.deepEqual(new Set(r.rows.map((x) => x.text)), new Set(phrases))
})
test('whole words, varied whitespace, nested matches, smart punctuation and duplicates', async () => {
  const i = compilePhrases([
    'not just',
    "IT'S NOT JUST",
    'it’s not just',
    'cutting-edge',
    'journey',
    'a a',
    'a a a',
  ])
  const r = await analyze(i, [
    { text: "It’s NOT\u00a0just cutting‑edge. It's not\njust a journey. a a a." },
    { text: 'journeys éjourney journey2 journey@company.test https://site.test/journey not, just not' },
    { text: 'just' },
  ])
  assert.deepEqual(Object.fromEntries(r.rows.map((x) => [x.text, x.count])), {
    'not just': 2,
    "IT'S NOT JUST": 2,
    'cutting-edge': 1,
    journey: 1,
    'a a': 2,
    'a a a': 1,
  })
  assert.equal(r.total, 9)
  const hit = r.rows.find((r) => r.text === "IT'S NOT JUST").examples[0]
  assert.equal(hit.match, 'It’s NOT\u00a0just')
  assert.equal(hit.from, 0)
  assert.equal(hit.to, hit.match.length)
})
test('counts remain exact when examples are capped and filters never export context', async () => {
  const r = await analyze(index, [
    { text: 'Private details. ' + 'journey '.repeat(3000) + 'beacon. Deep dive.' },
  ])
  const groups = groupRows(r.rows, '', false)
  assert.equal(groups[0][0].count, 3000)
  assert.equal(groups[0][0].examples.length, 12)
  assert.equal(groupRows(r.rows, '', true)[0][0].text, 'beacon')
  assert.equal(copyTable(groupRows(r.rows, 'DEEP', false)), 'Words\tPhrase\tUses\n2\tdeep dive\t1')
  assert.equal((await analyze(index, [{ text: '' }])).hasText, false)
  assert.equal(await analyze(index, [{ text: 'beacon' }], { aborted: true }), null)
})
