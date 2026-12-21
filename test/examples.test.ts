import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { checkAnswer } from '../src/checker.ts'

for (const name of ['supported', 'unsupported', 'in-between']) {
  test(`example: ${name}`, () => {
    function read(file: string) {
      const path = `examples/${name}/${file}`
      const url = new URL('../' + path, import.meta.url)
      assert.ok(existsSync(url), `Missing required example file: ${path}`)
      return readFileSync(url, 'utf8')
    }
    const results = checkAnswer(read('reference.txt'), read('answer.txt'))
    assert.deepEqual(results.map(r => r.verdict), JSON.parse(read('expected.json')))
  })
}
