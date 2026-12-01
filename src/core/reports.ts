// Signalements d'erreurs dans le contenu, enregistrés sur l'appareil pour être relus plus tard
// (Réglages > Signalements, avec export en fichier).

const KEY = 'logiquepe:reports';

export interface Report {
  id: string;
  at: string;
  /** Clé de l'exercice (matière/identifiant). */
  key: string;
  type: string;
  category: string;
  comment: string;
  /** Copie de l'exercice au moment du signalement, pour retrouver le problème même si le contenu change. */
  exercise: unknown;
}

export const REPORT_CATEGORIES: Record<string, string> = {
  traduction: 'Traduction fausse ou maladroite',
  ecriture: 'Faute en devanagari',
  romanisation: 'Romanisation fausse',
  refus: 'Ma réponse juste a été refusée',
  audio: 'Problème d\'audio',
  explication: 'Explication fausse ou peu claire',
  autre: 'Autre',
};

export function loadReports(): Report[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Report[]) : [];
  } catch {
    return [];
  }
}

function store(list: Report[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* stockage indisponible */ }
}

export function addReport(r: Omit<Report, 'id' | 'at'>): void {
  const list = loadReports();
  list.unshift({ ...r, id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString() });
  store(list);
}

export function deleteReport(id: string): void {
  store(loadReports().filter((r) => r.id !== id));
}

export function exportReports(): string {
  return JSON.stringify({ app: 'logique', type: 'signalements', exportedAt: new Date().toISOString(), reports: loadReports() }, null, 2);
}
