export type ClaimResult = {
  claim: string
  verdict: 'supported' | 'partial' | 'unsupported' | 'contradicted'
  evidence: string | null
  score: number
  reason: string
}

// Conflicts can survive extra wording, but support requires full coverage.
const CONFLICT_OVERLAP = 0.8
const PARTIAL = 0.5
const stop = new Set(('a an the and or but of to in on at for by from with as is are was were be been being do does did ' +
  'can will would could should has have had it its this that these those you your we our they their i my use wear get ' +
  'please sorry yes there since during').split(' '))

const forms = new Map<string, string>()
for (const group of [
  'freeze froze frozen','pay paid','take took taken','buy bought','bring brought','sell sold','send sent',
  'give gave given','make made','keep kept','leave left','lose lost','find found','go went gone','come came',
  'choose chose chosen','write wrote written','break broke broken','hold held','receive received obtain',
  'begin began begun','run ran','see saw seen','show shown','meet met','spend spent','build built','fall fell fallen',
  'allow permit authorize','ban prohibit forbid forbade forbidden','refund reimburse','cancel void',
  'dollar usd','pound gbp','euro eur','percent percentage'
]) {
  const [root, ...variants] = group.split(' ')
  for (const word of variants) forms.set(word, root)
}

function stem(token: string): string {
  let word = forms.get(token) ?? token
  if (word.length > 3 && !/(ss|us|is)$/.test(word))
    word = word.replace(/([^aeiou])ies$/, '$1y').replace(/(ch|sh|ss|x|z)es$/, '$1').replace(/s$/, '')
  if (word.length > 4 && /ing$|ed$/.test(word))
    word = word.replace(/ied$/, 'y').replace(/ing$|ed$/, '').replace(/([bdgmnprt])\1$/, '$1')
  // Fold silent e on both sides, leaving comparative and agent -er intact.
  return (forms.get(word) ?? word).replace(/([^e])e$/, '$1')
}

function sentences(text: string) {
  return text.split(/(?:[\r\n;•▪]+|(?:^|\s)[*+-]\s+|(?<=[!?])|(?<=\.)(?=\s)(?<!\b(?:Dr|Mr|Mrs|Ms|St|e\.g)\.))/iu)
    .map(part => part.trim()).filter(part => /[\p{L}\d]/u.test(part))
}

const small = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
const hours = new Map([['hour',1], ['day',24], ['week',168], ['month',720], ['year',8760]])
const opposite = new Map([['clos','open'], ['exclud','includ'], ['ban','allow'], ['pay','free'], ['deny','allow']])
type Quantity = { unit: string, value: number, label: string }

const boundary = /\b(after|at least|minimum|over|above|more than|under|below|less than|before|within|until|at most|maximum|up to)\b/g
const reasonClause = /\b(?:since|because|given\s+that)\b/i
const ordinal = /\b(?:\d+(?:st|nd|rd|th)|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\w+teenth|\w+tieth|eleventh|twelfth)[ -]day)\b/i

function analyze(part: string) {
  const bounds = new Set<string>()
  const tokens = part.replace(boundary, word => {
    bounds.add(/^(after|at least|minimum|over|above|more than)$/.test(word) ? 'lower' : 'upper')
    return ' '
  }).replace(/\bnot (?:required|mandatory|compulsory|necessary)\b|\b(?:do )?not need to\b/g, 'optional')
    .replace(/\bneeds? to\b/g, 'must').replace(/\bmoney back\b/g, 'refund')
    .replace(/\b(\d+)(st|nd|rd|th)\b(?: (?:hour|day|week|month|year)\b)?/g, ' ')
    .replace(/([$£€])\s*(\d+(?:\.\d+)?)/g, (_, sign, n) => n + ' ' + (sign === '$' ? 'usd' : sign === '£' ? 'gbp' : 'eur'))
    .replace(/%/g, ' percent').match(/[\p{L}]+|\d+(?:\.\d+)?/gu) ?? []
  const topic = new Set<string>()
  const quantities: Quantity[] = []
  let negative = false, mode = ''
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (/^(no|not|never|cannot|without)$/.test(token)) { negative = !negative; continue }
    if (/^(must|required|compulsory|mandatory|necessary)$/.test(token)) { mode = 'required'; continue }
    if (/^(may|optional)$/.test(token)) { mode = 'optional'; continue }
    if (stop.has(token)) continue
    let n = /^\d/.test(token) ? Number(token) : small.indexOf(token)
    if (tens.includes(token)) {
      n = (tens.indexOf(token) + 2) * 10
      const ones = small.indexOf(tokens[i+1])
      if (ones > 0 && ones < 10) { n += ones; i++ }
    }
    if (n >= 0) {
      const next = tokens[i+1] ?? ''
      const unit = stop.has(next) || /^\d/.test(next) ? '' : stem(next)
      const factor = hours.get(unit)
      const measured = !!factor || /^(dollar|euro|pound|percent|kg|km|mile|liter|metre|meter|gb|mb)$/.test(unit)
      if (measured) i++
      quantities.push({
        unit: factor ? 'duration' : unit, value: n * (factor ?? 1),
        label: unit ? n + ' ' + next : String(n)
      })
      continue
    }
    const word = stem(token)
    const antonym = opposite.get(word)
    if (antonym) negative = !negative
    topic.add(antonym ?? word)
  }
  return { topic, quantities, negative, mode, bounds }
}

function clauses(text: string) {
  const normalized = text.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/\b[a-z]+n['’]t\b|\bnon-/g, ' not ')
  const chunks = normalized.split(/\s*(?:,|\b(?:and|but|after which)\b)\s*/).filter(Boolean)
  const parts: string[] = []
  // Keep lists and short modifiers with their predicate.
  for (const chunk of chunks) {
    const last = parts.at(-1)
    if (last && (!/\s/.test(last) || !/\s/.test(chunk) && !/ed\b/.test(chunk)))
      parts[parts.length-1] += ' ' + chunk
    else parts.push(chunk)
  }
  const auxiliary = /\b(?:can|cannot|may|must|will|is|are|was|were|has|have|do|does|need|needs)\b/
  const subject = parts[0]?.split(auxiliary)[0].trim().split(/\s+/) ?? []
  return parts.map((part, i) => {
    // Reuse the subject for an auxiliary or bare predicate after a conjunction.
    const elided = auxiliary.test(part.split(' ')[0]) || /^(?:not |never |\w+(?:ed|ing)\b)/.test(part)
    const prefix = auxiliary.test(parts[0]) ? subject.join(' ') : subject[0]
    return { text, ...analyze(i && elided ? prefix + ' ' + part : part) }
  }).filter(c => c.topic.size || c.quantities.length)
}

type Clause = ReturnType<typeof clauses>[number]
function check(c: Clause, reference: Clause[]) {
  const matches = reference.map(e => {
    const score = c.topic.size ? c.topic.intersection(e.topic).size / c.topic.size
      : Number(c.quantities.some(q => e.quantities.some(r => r.unit === q.unit)))
    // Allow the 360 vs 365 day approximation only for durations.
    const missing = c.quantities.filter(q => !e.quantities.some(r => r.unit === q.unit &&
      (q.value === r.value || (q.unit === 'duration' && Math.abs(q.value - r.value) <= 0.015 * Math.max(q.value, r.value)))))
    const opposed = c.bounds.size && e.bounds.size && c.bounds.isDisjointFrom(e.bounds)
    return { e, score, missing, opposed }
  })
  // Compare topics before values so swapped amounts cannot select the wrong subject.
  matches.sort((a,b) => b.score - a.score || a.missing.length - b.missing.length)
  const { e, score, missing, opposed } = matches[0] ?? { score: 0, e: c, missing: [] }
  function result(verdict: ClaimResult['verdict'], reason: string) {
    return { verdict, score, reason, evidence: verdict === 'unsupported' ? null : e.text }
  }
  if (score < PARTIAL) return result('unsupported', 'Insufficient topic overlap.')
  if (score >= CONFLICT_OVERLAP && opposed) return result('contradicted', 'Opposing limits in claim and evidence.')
  for (const q of missing) {
    const other = e.quantities.find(r => r.unit === q.unit)
    if (other) return result('contradicted', `Quantity differs: ${q.label} versus ${other.label}.`)
  }
  if (score >= CONFLICT_OVERLAP && c.negative !== e.negative)
    return result('contradicted', 'Negation or opposite meaning conflicts with the evidence.')
  if (score >= CONFLICT_OVERLAP && c.mode && e.mode && c.mode !== e.mode)
    return result('contradicted', `Obligation differs: ${c.mode} versus ${e.mode}.`)
  if (missing.length) return result('partial', 'No evidence for ' + missing.map(q => q.label).join(', '))
  if (c.mode && !e.mode) return result('partial', 'No evidence for the stated obligation.')
  if (c.bounds.difference(e.bounds).size) return result('partial', 'No evidence for the stated limit.')
  // Dropping a condition can turn a limited rule into a blanket claim.
  for (const word of ['except', 'unless', 'only', 'if'])
    if (e.topic.has(word) && !c.topic.has(word)) return result('partial', 'Claim omits qualifier: ' + word)
  const extra = c.topic.difference(e.topic)
  if (extra.size) return result('partial', 'Unmatched terms: ' + [...extra].join(', '))
  return result('supported', 'Topic and stated quantities match.')
}

export function checkAnswer(reference: string, answer: string): ClaimResult[] {
  const evidence = sentences(reference).flatMap(clauses)
  return sentences(answer).map((claim): ClaimResult => {
    const results = clauses(claim).map(c => check(c, evidence))
    const conflict = results.find(r => r.verdict === 'contradicted')
    if (conflict) return { claim, ...conflict }
    const conditional = reasonClause.test(claim) || ordinal.test(claim)
    const verdict = !results.length || results.every(r => r.verdict === 'unsupported') ? 'unsupported'
      : !conditional && results.every(r => r.verdict === 'supported') ? 'supported' : 'partial'
    return { claim, verdict, score: results.reduce((sum,r) => sum + r.score, 0) / (results.length || 1),
      evidence: [...new Set(results.map(r => r.evidence).filter(Boolean))].join(' ') || null,
      reason: verdict === 'unsupported' ? 'No matching evidence.'
        : conditional ? 'The customer-specific condition was not verified.'
        : results.map(r => r.reason).join(' ') }
  })
}
