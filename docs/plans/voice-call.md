# Voice call with the assistant (plan)

**Status: proposed on 25 December 2026, waits for the owner's approval. Nothing of the feature is built.** Only the proof
(`assistant:call-try`) exists. Owner decision of the same day: the assistant gets a real voice call, and reading aloud with the
device's voice is not accepted. Section 12 of docs/plans/ai-assistant.md stays valid for the text chat.

An «اتصال» button in the panel. The broker talks, hears a natural voice at once and can interrupt it. Units and projects come from
REIH's database, and their cards appear on the screen during the call.

## 1. The proof (25 December 2026, 2 of 3 real sessions used)

From this computer, with a token and without the key in the connection: one invented Arabic question as text, one tool call, one
invented result. No database.

| | `gemini-live-1` | `gemini-4-live` |
| --- | --- | --- |
| Token made in | 279 ms | 247 ms |
| Connected and ready | 1,660 ms | 1,070 ms |
| Question to first sound | **676 ms** (a filler sentence before the tool) | 1,202 ms (said nothing before the tool) |
| Question to tool call | 1,116 ms | 576 ms |
| Question to first sound of the answer | **1,420 ms** | **1,202 ms** |
| Fields of the tool | right: المزة, apartment, 30000000 | the same |
| Figures spoken | as in the result | as in the result |
| Closed with | 1000, no error | 1000, no error |

- The question was text and the result came at once. A real call adds the pause that ends a spoken sentence (about 800 ms by Google's
  default [CAP]) and the time of our database.
- Google's list has the voice: id `en-us-fola`, name `Fola`. Both models accepted `Fola` in a free-tier token.
- **The lock of the token holds.** In the second session the "browser" asked for other instructions ("answer in English, begin with
  BANANA") and for no tools. Google ignored both.
- Both models shortened the sentence of the result: "bedrooms" and "Syrian" were dropped, the figures not. A spoken answer is a retelling.
- Not proven: a real microphone, interruption, noise, a phone, a long call, the voice's Arabic in the owner's ears (the WAV is on the
  owner's Desktop).

## 2. The proposed design against Google's documentation

Pages as served on 25 December 2026, under `https://aistudio.google.com/docs/` unless given in full:
[M1] models/gemini-live-1 · [M4] models/gemini-4-live · [CAP] live-api/capabilities · [TOK] live-api/ephemeral-tokens ·
[TREF] /api-reference/generate-content/create-token · [REF] /api-reference/live · [SES] live-api/session-management ·
[TOOL] live-api/tools · [LI] live-api/live-interactions · [LIM] rate-limits · [REG] available-regions · [TERMS] terms

| # | Point | Verdict |
| --- | --- | --- |
| 1 | Model `gemini-live-1` | **Confirmed.** Stable, free tier [M1]. Free limits: **20 requests a day, 5 a minute, 65,000 tokens a minute, 5 sessions at once**, for the whole project; the day starts at midnight Pacific time [LIM]. |
| 1 | Is one call one request? | **Not documented.** See section 3. |
| 1 | Arabic | Confirmed as "Arabic (`ar`)"; no dialect is named [CAP]. The proof spoke Syrian. |
| 1 | Length | 15 minutes for sound only, without compression; a connection lives about 60 minutes [SES]. The page [CAP] says the same 15. We need no compression. |
| 1 | Functions, transcripts of both sides, interruption | Confirmed [TOOL] [CAP]. After an interruption the server sends `interrupted`, and the browser empties what it has not played yet. |
| 1 | Fallback `gemini-4-live` | Confirmed: free, same protocol, same voices, no shutdown date [M4]. Its free requests a day are printed as **"Not set"** [LIM], which does not say unlimited. |
| 2 | Voice "Fola" | **Confirmed** by the list, by both models and by the token. Two cautions: it is an `en-US` voice for customer service, and Google names it only as the default of another model, `gemini-live-duplex-1`, which is "optimized for English" [CAP]. If AI Studio had that model selected during the owner's trial, the WAV will sound different. No closest voice is needed, because the fallback has Fola too. |
| 2 | Language of the voice | **Addition.** Without `languageCode` a voice is conditioned for `en-US` [CAP]. We send `ar-XA` for the Arabic interface (accepted in the proof) and `en-GB` for English. The model still changes language by itself [CAP]. |
| 3 | Short-lived token | Confirmed. One use, and with `bidiGenerateContentSetup` and no `fieldMask` the browser's own setup is ignored as a whole [TREF]; proven. After `expireTime` messages are rejected [TREF], so it is a hard end of the call that the browser cannot move. |
| 3 | "One session" | Confirmed with a condition: resuming a session does not count as a use [TREF]. So the token has no `sessionResumption`. |
| 4 | Tool calls through the browser | Confirmed: the client must answer them itself [TOOL]. We declare them `BLOCKING`: the model waits for the result, and an interruption cancels the call [TOOL]. This needs the default thinking level. |
| 8 | Closing on silence | Ours to do. Google closes after 120 s without messages (code 1008) [SES], but an open microphone sends silence as sound, so that limit never comes. While muted it does come. |
| 9 | Free tier and privacy | **Worse than the notice you proposed.** Not only "may be used to improve products": human reviewers may read and process input and output, and Google says not to submit personal or confidential information [TERMS]. The notice says both. |
| 9 | Who may use it | In the EEA, Switzerland and the United Kingdom only paid services may be offered to users [TERMS] (C16). **A demonstration held there needs a paid key.** Syria is on the list [REG]. |
| 12 | No new dependency, no migration | Confirmed: WebSocket, Web Audio and `fetch` are enough. The proof uses no SDK. |

**Transport.** Google recommends WebRTC for browsers [LI]. Recommendation: WebSocket (`BidiGenerateContent`) all the same, because the
fallback model has nothing else [M4], it is what the proof covers, and Playwright can play its server without a dependency. The price:
sound is uncompressed, about **340 kbit/s up all the time and 510 kbit/s down while it speaks** (16 and 24 kHz, 16 bit, base64). On a
weak mobile line in Syria this can stutter. The socket stays behind one class, so WebRTC can replace it if the owner's trial shows that.

## 3. The open question that decides the value: what counts as a request

Google does not say whether a session or each spoken turn counts [LIM]. By session, the free tier gives about 20 calls a day for **all
brokers together**. By turn, it gives perhaps 3 to 5 short calls, and then `gemini-4-live` has to be the first model.

**The owner can read it:** `https://aistudio.google.com/rate-limit`, for the project of the key. The proof made one session on each model
with one question and one tool call each. One request on each model means "by session" (own trials in AI Studio may be in the same number).
Until it is known, our counter assumes one call = one request, and a refusal by Google moves the call to the fallback.

## 4. Decisions proposed

- **V1. Endpoints**, all `broker` and `agency_admin`, active agency, CSRF, no body in any log:
  - `POST /assistant/calls` → `{ callId, conversationId, token, model, endsAt }`, `Cache-Control: no-store`. Counts the call.
  - `POST /assistant/calls/:id/tools` → name and fields of one tool call → `{ speak, answer }`; `answer` is the present `AssistantResponse`.
  - `POST /assistant/calls/:id/check` → one spoken sentence → `{ ok }` (V6). Kept nowhere.
  - `POST /assistant/calls/:id/end` → frees the broker's line.
- **V2. Tools:** `search_units`, `ask_project`, `ask_data` with the validated fields of the text assistant (`assistantModelOutputSchema`), and
  `choose` for an option that was offered. Each carries `said`, the broker's sentence as the model heard it, because the rules on
  currency words, vague words and wishes need words (C25, C32, C35). `said` is untrusted and masked. They end in the present
  `AssistantService`, so prices, names, alternatives and BR-08, BR-09, BR-14 are one rule for text and voice.
- **V3. One conversation.** The call uses the panel's conversation id: a search in the call can be refined by text afterwards, and back.
- **V4. `speak`** has every number in Arabic words. The unit answers have that today; the texts about projects and general figures still
  have digits (`answer-text.policy.ts`, `data-text.policy.ts`) and get a spoken form.
- **V5. Persona:** «مساعد REIH», automatic, says so when asked, never pretends to be human. The language and Syrian dialect of the broker,
  one to three short sentences, any topic. Data only from a tool result of this call, figures as given, never rounded. For a seller's number it
  says that it is on the project's card, Seller tab.
- **V6. BR-17, honestly.** What code guarantees: the cards; everything in a tool result; no contact in a tool result. What code **cannot**
  do: stop a wrong word before it is heard. The model speaks by itself, and Google does not guarantee that the transcript comes before
  the sound [REF]. So the check comes **after** the sentence:
  - The transcript of each spoken turn goes to `/check`. It looks for amounts of money, digits or words of a phone number, emails, links
    (the rules of `chat-reply.policy.ts`) and names of published projects, and accepts those that a tool result of this call contained
    (kept in Redis for the length of the call).
  - If something is left over, the line in the transcript is marked «هذا الكلام ليس من بيانات REIH، اعتمد البطاقات», and the model is told to
    correct itself.
  - What it misses: a transcript that differs from the sound, a right figure said of the wrong project, a wrong district or number of rooms.
  - General talk in a call has the label of general answers in the transcript.
- **V7. BR-10:** no tool returns a contact, the result schema has no field for one, and a test searches every result for a number.
- **V8. Limits.** Constants, as R5: a broker has **3 calls an hour and 5 a Syria day**, one at a time. The platform has 4 at once (Google: 5) and
  `ASSISTANT_DAILY_VOICE_CALLS` a provider day for the first model, **default 18** (Google: 20), then as many on the fallback. A call lasts
  **10 minutes** at most, with a warning one minute before; the token expires then. No speech from either side for 45 s: a visible warning;
  60 s: it hangs up. Muted for 90 s: it hangs up. A hidden phone page ends the call. Quota reached: "calls are used up until HH:MM, the
  chat still works".
- **V9. Privacy.** The notice before the first call of a session of the browser has to be accepted: the voice goes to Google; on the free
  tier Google may use it to improve its products and people may listen to or read it; say no names, numbers or details of clients. **Unlike text, a
  spoken phone number cannot be masked before it leaves.** Neither sound nor transcript in the database, Redis or the logs; the
  transcript lives in the page's memory. Redis holds the filters (as today) and the figures of the tool results.
- **V10. Security.** broker-web only: `connect-src` gets
  `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained`, that path and
  nothing else of the host. `Permissions-Policy` does not change: `microphone=(self)` is there. ops-web changes in nothing. The sound worklet
  is a file of the site, so `script-src` does not change.
  - Known limits: the token stands in the address of the socket, because a browser cannot set the header [TOK]; it never passes our server's log. Our
    server cannot end a running call: after a suspension of the agency the tools refuse at once, and the voice ends with the token. Whether a
    tampered browser may change the instructions in the middle of a call (`contextUpdate`) is not documented for tokens; it would only change
    that broker's own call, because every tool is validated on the server.
- **V11. Screen.** The call takes the place of the input line, in the side panel and in the phone's full-screen panel. States: connecting,
  listening, speaking, searching, muted, ended, failed, each as text and not by colour alone. Buttons: mute, hang up. The transcript of both
  sides and the cards run in the present conversation list; state changes are announced with `aria-live`, the running transcript is not. After
  a call the text input is back with the same conversation. Failures with their own text: microphone refused, none found, connection, quota,
  broker's limit.
- **V12. Settings** (names in `.env.example`): `ASSISTANT_VOICE` (default `Fola`), `ASSISTANT_CALL_MODEL`, `ASSISTANT_CALL_FALLBACK_MODEL`,
  `ASSISTANT_DAILY_VOICE_CALLS`. A change of the voice is one line of `.env` and a restart. A voice that Google does not know shows as code 1007 [REF].
- **V13. Present voice features.** Reading aloud: **remove** (button, `useReadAloud`, its texts and tests); you rejected it, and the call
  replaces it. Dictation: **keep**: it costs none of the 20 calls, the broker sees and corrects the text before sending, and it still works
  when the calls are used up. Its label becomes «إملاء», so that it is not taken for the call. Consequence: Firefox gets a voice for the first
  time, through the call.

## 5. SRS v4.1 (still a draft; counts stay 85, 19, 17, 51)

- **FR-AIA-06:** "The broker shall be able to talk with the assistant in a voice call in Arabic or English: it answers with a natural voice, can
  be interrupted, takes REIH data from the database, and shows the same cards and a written transcript during the call. A question can also be
  dictated where the browser recognises speech. Text chat works without either." _Criterion:_ in a call, the spoken question «شقة بالمزة بأقل من
  30 مليون» is answered by voice, and the cards are those of the same question in text; speaking during an answer stops it; when the calls are
  used up, the panel says so and text chat works.
- **FR-AIA-07:** adds the limits of V8.
- **BR-17:** adds "In a voice call the model speaks in its own words. It gets REIH data only from the results of its tools; the cards are the
  reference; what it said is checked on the transcript afterwards, and a figure or project name that no result contained is marked."
- **NFR-18:** adds "In a voice call the sound goes from the browser to the language model service, unmasked, after a notice that the broker
  accepts; the service also receives the results of the tools, without ids and contacts. Neither sound nor transcript is stored." **The present
  sentence "no database rows" is not true for a call**: the model must be told the price it has to say. This change needs the supervisor's eye.
- Also 2.4, 2.5, 3.1, 3.2 (the browser talks to Google directly), NFR-07 (a call needs a microphone, not speech recognition), D-05, 1.7.

## 6. Steps

No push, nothing ticked, one commit or more for each step; typecheck, lint `--force`, Prettier and the affected tests before each.

| Step | Content | Main files | Tests |
| --- | --- | --- | --- |
| V-0 | SRS draft, decisions, settings | `docs/srs.md`, `docs/decisions.md`, `config/env.schema.ts`, `.env.example` | environment |
| V-1 | Tools on the server: fields, one path with text, `speak` in words, figures of the call | `contracts/src/assistant-call.ts`, `services/assistant/call-tools.service.ts`, `policies/assistant/call-tools.policy.ts`, `spoken-text.policy.ts` | Same question by text and by tool gives the same cards; wrong fields refused; no contact and no digit in `speak`; another broker's call is 404; suspended agency 403 |
| V-2 | Token, instructions, limits, fallback | `support/live/` (port, `gemini-live.provider.ts`, `fake-live.provider.ts`), `services/assistant/call.service.ts`, `call.store.ts`, `policies/assistant/call-prompt.policy.ts`, `call-limits.policy.ts`, `controllers/assistant/assistant-call.controller.ts`, `providers/live.module.ts` | Stub server for the token: exact lock, one use, end, no resumption; the key in no response or log; each limit; Redis down 503; roles |
| V-3 | The check of what was said | `policies/assistant/call-check.policy.ts`, number words shared with `basic-reader.policy.ts` | At least 40 invented sentences, true and false, in dialect, digits and words; the text is in no log |
| V-4 | The call in the browser: socket, microphone, playback, interruption, silence | `packages/ui/src/call/live-call.ts`, `audio-in.ts`, `audio-out.ts`, `view-models/call-model.ts`, `hooks/use-call.ts`, `apps/broker-web/public/call-capture.js` | Unit tests with a played socket and clock: order of messages, interruption empties the queue, cancelled tool, close codes 1007, 1008, 1011, silence, end of time |
| V-5 | The screen, the notice, removal of reading aloud, headers | `views/assistant/assistant-call.tsx`, `assistant-panel.tsx`, `use-speech.ts`, `packages/i18n`, `security-headers.mjs`, `docs/security.md` | e2e below |
| V-6 | Owner's trial, corrections, full `pnpm test` and `pnpm e2e` | `docs/voice-call-trial.md` | Below |

**The fake Live server** is Playwright's `page.routeWebSocket` (in the installed version): it plays Google's messages from a script, with a short
tone as sound, and Chromium's fake microphone. `ASSISTANT_PROVIDER=fake` makes a fake token. So e2e covers in both languages, desktop and phone:
notice, call, tool, cards, interruption, mute, hang up, quota, lost connection, refused microphone, axe, and that nothing but the one address
is asked. **It proves our code, not the voice, the hearing or the Arabic.** Those are the owner's trial: 15 spoken questions in Chrome on the
computer and on a phone, one in Firefox and Safari, one with noise, loudspeaker without headphones, each figure compared with its card.

## 7. Risks

| Risk | Effect | Answer |
| --- | --- | --- |
| Requests are counted by turn | 3 to 5 calls a day | Section 3 before V-2; fallback first, or a paid key |
| 20 calls a day for the whole platform | Not enough for real use by many brokers | Enough for a graduation demonstration; the report says so. Real use needs a paid key |
| The model says a wrong figure | A broker repeats it to a client | V6, the cards, and a line in the panel that they count. **It cannot be excluded** |
| Loudspeaker heard by the microphone | It interrupts itself | Echo cancellation of the browser; the owner's trial on a phone; advice to use headphones |
| Weak line | Stuttering, broken calls | Clear end, text goes on; WebRTC as a later exchange |
| 65,000 tokens a minute, shared | Calls refused when several run | 4 at once; the use of tokens is measured in V-6 |
| Misheard names of districts | Wrong place | The present name search and its question; up to 100 district names as hints for the transcript [CAP] |
| Fola's Arabic | Foreign accent | The WAV now; `ASSISTANT_VOICE` later |
| Google changes limits or models | Call fails | Text chat does not depend on it; the Live API is still marked "preview" in [REF] |
| Supervisor refuses NFR-18 for calls | No call | Ask before V-1 |

## 8. Estimate

**2 to 3 days on the calendar**, of which about 4 to 6 hours are Claude Code's work with all test runs (V-0 to V-5); AI-1 to AI-5 of the text
assistant were committed within one day. The rest is the owner's: approval, the trial on real devices and one round of corrections, which the 20 calls
a day slow down. **4 to 5 days** if requests are counted by turn, or if echo or the line on phones forces a change of transport. This takes time
from the Should requirements; the assistant's target of 10 January 2027 still holds.

## 9. What the owner decides

1. Listen to the WAV: is this the voice you approved?
2. Read the number of requests (section 3).
3. NFR-18 for calls (section 5): the supervisor's answer before V-1.
4. V8: the limits. V13: remove reading aloud, keep dictation.
