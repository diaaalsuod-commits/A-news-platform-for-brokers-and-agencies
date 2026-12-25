# assistant

**Purpose.** The broker's assistant (module AIA, UC-02.10): a message in Arabic or English becomes filters, and the filters
an answer from REIH data (FR-AIA-01 to FR-AIA-05, FR-AIA-07). General questions are answered in the language model's own words,
checked and labelled (BR-17). The panel and the voice (FR-AIA-06) are in
`packages/ui`: "The panel" below.

## Tables it owns

None, and it writes none. Units, projects and areas come from `content`, names of reference items, rates and settings from
`admin`. The state of a conversation is in Redis for 30 minutes: filters, and the last three
exchanges of general chat, masked (NFR-18).

## Endpoints

| Method and path                   | Roles                    | What it does                                                        |
| --------------------------------- | ------------------------ | ------------------------------------------------------------------- |
| `POST /api/v1/assistant/messages` | `broker`, `agency_admin` | Answers a message, or the choice of an option of the last question |

30 messages an hour (`@RateLimit`) and 100 a calendar day of Syria (`ConversationStore`), 300 characters each. Redis down
is 503. A language model that does not answer is 200 with `kind: UNAVAILABLE`.

## Files

All paths are under `apps/api/src/`.

| Folder | Files | Role |
| --- | --- | --- |
| `controllers/assistant/` | `assistant.controller.ts` | HTTP only |
| `services/assistant/` | `assistant.service.ts` | One message: masks it, asks the model, finds the names, answers |
| `services/assistant/` | `unit-answer.service.ts`, `project-answer.service.ts`, `data-answer.service.ts` | Units with their alternatives; one project; counts, prices, lists and places |
| `services/assistant/` | `conversation.store.ts` | The state in Redis, and the day's messages of a user |
| `policies/assistant/` | `system-prompt`, `model-output`, `conversation`, `price`, `unit-filter`, `name-match`, `masking`, `limits`, `currency-words`, `place-synonyms`, `letters`, `understood` (vague words, wishes), `chat-reply` (the check), `small-talk`, `basic-reader`, `text-format`, `answer-text`, `data-text`, `recorded-answers` | Every rule and every text, without Nest or a database |
| `support/llm/` | `gemini.provider.ts`, `ask-models.ts`, `call-guard.ts`, `fake.provider.ts` | The port to a language model, the first model and the fallback beside it, the day's limit and the pause |
| `providers/` | `assistant.module.ts`, `llm.module.ts` | Nest wiring; which provider answers |
| `console/` | `assistant-try`, `assistant-eval`, `assistant-ask`, `assistant-free`, `assistant-call-try` | The commands that call the real provider; the last is the proof of docs/plans/voice-call.md |

## What it calls in other areas

| Area      | Service               | Method                                                                             | Why                                          |
| --------- | --------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------- |
| `content` | `ProjectReadModel`    | `searchAvailableUnits`                                                             | The units; the map's own conditions (BR-09)  |
| `content` | `ProjectReadModel`    | `nameCandidates`, `nearbyDistricts`                                                | Names as brokers write them; alternatives    |
| `content` | `ProjectReadModel`    | `highestAvailablePrice`, `usedUnitReferenceIds`                                    | Old pounds; types and layouts still in use   |
| `content` | `ProjectReadModel`    | `figuresByDistrict`, `figuresByProject`, `figuresByDeveloper`                      | General questions, with the search's rules   |
| `content` | `ProjectReadModel`    | `namesProject`, `listFilterAreas`                                                  | The check of a reply; the basic reader       |
| `content` | `ProjectReadModel`    | `findPublished`, `unitSummary`, `listPublishedPlans`                               | Questions about a project                    |
| `admin`   | `RatesReader`         | `latest`, `listEnabledCurrencies`                                                  | BR-03                                        |
| `admin`   | `ReferenceDataReader` | `listActive`, `findByIds`                                                          | Property types, layouts, amenities           |
| `admin`   | `SettingsReader`      | `get`                                                                              | BR-07: the stale threshold                   |
| `agency`  | `AgencyService`       | `isActive`                                                                         | A suspended agency gets 403                  |

## One request through the files

1. The guards check the session, the CSRF token, the role and the hour's limit.
2. The service checks the agency, counts the message in the day and loads the conversation.
3. Phone numbers and emails are masked. The model gets the prompt, the masked text, the filters by name and the last general
   chat.
4. The model's JSON is read by the schema of `packages/contracts/src/assistant.ts`. One that is not valid is never used. The
   fallback model is asked too when the first has failed or has not answered after 2.5 seconds; the first valid answer wins, all
   within 9 seconds. SYP that the message does not name counts as not said.
   When no model answers: small talk gets fixed words, a plain search is read by `basic-reader.policy.ts`, and anything else is
   told why.
5. General chat ends here: the reply is checked and shown with its label. Otherwise the answer is merged into the conversation. «الشام» is looked up as دمشق. Each name is looked up: the same letters, then a similar name, else a question.
6. The units are read. When there are none: the price raised by 20%, then the three nearest districts within 5 km.
7. `answer-text.policy.ts` writes the short text and the spoken summary; the units themselves are data, for the cards. Nothing of the model's own text is in them (BR-17).

## The panel

Paths under `packages/ui/src/`. The map explorer mounts it (`views/explore/map-explorer.tsx`) and gives it the links to the project
card and to the map's filters.

| File | Role |
| --- | --- |
| `views/assistant/assistant.tsx` | The button over the map, and what closing the panel does with the focus |
| `views/assistant/assistant-panel.tsx` | The panel: notice, examples, conversation, waiting, failure, input, microphone |
| `views/assistant/assistant-answer.tsx`, `assistant-unit.tsx` | One answer; one unit as a card |
| `hooks/use-assistant.ts` | The conversation: ask, choose, retry, new conversation. In memory only (NFR-18) |
| `hooks/use-speech.ts` | The browser's speech recognition and voices (FR-AIA-06) |
| `view-models/assistant-model.ts`, `speech-model.ts` | The rules without React |

The microphone is allowed to broker-web alone (`packages/config/next/security-headers.mjs`). `pnpm e2e` starts the API with the fake
provider, which knows the sentences of `recorded-answers.policy.ts` only (`apps/e2e/dev-server.ts`).

## Tests

`tests/feature/assistant/`, `tests/feature/content/project-read-model-assistant.e2e.test.ts`, `tests/unit/assistant/`,
`tests/unit/support/llm/` and `tests/unit/console/assistant-*.test.ts`; `apps/e2e/tests/assistant.spec.ts`, `assistant-voice.spec.ts`
and the panel's states in `accessibility.spec.ts`. None calls the real provider.
