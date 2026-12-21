import { readFileSync } from 'node:fs'
import { checkAnswer, type ClaimResult } from './checker.ts'

function print(results: ClaimResult[]) {
  const counts = { supported: 0, partial: 0, unsupported: 0, contradicted: 0 }
  for (const { verdict, claim, evidence, reason } of results) {
    counts[verdict]++
    console.log(`[${verdict}] ${claim}\nEvidence: ${evidence ?? 'None'}\nReason: ${reason}\n`)
  }
  const totals = Object.entries(counts).map(([label, count]) => `${count} ${label}`)
  console.log(`Summary: ${results.length} claims, ${totals.join(', ')}`)
}

function main(args: string[]) {
  const [reference, answer, flag] = args
  if (!reference || !answer || reference.startsWith('-') || answer.startsWith('-') ||
      (args.length !== 2 && !(args.length === 3 && flag === '--json'))) {
    throw new Error('Usage: node src/cli.ts <reference.txt> <answer.txt> [--json]')
  }
  const results = checkAnswer(readFileSync(reference, 'utf8'), readFileSync(answer, 'utf8'))
  if (flag) console.log(JSON.stringify(results, null, 2))
  else print(results)
}

try {
  main(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 2
}
