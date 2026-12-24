# Evaluation of the assistant's language model (NFR-19)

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
