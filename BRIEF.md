# Brief: Grounded or not

A support team's AI assistant answers customers from a policy document. Sometimes it adds things the policy never says. Build a small checker: give it a **reference document** and an **AI answer**, and it says which parts of the answer the document supports and which it doesn't.

## Core
- A function or CLI: reference text + answer -> a **verdict for each claim**
- **Three example cases you wrote yourself**: one supported, one not, one in between
- **A test or two** that runs them

## Optional stretches
- Flag required facts the answer left out
- More cases: contradicts the reference, off topic
- A short note on where the checker gets it wrong

## Constraints
- No paid API needed; simple deterministic checks are fine. Any language.
- Runs with one command, easy to follow, no secrets.
