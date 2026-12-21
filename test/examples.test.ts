import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { checkAnswer } from '../src/checker.ts'

for (const name of ['supported', 'unsupported', 'in-between', 'conversational']) {
  test(`example: ${name}`, t => {
    function read(file: string) {
      const path = `examples/${name}/${file}`
      const url = new URL('../' + path, import.meta.url)
      assert.ok(existsSync(url), `Missing required example file: ${path}`)
      return readFileSync(url, 'utf8')
    }
    const results = checkAnswer(read('reference.txt'), read('answer.txt'))
    const expected = JSON.parse(read('expected.json'))
    assert.equal(results.length, expected.length)
    let matches = 0
    for (const [index, result] of results.entries()) {
      const { verdict, knownGap } = expected[index]
      // A known gap is a recorded wrong answer, not a pass.
      if (knownGap !== undefined) assert.notEqual(knownGap, verdict, result.claim)
      assert.equal(result.verdict, knownGap ?? verdict, result.claim)
      if (result.verdict === verdict) matches++
    }
    t.diagnostic(`${matches}/${results.length} match the human verdict`)
  })
}
