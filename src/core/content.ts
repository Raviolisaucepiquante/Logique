// Chargement du contenu (fichiers JSON de public/content/) et index des exercices.
import type { Chapter, ContentIndex, Exercise, Lesson, Lexicon, Module, SectionRef, Word } from './types';

export interface ExerciseRef {
  key: string;
  exercise: Exercise;
  module: Module;
  chapter: Chapter;
  lesson?: Lesson;
}

export interface Catalog {
  modules: Module[];
  exercises: Map<string, ExerciseRef>;
}

export const exerciseKey = (moduleId: string, exId: string) => `${moduleId}/${exId}`;
export const lessonKey = (moduleId: string, chapterId: string, lessonId: string) => `${moduleId}/${chapterId}/${lessonId}`;
export const chapterKey = (moduleId: string, chapterId: string) => `${moduleId}/${chapterId}`;
/** Clé de la carte de vocabulaire d'un mot (répétition espacée). */
export const wordKey = (moduleId: string, wordId: string) => `${moduleId}/mot:${wordId}`;
export const VOCAB_SECTION = 'vocabulaire';

/** Section par défaut d'une matière sans sections (la logique). */
const DEFAULT_SECTION: SectionRef = { id: 'parcours', title: 'Parcours' };

export function sectionsOf(m: Module): SectionRef[] {
  return m.sections?.length ? m.sections : [DEFAULT_SECTION];
}

export function sectionOf(m: Module, c: Chapter): SectionRef {
  const all = sectionsOf(m);
  return all.find((s) => s.id === c.section) ?? all[0];
}

/** Chapitres d'une section, avec leur indice dans le module. */
export function chaptersIn(m: Module, sectionId: string): { c: Chapter; ci: number }[] {
  return m.chapters.map((c, ci) => ({ c, ci })).filter(({ c }) => sectionOf(m, c).id === sectionId);
}

export function wordMap(m: Module): Map<string, Word> {
  return new Map((m.lexicon?.words ?? []).map((w) => [w.id, w]));
}

/** Chapitre virtuel qui porte les cartes de vocabulaire (il n'apparaît pas dans le parcours). */
function vocabChapter(): Chapter {
  return { id: VOCAB_SECTION, title: 'Vocabulaire', summary: '', section: VOCAB_SECTION, lessons: [] };
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(import.meta.env.BASE_URL + path);
  if (!res.ok) throw new Error(`Impossible de charger ${path} (${res.status})`);
  return res.json() as Promise<T>;
}

export function buildCatalog(modules: Module[]): Catalog {
  const exercises = new Map<string, ExerciseRef>();
  const add = (ref: ExerciseRef) => {
    if (exercises.has(ref.key)) console.warn(`Identifiant d'exercice en double : ${ref.key}`);
    exercises.set(ref.key, ref);
  };
  for (const module of modules) {
    for (const chapter of module.chapters) {
      for (const lesson of chapter.lessons) {
        for (const exercise of lesson.exercises) add({ key: exerciseKey(module.id, exercise.id), exercise, module, chapter, lesson });
      }
      for (const exercise of chapter.test?.exercises ?? []) add({ key: exerciseKey(module.id, exercise.id), exercise, module, chapter });
    }
    // Une carte de vocabulaire par mot du lexique : elle profite de la révision espacée et du carnet d'erreurs.
    if (module.lexicon) {
      const chapter = vocabChapter();
      for (const w of module.lexicon.words) {
        add({ key: wordKey(module.id, w.id), exercise: { type: 'vocab', id: `mot:${w.id}`, word: w.id }, module, chapter });
      }
    }
  }
  return { modules, exercises };
}

/** Contenu intégré par le build autonome (Logique.html), qui s'ouvre sans serveur. */
export interface EmbeddedContent {
  index: ContentIndex;
  /** Clé : « <module>/<fichier> », ex. « logique/ch1 ». */
  chapters: Record<string, Chapter>;
  /** Clé : identifiant du module. */
  lexicons?: Record<string, Lexicon>;
}

declare global {
  interface Window { __LOGIQUE_CONTENT__?: EmbeddedContent }
}

export async function loadCatalog(): Promise<Catalog> {
  const embedded = window.__LOGIQUE_CONTENT__;
  if (embedded) {
    return buildCatalog(embedded.index.modules.map((ref) => ({
      ...ref,
      chapters: ref.chapters.map((file) => embedded.chapters[`${ref.id}/${file}`]),
      lexicon: embedded.lexicons?.[ref.id],
    })));
  }
  const index = await getJson<ContentIndex>('content/index.json');
  const modules = await Promise.all(index.modules.map(async (ref): Promise<Module> => ({
    ...ref,
    chapters: await Promise.all(ref.chapters.map((file) => getJson<Chapter>(`content/${ref.id}/${file}.json`))),
    lexicon: ref.lexicon ? await getJson<Lexicon>(`content/${ref.id}/${ref.lexicon}.json`) : undefined,
  })));
  return buildCatalog(modules);
}
