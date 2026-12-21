// Scores the checker on three labelled sets. Run with: npm run eval (add -- -v to list the misses)
import { readFileSync } from 'node:fs'
import { checkAnswer } from '../src/checker.ts'

type Group = { reference: string, claims: [claim: string, verdict: string][] }
for (const name of ['first', 'independent', 'adversarial']) {
  const groups: Group[] = JSON.parse(readFileSync(new URL(name + '.json', import.meta.url), 'utf8'))
  let correct = 0, total = 0, falseSupports = 0
  for (const { reference, claims } of groups) {
    for (const [claim, expected] of claims) {
      // A claim wrongly split into several sentences gives several verdicts and counts as a miss.
      const got = checkAnswer(reference, claim).map(r => r.verdict).join('+')
      total++
      if (got === expected) correct++
      else if (process.argv.includes('-v')) console.log(`  expected ${expected}, got ${got}: ${claim}`)
      if (got === 'supported' && expected !== 'supported') falseSupports++
    }
  }
  console.log(`${name}: ${correct}/${total} correct, ${falseSupports} wrongly marked supported`)
}
