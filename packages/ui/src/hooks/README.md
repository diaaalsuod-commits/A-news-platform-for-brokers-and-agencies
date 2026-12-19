# hooks

React hooks that load or change data for the screens.

**What goes here**

- TanStack Query reads and the API calls behind them, when several views share them.
- State that follows a request, such as a running generation or a reveal.

**What must not**

- JSX.
- A direct `fetch`: every call goes through `useApi()` from `api/`.
- Pure calculations: they belong in `view-models/`.

**Example:** [use-reveals.ts](./use-reveals.ts): asks for one contact and keeps the numbers in memory only.

**Enforced by:** `boundaries/dependencies` in [packages/ui/eslint.config.mjs](../../eslint.config.mjs): no import of `views/` or `components/`. The rest is kept by review.
