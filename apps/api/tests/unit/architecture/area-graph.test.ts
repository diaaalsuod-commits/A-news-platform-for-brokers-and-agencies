import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve(import.meta.dirname, '../../../src');

/** The folders that hold one sub-folder per area (docs/plans/laravel-mvc.md). */
const AREA_LAYERS = ['controllers', 'services', 'repositories', 'models', 'policies'];

/** Nest module files in src/providers whose name is not their area's (docs/plans/laravel-mvc.md). */
const AREA_OF_PROVIDER: Record<string, string> = {
  identity: 'auth',
  'project-query': 'projects',
  contact: 'contacts',
};

/**
 * Wiring that binds one area's ports to another's services. Global modules are not import edges
 * in Nest, so these files stay out of the graph (docs/decisions.md, P3.1 and P4.4 rule 5).
 */
const PORT_BINDINGS = ['identity-ports.module.ts', 'content-ports.module.ts'];

const areaName = (name: string): string => AREA_OF_PROVIDER[name] ?? name;

/**
 * The areas whose Nest module file in src/providers counts as part of the area. The other files
 * there wire infrastructure (config, database, mail, ...), which belongs to no area.
 */
const AREAS = new Set([
  'auth',
  'admin',
  'agency',
  'content',
  'explore',
  'projects',
  'contacts',
  'catalog',
  'favorites',
  'assistant',
]);

function filesUnder(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? filesUnder(path) : path.endsWith('.ts') ? [path] : [];
  });
}

/** The area a source file belongs to, or null for infrastructure and wiring. */
function areaOf(file: string): string | null {
  const parts = relative(SRC, file).split(sep);
  const [top, second] = parts;
  if (top === undefined || top.startsWith('..')) return null;
  if (AREA_LAYERS.includes(top) && parts.length > 2 && second !== undefined) return second;
  if (top === 'database' && second === 'seeders' && file.endsWith('.seeder.ts')) {
    return basename(file, '.seeder.ts');
  }
  if (top === 'providers' && parts.length === 2 && !PORT_BINDINGS.includes(basename(file))) {
    const area = areaName(basename(file, '.module.ts'));
    return AREAS.has(area) ? area : null;
  }
  return null;
}

/**
 * Every specifier a file imports: import and export ... from '...' (type-only ones included), a bare
 * import '...', and a dynamic import('...') with a string literal.
 */
const IMPORT_FORMS = [
  /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/g,
  /\bimport\s+['"]([^'"]+)['"]/g,
  /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
];

function specifiers(source: string): string[] {
  return IMPORT_FORMS.flatMap((form) =>
    [...source.matchAll(form)].map((match) => match[1] as string),
  );
}

/** area -> the other areas it imports, from every source file of an area. */
function areaGraph(): Map<string, Set<string>> {
  const files = [
    ...AREA_LAYERS.flatMap((layer) => filesUnder(join(SRC, layer))),
    ...filesUnder(join(SRC, 'database', 'seeders')),
    ...filesUnder(join(SRC, 'providers')),
  ];
  const graph = new Map<string, Set<string>>();
  for (const file of files) {
    const area = areaOf(file);
    if (area === null) continue;
    const edges = graph.get(area) ?? new Set<string>();
    graph.set(area, edges);
    for (const specifier of specifiers(readFileSync(file, 'utf8'))) {
      if (!specifier.startsWith('.')) continue;
      // A relative import names the compiled .js file of a .ts source.
      const target = areaOf(resolve(dirname(file), specifier.replace(/\.js$/, '.ts')));
      if (target !== null && target !== area) edges.add(target);
    }
  }
  return graph;
}

/** The first cycle found, as a path that starts and ends with the same area, or null. */
function findCycle(graph: Map<string, Set<string>>): string[] | null {
  const done = new Set<string>();
  const onPath: string[] = [];
  const visit = (node: string): string[] | null => {
    const start = onPath.indexOf(node);
    if (start !== -1) return [...onPath.slice(start), node];
    if (done.has(node)) return null;
    onPath.push(node);
    for (const next of graph.get(node) ?? []) {
      const cycle = visit(next);
      if (cycle) return cycle;
    }
    onPath.pop();
    done.add(node);
    return null;
  };
  for (const node of graph.keys()) {
    const cycle = visit(node);
    if (cycle) return cycle;
  }
  return null;
}

describe('area graph (NFR-13, docs/decisions.md P3.1)', () => {
  const graph = areaGraph();

  it('has no import cycle between areas', () => {
    expect(findCycle(graph)).toBeNull();
  });

  it('auth imports no other area; its ports are bound in identity-ports.module.ts', () => {
    expect([...(graph.get('auth') ?? [])]).toEqual([]);
  });

  it('agency does not import admin', () => {
    expect(graph.get('agency')?.has('admin')).toBe(false);
  });

  it('content imports no area except admin (docs/decisions.md P4.1)', () => {
    const others = [...(graph.get('content') ?? [])].filter((area) => area !== 'admin');
    expect(others).toEqual([]);
  });

  it('admin, agency and auth do not import content', () => {
    for (const area of ['admin', 'agency', 'auth']) {
      expect(graph.get(area)?.has('content'), area).toBe(false);
    }
  });

  it('finds a cycle when there is one', () => {
    const cyclic = new Map([
      ['a', new Set(['b'])],
      ['b', new Set(['c'])],
      ['c', new Set(['a'])],
    ]);
    expect(findCycle(cyclic)).toEqual(['a', 'b', 'c', 'a']);
  });
});
