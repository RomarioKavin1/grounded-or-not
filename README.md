# Grounded or not

## What it is

A command-line tool that checks each claim in an AI answer against a reference document. It prints a verdict, the evidence it found, and a reason.

## Run it

Requires Node 26. No install needed.

```sh
npm test
node src/cli.ts examples/in-between/reference.txt examples/in-between/answer.txt
```

Append `--json` to the second command for JSON output with scores.

## How it works

- Split both texts into sentences. Treat each answer sentence as one claim.
- Lowercase words, drop common words, and normalise some number words and simple plurals (`item`/`items`). There’s no other stemming. A few filler words (`use`, `wear`, `need`) are ignored too.
- Score each reference sentence by the fraction of the claim’s distinct content words and numbers it contains. Keep the highest score, taking the first match on ties.
- If at least 0.8 of the claim’s topic words match, a difference in negation or conflicting numbers gives `contradicted`.
- Otherwise, scores below 0.5 give `unsupported`. Scores of 0.8 or higher with all claim numbers present give `supported`. The rest give `partial`. I picked both thresholds by hand without tuning them.

## Where it gets it wrong

| Reference | Answer | Got | Should be |
| --- | --- | --- | --- |
| Members get 10 days and guests get 5 days. | Members get 5 days and guests get 10 days. | supported | contradicted |
| You may show a receipt. | You must show a receipt. | supported | contradicted |
| Opened items can be exchanged but not refunded. | Opened items can be exchanged. | contradicted | supported |
| Refunds are issued within 14 days. | Refunds are issued within 2 weeks. | partial | supported |
| Refunds are issued within 14 days. | You get your money back within 14 days. | partial | supported |

It can also underrate claims that need two reference sentences, because it only uses one.

The example cases show the same thing. The checker agrees with the correct verdict on 4 of 7 claims in the three main cases (`supported` 2/2, `unsupported` 2/2, `in-between` 0/3). On `conversational`, written like real chat replies, it gets 1 of 7, and that one for the wrong reason: it flags "18 days" because of a stray "no" in the policy sentence, not because of the number.

In `expected.json`, `verdict` is the correct answer and `knownGap` is what the checker says when it is wrong. `npm test` passing means behaviour is unchanged, not that every verdict is right.

## What I would change

I’d use a natural language inference (NLI) model to judge meaning, keep the number and negation checks as guardrails, and measure accuracy against the current checker on a small labelled set.

## How it was built

I wrote the policy and the answers in `examples/`. Codex wrote the checker, CLI, tests and the first draft of this README. Claude Code set the constraints, reviewed and probed the code, edited this README, and turned my true / made-up / mixed labels into per-claim verdicts.

One Codex fix was rejected because it hardcoded the words from the bug report; a general rule replaced it. The filler-word list was added after seeing my examples fail. I stopped tuning there rather than fit the checker to them.
