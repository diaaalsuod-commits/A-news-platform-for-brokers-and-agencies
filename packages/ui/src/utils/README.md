# utils

Small helpers with no screen of their own.

**What goes here**

- Formatting of numbers and dates, decimal strings, Latin digits, names with a fallback language.
- The menu and links of the two apps, in `app-config.ts`.

**What must not**

- JSX, or an API call.
- The logic of one screen: it belongs in `view-models/`.

**Example:** [names.ts](./names.ts): a name in the screen's language, or in the other one when it is missing (FR-LOC-03).

**Enforced by:** `boundaries/dependencies` in [packages/ui/eslint.config.mjs](../../eslint.config.mjs): from the other folders only `api/errors.ts`, for the error type. The rest is kept by review.
