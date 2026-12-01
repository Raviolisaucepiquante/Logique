// Comparaison tolérante des réponses écrites dans une matière de langue.
//
// - Népali : accepté en devanagari OU en romanisation. On ignore la ponctuation (dont le danda ।),
//   les espaces, les caractères invisibles ; ँ et ं sont confondus.
//   En romanisation, on ignore accents et majuscules, et on admet les graphies courantes des
//   apprenants (aa/ā, ee/ī, oo/ū, chh/ch/c, sh/s, w/v).
// - Français : on ignore accents, majuscules, ponctuation et espaces superflus.
// - Partout, une petite faute de frappe (une lettre) est tolérée dans les réponses assez longues.

const DEVANAGARI = /[ऀ-ॿ]/;

export const hasDevanagari = (s: string) => DEVANAGARI.test(s);

/** Retire les accents et marques combinantes (ā → a, ĩ → i, ṭ → t…). */
function stripMarks(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function normFr(s: string): string {
  return stripMarks(s.toLowerCase())
    .replace(/[’'`]/g, ' ')
    .replace(/[.,;:!?¿¡«»"()\[\]…\-–—/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normRom(s: string): string {
  return stripMarks(s.toLowerCase())
    .replace(/[’'`.,;:!?«»"()\[\]…\-–—/|]/g, ' ')
    .replace(/chh|ch|c/g, 'c')
    .replace(/sh/g, 's')
    .replace(/w/g, 'v')
    .replace(/aa/g, 'a')
    .replace(/ii|ee/g, 'i')
    .replace(/uu|oo/g, 'u')
    .replace(/\s+/g, '');
}

export function normNe(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[‌‍]/g, '')          // ZWNJ, ZWJ
    .replace(/[।॥]/g, '')          // । ॥
    .replace(/़/g, '')                  // nukta
    .replace(/ँ/g, 'ं')            // ँ → ं
    .replace(/[.,;:!?'"()\-–—]/g, '')
    .replace(/\s+/g, '');
}

/** Distance d'édition (Levenshtein), bornée pour rester rapide. */
export function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Égalité tolérante : identique après normalisation, ou une faute de frappe si la réponse est longue. */
function close(a: string, b: string, minLenForTypo: number): boolean {
  if (a === b) return true;
  return a.length >= minLenForTypo && distance(a, b) <= 1;
}

export type MatchResult = { ok: true; typo: boolean } | { ok: false };

/** La réponse en français correspond-elle à l'une des réponses attendues ? */
export function matchFr(input: string, expected: string[]): MatchResult {
  const x = normFr(input);
  if (!x) return { ok: false };
  const ys = expected.map(normFr);
  // D'abord une correspondance exacte avec n'importe quelle forme acceptée, ensuite seulement une faute de frappe.
  if (ys.includes(x)) return { ok: true, typo: false };
  return ys.some((y) => close(x, y, 6)) ? { ok: true, typo: true } : { ok: false };
}

/**
 * La réponse en népali (devanagari ou romanisation) correspond-elle ?
 * `expected` : formes attendues ; chacune peut être en devanagari ou en romanisation.
 */
export function matchNe(input: string, expected: string[]): MatchResult {
  if (!input.trim()) return { ok: false };
  const deva = hasDevanagari(input);
  const x = deva ? normNe(input) : normRom(input);
  const ys = expected.filter((e) => hasDevanagari(e) === deva).map((e) => (deva ? normNe(e) : normRom(e)));
  if (ys.includes(x)) return { ok: true, typo: false };
  return ys.some((y) => close(x, y, deva ? 6 : 7)) ? { ok: true, typo: true } : { ok: false };
}

/** Découpe une phrase en mots pour la banque de mots (sans ponctuation finale). */
export function tokens(s: string): string[] {
  return s.replace(/[।॥?!.,]/g, ' ').split(/\s+/).filter(Boolean);
}

/** « देव|rom » → { ne, rom } (format compact des choix et étiquettes népalais). */
export function splitNe(s: string): { ne: string; rom: string } {
  const [ne, rom] = s.split('|');
  return { ne: ne.trim(), rom: (rom ?? '').trim() };
}
