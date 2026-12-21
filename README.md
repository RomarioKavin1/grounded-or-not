# Grounded or not

Checks each claim in an AI answer against a reference document. For every claim it prints a verdict, the policy sentence it matched, and a reason.

- `supported`: the document says this
- `partial`: some of it is there, some is added or could not be verified
- `contradicted`: the document says something different
- `unsupported`: the document does not mention it

## Run it

Needs Node 26. Nothing to install.

```sh
npm test
npm run eval
node src/cli.ts examples/in-between/reference.txt examples/in-between/answer.txt
```

Add `--json` to the last command for JSON output with scores.

## How it works

- Split the answer into sentences (one claim each), and split sentences into clauses for comparison.
- Reduce words to a common form (`freeze`/`frozen`, `item`/`items`), with small tables for irregular verbs, synonyms and opposites.
- Match each clause to the reference clause that shares the most content words. Below 0.5 is `unsupported`, 0.8 or more can be `supported`. I picked both thresholds by hand.
- Look for conflicts in the match: quantities (2 weeks equals 14 days), negation, may versus must, before versus after.
- Never mark a claim `supported` if it depends on facts about the customer ("since you joined 10 days ago"), because the checker cannot verify them.

## How well it works

| Set | Correct |
| --- | --- |
| `eval/`: 30 claims about a hotel, library, shop and music school | 26/30, none wrongly marked supported |
| `examples/`: the three main cases | 5/7 |
| `examples/conversational`: written like real chat replies | 3/7 |

The first version, plain word overlap, scored 17/30 on `eval/`. Those claims were written before the current version and were not shown to Codex while it worked. The set is small, so treat the score as a rough guide.

In `expected.json`, `verdict` is the correct answer and `knownGap` is what the checker says when it is wrong. `npm test` passing means behaviour is unchanged, not that every verdict is right.

## Where it gets it wrong

| Reference | Answer | Got | Should be |
| --- | --- | --- | --- |
| Pets are not allowed in the hotel. | You can bring pets to the hotel. | partial | contradicted |
| Library books can be borrowed for 3 weeks. | Members can borrow library books for 21 days. | partial | supported |
| Lessons last 45 minutes. | Each lesson lasts 45 minutes. | partial | supported |
| The Gym membership cannot be frozen | Yes it will be possible to freeze membership | partial | contradicted |

It compares words, not meaning, so one extra harmless word can lower a verdict. I kept it cautious on purpose: wrongly approving an invented claim is worse than asking someone to check a true one.

## What I would change

I'd add a natural language inference (NLI) model to judge meaning, keep the quantity and negation checks as guardrails, and measure both on a larger labelled set.

## How it was built

I wrote the policy and answers in `examples/`. Codex wrote the checker, CLI and tests. Claude Code set the constraints, reviewed the code, wrote the `eval/` claims and script, labelled the per-claim verdicts and edited this README.

Two Codex changes were rejected in review. One hardcoded the words from a bug report. The other got all 14 example claims right by ignoring openings like "since you joined 10 days ago", which also approved false claims. Removing it lowered the example score and made the checker safer.
