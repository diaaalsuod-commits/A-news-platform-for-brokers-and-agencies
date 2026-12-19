# views

The screens, one folder per part of the product. This is the View of MVC.

**What goes here**

- React components that show one screen or one part of it, with loading, empty and error states.
- `index.ts`, which exports the screens to both web apps as `@reih/ui/screens`.

**What must not**

- Fixed text: every word comes from `packages/i18n`.
- Logic worth testing alone: move it to `view-models/`.
- Routes: a `page.tsx` in `apps/broker-web` or `apps/ops-web` only opens a screen.

**Example:** [project/seller-section.tsx](./project/seller-section.tsx): the sales contacts of a project and the Reveal button.

**Enforced by:** `boundaries/dependencies` in [packages/ui/eslint.config.mjs](../../eslint.config.mjs): no other folder imports `views/`. The rest is kept by review.
