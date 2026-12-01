// Exercices des matières de langue (népali) : traduction écrite, banque de mots, paires,
// choix de traduction, phrase à trou, écoute, écriture devanagari, cartes de vocabulaire.
import { state } from '../../core/progress';
import { shuffle } from '../../core/session';
import type {
  ChooseExercise, ClozeExercise, GlyphExercise, ListenExercise, PairsExercise, TranslateExercise,
  VocabExercise, WordbankExercise, Word,
} from '../../core/types';
import { frAnswers, lexiconFor, wordFor } from '../../lang/lexicon';
import { matchFr, matchNe, normFr, normNe, splitNe, tokens } from '../../lang/match';
import { speak } from '../../lang/speech';
import { neText, devanagariKeyboard } from '../devanagari';
import { h, icon, inlineMarkup } from '../dom';
import { applyInputMode } from '../keyboard';
import type { CheckOutcome, ExerciseContext, ExerciseFactory, ExerciseView } from './types';

// --- Briques communes ---------------------------------------------------------------

const kicker = (text: string) => h('p', { class: 'kicker' }, text);

/** Phrase de départ : en népali (devanagari + romanisation + écoute) ou en français. */
function source(from: 'ne' | 'fr', s: { ne: string; rom: string; fr: string; audio?: string }): HTMLElement {
  return from === 'ne'
    ? h('div', { class: 'lang-source' }, neText(s.ne, s.rom, { size: 'big', audio: s.audio }))
    : h('div', { class: 'lang-source fr' }, s.fr);
}

/** Étiquette ou choix népalais au format compact « devanagari|romanisation ». */
const neChoice = (compact: string) => {
  const { ne, rom } = splitNe(compact);
  return neText(ne, rom, { speakable: false });
};

/** Champ de saisie : népali (avec clavier devanagari) ou français. */
function answerInput(target: 'ne' | 'fr', ctx: ExerciseContext) {
  const input = h('input', {
    type: 'text',
    class: `lang-input ${target === 'ne' ? 'deva-input' : ''}`.trim(),
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    lang: target === 'ne' ? 'ne' : 'fr',
    placeholder: target === 'ne' ? 'Devanagari ou romanisation…' : 'En français…',
    'aria-label': 'Ta réponse',
  });
  if (target === 'ne') applyInputMode(input);
  input.addEventListener('input', () => ctx.onChange());
  const keyboard = target === 'ne' ? devanagariKeyboard(() => input) : null;
  return { input, keyboard };
}

function lockAll(el: HTMLElement) {
  el.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button:not(.speak-btn), input').forEach((x) => {
    if (x instanceof HTMLInputElement) x.readOnly = true; else x.disabled = true;
  });
}

/** Verdict d'une réponse écrite ; une petite faute tolérée est signalée avec la forme exacte. */
function verdict(ok: { ok: true; typo: boolean } | { ok: false }, solution: Node | string, exact: string): CheckOutcome {
  if (ok.ok) return { kind: 'graded', correct: true, detail: ok.typo ? `Juste, à une petite faute près. Forme exacte : ${exact}` : undefined };
  return { kind: 'graded', correct: false, solution };
}

// --- Traduire en écrivant ---------------------------------------------------------------

export const translateView: ExerciseFactory<TranslateExercise> = (ex, ctx) => {
  const target = ex.from === 'ne' ? 'fr' : 'ne';
  const { input, keyboard } = answerInput(target, ctx);
  const el = h('div', { class: 'ex ex-lang ex-translate' },
    kicker(target === 'fr' ? 'Traduis en français' : 'Traduis en népali'),
    source(ex.from, ex),
    input,
    keyboard,
  );
  const solution = target === 'ne' ? neText(ex.ne, ex.rom, { speakable: false }) : ex.fr;
  return {
    el,
    ready: () => input.value.trim().length > 0,
    focus: () => input.focus(),
    check: () => verdict(
      target === 'ne' ? matchNe(input.value, [ex.ne, ex.rom, ...(ex.accept ?? [])]) : matchFr(input.value, [ex.fr, ...(ex.accept ?? [])]),
      solution,
      target === 'ne' ? `${ex.ne} (${ex.rom})` : ex.fr,
    ),
    lock: () => lockAll(el),
  };
};

// --- Banque de mots (et écoute) ------------------------------------------------------------

interface Tile { text: string; ne?: string; rom?: string }

/** Étiquettes de la phrase attendue + pièges. Pour le népali, chaque mot garde sa romanisation. */
function tilesFor(target: 'ne' | 'fr', s: { ne: string; rom: string; fr: string }, distractors: string[] = []): { answer: Tile[]; all: Tile[] } {
  let answer: Tile[];
  if (target === 'fr') {
    answer = tokens(s.fr).map((t) => ({ text: t }));
  } else {
    const ne = tokens(s.ne);
    const rom = tokens(s.rom);
    answer = ne.map((t, i) => ({ text: t, ne: t, rom: rom[i] ?? '' }));
  }
  const extra = distractors.map((d): Tile => (target === 'ne' ? { text: splitNe(d).ne, ...splitNe(d) } : { text: d }));
  return { answer, all: shuffle([...answer, ...extra]) };
}

function wordbank(ex: { id: string; ne: string; rom: string; fr: string; audio?: string; distractors?: string[] }, target: 'ne' | 'fr', header: HTMLElement[], ctx: ExerciseContext): ExerciseView {
  const { answer, all } = tilesFor(target, ex, ex.distractors);
  const chosen: number[] = [];
  const line = h('div', { class: 'wb-line', 'aria-label': 'Ta phrase' });
  const bank = h('div', { class: 'wb-bank' });
  let locked = false;

  const tileEl = (t: Tile, onclick: () => void) => h('button', { type: 'button', class: 'wb-tile', onclick: () => { if (!locked) onclick(); } },
    t.ne ? neText(t.ne, t.rom ?? '', { speakable: false }) : t.text);

  function render() {
    line.replaceChildren(...chosen.map((i, pos) => tileEl(all[i], () => { chosen.splice(pos, 1); render(); })));
    bank.replaceChildren(...all.map((t, i) => {
      const b = tileEl(t, () => { chosen.push(i); render(); });
      if (chosen.includes(i)) { b.classList.add('used'); b.disabled = true; }
      return b;
    }));
    ctx.onChange();
  }
  render();

  const el = h('div', { class: 'ex ex-lang ex-wordbank' }, ...header, line, bank);
  const built = () => chosen.map((i) => all[i].text).join(' ');
  return {
    el,
    ready: () => chosen.length > 0,
    check: () => {
      const ok = target === 'ne'
        ? normNe(built()) === normNe(answer.map((t) => t.text).join(' '))
        : normFr(built()) === normFr(ex.fr);
      return {
        kind: 'graded',
        correct: ok,
        solution: target === 'ne' ? neText(ex.ne, ex.rom, { speakable: false }) : ex.fr,
      };
    },
    lock: () => { locked = true; lockAll(el); },
  };
}

export const wordbankView: ExerciseFactory<WordbankExercise> = (ex, ctx) => {
  const target = ex.from === 'ne' ? 'fr' : 'ne';
  return wordbank(ex, target, [kicker(target === 'fr' ? 'Construis la traduction' : 'Construis la phrase en népali'), source(ex.from, ex)], ctx);
};

export const listenView: ExerciseFactory<ListenExercise> = (ex, ctx) => {
  const play = (slow: boolean) => speak(ex.ne, ex.audio, 'nepali', slow);
  const controls = h('div', { class: 'listen-controls' },
    h('button', { type: 'button', class: 'listen-btn', 'aria-label': 'Écouter', onclick: () => play(false) }, icon('volume')),
    h('button', { type: 'button', class: 'listen-btn slow', 'aria-label': 'Écouter lentement', onclick: () => play(true) }, icon('volume'), h('small', null, 'lent')),
  );
  setTimeout(() => play(false), 350);
  return wordbank(ex, 'ne', [kicker('Écoute et écris ce que tu entends'), controls], ctx);
};

// --- Associer des paires ------------------------------------------------------------------

export const pairsView: ExerciseFactory<PairsExercise> = (ex, ctx) => {
  const words = ex.words.map((id) => wordFor(ctx.key, id)).filter((w): w is Word => !!w);
  const left = shuffle(words);
  const right = shuffle(words);
  let selL: string | null = null;
  let selR: string | null = null;
  let mistakes = 0;
  const matched = new Set<string>();
  const btnL = new Map<string, HTMLButtonElement>();
  const btnR = new Map<string, HTMLButtonElement>();

  function trySelect() {
    if (!selL || !selR) return;
    const a = btnL.get(selL)!;
    const b = btnR.get(selR)!;
    if (selL === selR) {
      matched.add(selL);
      [a, b].forEach((x) => { x.classList.remove('selected'); x.classList.add('matched'); x.disabled = true; });
    } else {
      mistakes++;
      [a, b].forEach((x) => { x.classList.remove('selected'); x.classList.add('wrong'); setTimeout(() => x.classList.remove('wrong'), 450); });
    }
    selL = selR = null;
    ctx.onChange();
  }
  const pick = (side: 'L' | 'R', id: string) => {
    const map = side === 'L' ? btnL : btnR;
    map.forEach((b, k) => b.classList.toggle('selected', k === id));
    if (side === 'L') selL = id; else selR = id;
    trySelect();
  };

  const colL = h('div', { class: 'pairs-col' }, ...left.map((w) => {
    const b = h('button', { type: 'button', class: 'pair', onclick: () => pick('L', w.id) }, neText(w.ne, w.rom, { speakable: false }));
    btnL.set(w.id, b);
    return b;
  }));
  const colR = h('div', { class: 'pairs-col' }, ...right.map((w) => {
    const b = h('button', { type: 'button', class: 'pair', onclick: () => pick('R', w.id) }, w.fr);
    btnR.set(w.id, b);
    return b;
  }));

  const el = h('div', { class: 'ex ex-lang ex-pairs' }, kicker('Associe les paires'), h('div', { class: 'pairs' }, colL, colR));
  return {
    el,
    ready: () => matched.size === words.length,
    check: () => mistakes === 0
      ? { kind: 'graded', correct: true }
      : { kind: 'graded', correct: false, detail: `${mistakes} association${mistakes > 1 ? 's' : ''} fausse${mistakes > 1 ? 's' : ''} avant de trouver.`, solution: words.map((w) => `${w.ne} = ${w.fr}`).join(' · ') },
    lock: () => lockAll(el),
  };
};

// --- Choisir ------------------------------------------------------------------------------

/** Liste de choix (texte français, ou népali « deva|rom »), avec raccourcis 1–4. */
function choiceList(choices: string[], targetNe: boolean, ctx: ExerciseContext, onSelect?: (i: number) => void) {
  let selected: number | null = null;
  let locked = false;
  const order = shuffle(choices.map((_, i) => i));
  const buttons = order.map((i, pos) => h('button', {
    type: 'button', class: 'choice', onclick: () => select(i),
  }, h('span', { class: 'choice-num' }, pos + 1), targetNe ? neChoice(choices[i]) : h('span', null, choices[i])));
  function select(i: number) {
    if (locked) return;
    selected = i;
    buttons.forEach((b, pos) => b.classList.toggle('selected', order[pos] === i));
    onSelect?.(i);
    ctx.onChange();
  }
  const el = h('div', { class: 'choices' }, ...buttons);
  const onKey = (e: KeyboardEvent) => {
    if (!el.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if ((e.target as HTMLElement)?.closest?.('.modal')) return;
    const n = Number(e.key);
    if (!locked && n >= 1 && n <= order.length) select(order[n - 1]);
  };
  document.addEventListener('keydown', onKey);
  return {
    el,
    selected: () => selected,
    lock: (answer: number) => {
      locked = true;
      document.removeEventListener('keydown', onKey);
      buttons.forEach((b, pos) => {
        b.disabled = true;
        if (order[pos] === answer) b.classList.add('is-answer');
        else if (order[pos] === selected) b.classList.add('is-wrong');
      });
    },
  };
}

export const chooseView: ExerciseFactory<ChooseExercise> = (ex, ctx) => {
  const targetNe = ex.from === 'fr';
  const list = choiceList(ex.choices, targetNe, ctx);
  const el = h('div', { class: 'ex ex-lang ex-choose' },
    kicker(ex.prompt ?? (targetNe ? 'Choisis la bonne traduction en népali' : 'Choisis la bonne traduction')),
    source(ex.from, ex),
    list.el,
  );
  return {
    el,
    ready: () => list.selected() !== null,
    check: () => ({ kind: 'graded', correct: list.selected() === ex.answer, solution: targetNe ? neChoice(ex.choices[ex.answer]) : ex.choices[ex.answer] }),
    lock: () => list.lock(ex.answer),
  };
};

export const clozeView: ExerciseFactory<ClozeExercise> = (ex, ctx) => {
  const fill = (s: string, word: string | null, cls: string) => {
    const [a, b] = s.split('___');
    return h('span', { class: cls }, a, h('span', { class: `blank ${word ? 'filled' : ''}` }, word ?? '      '), b ?? '');
  };
  const sentence = h('div', { class: 'lang-source cloze' });
  const render = (i: number | null) => {
    const c = i === null ? null : splitNe(ex.choices[i]);
    sentence.replaceChildren(
      h('span', { class: 'ne-text big', lang: 'ne' }, h('span', { class: 'ne-stack' },
        fill(ex.ne, c?.ne ?? null, 'ne'),
        fill(ex.rom, c?.rom ?? null, 'rom'),
      )),
      h('span', { class: 'cloze-fr' }, ex.fr),
    );
  };
  render(null);
  const list = choiceList(ex.choices, true, ctx, (i) => render(i));
  const el = h('div', { class: 'ex ex-lang ex-cloze' }, kicker('Complète la phrase'), sentence, list.el);
  return {
    el,
    ready: () => list.selected() !== null,
    check: () => ({ kind: 'graded', correct: list.selected() === ex.answer, solution: neChoice(ex.choices[ex.answer]) }),
    lock: () => list.lock(ex.answer),
  };
};

// --- Écriture devanagari -------------------------------------------------------------------

export const glyphView: ExerciseFactory<GlyphExercise> = (ex, ctx) => {
  const big = (s: string) => h('div', { class: 'glyph', lang: 'ne' }, s);
  const solution = h('span', null, h('span', { class: 'ne', lang: 'ne' }, ex.ne), ' = ', h('em', null, ex.rom), ex.fr ? ` (${ex.fr})` : '');
  if (ex.mode === 'type') {
    const input = h('input', { type: 'text', class: 'lang-input', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Romanisation…', 'aria-label': 'Romanisation' });
    input.addEventListener('input', () => ctx.onChange());
    const el = h('div', { class: 'ex ex-lang ex-glyph' }, kicker(ex.prompt ?? 'Comment se lit-il ? Écris la romanisation'), big(ex.ne), input,
      h('p', { class: 'hint' }, 'Les accents sont facultatifs : « aa » vaut « ā », « ii » vaut « ī ».'));
    return {
      el,
      ready: () => input.value.trim().length > 0,
      focus: () => input.focus(),
      check: () => verdict(matchNe(input.value, [ex.rom, ...(ex.accept ?? [])]), solution, ex.rom),
      lock: () => lockAll(el),
    };
  }
  const choices = ex.choices ?? [ex.mode === 'to-rom' ? ex.rom : ex.ne];
  const answer = choices.indexOf(ex.mode === 'to-rom' ? ex.rom : ex.ne);
  let selected: number | null = null;
  const order = shuffle(choices.map((_, i) => i));
  const buttons = order.map((i) => h('button', {
    type: 'button',
    class: `choice glyph-choice ${ex.mode === 'from-rom' ? 'deva' : ''}`,
    lang: ex.mode === 'from-rom' ? 'ne' : undefined,
    onclick: () => { selected = i; buttons.forEach((b, p) => b.classList.toggle('selected', order[p] === i)); ctx.onChange(); },
  }, choices[i]));
  const el = h('div', { class: 'ex ex-lang ex-glyph' },
    kicker(ex.prompt ?? (ex.mode === 'to-rom' ? 'Comment se lit ce caractère ?' : `Quel caractère se lit « ${ex.rom} » ?`)),
    ex.mode === 'to-rom' ? big(ex.ne) : h('div', { class: 'glyph rom-glyph' }, ex.rom),
    h('div', { class: 'choices glyph-choices' }, ...buttons),
  );
  return {
    el,
    ready: () => selected !== null,
    check: () => ({ kind: 'graded', correct: selected === answer, solution }),
    lock: () => buttons.forEach((b, p) => {
      b.disabled = true;
      if (order[p] === answer) b.classList.add('is-answer');
      else if (order[p] === selected) b.classList.add('is-wrong');
    }),
  };
};

// --- Cartes de vocabulaire ------------------------------------------------------------------

/** Trois autres mots, de préférence du même thème, pour les choix. */
function distractors(w: Word, pool: Word[]): Word[] {
  const others = pool.filter((x) => x.id !== w.id && x.fr !== w.fr && x.ne !== w.ne);
  const same = shuffle(others.filter((x) => x.theme === w.theme));
  const rest = shuffle(others.filter((x) => x.theme !== w.theme));
  return [...same, ...rest].slice(0, 3);
}

export const vocabView: ExerciseFactory<VocabExercise> = (ex, ctx) => {
  const lex = lexiconFor(ctx.key);
  const w = lex?.words.get(ex.word);
  if (!w || !lex) return { el: h('p', null, 'Mot introuvable.'), ready: () => true, check: () => ({ kind: 'graded', correct: true }), lock: () => {} };
  const step = state.srs[ctx.key]?.step ?? 0;
  // Un mot tout neuf : on le reconnaît d'abord ; ensuite on alterne les sens et l'écrit.
  const modes = step === 0 ? ['ne-fr'] : step < 2 ? ['ne-fr', 'fr-ne'] : ['ne-fr', 'fr-ne', 'type'];
  const mode = modes[Math.floor(Math.random() * modes.length)];
  const pool = [...lex.words.values()];
  const solutionNe = neText(w.ne, w.rom, { speakable: false });

  if (mode === 'type') {
    const { input, keyboard } = answerInput('ne', ctx);
    const el = h('div', { class: 'ex ex-lang ex-vocab' }, kicker('Écris en népali'), h('div', { class: 'lang-source fr' }, w.fr), input, keyboard);
    return {
      el,
      ready: () => input.value.trim().length > 0,
      focus: () => input.focus(),
      check: () => verdict(matchNe(input.value, [w.ne, w.rom]), solutionNe, `${w.ne} (${w.rom})`),
      lock: () => lockAll(el),
    };
  }
  const opts = shuffle([w, ...distractors(w, pool)]);
  const answer = opts.indexOf(w);
  const targetNe = mode === 'fr-ne';
  const list = choiceList(opts.map((o) => (targetNe ? `${o.ne}|${o.rom}` : o.fr)), targetNe, ctx);
  const el = h('div', { class: 'ex ex-lang ex-vocab' },
    kicker(targetNe ? 'Comment dit-on en népali ?' : 'Que signifie ce mot ?'),
    targetNe ? h('div', { class: 'lang-source fr' }, w.fr) : h('div', { class: 'lang-source' }, neText(w.ne, w.rom, { size: 'big', audio: w.audio })),
    list.el,
    w.note ? h('p', { class: 'hint' }, inlineMarkup(w.note)) : null,
  );
  return {
    el,
    ready: () => list.selected() !== null,
    check: () => ({ kind: 'graded', correct: list.selected() === answer, solution: targetNe ? solutionNe : `${w.fr}${w.alt?.length ? ` (aussi : ${w.alt.join(', ')})` : ''}` }),
    lock: () => list.lock(answer),
  };
};

export { frAnswers };
