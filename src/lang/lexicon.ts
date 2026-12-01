// Accès au lexique des matières de langue depuis les exercices (qui ne reçoivent que la clé).
import type { Catalog } from '../core/content';
import type { Module, Word } from '../core/types';

const lexicons = new Map<string, { module: Module; words: Map<string, Word> }>();

export function registerLexicons(catalog: Catalog): void {
  lexicons.clear();
  for (const m of catalog.modules) {
    if (m.lexicon) lexicons.set(m.id, { module: m, words: new Map(m.lexicon.words.map((w) => [w.id, w])) });
  }
}

export const moduleOfKey = (key: string) => key.split('/')[0];

export function lexiconFor(key: string): { module: Module; words: Map<string, Word> } | undefined {
  return lexicons.get(moduleOfKey(key));
}

export function wordFor(key: string, id: string): Word | undefined {
  return lexiconFor(key)?.words.get(id);
}

/** Traductions acceptées d'un mot (principale + variantes). */
export const frAnswers = (w: Word) => [w.fr, ...(w.alt ?? [])];
