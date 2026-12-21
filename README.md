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
- Match each clause to the reference clause that shares the most content words. Below half is `unsupported`. Every content word must be found for `supported`.
- Look for conflicts in the match: quantities (2 weeks equals 14 days), negation, may versus must, before versus after.
- Return `partial` when the claim drops a condition such as "except" or "only", adds an obligation or limit, or depends on facts about the customer ("since you joined 10 days ago").

## How well it works

`npm run eval` scores three labelled sets. Each cell is claims correct, then claims wrongly marked `supported`. The first version was plain word overlap.

| Set | First version | Now |
| --- | --- | --- |
| `first`: 30 claims, used while improving the checker | 17/30, 3 | 26/30, 0 |
| `independent`: 60 natural paraphrases by an author who had not seen the code | 18/60, 0 | 21/60, 0 |
| `adversarial`: 90 claims written to fool the checker, then used to fix it | 25/90, 31 | 40/90, 13 |

`independent` is the honest number. The checker is safe there but far too cautious: it did not mark any of the 20 true claims as `supported`, because real replies reword the policy. Use it to flag claims for a person to check, not to approve answers.

On `examples/` it gets 5/7 on the three main cases and 3/7 on `conversational`, which is written like real chat replies. In `expected.json`, `verdict` is the correct answer and `knownGap` is what the checker says when it is wrong. `npm test` passing means behaviour is unchanged, not that every verdict is right.

## Where it gets it wrong

| Reference | Answer | Got | Should be |
| --- | --- | --- | --- |
| The tenant pays the landlord a deposit. | The landlord pays the tenant a deposit. | supported | contradicted |
| Tickets cost 10 dollars for adults or 5 dollars for children. | Tickets cost 5 dollars for adults. | supported | contradicted |
| Pets are not allowed in the hotel. | You can bring pets to the hotel. | partial | contradicted |
| Library books can be borrowed for 3 weeks. | Members can borrow library books for 21 days. | partial | supported |

The first two are the dangerous kind. It compares words, not who does what, so the same words in a different order look supported.

## What I would change

I'd add a natural language inference (NLI) model to judge meaning. In a quick trial outside this repo, a small local one (`nli-deberta-v3-xsmall`) got 35/60 on `independent` against 22/60 for this checker, counting `partial` and `unsupported` as one answer. On `adversarial` it got 53/90 against 46/90, and wrongly supported 17 claims against 13. I left it out because it needs a large install and model download, and I wanted something that runs with one command and is easy to follow.

## How it was built

I wrote the policy and answers in `examples/`. Codex wrote the checker, CLI and tests. Claude Code set the constraints, reviewed the code, wrote the `eval/` sets and script, labelled the per-claim verdicts and edited this README.

A separate Claude model (Fable) reviewed the checker, wrote the adversarial set and suggested the latest safety fixes.

Two Codex changes were rejected in review. One hardcoded the words from a bug report. The other got all 14 example claims right by ignoring openings like "since you joined 10 days ago", which also approved false claims. Removing it lowered the example score and made the checker safer.
