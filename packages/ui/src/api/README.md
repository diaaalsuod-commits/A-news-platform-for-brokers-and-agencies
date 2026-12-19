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

**Enforced by:** None. No ESLint rule checks the folders of `packages/ui`; this is a convention kept by review.
