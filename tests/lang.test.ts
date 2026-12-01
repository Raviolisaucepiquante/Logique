import { describe, expect, it } from 'vitest';
import { matchFr, matchNe, normNe, normRom, tokens } from '../src/lang/match';

const ok = (r: { ok: boolean }) => r.ok;

describe('réponses en népali', () => {
  it('accepte le devanagari, sans tenir compte de la ponctuation ni des espaces', () => {
    expect(ok(matchNe('मलाई ठीक छ', ['मलाई ठीक छ।']))).toBe(true);
    expect(ok(matchNe('मलाईठीकछ।', ['मलाई ठीक छ।']))).toBe(true);
    expect(ok(matchNe('तपाईंलाई कस्तो छ', ['तपाईंलाई कस्तो छ?']))).toBe(true);
  });
  it('confond ँ et ं (variante d\'écriture courante)', () => {
    expect(normNe('भेटौँला')).toBe(normNe('भेटौंला'));
    expect(ok(matchNe('तपाइँ', ['तपाइं']))).toBe(true);
  });
  it('accepte la romanisation, avec ou sans accents', () => {
    expect(ok(matchNe('tapai', ['tapāī̃']))).toBe(true);
    expect(ok(matchNe('Dhanyavād', ['dhanyavād']))).toBe(true);
    expect(ok(matchNe('malai thik chha', ['malāī ṭhīk cha.']))).toBe(true);
    expect(ok(matchNe('chiyaa', ['ciyā']))).toBe(true);
    expect(ok(matchNe('kathmandau', ['kāṭhmāḍaũ']))).toBe(true);
  });
  it('tolère une faute de frappe dans une réponse longue, pas dans un mot court', () => {
    const r = matchNe('mero naam raam haa', ['mero nām rām ho']);
    expect(r.ok && r.typo).toBe(true);
    expect(ok(matchNe('hu', ['ho']))).toBe(false);
  });
  it('refuse une réponse différente', () => {
    expect(ok(matchNe('ma shikshak hu', ['ma vidyārthī hũ']))).toBe(false);
    expect(ok(matchNe('होइन', ['हो']))).toBe(false);
  });
  it('normalise les graphies d\'apprenant', () => {
    expect(normRom('Chha')).toBe(normRom('cha'));
    expect(normRom('shikshak')).toBe(normRom('śikṣak'));
    expect(normRom('waa')).toBe(normRom('vā'));
  });
});

describe('réponses en français', () => {
  it('ignore accents, majuscules et ponctuation', () => {
    expect(ok(matchFr('je suis etudiant', ['Je suis étudiant.']))).toBe(true);
    expect(ok(matchFr("D'ou venez vous", ["D'où venez-vous ?"]))).toBe(true);
  });
  it('accepte les variantes prévues et une petite faute', () => {
    expect(ok(matchFr('je suis française', ['Je suis français.', 'je suis française']))).toBe(true);
    const r = matchFr('je m\'apelle Ram', ["Je m'appelle Ram."]);
    expect(r.ok && r.typo).toBe(true);
  });
  it('refuse un sens différent', () => {
    expect(ok(matchFr('je suis professeur', ['Je suis étudiant.']))).toBe(false);
  });
});

describe('découpage en mots', () => {
  it('retire la ponctuation, dont le danda', () => {
    expect(tokens('हो, धन्यवाद।')).toEqual(['हो', 'धन्यवाद']);
    expect(tokens("Je n'ai pas compris.")).toEqual(['Je', "n'ai", 'pas', 'compris']);
  });
});

describe('ordre de correction', () => {
  it('une variante acceptée exactement n\'est pas comptée comme faute de frappe', () => {
    expect(matchNe('dhanyabad', ['धन्यवाद', 'dhanyavād', 'dhanyabad'])).toEqual({ ok: true, typo: false });
    expect(matchFr('je suis française', ['Je suis français.', 'je suis française'])).toEqual({ ok: true, typo: false });
  });
});
