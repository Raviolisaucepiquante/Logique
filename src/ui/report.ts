// Fenêtre « Signaler une erreur » : catégorie + commentaire, enregistrés sur l'appareil.
import { addReport, REPORT_CATEGORIES } from '../core/reports';
import type { Exercise } from '../core/types';
import { h } from './dom';

export function openReport(key: string, exercise: Exercise): void {
  if (document.querySelector('.modal')) return;
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  const select = h('select', { class: 'text-input', 'aria-label': 'Type d\'erreur' },
    ...Object.entries(REPORT_CATEGORIES).map(([id, label]) => h('option', { value: id }, label)));
  const comment = h('textarea', { class: 'text-input', rows: 3, placeholder: 'Ce qui ne va pas, et la bonne version si tu la connais (facultatif)', 'aria-label': 'Commentaire' });
  const done = h('p', { class: 'auth-msg ok', role: 'status' });
  const send = h('button', {
    type: 'button', class: 'btn btn-primary',
    onclick: () => {
      addReport({ key, type: exercise.type, category: select.value, comment: comment.value.trim(), exercise });
      done.textContent = 'Merci, c\'est noté. Tu retrouveras ce signalement dans Réglages.';
      send.disabled = true;
      setTimeout(close, 1200);
    },
  }, 'Envoyer');
  const dialog = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'report-title' },
    h('h2', { id: 'report-title' }, 'Signaler une erreur'),
    h('p', { class: 'muted' }, `Exercice ${key}`),
    select,
    comment,
    done,
    h('div', { class: 'row modal-actions' },
      h('button', { type: 'button', class: 'btn btn-ghost', onclick: close }, 'Annuler'),
      send,
    ),
  );
  const overlay = h('div', { class: 'modal-overlay', onclick: (e: Event) => { if (e.target === overlay) close(); } }, dialog);
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
  select.focus();
}
