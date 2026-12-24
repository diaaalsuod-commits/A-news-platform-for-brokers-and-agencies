# Phase 9, plan

The AI assistant comes first (docs/plans/ai-assistant.md; its section 12 wins where the sections differ). Then the
Should requirements in the D-01 order.

## AI-0a: the plan checked against the code (2026-12-24)

No code, no migration and no write to a database. The figures of the database come from SELECTs on the local `reih` in a
read-only session; the provider's facts come from its documentation as served on 2026-12-24. Paths without a folder
are under `apps/api/src/`.

### 1. The search of available units

- **Owner: `content`.** `explore` owns no table and reads through `ProjectReadModel` (`services/content/index.ts`,
  `services/explore/explore.service.ts`).
- **Missing method.** `findInBounds` (`repositories/content/project-read.repository.ts:584`) returns projects and needs
  a `bbox`; `listPublishedUnits` (`:499`) needs one `projectId`. Nothing returns units across projects.
- AI-3 adds to `ProjectReadModel`: `searchAvailableUnits(filter, sort, limit)` → at most 5 units with their project,
  district, price and verification date, and the total. It reuses `unitConditions` (`:242`), so BR-08 and BR-09 stay one rule.
- It also adds `highestAvailablePrice()`: R8 compares an amount with it, and no method gives it.

### 2. The search of names (FR-FLT-01)

- `suggest()` (`:617`) can be called for projects, districts and developers. It returns no score, and **no
  governorate**: «شقة بدمشق» would find nothing. `listFilterAreas()` (`:708`) has both levels.
- **R1 is wrong about it.** It finds with `ILIKE '%q%'` (`:644`); the trigram similarity only orders what was found.
  Measured with the functions of the local PostgreSQL:

| Typed       | Against                    | Found today | `similarity` | `word_similarity` |
| ----------- | -------------------------- | ----------- | ------------ | ----------------- |
| «المزه»     | المزة                      | **no**      | 0.50         | 0.67              |
| «مزة»       | المزة                      | yes         | 0.25         | 0.50              |
| «بالمزة»    | المزة                      | no          | 0.44         | 0.57              |
| «المزه»     | المزرعة (another district) | no          | 0.40         | **0.67**          |
| «كفرسوسة»   | كفر سوسة                   | no          | 0.55         | 0.55              |
| «ابو رمانه» | أبو رمانة                  | no          | 0.33         | 0.50              |

- Similarity alone is not safe: «المزه» is as near to المزرعة as to المزة by `word_similarity`, and the right answer
  «مزة» scores only 0.25. So: normalise the letters first (ة/ه, أ إ آ/ا, ى/ي, spaces, the article), take the exact
  normalised name, and use similarity only when there is none. This needs one more read method in content, `resolveNames`.
  The lists are short (184 districts and 30 published projects in `reih`), so no index and no migration.

### 3. Bedrooms, property types, centres, nearest districts

- `layouts.bedrooms` is a smallint: 0 studio, 1 to 5, 6 for `6plus` (`database/seeders/admin.seeder.ts`). The admin may
  enter up to 20 (`packages/contracts/src/admin.ts:207`), so "6 or more" is `>= 6`, never `= 6`.
- Property type codes: `apartment`, `garden_apartment`, `roof_apartment`, `villa`, `attached_villa`. A code is
  required and fixed after creation, so it is safe as an enum. `ReferenceDataReader.listActive('property-types')`.
- **In the local database 22 of the 27 active property types are left from e2e runs** (`e2e_type_…`); all would go
  into the enum. Reset that database before the owner's trials of AI-4.
- `areas.center` is geography(Point,4326), not null (`models/content/area.model.ts:34`). `ST_DWithin(…, 5000)` and
  `ST_Distance` work on it as it is. **No nearest district within 5 km for 3 of the 15 seeded ones**: Al-Tall,
  Sahnaya and Yaafour. Qudsaya has one, Jaramana two. "No nearby district" is a normal answer and needs its text.

### 4. Rate limits and Redis

- `@RateLimit(...)` takes several limits (`middleware/rate-limit.ts:79`), so hour and day fit in one line, with
  `userKey`. A refused message of the hour does not count for the day when the hour is given first.
- Redis down: `whenRedisDown: 'reject'` answers 503 (`:93`), at once, because the client queues nothing
  (`providers/redis.module.ts:15`).
- **The day is not a calendar day**: it is 24 hours from the first message. NFR-06 and FR-CNT-02 count a daily limit by
  the Syria calendar day. Question 4.
- R5's global counter cannot use `RateLimiter`: it is in `middleware/`, which a service may not import. It becomes a small
  counter on the injected `REDIS` (`support/queue/index.ts`).

### 5. Currency, stale, on request

All reachable through public interfaces, nothing to add: `RatesReader.latest` (null for SYP, a disabled currency
or one without a rate) and `convertToSyp` (`support/localization/conversions.ts:19`); `isStale` from
`services/content/index.ts` with `SettingsReader.get()`; on-request units have no price (`shownPrice`, `:269`) and never match a unit
filter, because `unitConditions` asks for `available`.

### 6. The map and the Seller tab

- The filters and the open card are React state **inside** `MapExplorer` (`packages/ui/src/views/explore/map-explorer.tsx:66`
  and `:71`), kept for the tab in sessionStorage (`reih.explore.v2`). No other component can set them. So the assistant's
  panel is mounted inside `MapExplorer` and gets two callbacks; no new store and no address.
- «عرض على الخريطة» = `setFilters(…)` **and** `centerOn(…)` (`:187`): a district filter alone does not move the map, and
  the map loads only its visible box.
- Three gaps between the two: the map keeps a district under its governorate, so the answer must carry `governorateId`;
  the map's price is typed in the **user's display currency**, so a SYP limit is converted, the maximum rounded up and the minimum down;
  the map has no sort.
- Seller tab: `setOpen({ id, tab: 'seller', unitId: null, full: false })`, the shape of `OpenProject`
  (`packages/ui/src/view-models/project-model.ts`); the unit card's Contact already does the same with `onTab('seller')`.
  On a phone `full: true`. Nothing is revealed by it (FR-CNT-01).

### 7. The microphone (R14)

One function gives the header to both apps: `packages/config/next/security-headers.mjs:40`. AI-5 gives it an option and
broker-web's `next.config.ts` sets it. **Two** tests hold the value, and the plan names only the first:
`apps/e2e/tests/security-headers.spec.ts:47` (both apps in one loop, to be split) and
`packages/ui/src/security-headers.test.ts:48`. Also `docs/security.md:47` and `:56`.

### 8. The no-dollar test and the log

- `apps/api/tests/unit/architecture/no-dollar.test.ts` reads every tracked file of `apps/`, `packages/` and `perf/`: the prompt,
  the 20 and the 60 questions included. A question about that currency must be built in pieces, as the test itself does.
- pino-http logs no body, and a refused body answers with the field and the rule only, and is not logged. **Two ways are left for the text to reach the
  log:** an unexpected error is logged with its message and simple properties (`middleware/http-exception.filter.ts:82`,
  `support/http/log-safety.ts`), and a provider's error may quote the request. So the provider's message stays out
  of the error's message and properties, from AI-T on, and an API test looks for the text in the whole log.

### The provider, from its documentation of 2026-12-24

| #   | Finding                                                                                                                                                                             | Consequence                                                                                   |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| P1  | **Syria is on the published list of regions** (ai.google.dev/gemini-api/docs/available-regions). Section 10 of the plan says it is not, from a stored copy of 2 November 2026.      | That risk falls to "watch". The list says nothing about one key or project: AI-T is the test. |
| P2  | The terms (effective 23 March 2026) allow **only Paid Services** when the application is offered to users in the European Economic Area, Switzerland or the United Kingdom.         | The free tier must not serve a user there, a remote demonstration included. Question 5.       |
| P3  | On the free tier Google may use the text to improve its products, and human reviewers may read it.                                                                                  | R6 and the notice in the panel are necessary, not optional.                                   |
| P4  | `generateContent` is called legacy; the Interactions API (`POST /v1beta/interactions`) is recommended for new projects. It stores each request by default (1 day on the free tier). | `GeminiProvider` uses Interactions with `store: false` (NFR-18).                              |
| P5  | `temperature` is deprecated: ignored by `gemini-3.5-flash-lite`, and later models may refuse it.                                                                                    | "Temperature 0" of section 4 is dropped. Two runs may differ.                                 |
| P6  | `maxLength` is not enforced by the provider; `minimum`, `maximum` and `enum` are.                                                                                                   | zod stays the judge of every answer.                                                          |
| P7  | The limits per minute and per day are not published for these models; they are shown only in the owner's AI Studio. Daily quotas reset at midnight Pacific time.                    | The owner gives both numbers; R5's global counter needs them.                                 |

## Files per step

| Step  | Files                                                                                                                                                                                                                                                                                                                                                |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AI-0b | docs/srs.md, docs/decisions.md, docs/progress.md, CLAUDE.md                                                                                                                                                                                                                                                                                          |
| AI-1  | `packages/contracts/src/assistant.ts` (request and response beside the schema of AI-T); `policies/assistant/`: merge-filters, price, masking, name-letters, fallback, answer-text, rate-limits; `packages/i18n` (number words, the texts in ar and en)                                                                                               |
| AI-2  | `support/llm/`: compatible and fake providers, circuit breaker, first JSON object; `config/env.schema.ts`, `.env.example`; `providers/llm.module.ts`; `console/assistant-eval*`                                                                                                                                                                      |
| AI-3  | `controllers/assistant/`, `services/assistant/` (service, conversation state, daily counter, `index.ts`), `providers/assistant.module.ts`, `app.module.ts`; in content: the read methods of points 1 and 2 and nearest districts; the lists of `area-graph.test.ts` and `endpoints.e2e.test.ts`, docs/security-endpoints.md, docs/areas/assistant.md |
| AI-4  | `packages/ui/src/views/assistant/`, `view-models/assistant-model.ts`, `hooks/use-assistant.ts`, `map-explorer.tsx`, styles, messages; `apps/e2e/tests/assistant.spec.ts`; docs/design/ui/README.md ("Screens without a reference file")                                                                                                              |
| AI-5  | `packages/ui/src/hooks/use-speech.ts`, the header files of point 7, `apps/e2e/tests/assistant-voice.spec.ts`                                                                                                                                                                                                                                         |

No new dependency and no migration are needed.

## Endpoint

`POST /api/v1/assistant/messages`, `@Roles('broker', 'agency_admin')`, CSRF, `@RateLimit` for hour and day per user.
Body `{ conversationId?: uuid, message: string (1 to 300) }`; 200 with section 6 of the plan. 400 invalid, 401, 403 (role,
suspended agency), 429, 503 (Redis down). A failing provider is **200 with `kind: UNAVAILABLE`**, because the panel
shows it as an answer with the link to the filters. The state is stored under the user's id, so another user's
`conversationId` starts an empty conversation.

## Tests by ID

| ID        | Tests                                                                                                                                                                            |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-AIA-01 | API: only available units of published projects under the price; no draft, no on-request unit; SYP beside the display currency; stale is marked. e2e: a question gives the units |
| FR-AIA-02 | Unit: merge of set and clear. API: «وبثلاث غرف؟» keeps place and price; the state ends after 30 minutes; another user cannot read it. e2e                                        |
| FR-AIA-03 | API: +20% first, then the 3 nearest within 5 km; a district with none; the text begins with «لا يوجد». e2e                                                                       |
| FR-AIA-04 | API: each topic of a project, an unknown topic, a draft project is "not found". e2e                                                                                              |
| FR-AIA-05 | API: no phone and no e-mail in any kind; the fixed reply; the clarifying question. e2e: the Seller tab opens with nothing revealed                                               |
| FR-AIA-06 | e2e with mocked speech: the text appears and is not sent by itself; the button is hidden without it. The owner by hand                                                           |
| FR-AIA-07 | API: the 31st of the hour, the 101st of the day, 301 characters, Redis down, provider down within 10 s. e2e: unavailable                                                         |
| BR-17     | API: every number and name of an answer is a row of the database; a model text never appears                                                                                     |
| NFR-18    | API: the captured request has no id and a masked text; the log holds no part of the question. Unit: masking keeps «30000000»                                                     |
| NFR-19    | `assistant:eval`, by hand                                                                                                                                                        |
| NFR-09    | The table test of every endpoint                                                                                                                                                 |

## Commits, in order

1. AI-T (this session). 2. AI-0b, docs. 3. AI-1 contracts and policies. 4. AI-1 texts and number words. 5. AI-2 providers and
   environment. 6. AI-2 the 60 questions and `assistant:eval`. 7. AI-3 read methods of content. 8. AI-3 the area and its
   endpoint. 9. AI-4 the panel. 10. AI-4 e2e. 11. AI-5 the header. 12. AI-5 voice. 13. AI-6, docs.

## Sketch of the panel

No reference file exists for it, so it takes the parts of 05 and 06b (docs/design/ui/README.md): the same tokens, a floating
panel of radius 12 px, SVG icons and no emoji, logical properties only. The project card floats at the inline **end**; the
assistant takes the inline **start**, so both can be open. Focus goes to the input when it opens and back to its button
when it closes; Esc closes it.

Desktop, Arabic (inline start is on the right):

```
┌────────────── الخريطة ──────────────┬──────────────────────────────┐
│ [بطاقة المشروع]                     │ المساعد        [صوت ○]  [✕]  │
│                                     │ لا تكتب بيانات زبائن: الرسائل │
│        ● 1.20M                      │ تعالجها خدمة لغوية خارجية.    │
│              ◆                      │ ┌ شقة بالمزة بأقل من 30 مليون ┐│
│                                     │ نعم، يوجد 4 شقق في المزة…     │
│   (7)                               │ • مشروع … · 95 م² · 27,500,000│
│                                     │   ل.س · تحقق 15 كانون الأول   │
│                                     │   [افتح الوحدة] [جهة الاتصال] │
│                                     │ [عرض على الخريطة]             │
│                                     │ [اكتب سؤالك…      ] [م] [إرسال]│
└─────────────────────────────────────┴──────────────────────────────┘
```

Desktop, English (inline start is on the left):

```
┌──────────────────────────────┬─────────────── map ─────────────────┐
│ Assistant     [Voice ○]  [✕] │                     [project card]  │
│ Do not type client details:  │                                     │
│ an external language service │         ● 1.20M                     │
│ processes the messages.      │                                     │
│ Yes, 4 apartments in Mezzeh… │              ◆                      │
│ • Project … · 95 m² · SYP …  │                                     │
│   [Open unit] [Contact]      │                          (7)        │
│ [Show on map]                │                                     │
│ [Type a question…] [M] [Send]│                                     │
└──────────────────────────────┴─────────────────────────────────────┘
```

Phone: a button «المساعد» / "Assistant" over the map opens it full screen, like the full project card; the input stays at the
bottom, and «عرض على الخريطة» and the links of a unit close it first.

```
┌────────────────────┐   ┌────────────────────┐
│ المساعد        [✕] │   │ Assistant      [✕] │
│ (الرسائل)          │   │ (messages)         │
│ • مشروع … 95 م²    │   │ • Project … 95 m²  │
│   [افتح] [اتصال]   │   │   [Open] [Contact] │
│ [عرض على الخريطة]  │   │ [Show on map]      │
│ [اكتب…] [م] [إرسال]│   │ [Type…] [M] [Send] │
└────────────────────┘   └────────────────────┘
```

States: empty (three example questions), waiting, no result with alternatives, clarify (buttons with the names),
unavailable (link to the filters), limit reached, error with retry (the text stays in the input).

## SRS v4.1: the exact changes (AI-0b)

| Place                                 | Change                                                                                                                                               |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Change note, title, opening paragraph | v4.1 and its date; 85 functional (71 Must, 14 Should), 19 non-functional, 17 rules, 51 use cases; three external services                            |
| 1.1                                   | Version, date, status                                                                                                                                |
| 1.3                                   | One more line in the scope: the assistant                                                                                                            |
| 1.7                                   | Revision 4.1                                                                                                                                         |
| 2.1                                   | "2 external systems" becomes 3 in the text and the caption; the figure is redrawn in P10                                                             |
| 2.2                                   | New secondary actor Language Model Service (UC-02); "two external systems" becomes three; the removed-actors row keeps exchange-rate and places only |
| 2.3, 2.4, 2.5, 2.6                    | "Ask"; voice needs speech recognition and a microphone; the provider behind a port; the assumption that its free tier stays available                |
| 3.1, 3.2                              | The assistant panel; the language model service and the browser's speech services                                                                    |
| 4                                     | Counts, the module table (AIA: 7 Must, 0 Should; total 71 and 14), 13 modules, new section 4.13 with FR-AIA-01 to 07                                 |
| 5                                     | "50" becomes 51 (45 Must, 6 Should); 5.1 secondary actors; UC-02 is UC-02.1 to UC-02.10, 9 / 1; new row UC-02.10                                     |
| 6                                     | NFR-07 (voice), NFR-18, NFR-19                                                                                                                       |
| 7                                     | BR-17                                                                                                                                                |
| 9                                     | The row "AI assistant" keeps only answers written by the model                                                                                       |
| 10.3                                  | D-05                                                                                                                                                 |

Two texts of the plan change on the way: section 7 of the plan names "Gemini API (free tier)" as decided, and FR-AIA-01
says "at or below" while «بأقل من» is strictly below (question 7).

## Open questions, each with a recommendation

1. **«شقة»**: only `apartment`, or also `garden_apartment` and `roof_apartment`? The schema allows one type. _Recommended:_ the
   three; the backend widens it, because a broker who says «شقة» accepts them.
2. **"Delivered in 2027"**: the schema has only an upper bound, so 2026 matches too. _Recommended:_ accept it in v1.0 and
   say «حتى نهاية 2027» in the answer.
3. **`NEWEST`** has no definition. _Recommended:_ the project's publication date.
4. **100 messages a day**: Syria calendar day or 24 hours from the first message? _Recommended:_ the calendar day (NFR-06), with a
   small counter of its own; the hour stays with `@RateLimit`.
5. **Users in the EEA, Switzerland or the United Kingdom**, the committee or a remote demonstration included? P2 then asks for a paid key.
   _Recommended:_ none on the free key; decide before the demonstration.
6. **"The end of next year"** needs today's date, and section 5 sends none. _Recommended:_ add the current year and quarter of
   Syria to the prompt; it is no personal data.
7. **«بأقل من 30 مليون»** includes 30,000,000? _Recommended:_ yes, as FR-AIA-01 says, like the map's filter.
8. **The daily limits of the free key** are shown only in the owner's AI Studio. _Recommended:_ the owner reads both models' numbers
   before AI-2; the global counter needs them.
9. **The local database** before the trials of AI-4: _recommended_ to reset it (point 3), with the owner's OK then.
10. **The supervisor's approval** is still needed before AI-1.

## AI-T: the provider trial

- `packages/contracts/src/assistant.ts`: the output schema of section 5 (zod, and as JSON Schema for the provider).
- `apps/api/src/support/llm/`: the port `LlmProvider` and `GeminiProvider`.
- `apps/api/src/policies/assistant/system-prompt.ts`: the first system prompt.
- `apps/api/src/console/assistant-try*.ts`: the command, its 20 questions and the comparison.

Build, then run (from the repository's folder):

```
pnpm --filter "@reih/api..." build
pnpm --filter @reih/api assistant:try
```

**How an answer is judged**, fixed before the first run: right means the same intent, mode, topic, price unit and
currency, the same cleared fields in any order, and exactly the same filters; a filter given as null counts as absent.
Names are compared after the letter rules of point 2. For `OUT_OF_SCOPE` only the intent counts (section 5). No question of
the trial is an example in the prompt (a unit test checks it).

## Built in AI-1 to AI-3 (2026-12-24): what differs from the plan

| Subject | Plan | Built | Why |
| --- | --- | --- | --- |
| Time of a question | 8 s for each call | 9 s for all calls together: 4 s for a call of the first model, at least 2.4 s for the fallback | Three calls of 8 s break the 10 s of FR-AIA-07. **Open problem below** |
| Choice of an option | Not described | `choiceId` in the request, instead of a message | FR-AIA-05 asks which one is meant, and the answer to it needs no model |
| Response | Section 6 | `price` and `rate` as in the project card; `map` for "Show on map"; `project` for its link | One shape of money in the whole API (BR-03) |
| Price of a follow-up | Not described | Without a currency word it stays in the currency of the conversation; bounds in another currency are dropped | «خليها 120 ألف» after euros is in euros |
| Old state after a failed answer | Not described | Unknown name, unavailable or out of scope: the conversation stays as it was | |
| Name lookup | Thresholds not given | The same letters; else 0.5 and 0.15 ahead of the next; else a question from 0.25 on | Measured on the seeded areas: «المزعة» is 0.38 from المزرعة and 0.29 from المزة |
| Circuit breaker | One | One for each model | The fallback still answers while the first model rests |

### Open after AI-3

1. **The provider is often slower than 4 seconds.** In the ten questions through the service (AI-3), two of ten ended as "unavailable":
   the first model passed 4 s, then failed again, and the fallback passed what was left. Within the 10 s of FR-AIA-07 a sequence of
   three calls cannot do better. Proposal: ask the fallback model when the first has not answered after 2.5 s, without giving the
   first one up, and take the first valid answer. It costs more calls. Not built: it changes C22.
2. **The first model fails more than the fallback.** On this evening `gemini-3.1-flash-lite` as first gave 25 of 30 right at the first
   try, against 16 of 30 for `gemini-3.5-flash-lite`. One evening is not enough to change the order.
3. **`SYP` for a currency nobody named** stays in some answers. In a new search it changes nothing. In a follow-up of a search in euros it
   would. Proposal, not built: when the message has no word for a currency (a fixed list in both languages), the code reads
   `NOT_SAID`, whatever the model says.
4. «الشام» for دمشق is not found: the two words share no letters. Proposal: a short list of such names, decided by the owner.
5. Questions 52 to 60 of NFR-19 are not asked yet (docs/assistant-eval.md).
6. 15 requests a minute for each model are the limit of the whole platform, not of one broker.

**After the owner's batch of 2026-12-24:** 1, 3 and 4 are built (C24 to C26 of docs/plans/ai-assistant.md). 2 and 6 stay as they are.

## Built in the corrections, AI-4 and AI-5 (2026-12-24): what differs from the plan

| Subject | Plan | Built | Why |
| --- | --- | --- | --- |
| `displayText` | The whole answer with every unit | The short answer; the units are in `items` only | The panel shows each unit as a card, so the lines would be there twice |
| «عرض على الخريطة» under alternatives | `map` held what was asked for | `map` holds the listed units: the raised price, or the nearby districts | With the old one, "Show on map (2 units)" opened a map without a project |
| Units of one named project | `map` as for any search | `map` is null and `project` is given: «افتح المشروع» instead | The map has no filter for a project, so it would show other projects too |
| "Show on map" after a change of the display currency | Not described | Hidden for an older answer that has a price | Its amount would be read in the new currency (BR-03) |
| Zoom of "Show on map" | `centerOn` | `centerOn` with a zoom at which the whole area fits the screen | The map loads only what it shows |
| Focus when the panel opens on a phone | The input | The title | The phone's keyboard would cover the examples and the answer |
| The conversation on the screen | Not described | In memory for the logged-in user: it survives a change of language (SRS 3.1), and a reload ends it | A question may name a client, so nothing is written to the browser's storage (NFR-18) |
| Limits | One text | The hour says when it ends; the day says tomorrow | FR-AIA-07 |
| The fake provider | Counted like the real one | Not counted, no pause after failures | An e2e run used up the real calls of the same day |
| e2e with a `pnpm dev` that already runs | Not described | The assistant spec stops before its first question | That server may have the real provider (C3) |
| Voice during the waiting time | Not described | The microphone rests while an answer is awaited; reading aloud stops when the broker speaks | |
| Pictures of the panel | — | `pnpm --filter @reih/e2e screens assistant.spec.ts`, on answers written in `apps/e2e/assistant-mock.ts` | No log-in and no write to the database |

### Open after AI-5

1. Real speech is not tested by any program: recognition of Syrian dialect, the browser's voices, and Safari. FR-AIA-06 waits for
   the owner's check by hand.
2. Safari lets a page speak later only after it has spoken in a tap, as far as we know; the Voice button does that with an empty text.
   It could not be tried here: there is no Apple device.
3. Not from this work: the Arabic name of a map cluster with one or two projects («مجموعة من مشروعين») does not contain the number
   that is drawn on it (WCAG 2.5.3). axe found it when a cluster was on the screen; the accessibility spec had none until now.
