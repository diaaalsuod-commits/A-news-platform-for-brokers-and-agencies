# components

Building blocks shared by several screens.

**What goes here**

- The page frame, dialogs, tabs, tables, form fields, popovers.
- Keyboard use, focus and ARIA roles, solved once here (NFR-14).

**What must not**

- Anything about one screen only: it belongs in `views/`.
- An import of `views/`.

**Example:** [dialog.tsx](./dialog.tsx): the `Dialog` and `ConfirmDialog` used across both apps.

**Enforced by:** None. No ESLint rule checks the folders of `packages/ui`; this is a convention kept by review.
