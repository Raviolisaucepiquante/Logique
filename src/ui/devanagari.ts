// Clavier devanagari à l'écran et affichage « devanagari + romanisation ».
import { state } from '../core/progress';
import { canSpeak, speak } from '../lang/speech';
import { h, icon } from './dom';
import { backspace, insert, isTouch, nativeKeyboardKey } from './keyboard';

/** Une touche : le caractère inséré et sa romanisation affichée dessous. */
type Key = [string, string];

const VOWELS: Key[] = [
  ['अ', 'a'], ['आ', 'ā'], ['इ', 'i'], ['ई', 'ī'], ['उ', 'u'], ['ऊ', 'ū'], ['ऋ', 'ri'],
  ['ए', 'e'], ['ऐ', 'ai'], ['ओ', 'o'], ['औ', 'au'],
];
const SIGNS: Key[] = [
  ['ा', 'ā'], ['ि', 'i'], ['ी', 'ī'], ['ु', 'u'], ['ू', 'ū'], ['ृ', 'ri'], ['े', 'e'], ['ै', 'ai'], ['ो', 'o'], ['ौ', 'au'],
  ['ं', 'ṃ'], ['ँ', '̃'], ['ः', 'ḥ'], ['्', '∅'], ['।', '.'],
];
const CONSONANTS: Key[] = [
  ['क', 'k'], ['ख', 'kh'], ['ग', 'g'], ['घ', 'gh'], ['ङ', 'ṅ'],
  ['च', 'c'], ['छ', 'ch'], ['ज', 'j'], ['झ', 'jh'], ['ञ', 'ñ'],
  ['ट', 'ṭ'], ['ठ', 'ṭh'], ['ड', 'ḍ'], ['ढ', 'ḍh'], ['ण', 'ṇ'],
  ['त', 't'], ['थ', 'th'], ['द', 'd'], ['ध', 'dh'], ['न', 'n'],
  ['प', 'p'], ['फ', 'ph'], ['ब', 'b'], ['भ', 'bh'], ['म', 'm'],
  ['य', 'y'], ['र', 'r'], ['ल', 'l'], ['व', 'v'], ['श', 'ś'], ['ष', 'ṣ'], ['स', 's'], ['ह', 'h'],
];
const DIGITS: Key[] = [['०', '0'], ['१', '1'], ['२', '2'], ['३', '3'], ['४', '4'], ['५', '5'], ['६', '6'], ['७', '7'], ['८', '8'], ['९', '9']];

const TABS: { id: string; label: string; keys: Key[] }[] = [
  { id: 'cons', label: 'क ख ग', keys: CONSONANTS },
  { id: 'sign', label: 'ा ि ी', keys: SIGNS },
  { id: 'vow', label: 'अ आ इ', keys: VOWELS },
  { id: 'num', label: '१ २ ३', keys: DIGITS },
];

let lastTab = 'cons';

export function devanagariKeyboard(get: () => HTMLInputElement | null): HTMLElement {
  const grid = h('div', { class: 'deva-keys' });
  const tabBtns: HTMLButtonElement[] = [];

  const press = (fn: (i: HTMLInputElement) => void) => {
    const input = get();
    if (!input || input.readOnly) return;
    fn(input);
    input.focus();
  };
  const key = (label: Node | string, sub: string | null, fn: (i: HTMLInputElement) => void, cls = '', title?: string) => h('button', {
    type: 'button',
    class: `key deva-key ${cls}`.trim(),
    title,
    'aria-label': title ?? (typeof label === 'string' ? label : undefined),
    onmousedown: (e: MouseEvent) => e.preventDefault(),
    onclick: () => press(fn),
  }, h('span', { class: 'dk-main' }, label), sub !== null ? h('span', { class: 'dk-sub' }, sub) : null);

  function show(tab: string) {
    lastTab = tab;
    tabBtns.forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    grid.replaceChildren(...(TABS.find((t) => t.id === tab)?.keys ?? []).map(([ch, rom]) =>
      key(ch === '्' || /[ा-्ँ-ः]/.test(ch) ? `◌${ch}` : ch, rom, (i) => insert(i, ch))));
  }

  const tabs = h('div', { class: 'deva-tabs', role: 'tablist' }, ...TABS.map((t) => {
    const b = h('button', {
      type: 'button', class: 'deva-tab', role: 'tab', 'data-tab': t.id,
      onmousedown: (e: MouseEvent) => e.preventDefault(),
      onclick: () => show(t.id),
    }, t.label);
    tabBtns.push(b);
    return b;
  }));

  const bottom = h('div', { class: 'deva-bottom' },
    isTouch() ? nativeKeyboardKey(get) : null,
    key('espace', null, (i) => insert(i, ' '), 'deva-space', 'Espace'),
    key(icon('backspace'), null, backspace, 'key-wide', 'Effacer'),
  );

  show(lastTab);
  return h('div', { class: 'keyboard deva-keyboard' }, tabs, grid, bottom);
}

/** Texte népalais : devanagari, romanisation (si affichée), bouton d'écoute (si une voix existe). */
export function neText(ne: string, rom: string, opts: { size?: 'big' | 'normal'; audio?: string; speakable?: boolean } = {}): HTMLElement {
  const showRom = state.settings.showRom && rom;
  return h('span', { class: `ne-text ${opts.size === 'big' ? 'big' : ''}`.trim(), lang: 'ne' },
    opts.speakable !== false && canSpeak() || opts.audio
      ? h('button', { type: 'button', class: 'speak-btn', title: 'Écouter', 'aria-label': 'Écouter', onclick: () => speak(ne, opts.audio) }, icon('volume'))
      : null,
    h('span', { class: 'ne-stack' },
      h('span', { class: 'ne' }, ne),
      showRom ? h('span', { class: 'rom', lang: 'ne-Latn' }, rom) : null,
    ),
  );
}
