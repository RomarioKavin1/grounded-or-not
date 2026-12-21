import assert from 'node:assert/strict'
import test from 'node:test'
import { checkAnswer } from '../src/checker.ts'

const policy = 'Refunds take 7 days.'
const verdicts = (ref: string, answer: string) => checkAnswer(ref, answer).map(r => r.verdict)

test('number mismatch contradicts the policy', () => {
  assert.deepEqual(verdicts(policy, 'Refunds take 9 days.'), ['contradicted'])
})

test('adding a number to a matching topic limits support', () => {
  assert.deepEqual(verdicts('Orders include free replacement parts.', 'Orders include 3 free replacement parts.'), ['partial'])
})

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

test('singular sale item matches the plural return restriction', () => {
  assert.deepEqual(verdicts('Sale items cannot be returned.', 'A sale item can be returned.'), ['contradicted'])
})

test('plural nouns match their singular forms', () => {
  assert.deepEqual(verdicts('Batteries for lanterns.', 'A battery for a lantern.'), ['supported'])
})

test('days match a hyphenated day window', () => {
  assert.deepEqual(verdicts('Returns are accepted within 30 days.',
    'Returns are accepted within a 30-day window.'), ['supported'])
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
