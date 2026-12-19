# view-models

The pure logic of the screens, in files named `*-model.ts`, with a test beside most of them.

**What goes here**

- Functions that turn API data into what a screen shows, or a form into a request.
- Decisions such as "does this version still run?" or "where is this blocker fixed?".

**What must not**

- React, JSX or an API call.
- Business rules: the API decides, and the screen only shows the answer.

**Example:** [publish-blockers-model.ts](./publish-blockers-model.ts): the place where each publishing blocker is fixed.

**Enforced by:** None. No ESLint rule checks the folders of `packages/ui`; this is a convention kept by review.
