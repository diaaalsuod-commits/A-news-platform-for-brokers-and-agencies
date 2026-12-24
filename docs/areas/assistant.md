# assistant

**Purpose.** The broker's assistant (module AIA, UC-02.10): a message in Arabic or English becomes filters, and the filters
an answer from REIH data (FR-AIA-01 to FR-AIA-05, FR-AIA-07). The panel and the voice (FR-AIA-06) are not built yet.

## Tables it owns

None, and it writes none. Units, projects and areas come from `content`, names of reference items, rates and settings from
`admin`. The state of a conversation is in Redis for 30 minutes: filters, never a word of what was written (NFR-18).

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
| `services/assistant/` | `unit-answer.service.ts`, `project-answer.service.ts` | Units with their alternatives; one project |
| `services/assistant/` | `conversation.store.ts` | The state in Redis, and the day's messages of a user |
| `policies/assistant/` | `system-prompt`, `model-output`, `conversation`, `price`, `unit-filter`, `name-match`, `masking`, `limits`, `text-format`, `answer-text`, `recorded-answers` | Every rule and every text, without Nest or a database |
| `support/llm/` | `gemini.provider.ts`, `ask-models.ts`, `call-guard.ts`, `fake.provider.ts` | The port to a language model, the retry and the fallback, the day's limit and the pause |
| `providers/` | `assistant.module.ts`, `llm.module.ts` | Nest wiring; which provider answers |
| `console/` | `assistant-try`, `assistant-eval`, `assistant-ask` | The commands that call the real provider |

## What it calls in other areas

| Area      | Service               | Method                                                                             | Why                                          |
| --------- | --------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------- |
| `content` | `ProjectReadModel`    | `searchAvailableUnits`                                                             | The units; the map's own conditions (BR-09)  |
| `content` | `ProjectReadModel`    | `nameCandidates`, `nearbyDistricts`                                                | Names as brokers write them; alternatives    |
| `content` | `ProjectReadModel`    | `highestAvailablePrice`, `usedUnitReferenceIds`                                    | Old pounds; types and layouts still in use   |
| `content` | `ProjectReadModel`    | `findPublished`, `unitSummary`, `listPublishedPlans`                               | Questions about a project                    |
| `admin`   | `RatesReader`         | `latest`, `listEnabledCurrencies`                                                  | BR-03                                        |
| `admin`   | `ReferenceDataReader` | `listActive`, `findByIds`                                                          | Property types, layouts, amenities           |
| `admin`   | `SettingsReader`      | `get`                                                                              | BR-07: the stale threshold                   |
| `agency`  | `AgencyService`       | `isActive`                                                                         | A suspended agency gets 403                  |

## One request through the files

1. The guards check the session, the CSRF token, the role and the hour's limit.
2. The service checks the agency, counts the message in the day and loads the conversation.
3. Phone numbers and emails are masked. The model gets the prompt, the masked text and the filters by name.
4. The model's JSON is read by the schema of `packages/contracts/src/assistant.ts`. One that is not valid is never used: one
   retry, then the fallback model, all within 9 seconds.
5. The answer is merged into the conversation. Each name is looked up: the same letters, then a similar name, else a question.
6. The units are read. When there are none: the price raised by 20%, then the three nearest districts within 5 km.
7. `answer-text.policy.ts` writes the text and the spoken summary. Nothing of the model's own text is in them (BR-17).

## Tests

`tests/feature/assistant/`, `tests/feature/content/project-read-model-assistant.e2e.test.ts`, `tests/unit/assistant/`,
`tests/unit/support/llm/` and `tests/unit/console/assistant-*.test.ts`. None calls the real provider.
