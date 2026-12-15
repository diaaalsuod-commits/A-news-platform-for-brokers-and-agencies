import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { messages } from '@reih/i18n';
import { describe, expect, it } from 'vitest';
import { ltrMarkup } from './components/text';

// A message with tags (<ltr>, <strong>, …) in either language must be shown with t.rich and the
// tag functions: t() cannot format it, logs FORMATTING_ERROR and puts the message's key on the
// screen instead (docs/decisions.md, 2026-12-05, the Units decimal hint).

type Tree = { [key: string]: string | Tree };
const TAGGED = /<[a-z]+>/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !name.includes('.test.') ? [path] : [];
  });
}

/**
 * Every message under `key`. A ${…} part is an enum value from packages/contracts (lower snake_case,
 * such as on_date), so it matches those names only, not the camelCase keys beside them (onDateValue).
 */
function messagesAt(tree: Tree, key: string): string[] {
  const [head, ...rest] = key.split('.');
  if (head === undefined) return [];
  const branches = head.includes('${')
    ? Object.entries(tree)
        .filter(([name]) =>
          new RegExp(`^${head.replace(/\$\{[^}]*\}/g, '[a-z0-9_]+')}$`).test(name),
        )
        .map(([, value]) => value)
    : [tree[head]].filter((value) => value !== undefined);
  return branches.flatMap((value) => {
    if (rest.length === 0) return typeof value === 'string' ? [value] : [];
    return typeof value === 'string' ? [] : messagesAt(value, rest.join('.'));
  });
}

/** Calls of a plain translator (t('key'), never t.rich) whose message has tags. */
function plainCallsOfTaggedMessages(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  const namespaces = new Map<string, string>();
  const binding =
    /(?:const|let)\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*(?:['`]([\w.]+)['`])?\s*\)/g;
  for (const match of source.matchAll(binding)) namespaces.set(match[1]!, match[2] ?? '');
  const found: string[] = [];
  for (const match of source.matchAll(/\b(\w+)\(\s*['`]([\w.${}]+)['`]/g)) {
    const [, translator, key] = match;
    const namespace = namespaces.get(translator!);
    if (namespace === undefined) continue;
    const full = namespace ? `${namespace}.${key}` : key!;
    const tagged = [messages.en, messages.ar].some((tree) =>
      messagesAt(tree as Tree, full).some((message) => TAGGED.test(message)),
    );
    if (tagged) found.push(`${file}: ${translator}('${key}') -> ${full}`);
  }
  return found;
}

describe('messages with tags', () => {
  it('are always shown with t.rich, in English and Arabic', () => {
    const files = [
      ...sourceFiles(import.meta.dirname),
      ...sourceFiles(join(import.meta.dirname, '../../../apps/ops-web/src')),
      ...sourceFiles(join(import.meta.dirname, '../../../apps/broker-web/src')),
    ];
    expect(files.length).toBeGreaterThan(50);
    expect(files.flatMap(plainCallsOfTaggedMessages)).toEqual([]);
  });

  it('ltrMarkup isolates a Latin token in text, as <bdi dir="ltr"> does', () => {
    const isolate = (text: string) =>
      `${String.fromCharCode(0x2066)}${text}${String.fromCharCode(0x2069)}`;
    expect(ltrMarkup.ltr('PNG')).toBe(isolate('PNG'));
  });

  it('the scan reads a plain key and every value of a template key', () => {
    expect(messagesAt(messages.en as Tree, 'content.projects.units.decimalHint')).toHaveLength(1);
    expect(
      messagesAt(messages.ar as Tree, 'content.projects.media.fileTypes.${type}').length,
    ).toBeGreaterThan(1);
  });
});
