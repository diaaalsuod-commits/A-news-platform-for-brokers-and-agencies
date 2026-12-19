# api

The one way from the web apps to the API.

**What goes here**

- `ApiClient`: cookies, language, CSRF token, uploads with progress, one error type.
- The providers and base hooks: `AppProviders`, `useApi`, `useMe`, `useErrorText`.
- The choice of the message shown for each error.

**What must not**

- The calls of one feature: they belong in `hooks/` or in their view.
- Text shown to the user.

**Example:** [client.ts](./client.ts): sends every request and turns every failure into an `ApiError`.

**Known exceptions:** `hooks.tsx` imports `components/text` (the rich-text tags `useErrorText` needs) and `lists.ts` imports `view-models/table-model` (the page size of every table). Any other file of `api/` imports only `utils/`.

**Enforced by:** `boundaries/dependencies` in [packages/ui/eslint.config.mjs](../../eslint.config.mjs) for the imports. The rest is kept by review.
