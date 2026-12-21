import assert from 'node:assert/strict'
import test from 'node:test'
import { checkAnswer } from '../src/checker.ts'

const policy = 'Refunds take 7 days.'
const verdicts = (ref: string, answer: string) => checkAnswer(ref, answer).map(r => r.verdict)

test('number words and thousands separators match digits', () => {
  assert.deepEqual(verdicts(policy + ' Credits expire after 1,000 days.',
    'Refunds take seven days; Credits expire after 1000 days.'), ['supported', 'supported'])
})

test('negation flips polarity in either direction', () => {
  const yes = 'Customers can cancel orders.'
  const no = 'Customers cannot cancel orders.'
  assert.deepEqual(verdicts(yes, no), ['contradicted'])
  assert.deepEqual(verdicts(no, yes), ['contradicted'])
})

test('unrelated claim has no evidence', () => {
  const [result] = checkAnswer(policy, 'Shipping costs vary.')
  assert.equal(result.verdict, 'unsupported')
  assert.equal(result.evidence, null)
  assert.equal(result.score, 0)
})

test('decimals, commas and conjunctions stay within one claim', () => {
  const text = 'Shipping costs 4.50, and returns cost 2.25.'
  assert.deepEqual(verdicts(text, text), ['supported'])
  assert.deepEqual(verdicts(text, text.replace('4.50', '4.75')), ['contradicted'])
})

test('empty inputs', () => {
  assert.deepEqual(checkAnswer(policy, ''), [])
  assert.deepEqual(verdicts('', 'Refunds take days.\nShipping costs vary.'), ['unsupported', 'unsupported'])
})

test('equal coverage selects the first sentence and counts distinct words', () => {
  const [result] = checkAnswer('Copper silver. Silver copper.', 'Copper silver copper bronze.')
  assert.match(result.evidence ?? '', /^Copper silver\.?$/i)
  assert.equal(result.score, 2 / 3)
  assert.equal(result.verdict, 'partial')
})

for (const [name, expected, reference, claim] of [
  ['number mismatch', 'contradicted', policy, 'Refunds take 9 days.'],
  ['added count', 'partial', 'Orders include free replacement parts.', 'Orders include 3 free replacement parts.'],
  ['sale items', 'contradicted', 'Sale items cannot be returned.', 'A sale item can be returned.'],
  ['plural', 'supported', 'Batteries for lanterns.', 'A battery for a lantern.'],
  ['window', 'partial', 'Returns are accepted within 30 days.', 'Returns are accepted within a 30-day window.'],
  ['deadline', 'contradicted', 'Returns within 7 days.', 'Returns after 7 days.'],
  ['timing', 'contradicted', 'Pay before Friday.', 'Pay after Friday.'],
  ['limits', 'contradicted', 'Stay at least 3 days.', 'Stay up to 3 days.'],
  ['until', 'contradicted', 'Access until Monday.', 'Access after Monday.'],
  ['range', 'contradicted', 'Minimum 3 visits.', 'Maximum 3 visits.'],
  ['one limit', 'partial', policy, 'Refunds take at most 7 days.'],
  ['word forms', 'supported', 'Drivers stopped and bought boxes.', 'Drivers stop and buy boxes.'],
  ['duration', 'supported', 'Access lasts forty-two days.', 'Access lasts 6 weeks.'],
  ['different units', 'partial', 'Storage costs $20.', 'Storage costs 20 days.'],
  ['ordinal', 'partial', 'Access begins on Monday.', 'Access begins on Monday the 4th.'],
  ['synonym', 'supported', 'Refunds within 14 days.', 'Get your money back within two weeks.'],
  ['negation scope', 'supported', 'Tickets can be transferred but not sold.', 'Tickets can be transferred.'],
  ['elision', 'contradicted', 'Tickets can be transferred but not sold.', 'Tickets can be sold.'],
  ['obligation', 'contradicted', 'Gloves are not required.', 'Gloves are mandatory.'],
  ['prohibition', 'supported', 'Recording is banned.', 'Recording is not allowed.'],
  ['opposites', 'contradicted', 'Prices include taxes.', 'Prices exclude taxes.'],
  ['mixed', 'partial', 'Visits are allowed.', 'Visits are allowed and parking is free.'],
  ['swapped', 'contradicted', 'Staff get 3 days and clients get 8 days.', 'Staff get 8 days and clients get 3 days.'],
]) test(name, () => assert.deepEqual(verdicts(reference, claim), [expected]))

test('currency and count conflicts identify the quantities', () => {
  assert.deepEqual(verdicts('Passes cost $5.', 'Passes cost £5. Passes cost 6 dollars.'), ['partial', 'contradicted'])
  const [r] = checkAnswer('Bring two bags.', 'Bring one bag.')
  assert.equal(r.verdict, 'contradicted')
  assert.match(r.reason, /1 bag.*2 bags/)
})

test('customer conditions cannot establish support', () => {
  const rule = 'We cannot freeze your membership.'
  assert.notEqual(verdicts(rule, 'Because you are a gold member we cannot freeze your membership')[0], 'supported')
  for (const prefix of ['Because you joined', 'Since you paid', 'Given that you paid', 'On the 4th day']) {
    const claim = prefix + ', ' + rule
    const [result] = checkAnswer(claim, claim)
    assert.equal(result.verdict, 'partial')
    assert.match(result.reason, /customer-specific condition was not verified/)
  }
})

test('four of five words allow conflicts but cannot establish support', () => {
  const ref = 'Customers must return items before Friday.'
  const claim = 'Customers must return items promptly before Friday.'
  for (const variant of [claim, claim.replace('must', 'must not'), claim.replace('must', 'may'), claim.replace('before', 'after')])
    assert.deepEqual(verdicts(ref, variant), [variant === claim ? 'partial' : 'contradicted'])
})

test('missing obligations and qualifiers explain partial support', () => {
  for (const mode of ['required', 'optional']) {
    const [r] = checkAnswer('Gloves.', 'Gloves are ' + mode)
    assert.equal(r.verdict, 'partial')
    assert.match(r.reason, /obligation/)
  }
  for (const word of ['except', 'unless', 'only', 'if']) {
    const [r] = checkAnswer('Returns allowed ' + word + ' sealed.', 'Returns allowed.')
    assert.equal(r.verdict, 'partial')
    assert.match(r.reason, /qualifier/)
  }
})

test('negation combines with opposites and ties retain the first match', () => {
  assert.deepEqual(verdicts('Parking is paid.', 'Parking is not paid.'), ['contradicted'])
  assert.deepEqual(verdicts('Parking is paid. Parking is free.', 'Parking is free.'), ['contradicted'])
  assert.deepEqual(verdicts('Bring bags.', 'Bring one bag.'), ['partial'])
})

test('comparative limits conflict', () => {
  for (const lower of ['over', 'above', 'more than'])
    for (const upper of ['under', 'below', 'less than'])
      assert.deepEqual(verdicts('Age ' + lower + ' 18', 'Age ' + upper + ' 18'), ['contradicted'])
})

test('internal periods and titles preserve sentences', () => {
  for (const title of ['Dr', 'Mr', 'Mrs', 'Ms', 'St']) {
    const text = title + '. Smith visits sites e.g. example.com. Next.'
    assert.equal(checkAnswer(text, text).length, 2)
  }
})

test('calendar approximations preserve short day differences', () => {
  for (const [a,b] of [['24 months','2 years'], ['1 month','30 days'], ['1 year','365 days']])
    assert.deepEqual(verdicts('Wait ' + a, 'Wait ' + b), ['supported'])
  for (const [a,b] of [[30,28], [30,29], [7,8]])
    assert.deepEqual(verdicts('Wait ' + a + ' days', 'Wait ' + b + ' days'), ['contradicted'])
})

test('unsupported conditions report missing evidence', () => {
  assert.match(checkAnswer(policy, 'Because shipping varies.')[0].reason, /no matching evidence/i)
})
