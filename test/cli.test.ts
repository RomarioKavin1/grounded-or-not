import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url))
const run = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' })

test('CLI reads files and prints JSON', t => {
  const dir = mkdtempSync(join(import.meta.dirname, 'cli-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const ref = join(dir, 'reference.txt')
  const answer = join(dir, 'answer.txt')
  writeFileSync(ref, 'Refunds take 7 days.')
  writeFileSync(answer, 'Refunds take 7 days. Shipping costs vary.')
  const { status, stdout, stderr } = run(ref, answer, '--json')
  assert.equal(status, 0, stderr)
  const results = JSON.parse(stdout)
  assert.deepEqual(results.map((r: { verdict: string }) => r.verdict), ['supported', 'unsupported'])
  assert.equal(results[1].evidence, null)
})

for (const args of [[], [cli], [cli, cli, '--bogus'], [cli + '.missing', cli], [cli, cli + '.missing']]) {
  test(`CLI rejects ${args.join(' ') || 'no arguments'}`, () => {
    const { status, stderr } = run(...args)
    assert.equal(status, 2)
    assert.match(stderr, /\S/)
  })
}
