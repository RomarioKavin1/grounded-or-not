// Scores the checker on labelled claims. Run with: npm run eval
import { readFileSync } from 'node:fs'
import { checkAnswer } from '../src/checker.ts'

type Group = { reference: string, claims: [claim: string, verdict: string][] }
const groups: Group[] = JSON.parse(readFileSync(new URL('claims.json', import.meta.url), 'utf8'))
let correct = 0, total = 0, falseSupports = 0
for (const { reference, claims } of groups) {
  for (const [claim, expected] of claims) {
    const { verdict } = checkAnswer(reference, claim)[0]
    total++
    if (verdict === expected) correct++
    else console.log(`expected ${expected}, got ${verdict}: ${claim}`)
    if (verdict === 'supported' && expected !== 'supported') falseSupports++
  }
}
console.log(`${correct}/${total} correct, ${falseSupports} wrongly marked supported`)
