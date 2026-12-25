import test from 'node:test'
import assert from 'node:assert/strict'
import { pageList, partsOf } from '../src/pageRanges.mjs'

test('Page ranges use human numbering, preserve order and remove duplicates', () => {
  assert.deepEqual(pageList('5, 1, 2–4, 3', 5), [4, 0, 1, 2, 3])
  for (const bad of ['', '0', '3-2', '1,', '6', '1e2', '-1', '1-3000000000'])
    assert.throws(() => pageList(bad, 5))
})
test('Split includes the final partial group and respects explicit page breaks', () => {
  assert.deepEqual(partsOf(5, 2, ''), [[0, 1], [2, 3], [4]])
  assert.deepEqual(partsOf(6, 1, '5, 3, 5'), [
    [0, 1],
    [2, 3],
    [4, 5],
  ])
  for (const n of [0, 1, 1.5, Infinity]) assert.throws(() => partsOf(120, n, ''))
})
