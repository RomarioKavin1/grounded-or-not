export type ClaimResult = {
  claim: string
  verdict: 'supported' | 'partial' | 'unsupported' | 'contradicted'
  evidence: string | null
  score: number
  reason: string
}

// Allow a little extra wording for support. Below half, matches may be incidental.
const SUPPORTED = 0.8
const PARTIAL = 0.5

// Conversational fillers carry little policy meaning.
const stop = new Set(
  'a an the and or but if of to in on at for by from with as is are was were be been being do does did can will would may could should must has have had it its this that these those you your we our they their i my use wear get need please sorry yes'.split(' ')
)
const numberWords = new Map(
  'zero one two three four five six seven eight nine ten eleven twelve'.split(' ')
    .map((word, index) => [word, String(index)] as const)
)
numberWords.set('thirty', '30')

// This crude rule misses pairs like box/boxes.
function singular(word: string): string {
  if (word.length <= 3) return word
  if (word.endsWith('ies')) return word.slice(0, -3) + 'y'
  if (word.endsWith('s') && !/(ss|us|is)$/.test(word)) return word.slice(0, -1)
  return word
}

function sentences(text: string): string[] {
  // Keep decimal points and the original sentence punctuation for display.
  return text.split(/(?:[\r\n;•▪]+|(?:^|\s)[*+-]\s+|(?<=[!?])|(?<=\.)(?!\d)|(?<=\D\.)(?=\d))/u)
    .map(part => part.trim())
    .filter(part => /[\p{L}\d]/u.test(part))
}

function analyze(text: string) {
  const normalized = text.toLowerCase()
    .replace(/\b[a-z]+n['’]t\b|\bnon-/g, ' not ')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
  const words = new Set<string>()
  const topic = new Set<string>()
  const numbers = new Set<string>()
  let negative = false

  for (const token of normalized.match(/[\p{L}]+|\d+(?:\.\d+)?/gu) ?? []) {
    // Polarity is checked separately so opposites still match on topic.
    if (/^(no|not|never|cannot|without)$/.test(token)) {
      negative = true
      continue
    }
    if (stop.has(token)) continue
    const word = numberWords.get(token) ?? singular(token)
    words.add(word)
    if (/^\d/.test(word)) numbers.add(word)
    else topic.add(word)
  }
  return { text, words, topic, numbers, negative }
}

type Sentence = ReturnType<typeof analyze>

function coverage(words: Set<string>, evidence: Set<string>): number {
  return words.size ? words.intersection(evidence).size / words.size : 0
}

function check(claim: Sentence, reference: Sentence[]): ClaimResult {
  let best: Sentence | undefined
  let score = 0
  for (const sentence of reference) {
    const match = coverage(claim.words, sentence.words)
    // Keep the first sentence on ties.
    if (!best || match > score) {
      best = sentence
      score = match
    }
  }

  function result(verdict: ClaimResult['verdict'], reason: string): ClaimResult {
    const evidence = verdict === 'unsupported' ? null : best?.text ?? null
    return { claim: claim.text, verdict, evidence, score, reason }
  }

  if (!best) return result('unsupported', 'The reference is empty.')
  // Require the same high coverage on topic alone before inferring a conflict.
  const strong = coverage(claim.topic, best.topic) >= SUPPORTED
  const missing = claim.numbers.difference(best.numbers)
  if (strong && claim.negative !== best.negative) {
    return result('contradicted', 'The claim and evidence differ in negation.')
  }
  if (strong && missing.size && best.numbers.size) {
    return result('contradicted', 'The evidence gives different numbers.')
  }
  if (score < PARTIAL) return result('unsupported', 'Fewer than half the content words match.')
  if (missing.size) return result('partial', 'Missing numbers in evidence: ' + [...missing].join(', '))
  if (score >= SUPPORTED) return result('supported', 'At least 80% of content words and all numbers match.')
  return result('partial', 'At least half the content words match, but fewer than 80%.')
}

export function checkAnswer(reference: string, answer: string): ClaimResult[] {
  const evidence = sentences(reference).map(analyze)
  return sentences(answer).map(text => check(analyze(text), evidence))
}
