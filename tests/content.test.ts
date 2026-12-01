// Valide tous les fichiers de contenu : identifiants uniques, formules bien formées,
// réponses de référence conformes à leurs propres consignes. À lancer après chaque ajout de chapitre.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkFormula, truthTableModel, valuationModel } from '../src/core/check';
import type { Chapter, ContentIndex, Exercise, Lexicon, Word } from '../src/core/types';
import { hasDevanagari, matchFr, matchNe, normFr, normNe, splitNe, tokens } from '../src/lang/match';
import { parse } from '../src/logic/formula';
import { checkLines, checkProof } from '../src/logic/proof';
import { evalFO, findModel, isSentence, modelFromSpec } from '../src/logic/semantics';
import { evalK, findKripke, kripkeFromSpec } from '../src/logic/modal';

const dir = join(__dirname, '..', 'public', 'content');
const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')) as ContentIndex;

function formulasIn(text: string): string[] {
  return [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
}

const DEVA_ONLY = /^[\u0900-\u097F\s।॥?!.,‍‌-]+$/;

/** Format compact « devanagari|romanisation » des choix et étiquettes népalais. */
function checkNeCompact(s: string, where: string) {
  const { ne, rom } = splitNe(s);
  expect(DEVA_ONLY.test(ne), `${where} : « ${ne} » doit être en devanagari`).toBe(true);
  expect(rom.length > 0 && !hasDevanagari(rom), `${where} : romanisation manquante ou invalide dans « ${s} »`).toBe(true);
}

/** Une phrase : devanagari, romanisation (même nombre de mots), français. */
function checkSentence(ex: { id: string; ne: string; rom: string; fr: string }) {
  expect(hasDevanagari(ex.ne), `${ex.id} : ne sans devanagari`).toBe(true);
  expect(hasDevanagari(ex.rom), `${ex.id} : rom contient du devanagari`).toBe(false);
  expect(ex.fr.trim().length, `${ex.id} : fr vide`).toBeGreaterThan(0);
  expect(tokens(ex.rom).length, `${ex.id} : la romanisation doit avoir autant de mots que le devanagari`).toBe(tokens(ex.ne).length);
}

/** Exercices de langue : réponses cohérentes avec leurs propres données. */
function checkLangExercise(ex: Exercise, words: Map<string, Word>) {
  switch (ex.type) {
    case 'translate':
      checkSentence(ex);
      // La réponse de référence (et chaque variante acceptée) passe la correction.
      if (ex.from === 'fr') {
        expect(matchNe(ex.ne, [ex.ne, ex.rom]).ok, ex.id).toBe(true);
        expect(matchNe(ex.rom, [ex.ne, ex.rom]).ok, ex.id).toBe(true);
        (ex.accept ?? []).forEach((a) => expect(matchNe(a, [ex.ne, ex.rom, ...(ex.accept ?? [])]).ok, `${ex.id} : ${a}`).toBe(true));
      } else {
        expect(matchFr(ex.fr, [ex.fr]).ok, ex.id).toBe(true);
        (ex.accept ?? []).forEach((a) => expect(hasDevanagari(a), `${ex.id} : variante française attendue`).toBe(false));
      }
      break;
    case 'wordbank':
    case 'listen': {
      checkSentence(ex);
      const targetNe = ex.type === 'listen' || ex.from === 'fr';
      const answer = targetNe ? tokens(ex.ne).map(normNe) : tokens(ex.fr).map(normFr);
      (ex.distractors ?? []).forEach((d) => {
        if (targetNe) checkNeCompact(d, ex.id); else expect(hasDevanagari(d), `${ex.id} : piège en français attendu`).toBe(false);
        const key = targetNe ? normNe(splitNe(d).ne) : normFr(d);
        expect(answer.includes(key), `${ex.id} : le piège « ${d} » fait partie de la réponse`).toBe(false);
      });
      break;
    }
    case 'pairs': {
      expect(ex.words.length, ex.id).toBeGreaterThanOrEqual(3);
      expect(ex.words.length, ex.id).toBeLessThanOrEqual(6);
      ex.words.forEach((w) => expect(words.has(w), `${ex.id} : mot inconnu ${w}`).toBe(true));
      const fr = ex.words.map((w) => words.get(w)?.fr);
      expect(new Set(fr).size, `${ex.id} : deux traductions identiques`).toBe(fr.length);
      break;
    }
    case 'choose':
      checkSentence(ex);
      expect(ex.answer, ex.id).toBeGreaterThanOrEqual(0);
      expect(ex.answer, ex.id).toBeLessThan(ex.choices.length);
      expect(new Set(ex.choices).size, `${ex.id} : choix en double`).toBe(ex.choices.length);
      if (ex.from === 'fr') {
        ex.choices.forEach((c) => checkNeCompact(c, ex.id));
        expect(normNe(splitNe(ex.choices[ex.answer]).ne), `${ex.id} : la bonne réponse ne correspond pas à « ne »`).toBe(normNe(ex.ne));
      } else {
        expect(normFr(ex.choices[ex.answer]), `${ex.id} : la bonne réponse ne correspond pas à « fr »`).toBe(normFr(ex.fr));
      }
      break;
    case 'cloze':
      expect(ex.ne.split('___').length, `${ex.id} : un seul trou dans ne`).toBe(2);
      expect(ex.rom.split('___').length, `${ex.id} : un seul trou dans rom`).toBe(2);
      expect(ex.answer, ex.id).toBeLessThan(ex.choices.length);
      ex.choices.forEach((c) => checkNeCompact(c, ex.id));
      checkSentence({ ...ex, ne: ex.ne.replace('___', splitNe(ex.choices[ex.answer]).ne), rom: ex.rom.replace('___', splitNe(ex.choices[ex.answer]).rom) });
      break;
    case 'glyph':
      expect(hasDevanagari(ex.ne), `${ex.id} : ne`).toBe(true);
      expect(hasDevanagari(ex.rom), `${ex.id} : rom`).toBe(false);
      if (ex.mode === 'to-rom') expect(ex.choices, ex.id).toContain(ex.rom);
      if (ex.mode === 'from-rom') expect(ex.choices, ex.id).toContain(ex.ne);
      if (ex.choices) expect(new Set(ex.choices).size, `${ex.id} : choix en double`).toBe(ex.choices.length);
      if (ex.mode === 'type') (ex.accept ?? []).forEach((a) => expect(hasDevanagari(a), ex.id).toBe(false));
      break;
    default:
      checkExercise(ex);
  }
}

function checkExercise(ex: Exercise) {
  switch (ex.type) {
    case 'mcq':
      expect(ex.answer, ex.id).toBeGreaterThanOrEqual(0);
      expect(ex.answer, ex.id).toBeLessThan(ex.choices.length);
      if (ex.formulas) ex.choices.filter((c) => c.length > 1).forEach((c) => parse(c));
      formulasIn(ex.prompt).filter((f) => !/[A-Z](?![a-z])/.test(f)).forEach((f) => parse(f));
      break;
    case 'formula':
    case 'formalize':
      expect(checkFormula(ex, ex.answer), ex.id).toEqual({ status: 'correct' });
      break;
    case 'truthtable':
      expect(truthTableModel(ex).rows.length, ex.id).toBeGreaterThan(0);
      break;
    case 'valuation':
      valuationModel(ex);
      break;
    case 'proof': {
      // La solution modèle doit être une preuve correcte et complète…
      const lines = [
        ...ex.premises.map((f) => ({ depth: 0, formula: f, rule: 'Prém' as const, cites: '' })),
        ...ex.solution.map((l) => ({ depth: l.d, formula: l.f, rule: l.r ?? ('' as const), cites: l.c ?? '' })),
      ];
      expect(checkProof(lines, ex.conclusion), ex.id).toEqual({ complete: true });
      // …n'utiliser que des règles proposées…
      if (ex.rules) ex.solution.forEach((l) => { if (l.r) expect(ex.rules, `${ex.id} : règle ${l.r} absente du menu`).toContain(l.r); });
      // …et prolonger les lignes données.
      (ex.given ?? []).forEach((g, i) => {
        expect(ex.solution[i]?.f, `${ex.id} ligne donnée ${i + 1}`).toBe(g.f);
        expect(ex.solution[i]?.d, `${ex.id} ligne donnée ${i + 1}`).toBe(g.d);
      });
      if (ex.justifyOnly) expect(ex.given?.length, ex.id).toBe(ex.solution.length);
      break;
    }
    case 'modeltruth': {
      const m = modelFromSpec(ex.model);
      ex.sentences.forEach((s) => { expect(isSentence(parse(s)), `${ex.id} : ${s}`).toBe(true); evalFO(parse(s), m); });
      break;
    }
    case 'kripketruth': {
      const m = kripkeFromSpec(ex.model);
      const w = ex.model.worlds.indexOf(ex.world);
      expect(w, `${ex.id} : monde ${ex.world}`).toBeGreaterThanOrEqual(0);
      ex.sentences.forEach((f) => evalK(parse(f), m, w));
      break;
    }
    case 'kripkebuild':
      expect(findKripke(ex.true.map(parse), ex.false.map(parse), ex.system ?? 'K', ex.maxWorlds ?? 3), ex.id).not.toBeNull();
      break;
    case 'buildmodel':
      // Il doit exister un modèle de taille permise.
      expect(findModel(ex.true.map(parse), ex.false.map(parse), ex.maxSize ?? 3), ex.id).not.toBeNull();
      break;
    default:
      throw new Error(`Type inconnu dans ${(ex as Exercise).id}`);
  }
}

for (const mod of index.modules) {
  describe(`module ${mod.id}`, () => {
    const chapters = mod.chapters.map((f) => JSON.parse(readFileSync(join(dir, mod.id, `${f}.json`), 'utf8')) as Chapter);
    const all = chapters.flatMap((c) => [...c.lessons.flatMap((l) => l.exercises), ...(c.test?.exercises ?? [])]);
    const isLanguage = mod.kind === 'language';
    const lexicon = mod.lexicon ? JSON.parse(readFileSync(join(dir, mod.id, `${mod.lexicon}.json`), 'utf8')) as Lexicon : undefined;
    const words = new Map((lexicon?.words ?? []).map((w) => [w.id, w]));

    it('a des identifiants d\'exercice uniques', () => {
      const ids = all.map((e) => e.id);
      expect(ids.length).toBe(new Set(ids).size);
      // Les cartes de vocabulaire utilisent « mot:… » : aucun exercice ne doit commencer ainsi.
      ids.forEach((id) => expect(id.startsWith('mot:'), id).toBe(false));
    });

    it('chaque chapitre appartient à une section déclarée', () => {
      const sections = new Set((mod.sections ?? []).map((s) => s.id));
      chapters.forEach((c) => { if (sections.size) expect(sections.has(c.section ?? ''), `${c.id} : section « ${c.section} »`).toBe(true); });
    });

    if (lexicon) {
      it('lexique : identifiants uniques, champs obligatoires, thèmes déclarés', () => {
        expect(words.size, 'identifiants de mots en double').toBe(lexicon.words.length);
        for (const w of lexicon.words) {
          expect(/^[a-z0-9-]+$/.test(w.id), `identifiant invalide : ${w.id}`).toBe(true);
          expect(DEVA_ONLY.test(w.ne), `${w.id} : ne doit être en devanagari`).toBe(true);
          expect(w.rom.length > 0 && !hasDevanagari(w.rom), `${w.id} : rom`).toBe(true);
          expect(w.fr.trim().length, `${w.id} : fr`).toBeGreaterThan(0);
          expect([1, 2, 3], `${w.id} : freq`).toContain(w.freq);
          expect(w.theme in lexicon.themes, `${w.id} : thème inconnu ${w.theme}`).toBe(true);
          expect(tokens(w.rom).length, `${w.id} : autant de mots en rom qu'en ne`).toBe(tokens(w.ne).length);
        }
      });
      it('les leçons ne citent que des mots du lexique', () => {
        chapters.forEach((c) => c.lessons.forEach((l) => (l.words ?? []).forEach((w) => expect(words.has(w), `${c.id}/${l.id} : mot inconnu ${w}`).toBe(true))));
      });
      it('sans voix népalaise, chaque leçon garde au moins 5 exercices', () => {
        chapters.forEach((c) => c.lessons.forEach((l) => expect(l.exercises.filter((e) => e.type !== 'listen').length, `${c.id}/${l.id}`).toBeGreaterThanOrEqual(5)));
      });
    }

    for (const c of chapters) {
      it(`${c.id} : leçons de 5 à 10 questions, contenu valide`, () => {
        for (const l of c.lessons) {
          expect(l.exercises.length, `${c.id}/${l.id}`).toBeGreaterThanOrEqual(5);
          expect(l.exercises.length, `${c.id}/${l.id}`).toBeLessThanOrEqual(10);
          l.cours.forEach((card) => {
            card.table?.forEach((t) => { expect(hasDevanagari(t.ne), `${c.id}/${l.id} : tableau`).toBe(true); expect(t.rom.length).toBeGreaterThan(0); });
            if (isLanguage) return;
            // On ne saute que les schémas (A, B, C seuls = métavariables) et les équivalences « ≡ ».
            formulasIn(card.body).forEach((f) => { if (!/≡|[A-Z](?![a-z])/.test(f)) parse(f); });
            card.examples?.forEach((e) => {
              if (e.formula && !/[A-Z](?![a-z])/.test(e.formula)) parse(e.formula);
              if (e.proof) {
                const lines = [
                  ...e.proof.premises.map((f) => ({ depth: 0, formula: f, rule: 'Prém' as const, cites: '' })),
                  ...e.proof.lines.map((x) => ({ depth: x.d, formula: x.f, rule: x.r ?? ('' as const), cites: x.c ?? '' })),
                ];
                expect(checkLines(lines).map((s) => s.status), `exemple de preuve dans ${c.id}/${l.id}`).toEqual(lines.map(() => 'ok'));
              }
            });
          });
        }
        [...c.lessons.flatMap((l) => l.exercises), ...(c.test?.exercises ?? [])].forEach((ex) => (isLanguage ? checkLangExercise(ex, words) : checkExercise(ex)));
      });
    }
  });
}
