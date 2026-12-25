# Evaluation of the assistant's language model (NFR-19)

**Verdict on NFR-19 so far: not passed.** The only complete run (25 December 2026) has 44 of 60 right intents (73.3%, 90% asked) and 38 of 60
exactly right (63.3%, 85% asked).

`pnpm --filter @reih/api assistant:eval` asks 60 invented questions (`apps/api/src/console/assistant-eval-questions.ts`), as the
assistant asks: `gemini-3.5-flash-lite`, one retry, then `gemini-3.1-flash-lite`. The expected answers were committed in d0610c0,
before the first run. None of the questions is in the prompt or among the 30 of AI-T.

## Run of 24 December 2026: questions 1 to 51, **no verdict yet**

The day's 200 real calls were not enough for all 60. The rest is run with `--from 52`; no question is asked twice.

| | Right | NFR-19 asks for |
| --- | --- | --- |
| Right intent | 50 of 51 (98.0%) | 90% of 60 |
| Exactly the right filters | 48 of 51 (94.1%) | 85% of 60 |
| First try alone, exactly right | 40 of 51 | |

To pass, 4 of the last 9 need the right intent and 3 of them exactly the right filters. Those 9 are the 5 project questions and
the 4 out of scope, so neither kind is measured here yet.

| Kind | Exactly right |
| --- | --- |
| Dialect | 13 of 13 |
| Standard Arabic | 7 of 9 |
| English | 10 of 10 |
| Numbers in words | 5 of 5 |
| Old pounds | 5 of 5 |
| Follow-ups | 7 of 8 |
| A new search in a conversation | 1 of 1 |

| # | Question | What was wrong | Effect in the assistant |
| --- | --- | --- | --- |
| 18 | «شقق في ركن الدين تبدأ من 18 مليون» | `SYP` for a currency nobody named | None in a new search |
| 22 | «أريد شقة بسعر 75 ألف يورو كحد أقصى في المالكي» | No answer: all three calls failed to connect or got no reply | "The assistant is not available now" |
| 45 | «شو في بأبو رمانة بدالها؟» after a search in المالكي | `clear: ["place"]` beside the new place | None: a cleared filter is emptied before the new one is set |

64 real calls; time of an answer: median 1.8 s, longest 7.5 s. 10 of the 51 questions needed more than one call.

## Run of 25 December 2026: all 60 questions, **not passed**

On c5ba29f, with the free chat and the free questions in the prompt. The two models are asked as C24 says: the second beside a slow first
one, and the first valid answer wins. 85 real calls; time of an answer: median 2.1 s, longest 9.0 s.

| | Of all 60 | Of the 44 that were answered | NFR-19 asks for |
| --- | --- | --- | --- |
| Right intent | 44 (73.3%) | 44 (100%) | 90% |
| Exactly the right filters | 38 (63.3%) | 38 (86.4%) | 85% |

**Questions 1 to 16 got no answer.** For the first 13 both models ran into the limit of 9 seconds; then the calls failed after 6.4 s, 4.0 s
and 4 ms with no HTTP status, and from question 17 on every question was answered. A failure after 4 ms never reached Google, so the
connection of this computer is the likely cause. It is not proven: the code did not keep the connection's error code (it does since
c326e88). The figures of the 44 are no verdict: 13 of the 16 are the dialect questions.

| # | Question | What was wrong | Effect in the assistant |
| --- | --- | --- | --- |
| 18, 33, 34 | A price without a currency | `SYP` instead of `NOT_SAID` | None: the code takes it back (C25) |
| 40 | "Villa in Yaafour under 8 billion old pounds" | The place translated to «يعفور» | None: the same place is found |
| 45 | «شو في بأبو رمانة بدالها؟» | `clear: ["place"]` beside the new place | None |
| 51 | «انسى كل شي، بدي فيلا بيعفور» | `clear` beside a new search | None: a new search starts empty |

**Changes of the expected answers before this run:** the four questions 57 to 60 expect `CHAT` instead of `OUT_OF_SCOPE` (they had never
been asked), and a place is a list. All four were right. Nothing else changed. «شقة صغيرة تحت السبعين متر بالميدان» still expects no
order: a vague word with its own number is no order (C32).

**What is left:** the whole run again with a steady connection:

```
pnpm --filter "@reih/api..." build
pnpm --filter @reih/api assistant:eval
```

**An invalid run (decided on 25 December 2026, before the next run).** The command checks the connection once before question 1. When three
questions in a row get no HTTP answer from either model (no connection, or our own time limit), it stops and reports
`INVALID (connection)`, without any percentage. An invalid run is repeated from question 1 and never patched, so `--from` is not used to
complete one. The questions, the expected answers and the prompt did not change with this rule.
