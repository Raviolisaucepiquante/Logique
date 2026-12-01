import './styles.css';
import { exerciseKey, lessonKey, chapterKey, loadCatalog, sectionOf, VOCAB_SECTION, wordKey, type Catalog } from './core/content';
import {
  completeLesson, completeReview, completeTest, DEFAULT_THRESHOLD, dueKeys, isLessonCompleted,
  isLessonUnlocked, isTestUnlocked, learnWords, state, unresolvedErrorKeys,
} from './core/progress';
import { shuffle, type SessionItem } from './core/session';
import type { Exercise, Module } from './core/types';
import { registerLexicons } from './lang/lexicon';
import { canListen, initSpeech } from './lang/speech';
import { clear, h } from './ui/dom';
import { DEFAULT_SYMBOLS } from './ui/keyboard';
import { playSession, type PlayerConfig } from './ui/player';
import { courseScreen, homeScreen, moduleRoute, pathScreen, reviewScreen, settingsScreen, vocabScreen, type Nav } from './ui/screens';
import { initPwa, onPwaChange } from './ui/pwa';
import { initSync, onRemoteData, onSyncChange } from './core/sync';

const root = document.getElementById('app')!;
let catalog: Catalog;

// Route courante, gardée en mémoire : la navigation marche même là où l'adresse ne peut pas
// changer (fichier ouvert dans certains aperçus). L'adresse est mise à jour quand c'est possible.
let route = location.hash || '#/';

const nav: Nav = {
  go: (hash) => {
    route = hash;
    try {
      if (location.hash !== hash) history.pushState(null, '', hash);
    } catch {
      /* adresse non modifiable : on continue avec la route en mémoire */
    }
    render();
  },
};

function syncFromLocation() {
  route = location.hash || '#/';
  render();
}

function show(el: HTMLElement) {
  clear(root);
  root.append(el);
  window.scrollTo(0, 0);
}

function symbolsFor(key: string): string[] {
  return catalog.exercises.get(key)?.chapter.symbols ?? DEFAULT_SYMBOLS;
}

/** Les exercices d'écoute ne sont proposés que si une voix népalaise (ou un fichier audio) existe. */
const playable = (ex: Exercise) => ex.type !== 'listen' || canListen(ex.audio);
const items = (moduleId: string, exercises: Exercise[]): SessionItem[] =>
  exercises.filter(playable).map((exercise) => ({ key: exerciseKey(moduleId, exercise.id), exercise }));

function play(cfg: Omit<PlayerConfig, 'symbolsFor' | 'onExit' | 'onRestart'>, back: string) {
  playSession(root, {
    ...cfg,
    symbolsFor,
    onExit: () => nav.go(back),
    onRestart: () => render(),
  });
}

function findModule(mId: string): Module | undefined {
  return catalog.modules.find((x) => x.id === mId);
}

function findChapter(mId: string, cId: string) {
  const m = findModule(mId);
  const ci = m?.chapters.findIndex((x) => x.id === cId) ?? -1;
  return m && ci >= 0 ? { m, c: m.chapters[ci], ci } : null;
}

function startLesson(mId: string, cId: string, lId: string) {
  const found = findChapter(mId, cId);
  const li = found?.c.lessons.findIndex((l) => l.id === lId) ?? -1;
  if (!found || li < 0 || !isLessonUnlocked(found.m, found.ci, li)) return nav.go('#/');
  const { m, c } = found;
  const lesson = c.lessons[li];
  const key = lessonKey(m.id, c.id, lesson.id);
  const alreadyDone = isLessonCompleted(m, c, lesson.id);
  play({
    mode: 'lesson',
    // Le cours précède les exercices la première fois ; ensuite on passe directement à la pratique.
    cards: alreadyDone ? [] : lesson.cours,
    items: items(m.id, lesson.exercises),
    hearts: state.settings.hearts,
    onComplete: (s) => {
      const xp = s.xp();
      // Les mots introduits par la leçon rejoignent les cartes de vocabulaire.
      const added = lesson.words?.length ? learnWords(m.id, lesson.words) : 0;
      completeLesson(key, s.accuracy, xp);
      return {
        success: true,
        headline: 'Leçon terminée',
        message: [
          s.accuracy === 1 ? 'Sans faute !' : 'Les questions ratées reviendront en révision dès demain.',
          added ? `${added} mot${added > 1 ? 's' : ''} ajouté${added > 1 ? 's' : ''} à ton vocabulaire.` : '',
        ].filter(Boolean).join(' '),
        xp,
      };
    },
  }, moduleRoute(m.id, sectionOf(m, c).id));
}

function startTest(mId: string, cId: string) {
  const found = findChapter(mId, cId);
  if (!found || !isTestUnlocked(found.m, found.ci)) return nav.go('#/');
  const { m, c } = found;
  const size = c.test?.size ?? 10;
  const threshold = c.test?.threshold ?? DEFAULT_THRESHOLD;
  const own = items(m.id, c.test?.exercises ?? []);
  const fromLessons = shuffle(items(m.id, c.lessons.flatMap((l) => l.exercises)));
  const chosen = shuffle([...own, ...fromLessons].slice(0, Math.max(size, own.length)));
  const label = sectionOf(m, c).chapterLabel?.toLowerCase();
  play({
    mode: 'test',
    cards: [],
    items: chosen,
    hearts: false,
    onComplete: (s) => {
      const passed = s.accuracy >= threshold;
      const xp = s.firstTryCorrect + (passed ? 20 : 0);
      completeTest(chapterKey(m.id, c.id), s.accuracy, threshold, xp);
      return passed
        ? { success: true, headline: label ? `${label[0].toUpperCase()}${label.slice(1)} maîtrisée` : 'Chapitre maîtrisé', message: 'La suite est débloquée.', xp }
        : { success: false, headline: 'Pas encore maîtrisé', message: `Il faut ${Math.round(threshold * 100)} % de bonnes réponses du premier coup. Revois tes erreurs, puis retente le test.`, xp };
    },
  }, moduleRoute(m.id, sectionOf(m, c).id));
}

function startReview(kind: string, moduleId?: string) {
  const m = moduleId ? findModule(moduleId) : undefined;
  let keys: string[];
  let back = '#/revision';
  if (kind === 'vocab' && m) {
    keys = dueKeys(catalog, undefined, m.id).filter((k) => k.includes('/mot:')).slice(0, 15);
    back = moduleRoute(m.id, VOCAB_SECTION);
  } else if (kind === 'nouveaux' && m) {
    // Nouveaux mots : les plus fréquents d'abord, dans l'ordre des thèmes.
    const themes = Object.keys(m.lexicon?.themes ?? {});
    keys = (m.lexicon?.words ?? [])
      .filter((w) => !state.srs[wordKey(m.id, w.id)])
      .sort((a, b) => a.freq - b.freq || themes.indexOf(a.theme) - themes.indexOf(b.theme))
      .slice(0, 5)
      .map((w) => wordKey(m.id, w.id));
    back = moduleRoute(m.id, VOCAB_SECTION);
  } else if (kind === 'erreurs') {
    keys = unresolvedErrorKeys(catalog, moduleId).slice(0, 10);
  } else {
    keys = dueKeys(catalog, undefined, moduleId).slice(0, 12);
  }
  const list: SessionItem[] = shuffle(keys)
    .map((key) => ({ key, exercise: catalog.exercises.get(key)!.exercise }))
    .filter((it) => playable(it.exercise));
  if (!list.length) return nav.go(back);
  const learning = kind === 'nouveaux';
  play({
    // Nouveaux mots : comme une leçon (une bonne réponse les fait entrer en révision espacée).
    mode: learning ? 'lesson' : 'review',
    cards: [],
    items: list,
    hearts: false,
    onComplete: (s) => {
      const xp = 5 + s.firstTryCorrect;
      completeReview(xp);
      return learning
        ? { success: true, headline: 'Nouveaux mots appris', message: 'Ils reviendront demain, puis de plus en plus espacés.', xp }
        : { success: true, headline: 'Révision terminée', message: 'Chaque exercice réussi s\'espace davantage ; chaque erreur reviendra demain.', xp };
    },
  }, back);
}

function render() {
  const parts = route.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [page, a, b, c] = parts;
  switch (page) {
    case 'lecon': return startLesson(a, b, c);
    case 'test': return startTest(a, b);
    case 'session': return startReview(a ?? 'revision', b);
    // Développement seulement : #/demo/<module>/<id d'exercice> ouvre un exercice isolé.
    case 'demo': {
      const ref = import.meta.env.DEV ? catalog.exercises.get(`${a}/${b}`) : undefined;
      if (!ref) return nav.go('#/');
      return play({ mode: 'review', cards: [], items: [{ key: ref.key, exercise: ref.exercise }], hearts: false, onComplete: (s) => ({ success: true, headline: 'Démo', xp: s.xp() }) }, '#/');
    }
    case 'm': {
      const m = findModule(a);
      if (!m) return nav.go('#/');
      if (b === VOCAB_SECTION && m.lexicon) return show(vocabScreen(catalog, nav, m));
      return show(pathScreen(catalog, nav, m, b));
    }
    case 'cours': {
      const found = findChapter(a, b);
      return found ? show(courseScreen(catalog, found.m, found.c, nav)) : nav.go('#/');
    }
    case 'revision': return show(reviewScreen(catalog, nav));
    case 'reglages': return show(settingsScreen(catalog, nav, render));
    default: return show(homeScreen(catalog, nav));
  }
}

async function boot() {
  document.body.classList.toggle('hide-rom', !state.settings.showRom);
  try {
    catalog = await loadCatalog();
  } catch (e) {
    show(h('div', { class: 'page' }, h('p', { class: 'empty' }, `Le contenu n'a pas pu être chargé : ${(e as Error).message}`)));
    return;
  }
  registerLexicons(catalog);
  initPwa();
  onPwaChange(() => { if (route === '#/reglages') render(); });
  // Synchronisation : on rafraîchit l'écran affiché, mais jamais en pleine leçon.
  const inLesson = () => /^#\/(lecon|test|session|demo)\//.test(route);
  // Rafraîchir sans remonter en haut de la page (ni voler le focus d'un champ en cours de saisie).
  const refresh = () => {
    if (inLesson() || document.activeElement instanceof HTMLInputElement) return;
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  };
  onSyncChange(refresh);
  onRemoteData(refresh);
  void initSync();
  // La voix népalaise est cherchée en arrière-plan ; les écrans se mettent à jour si elle arrive.
  void initSpeech().then(() => { if (!inLesson()) refresh(); });
  window.addEventListener('hashchange', syncFromLocation);
  window.addEventListener('popstate', syncFromLocation);
  render();
}

boot();
