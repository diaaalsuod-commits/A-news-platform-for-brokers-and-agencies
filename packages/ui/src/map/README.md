# map

What every map shares.

**What goes here**

- The loading of MapLibre, only when a map is shown.
- The address of the tiles and the pure map helpers.
- `map-picker.tsx`, which picks a location in the content forms.

**What must not**

- A static import of `maplibre-gl`: it would add the library to every page.
- The map explorer itself: it is in `views/explore/`.

**Example:** [load-maplibre.ts](./load-maplibre.ts): the only place that loads the library, with a dynamic import.

**Enforced by:** `@typescript-eslint/no-restricted-imports` in [packages/config/eslint/base.mjs](../../../config/eslint/base.mjs) refuses a static import of `maplibre-gl`. `boundaries/dependencies` in [packages/ui/eslint.config.mjs](../../eslint.config.mjs) refuses an import of `views/`.
