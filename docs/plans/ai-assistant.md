# AI assistant — chat and voice search for brokers (plan)

Proposed by the project owner on 2026-12-19. **Order changed by the owner on 2026-12-24: the assistant is built first in
Phase 9, before any Should requirement.** Requirements: SRS v4.1, written in step AI-0b from this plan (module AIA).
Supervisor approval is needed before AI-1, because v4.0 lists the AI assistant as future work (Section 9) and removed
the language model service as an actor (Section 2.2).

## 1. Goal

A broker signed in to the Broker Web App asks in Arabic or English, by text or by voice:

> «في شقة بالمزة بأقل من 30 مليون؟»

and gets an answer built **only from REIH data**:

> «نعم، يوجد 4 شقق في المزة بأقل من 30,000,000 ل.س: … الأسعار محدّثة بتاريخ 15/12/2026.»
> [عرض على الخريطة] [افتح الوحدة] [اعرض جهة الاتصال]

then refines it («وبثلاث غرف؟», «وفي المالكي؟») or asks about a project («متى تسليم مشروع الياسمين؟»).

## 2. Owner decisions (2026-12-19)

| #   | Decision                                                                                                                                                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Users: Brokers and Agency Admins inside broker-web only. No public or client-facing assistant (the Client is not an actor, SRS 2.2).                                                                                                                 |
| 2   | Every message goes to a language model that returns **structured JSON only** (no internal rule parser). The model never writes the answer text.                                                                                                      |
| 3   | Three intents: `SEARCH_UNITS`, `PROJECT_INFO`, `OUT_OF_SCOPE`.                                                                                                                                                                                       |
| 4   | Follow-up questions use a conversation state kept on the server. The model returns **only the change** of this message; the code merges it.                                                                                                          |
| 5   | Zero results: alternatives come from fixed code rules, never from the model: (1) the same place with the maximum price +20%; (2) the original price in the nearest districts.                                                                        |
| 6   | Voice: browser Web Speech API for input; spoken output is a short summary (`speechText`) separate from the full screen text (`displayText`). Voice is an optional toggle; text always works.                                                         |
| 7   | Free provider: Google AI Studio (Gemini API, free tier), Gemma family first, Gemini Flash-Lite as fallback, behind a replaceable provider port. The model names are values of `.env`, chosen by the owner at AI-6 from the list that his key offers. |

## 3. Decisions taken in review (2026-12-19)

| #   | Decision                                                                                                                                                                                                                                                                                                     | Reason                                                                                                                                                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Place, project and developer names are **not** sent as enums. The model returns the name as heard (`place_text`, `project_text`, `developer_text`); the backend resolves it with the existing pg_trgm search (FR-FLT-01). One match is used, 2–3 matches give a clarifying question, none gives "not found". | Token budget of the free tier (per-minute token limit for the whole project); the list changes with every publish; the model cannot invent an id; dialect spellings («المزه») are handled by trigram similarity. |
| R2  | Only small fixed lists are enums: intent, mode, stage, sort, topic, currency. Property types are an enum built at request time from the active reference data (a short list).                                                                                                                                | Small, stable, cheap.                                                                                                                                                                                            |
| R3  | Nearest districts are found by the distance between district centre points (PostGIS, `areas` already has a centre, FR-DAT-03): the 3 nearest within 5 km. No adjacency table.                                                                                                                                | No migration, no manual data entry.                                                                                                                                                                              |
| R4  | Conversation state lives in Redis (key per user and conversation, 30-minute sliding expiry). No new table.                                                                                                                                                                                                   | No migration; NFR-11 (no new personal data).                                                                                                                                                                     |
| R5  | Rate limits are constants in a policy file (like `LOGIN_RATE_LIMITS`): 30 messages per hour and 100 per day per user, message ≤ 300 characters, `whenRedisDown: 'reject'`. A global daily counter stops calling the provider below its free quota.                                                           | No settings column, so no migration.                                                                                                                                                                             |
| R6  | Phone-like numbers (Syrian mobile/landline patterns: `+963…`, `00963…`, `09…`, 7+ digits with separators) and e-mail addresses are masked **before** the text leaves the server. Plain amounts («30000000», «30 مليون») are not masked.                                                                      | Free-tier terms: no personal data; a broker may type a client's details.                                                                                                                                         |
| R7  | Prices in a request may be in SYP or in an **enabled** display currency (EUR, AED, SAR, TRY); the backend converts to SYP with the latest rate first (BR-03). Any other currency answers a fixed message. The prompt never names a currency outside this list.                                               | BR-03; the no-dollar guard test scans `apps/`, `packages/`, `perf/`.                                                                                                                                             |
| R8  | Old pound: `price_unit = OLD_POUND` divides by 100. If the unit is unspecified and the amount is more than 10× the highest published unit price, the assistant asks «هل تقصد بالليرة القديمة؟».                                                                                                              | Many people still quote old pounds (1 new = 100 old).                                                                                                                                                            |
| R9  | Units with status `on_request` are excluded from any price search and never show a price (decision Q4 of 2026-11-14). Draft and archived projects never appear (BR-08); only available units count (BR-09). Stale projects carry «بيانات قديمة» in the text and in the speech (FR-PRJ-03, BR-07).            | Existing rules.                                                                                                                                                                                                  |
| R10 | The assistant never returns a sales contact number. «اعرض جهة الاتصال» opens the project card on the Seller tab, where the existing reveal flow runs (BR-10, FR-CNT-01).                                                                                                                                     | No second reveal path.                                                                                                                                                                                           |
| R11 | PROJECT_INFO answers only from stored fields: handover (expected and actual), stage, default payment plan, developer, ownership type, service charge, amenities, price range of available units. Any other topic (finishing, for example) answers «هذه المعلومة غير متوفرة في REIH».                         | The data model has no finishing field.                                                                                                                                                                           |
| R12 | Tests and CI never call the real provider: a `FakeProvider` returns recorded JSON. The fake provider refuses to start when `NODE_ENV=production`. Accuracy is measured by a manual command the owner runs with his own key.                                                                                  | No secret in CI; deterministic tests.                                                                                                                                                                            |
| R13 | Two real adapters behind the port: `gemini`, and `compatible` for any server that speaks the common chat-completions format (for example an open model on our own server through Ollama). (2026-12-24)                                                                                                       | The published list of Gemini regions does not name Syria. The second adapter makes a change of provider a change of `.env`, not of code.                                                                         |
| R14 | The `Permissions-Policy` header allows the microphone for broker-web only (`microphone=(self)`); ops-web keeps `microphone=()`. The test security-headers.spec.ts and docs/security.md change with it. (2026-12-24)                                                                                          | P8.1 denies the microphone in both apps; without this change voice cannot work.                                                                                                                                  |

## 4. Architecture

```
mic (Web Speech API, optional) → text
  → POST /api/v1/assistant/messages  (AuthGuard, CsrfGuard, RolesGuard broker|agency_admin, RateLimitGuard, zod)
  → AssistantController → AssistantService
      1. refuse if the agency is suspended (AgencyService.isActive)
      2. mask phones/e-mails (policy)
      3. LlmProvider.parse(message, currentStateByName)  → JSON  → zod (1 retry, then fallback model, then UNAVAILABLE)
      4. merge into state (merge-filters.policy, pure)
      5. resolve names (pg_trgm via services/<area>/index.ts) → ids, or CLARIFY
      6. query available units of published projects (existing filter rules, BR-08, BR-09) via services/<area>/index.ts
      7. 0 results → fallback.policy steps 1 and 2
      8. build displayText + speechText from templates (numbers to Arabic words in packages/i18n)
  → response → chat panel; speechSynthesis reads speechText when the toggle is on
```

- New area `assistant` in `apps/api`, in the usual layers: `controllers/assistant`, `services/assistant` (with its
  `index.ts`), `policies/assistant` (merge, fallback, price unit, masking — pure functions), `support/llm`
  (`LlmProvider` port, `GeminiProvider`, `CompatibleProvider`, `FakeProvider`; `providers/` holds only the Nest modules), `config` (environment). It **reads no table directly**:
  units, projects, areas and rates come through the existing `services/<area>/index.ts`. Claude Code confirms which
  area owns the unit search and adds one read method there if needed.
- Contracts in `packages/contracts/src/assistant.ts`: the model output schema (zod, exported as JSON Schema for the
  provider), the request and the response.
- Environment (names in `.env.example`, values empty): `ASSISTANT_PROVIDER`
  (`gemini` | `compatible` | `fake`), `ASSISTANT_API_KEY`, `ASSISTANT_BASE_URL` (only for `compatible`),
  `ASSISTANT_MODEL_PRIMARY`, `ASSISTANT_MODEL_FALLBACK`. The key lives only in `.env` on the server.
- Provider call: temperature 0, at most 300 output tokens, 8-second timeout, a circuit breaker (3 failures → no call
  for 60 s → UNAVAILABLE). The provider answer may carry text around the JSON: the first JSON object is extracted,
  then validated by zod.
- **No migration.** `pnpm db:generate` must report "No schema changes".
- broker-web: an «المساعد» button on the map explorer opens a side panel (logical CSS properties, RTL), keyboard
  usable, answers announced with `aria-live` (NFR-14). Item links open the project card or the unit; «عرض على
  الخريطة» applies the filters to the map (through the address when FR-MAP-06 exists, otherwise through the map's
  filter state).
- A one-line notice in the panel: messages are processed by an external language service; do not type client data.

## 5. Model output schema (what the backend accepts)

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["intent", "mode", "set", "clear", "topic", "price_unit", "price_currency"],
  "properties": {
    "intent": { "enum": ["SEARCH_UNITS", "PROJECT_INFO", "OUT_OF_SCOPE"] },
    "mode": { "enum": ["NEW", "REFINE"] },
    "set": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "place_text": { "type": ["string", "null"], "maxLength": 80 },
        "project_text": { "type": ["string", "null"], "maxLength": 120 },
        "developer_text": { "type": ["string", "null"], "maxLength": 120 },
        "property_type": { "enum": ["<active property type codes, built at request time>", null] },
        "bedrooms_min": { "type": ["integer", "null"], "minimum": 0, "maximum": 6 },
        "bedrooms_max": { "type": ["integer", "null"], "minimum": 0, "maximum": 6 },
        "price_min": { "type": ["integer", "null"], "minimum": 0 },
        "price_max": { "type": ["integer", "null"], "minimum": 0 },
        "area_min_m2": { "type": ["integer", "null"], "minimum": 0 },
        "area_max_m2": { "type": ["integer", "null"], "minimum": 0 },
        "stage": { "enum": ["UPCOMING", "UNDER_CONSTRUCTION", "READY", null] },
        "handover_to_year": { "type": ["integer", "null"], "minimum": 2026, "maximum": 2100 },
        "handover_to_quarter": { "type": ["integer", "null"], "minimum": 1, "maximum": 4 },
        "sort": { "enum": ["PRICE_ASC", "PRICE_DESC", "NEWEST", null] }
      }
    },
    "clear": {
      "type": "array",
      "items": {
        "enum": [
          "place",
          "project",
          "developer",
          "property_type",
          "bedrooms",
          "price",
          "area",
          "stage",
          "handover",
          "sort"
        ]
      }
    },
    "topic": {
      "enum": [
        "HANDOVER",
        "STAGE",
        "PAYMENT_PLAN",
        "DEVELOPER",
        "OWNERSHIP",
        "SERVICE_CHARGE",
        "AMENITIES",
        "PRICES",
        "OTHER",
        null
      ]
    },
    "price_unit": { "enum": ["NEW_POUND", "OLD_POUND", "UNSPECIFIED"] },
    "price_currency": { "enum": ["SYP", "EUR", "AED", "SAR", "TRY", "OTHER", null] }
  }
}
```

Rules:

- `bedrooms`: 0 = studio, 6 = 6 or more; mapped to layouts by their `bedrooms` value (FR-FLT-07).
- Prices are whole amounts in the stated currency; the backend converts to SYP decimal strings (BR-03, R7, R8).
- `mode = NEW` clears the state first; `REFINE` changes only the fields in `set` and `clear`.
- `intent = OUT_OF_SCOPE` → every other field is ignored.
- A value outside the schema, or invalid JSON, is never used: one retry, then the fallback model, then UNAVAILABLE.

**What is sent to the provider:** the fixed system prompt, the masked message, and the current state **by name**,
for example `{"place":"المزة","price_max":30000000,"bedrooms_min":3}`. Never a user, agency or record id, a name of
a person, or any database row.

**Conversation state (Redis, server side only):**
`{ v: 1, filters: { areaIds, projectId, developerIds, propertyTypeId, layoutIds, priceMinSyp, priceMaxSyp,
areaMinM2, areaMaxM2, stage, handoverTo, sort }, names: {...}, lastIntent, updatedAt }`.

## 6. Response to the Broker Web App

```json
{
  "conversationId": "uuid",
  "kind": "RESULTS | ALTERNATIVES | NO_RESULTS | PROJECT_INFO | CLARIFY | OUT_OF_SCOPE | UNAVAILABLE",
  "displayText": "…",
  "speechText": "…",
  "items": [
    {
      "projectId": "…",
      "unitId": "…",
      "projectName": "…",
      "districtName": "…",
      "layout": "…",
      "areaM2": "95",
      "priceSyp": "27500000",
      "priceDisplay": { "code": "EUR", "amount": "…", "rateDate": "…" },
      "lastVerifiedOn": "2026-12-15",
      "stale": false
    }
  ],
  "total": 4,
  "alternativesNote": "outside your request: price +20% | nearby districts",
  "clarifyOptions": [{ "id": "…", "name": "…" }],
  "appliedFilters": {}
}
```

- At most 5 items; `total` gives the full count.
- `ALTERNATIVES` never starts with «نعم يوجد»; it starts with «لا يوجد ضمن طلبك، لكن…».
- No field of the response ever holds a phone number, WhatsApp number or e-mail (tested on every kind).

## 7. SRS v4.1 changes (written in AI-0b)

New module **AIA — AI assistant** (main actor Broker). By owner decision (2026-12-19) the whole module is Must,
voice included. Browser support for speech recognition varies (SRS 2.4 lists Firefox, which has none), so FR-AIA-06
names the browsers where voice is required and requires text chat everywhere.

| ID        | Requirement                                                                                                                                                                                                                                                                                                                               | Acceptance criterion                                                                                                                                                                                   | Priority |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| FR-AIA-01 | The Broker Web App shall offer a chat panel where a broker asks in Arabic or English for units by place, price, property type, layout, size, stage and handover, and gets the matching available units of published projects with their price in SYP (and the display currency), size, layout, district and verification date.            | «شقة بالمزة بأقل من 30 مليون» returns only available units of published projects in Mezzeh at or below 30,000,000 SYP; no unit of a draft project and no on-request unit appears.                      | Must     |
| FR-AIA-02 | A follow-up message shall refine the previous search of the same conversation (30 minutes without activity ends it).                                                                                                                                                                                                                      | After the first question, «وبثلاث غرف؟» keeps the district and the price and adds three bedrooms or more.                                                                                              | Must     |
| FR-AIA-03 | When nothing matches, the assistant shall offer alternatives by fixed rules: the same place with the maximum price raised by 20%, then the 3 nearest districts within 5 km at the original price, clearly marked as outside the request.                                                                                                  | With no unit ≤ 30M in Mezzeh but one at 34M, the answer starts with «لا يوجد» and lists the 34M unit as an alternative.                                                                                | Must     |
| FR-AIA-04 | The assistant shall answer questions about a named project from its stored data: handover, stage, default payment plan, developer, ownership type, service charge, amenities and price range; any other topic gets a "not available" answer.                                                                                              | Asking the handover of a project returns its stored expected handover quarter and year.                                                                                                                | Must     |
| FR-AIA-05 | The assistant shall never show sales contact numbers (it links to the Seller tab instead), shall answer questions outside real estate with a fixed reply, and shall ask which place is meant when a name matches several.                                                                                                                 | No assistant response contains a phone number or e-mail; «اكتب لي قصيدة» gets the fixed reply.                                                                                                         | Must     |
| FR-AIA-06 | The broker shall be able to speak a question in Arabic or English and to hear a short spoken summary of the answer, in Chrome, Edge and Safari (the supported browsers that offer speech recognition); the full answer is always shown as text, and in a browser without speech recognition the microphone is hidden and text chat works. | In Chrome, the spoken question «شقة بالمزة» appears as text and gets an answer, and with spoken answers on, the summary is read aloud; in Firefox the microphone button is hidden and text chat works. | Must     |
| FR-AIA-07 | Each user shall have assistant limits (30 messages per hour, 100 per day, 300 characters per message); when the language model service is unavailable or over its quota, the panel shows a clear message with a link to the filters.                                                                                                      | The 101st message of the day is refused; with the provider failing, the panel shows the message within 10 s.                                                                                           | Must     |

New business rule:

- **BR-17** — The assistant answers only from REIH data: every price, size, date, name and count in an answer comes
  from the database; the language model only turns the question into filters, and its own text is never shown.

New non-functional requirements:

- **NFR-18 (Privacy)** — Only the masked message text and the current filters by name are sent to the language
  model service: no user or agency identifiers, no record ids, no database rows; conversation text is not stored in
  the database or the logs, and the conversation state expires after 30 minutes. _Check:_ API tests capture the
  provider request and the log.
- **NFR-19 (Quality)** — On a fixed set of 60 broker questions (Arabic dialect and standard, English, numbers in
  words, old pounds, follow-ups, project questions, out of scope), at least 90% get the right intent and at least
  85% get exactly the right filters. _Check:_ `pnpm --filter @reih/api assistant:eval`, run by the owner with his
  key; the report is kept in `docs/`.

Other v4.1 edits:

- 2.2 Actors: new secondary actor **Language Model Service** (external system); remove "language model" from the
  removed-actors row.
- 2.3 Product functions: add "Ask: chat and voice search of units and project questions".
- 2.4 Operating environment and NFR-07: voice needs browser speech recognition (Chrome, Edge, Safari) and a
  microphone permission; Firefox offers text chat only. Speech recognition in Chrome and Edge is processed by the
  browser vendor's service, and the panel says so.
- 2.5 Technology: Gemini API (free tier) behind a replaceable provider; Web Speech API in the browser.
- 3.1 User interfaces: add the assistant panel. 3.2 Software interfaces: add the language model service
  (HTTPS, key from the environment, NFR-10) and the browser speech services.
- 5: new use case **UC-02.10 Ask Assistant** «extend» UC-02, Broker and Language Model Service, FR-AIA-01 to
  FR-AIA-07, Must; UC-02 becomes 9 / 1.
- 8 Data: no new table.
- 9 Future work: keep "AI assistant with free-text generated answers (retrieval-augmented generation)" as future
  work; the v1.0 assistant is a filter assistant.
- 10.3: new decision **D-05** (below). 1.7: revision 4.1.
- Counts: 85 FR (71 Must, 14 Should), 19 NFR, 17 BR, 51 use cases. `docs/progress.md` grows from 95 to 104 items.
- The context diagram gains the Language Model Service (redrawn with the other diagrams in P10).

**D-05 (owner, 2026-12-24):** the AIA module is built before the 14 Should requirements, once docs/gate-must.md says
"Must passing: 64/64" for the 64 Must FRs of v4.0. The 7 new Must FRs have their own gate at the end of the assistant
work. The Should requirements follow in the D-01 order; the ones that are not finished when final testing starts are
reported as future work. If no free provider works, the module moves to future work with the supervisor's approval.

## 8. Steps

Same batch rules as Phase S and Phase 8: plan first, separate commits per step, typecheck and lint (`--force`),
Prettier and the affected tests before each code commit; at the end of the batch `docker ps`, full `pnpm test`,
full `pnpm e2e`, the empty `dist` check. One pnpm/turbo command at a time. No push; nothing ticked by Claude Code.

| Step  | Content                                                                                                                                                                                                                                                                                                                                                                                                             | Tests                                                                                                                                                                                                                                                                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AI-0a | Plan check against the code (which area owns the unit search, the layout `bedrooms` values, the property type codes, the areas centre column, the existing rate-limit and Redis helpers, the security headers). Findings and open questions in docs/plans/phase-9.md. **No code.**                                                                                                                                  | —                                                                                                                                                                                                                                                                                                                                               |
| AI-0b | After the owner's approval: SRS v4.1, D-05, `docs/decisions.md`, CLAUDE.md (area table), and the 9 new lines of `docs/progress.md`. **No code.**                                                                                                                                                                                                                                                                    | —                                                                                                                                                                                                                                                                                                                                               |
| AI-1  | Contracts (`assistant.ts`: model output zod + JSON Schema export, request, response); pure policies: merge-filters, fallback order, price unit and currency, masking, Arabic number words (packages/i18n, no new npm dependency).                                                                                                                                                                                   | Unit tests for each policy, including masking that keeps «30000000» and masks «0944 123 456».                                                                                                                                                                                                                                                   |
| AI-2  | `LlmProvider` port, `GeminiProvider` and `CompatibleProvider` (plain `fetch`, no SDK unless approved), `FakeProvider`, environment schema, timeout, one retry, fallback model, circuit breaker; system prompt file; the 60-question evaluation set and the `assistant:eval` command (refuses without a key; never run in CI).                                                                                       | Provider tests against a local stub server: valid JSON, text around JSON, invalid JSON, 429, timeout.                                                                                                                                                                                                                                           |
| AI-3  | `assistant` area: controller, service, Redis state, guards and limits, name resolution, unit query through `services/<area>/index.ts`, fallback queries, PROJECT_INFO, response building.                                                                                                                                                                                                                           | API tests by ID: published only, available only, on-request excluded, stale marked, follow-up merge, alternatives order, clarification, out of scope, suspended agency 403, rate limits, Redis down 503, no phone or e-mail in any kind, provider request contains no id and masked text, prompt-injection fixtures change nothing but filters. |
| AI-4  | broker-web chat panel: messages, items with links, «عرض على الخريطة», Seller-tab link, notice, loading/empty/error states, Arabic and English messages, keyboard and `aria-live`.                                                                                                                                                                                                                                   | e2e with `ASSISTANT_PROVIDER=fake`: ask, refine, alternatives, project question, out of scope, unavailable; specs delete what they create.                                                                                                                                                                                                      |
| AI-5  | Voice: the microphone in `Permissions-Policy` of broker-web (R14); microphone button only when `SpeechRecognition`/`webkitSpeechRecognition` exists (`lang` ar-SY or en-GB from the interface language); the recognised text goes into the input, where the broker can correct it before sending; spoken summary toggle with `speechSynthesis`, picking an Arabic voice when one is installed, a note when none is. | e2e with a mocked `SpeechRecognition` and `speechSynthesis`; a test that the button is hidden without them.                                                                                                                                                                                                                                     |
| AI-6  | Close: full suite, full e2e, empty `dist` check; the owner runs `assistant:eval` with his key and records the report (NFR-19); the owner checks voice by hand in Chrome and Edge (an Arabic and an English question spoken, the summary heard) and in Firefox (microphone hidden); verdict per FR-AIA, BR-17, NFR-18, NFR-19.                                                                                       | Manual voice checklist                                                                                                                                                                                                                                                                                                                          |

Target: finish by 10 January 2027, so the Should requirements, the final checks and the report keep their time.

## 9. Ticking

FR-AIA-01 to FR-AIA-07 are ticked when their criterion passes end to end with the fake provider **and** the panel
exists. FR-AIA-06 also needs the owner's manual voice check of AI-6, because e2e can only mock the browser's speech
services. NFR-19 is ticked from the owner's evaluation report with the real provider; NFR-18 from the API tests.
BR-17 has no box.

## 10. Risks

| Risk                                                                                                           | Effect                                                                                             | Answer                                                                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Syria is not on the published list of Gemini regions (checked 2026-12-24, on a stored copy of 2 November 2026) | The key may be refused, or its use may be against the terms, although it works for the owner today | Decided by the owner at AI-6, not before: steps AI-0 to AI-5 use the fake provider only. Plan B is the `compatible` adapter with a small open model on our own server; measure its memory and time on 8 GB first. |
| Free quota cut without notice                                                                                  | Assistant stops                                                                                    | Global counter, UNAVAILABLE message with the filters link, fallback model; the demo does not depend on the assistant alone.                                                                                       |
| Gemma does not follow the JSON schema strictly                                                                 | Wrong or missing filters                                                                           | zod validation, one retry, Flash-Lite fallback; NFR-19 measures it.                                                                                                                                               |
| Dialect and speech-recognition errors                                                                          | Wrong place or number                                                                              | Trigram resolution, clarifying question, prompt examples for dialect spellings and numbers in words.                                                                                                              |
| No Arabic voice on the user's device                                                                           | No spoken answer                                                                                   | Text always shown; a note in the panel.                                                                                                                                                                           |
| Time before 31 January                                                                                         | The Should requirements get less time                                                              | They come after the assistant in the D-01 order; the last ones become future work first.                                                                                                                          |
| Speech recognition misreads Syrian dialect                                                                     | Wrong question text                                                                                | The recognised text is shown in the input before sending, so the broker can correct it; the model prompt handles common dialect spellings.                                                                        |
| Supervisor does not approve                                                                                    | Scope change refused                                                                               | Ask now, in parallel with AI-0a.                                                                                                                                                                                  |

## 11. What the owner does

1. Now: ask the supervisor to approve the assistant module (SRS v4.1). Needed before AI-1.
2. Before AI-6: read the terms and the regions of the Gemini API, and choose the provider.
3. Before AI-6: create the key, keep it only in `.env` (never in the chat, never in the repository), and read the free
   limits of the models on the provider's page.

## 12. Change of 2026-12-24 (owner): the real provider from the first step. It wins over the sections above where they differ

- **C1.** AI-T, the provider trial, comes right after AI-0a and before AI-1.
- **C2.** Every later step is also tried with the real key: AI-2 and AI-3 by command, AI-4 and AI-5 by the owner in the
  browser. AI-6 keeps the 60 questions of NFR-19.
- **C3.** `pnpm test`, `pnpm e2e` and CI keep the fake provider (limited free quota, same result on every run).
- **C4.** Models: `gemini-3.5-flash-lite`, then `gemini-3.1-flash-lite`, instead of Gemma. AI-T confirms them.
- **C5.** The key is in `.env` as `ASSISTANT_API_KEY`, typed by the owner. Claude Code may run commands that load
  `.env`, but never opens, prints or logs it. At most 100 real calls a day; the number is given in each report.
- **C6.** If the provider refuses the key or the region: stop and show its message (without the key). Work around
  nothing.
- **C7.** Only invented questions are sent, never the details of a real client.

### Decided after AI-0a and AI-T (owner, 2026-12-24)

Every finding of docs/plans/phase-9.md is accepted. Where this list differs from the sections above, it wins.

- **C8. Names.** The letters are normalised first (ة/ه, أ إ آ/ا, ى/ي, spaces, the article). Then an exact match; then
  similarity; and a clarifying question when two are close. Governorates are found too. "No nearby district" is a normal
  answer.
- **C9. R13 is withdrawn:** no `compatible` provider and no `ASSISTANT_BASE_URL`. The port stays.
- **C10. No JSON is taken out of other text.** An invalid answer means one retry, then the fallback model.
- **C11. The region risk becomes "watch"**: Syria is on the provider's list of 24 December 2026.
- **C12. «شقة»** means the three apartment types. The model says `apartment`, the backend widens it, and the answer names the
  type of each unit.
- **C13. Handover has both ends:** `handover_from_year` and `handover_from_quarter` join the schema. "In 2027" is from and to
  2027; "by 2027" is only to.
- **C14. `NEWEST`** is the project's publication date.
- **C15. 100 messages a day** are counted by the Syria calendar day, with a small counter of its own.
- **C16. The free key** serves nobody in the EEA, Switzerland or the United Kingdom (SRS 2.6).
- **C17. The prompt** knows the current year and quarter of Syria.
- **C18. «بأقل من 30 مليون»** includes 30,000,000.
- **C19. The global counter** uses an environment value with a low default until the owner gives the key's daily limits. It counts
  by the provider's day, which starts at midnight Pacific time.
- **C20. All active property types** stay in the enum. The owner resets the local database before the trials of AI-4.
- **C21. The currency** has the value `NOT_SAID` instead of null.
- **C22. Primary `gemini-3.5-flash-lite`, fallback `gemini-3.1-flash-lite`.** On 503, 429, a timeout or an invalid answer: one
  retry after a short wait, then the fallback.
- **C23.** At most 200 real calls a day (C5 said 100).

### Decided after AI-3 (owner, 2026-12-24)

- **C24. The first valid answer wins; this replaces the retry of C10 and C22.** The primary model is asked first. If it has
  not given a valid answer after 2.5 seconds, or fails earlier, the fallback is asked too. At most two calls for a question, 9
  seconds in all; the slower call is aborted. Both count in the day's limit.
- **C25. SYP needs its word.** When the model says SYP but the message names no lira or pound, in words, symbol or code, the code
  uses `NOT_SAID`. Any other currency of the model stays.
- **C26. Places with another name** are one small list: «الشام» is دمشق (the governorate), «ريف الشام» is ريف دمشق.
- **C27. The units of an answer are cards**, not lines of text.

### The assistant is a real AI chat (owner, 2026-12-25)

These win over decision 2 of section 2 ("the model never writes the answer text", "no internal rule parser"), section 5 and C10
where they differ.

- **C28. General chat.** `CHAT` replaces `OUT_OF_SCOPE`; the model fills `reply` for it. Greetings, identity, general
  knowledge, terms, writing help. Whatever needs REIH data stays a search or a question to the database.
- **C29. The check of a reply** (`chat-reply.policy.ts`): plain text, at most 1,000 letters (the prompt asks for 700), and no phone
  number, email, link, amount of money, field name of the prompt, or name of a published project. Otherwise a fixed text.
- **C30. The label** «إجابة عامة من الذكاء الاصطناعي، وليست من بيانات REIH» under every reply of the model, not under fixed texts.
- **C31. Chat memory:** the last three exchanges of general chat, masked, in Redis for 30 minutes, sent with the next message. An
  answer from the database is never among them. The filters stay while chatting.
- **C32. Vague words are an order:** small, big, cheap, expensive become `AREA_ASC`, `AREA_DESC`, `PRICE_ASC`, `PRICE_DESC`; the
  answer says how the word was read. A word with its own number ("small, under 70 metres") is not vague: the number counts and
  no order is added. «غرفة» is a home of up to one bedroom.
- **C33. Up to three places** (`places`, a list). Content's filter already takes any of them. The answer says what each has.
- **C34. `DATA_INFO`:** counts, price range, projects, developers, places, cheapest and most expensive place, overview. "Cheapest
  place" is the lowest price of an available unit there. Published projects and available units only.
- **C35. Wishes without a filter** (`not_stored`) count only when the broker wrote them. A view and furnishing are stored and shown on
  the unit's card, so for them the answer says that it cannot search by them; for the others that they are not in REIH's data.
- **C36. Without a model:** fixed small talk, then the strict basic reader, then the reason (quota with its return time, or a fault).
- **C37. NFR-19:** the four questions 57 to 60 expect `CHAT` instead of `OUT_OF_SCOPE`, and a place is a list. The four had never been
  asked. Nothing else of the 60 changed.

### Results of AI-T

|                          | Round 1 (67666cc): no retry, no fallback   | Round 2 (94e1249), 3.5 first | Round 2, 3.1 first   |
| ------------------------ | ------------------------------------------ | ---------------------------- | -------------------- |
| Questions                | 20                                         | 30                           | 30                   |
| Right, first try         | 3.5: 12 of 20; 3.1: 11 of 20               | 10 of 20 and 6 of 10         | 17 of 20 and 8 of 10 |
| Right, final answer      | the same                                   | **17 of 20 and 9 of 10**     | 18 of 20 and 9 of 10 |
| Valid, final answer      | 3.5: 17 of 20; 3.1: 19 of 20               | **30 of 30**                 | 30 of 30             |
| Time, median and longest | 3.5: 1.5 s and 4.7 s; 3.1: 2.4 s and 8.0 s | 2.3 s and 8.8 s              | 1.4 s and 2.4 s      |
| Calls                    | 40 for both                                | 45                           | 32                   |
| Verdict                  | **Not passed**                             | **Passed**                   | Passed               |

- Round 1 failed on understanding (SYP for a currency nobody named, a studio read as an apartment) and on the service (three
  times 503, one timeout).
- In round 2, 14 first tries of 3.5 failed or were wrong; eleven of them because the service did not answer: 4 timeouts of 4 s
  that a retry solved, 2 that needed the fallback, 503 three times, and the limit of requests twice. The retry and the
  fallback are therefore not a luxury.
- What stayed wrong with 3.5 first: SYP instead of `NOT_SAID` in questions 1, 10 and 23, which changes nothing in a new
  search; and a lost place («بالمهاجرين», question 13), which does.
- **The free limit is 15 requests a minute for each model**, read in the provider's own message. It is for the whole platform, not
  for one broker.
- The second round is optimistic for the 20 old questions, because the rules were written after their first run. The 60 questions of
  NFR-19 are the real measure.
