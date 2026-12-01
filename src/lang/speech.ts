// Lecture à voix haute : fichier audio du contenu s'il existe, sinon synthèse vocale du navigateur,
// seulement si une voix népalaise (ne / ne-NP) est installée sur l'appareil.
import { state } from '../core/progress';

let voice: SpeechSynthesisVoice | null = null;
let ready: Promise<void> | null = null;
const listeners = new Set<() => void>();

export const onVoiceChange = (fn: () => void) => { listeners.add(fn); };

function pick(): SpeechSynthesisVoice | null {
  const voices = typeof speechSynthesis !== 'undefined' ? speechSynthesis.getVoices() : [];
  return voices.find((v) => /^ne(-|_|$)/i.test(v.lang)) ?? null;
}

/** Cherche une voix népalaise (les voix arrivent parfois de façon asynchrone). */
export function initSpeech(): Promise<void> {
  if (ready) return ready;
  ready = new Promise((resolve) => {
    if (typeof speechSynthesis === 'undefined') return resolve();
    voice = pick();
    if (voice) return resolve();
    const done = () => { voice = pick(); listeners.forEach((fn) => fn()); resolve(); };
    speechSynthesis.addEventListener?.('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
  });
  return ready;
}

export const voiceName = () => voice?.name ?? null;

/** Une voix népalaise est-elle utilisable (et l'écoute activée) ? */
export const canSpeak = () => state.settings.audio !== 'off' && !!voice;

/** Un exercice d'écoute peut-il être proposé ? (vrai fichier audio, ou voix disponible) */
export const canListen = (audio?: string) => state.settings.audio !== 'off' && (!!audio || !!voice);

let current: HTMLAudioElement | null = null;

export function speak(text: string, audio?: string, moduleId = 'nepali', slow = false): void {
  if (state.settings.audio === 'off') return;
  if (audio) {
    current?.pause();
    current = new Audio(`${import.meta.env.BASE_URL}content/${moduleId}/${audio}`);
    current.playbackRate = slow ? 0.75 : 1;
    void current.play().catch(() => speakTts(text, slow));
    return;
  }
  speakTts(text, slow);
}

function speakTts(text: string, slow: boolean) {
  if (!voice || typeof speechSynthesis === 'undefined') return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = slow ? 0.6 : 0.9;
  speechSynthesis.speak(u);
}
