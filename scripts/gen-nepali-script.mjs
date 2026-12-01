// Génère les leçons « Caractères » du népalais (public/content/nepali/car*.json) à partir des tableaux
// ci-dessous. Le contenu publié reste du JSON ; ce script évite d'écrire à la main des centaines
// d'exercices répétitifs. Relancer après modification :  node scripts/gen-nepali-script.mjs
//
// Romanisation : celle des manuels (proche de l'ISO 15919) : ā ī ū, ṭ ḍ ṇ (rétroflexes), ś ṣ,
// c = च, ch = छ, ã ĩ ũ (voyelles nasales). Les accents sont facultatifs dans les réponses.
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'content', 'nepali');

// Générateur pseudo-aléatoire reproductible : relancer le script donne exactement le même contenu.
let seed = 20261201;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/**
 * Exercices d'une leçon : pour chaque élément, reconnaître (caractère → romanisation), puis
 * retrouver (romanisation → caractère) ; à partir d'un certain niveau, écrire la romanisation.
 * pool : éléments voisins servant de choix pièges (même famille de sons).
 */
function exercises(prefix, items, pool, { typing = false, max = 10 } = {}) {
  const ex = [];
  const others = (it, key) => shuffle(pool.filter((p) => p[key] !== it[key])).slice(0, 3).map((p) => p[key]);
  items.forEach((it) => ex.push({ kind: 'to-rom', it }));
  items.forEach((it, i) => ex.push({ kind: i % 2 === 0 || !typing ? 'from-rom' : 'type', it }));
  if (typing) items.forEach((it) => ex.push({ kind: 'type', it }));
  // On garde l'ordre « d'abord reconnaître », en mélangeant à l'intérieur de chaque moitié.
  const first = shuffle(ex.filter((e) => e.kind === 'to-rom'));
  const rest = shuffle(ex.filter((e) => e.kind !== 'to-rom'));
  const picked = [...first.slice(0, Math.ceil(max / 2)), ...rest].slice(0, max);
  return picked.map((e, n) => {
    const base = { id: `${prefix}-${n + 1}`, type: 'glyph', mode: e.kind, ne: e.it.ne, rom: e.it.rom };
    if (e.it.fr) base.fr = e.it.fr;
    if (e.it.accept) base.accept = e.it.accept;
    if (e.kind === 'to-rom') base.choices = shuffle([e.it.rom, ...others(e.it, 'rom')]);
    if (e.kind === 'from-rom') base.choices = shuffle([e.it.ne, ...others(e.it, 'ne')]);
    return base;
  });
}

const I = (ne, rom, fr, accept) => ({ ne, rom, ...(fr ? { fr } : {}), ...(accept ? { accept } : {}) });

// --- Tableaux ------------------------------------------------------------------------------

const V1 = [I('अ', 'a'), I('आ', 'ā', null, ['aa']), I('इ', 'i'), I('ई', 'ī', null, ['ii', 'ee']), I('उ', 'u'), I('ऊ', 'ū', null, ['uu', 'oo'])];
const V2 = [I('ऋ', 'ri', null, ['ṛ', 'ru']), I('ए', 'e'), I('ऐ', 'ai'), I('ओ', 'o'), I('औ', 'au'), I('अं', 'aṃ', null, ['am', 'an']), I('अः', 'aḥ', null, ['ah'])];
const C1 = [I('क', 'ka'), I('ख', 'kha'), I('ग', 'ga'), I('घ', 'gha'), I('ङ', 'ṅa', null, ['nga', 'na'])];
const C2 = [I('च', 'ca', null, ['cha']), I('छ', 'cha', null, ['chha']), I('ज', 'ja'), I('झ', 'jha'), I('ञ', 'ña', null, ['nya', 'na'])];
const C3 = [I('ट', 'ṭa', null, ['ta']), I('ठ', 'ṭha', null, ['tha']), I('ड', 'ḍa', null, ['da']), I('ढ', 'ḍha', null, ['dha']), I('ण', 'ṇa', null, ['na'])];
const C4 = [I('त', 'ta'), I('थ', 'tha'), I('द', 'da'), I('ध', 'dha'), I('न', 'na')];
const C5 = [I('प', 'pa'), I('फ', 'pha', null, ['fa']), I('ब', 'ba'), I('भ', 'bha'), I('म', 'ma')];
const C6 = [I('य', 'ya'), I('र', 'ra'), I('ल', 'la'), I('व', 'va', null, ['wa', 'ba']), I('श', 'śa', null, ['sha', 'sa']), I('ष', 'ṣa', null, ['sha', 'sa']), I('स', 'sa'), I('ह', 'ha')];
const C7 = [I('क्ष', 'kṣa', null, ['ksha', 'chha', 'kshya']), I('त्र', 'tra'), I('ज्ञ', 'gya', null, ['jña', 'gyan'])];
const M1 = [I('का', 'kā', null, ['kaa']), I('कि', 'ki'), I('की', 'kī', null, ['kii', 'kee']), I('कु', 'ku'), I('कू', 'kū', null, ['kuu', 'koo']), I('मा', 'mā', null, ['maa']), I('नि', 'ni'), I('पु', 'pu')];
const M2 = [I('के', 'ke'), I('कै', 'kai'), I('को', 'ko'), I('कौ', 'kau'), I('कृ', 'kri', null, ['kṛ']), I('मे', 'me'), I('तो', 'to'), I('दै', 'dai')];
const M3 = [
  I('आँखा', 'ā̃khā', 'œil', ['ankha', 'aankha']), I('संसार', 'sansār', 'monde', ['sansar', 'samsar']),
  I('दुःख', 'dukha', 'peine, chagrin', ['duhkha', 'dukkha']), I('काँ', 'kā̃', null, ['kan', 'kaan']),
  I('कं', 'kaṃ', null, ['kam', 'kan']), I('क्', 'k', null, []),
];
const J1 = [
  I('स्त', 'sta'), I('न्त', 'nta'), I('क्त', 'kta'), I('द्ध', 'ddha'), I('प्र', 'pra'), I('श्र', 'śra', null, ['shra', 'sra']),
  I('त्त', 'tta'), I('र्म', 'rma'),
];
const N1 = [I('०', '0'), I('१', '1'), I('२', '2'), I('३', '3'), I('४', '4'), I('५', '5'), I('६', '6'), I('७', '7'), I('८', '8'), I('९', '9')];
const W1 = [
  I('नेपाल', 'nepāl', 'Népal', ['nepal']), I('घर', 'ghar', 'maison'), I('नाम', 'nām', 'nom', ['naam']),
  I('पानी', 'pānī', 'eau', ['pani', 'paani']), I('चिया', 'ciyā', 'thé', ['chiya', 'chiyaa']), I('आमा', 'āmā', 'mère', ['ama', 'aama']),
  I('दाल', 'dāl', 'lentilles', ['dal']), I('भात', 'bhāt', 'riz cuit', ['bhat']),
];
const W2 = [
  I('नमस्ते', 'namaste', 'bonjour'), I('धन्यवाद', 'dhanyavād', 'merci', ['dhanyabad', 'dhanyabaad', 'dhanyawad']),
  I('काठमाडौं', 'kāṭhmāḍaũ', 'Katmandou', ['kathmandu', 'kathmadau', 'kathmandau']),
  I('विद्यार्थी', 'vidyārthī', 'étudiant', ['bidyarthi', 'vidyarthi', 'vidhyarthi']), I('साथी', 'sāthī', 'ami', ['sathi']),
  I('हिमाल', 'himāl', 'montagnes enneigées', ['himal']), I('सगरमाथा', 'sagarmāthā', 'Everest', ['sagarmatha']),
];

const table = (items) => items.map(({ ne, rom, fr }) => ({ ne, rom, ...(fr ? { fr } : {}) }));
const lesson = (id, title, cours, items, pool, opts) => ({ id, title, cours, exercises: exercises(`car-${id}`, items, pool, opts) });

const chapters = [
  {
    id: 'car1', title: 'Les voyelles', summary: 'Les voyelles indépendantes, écrites en début de mot.',
    lessons: [
      lesson('v1', 'Voyelles (1)', [{
        title: 'Lire le devanagari',
        body: "Le népali s'écrit en **devanagari**, comme le hindi et le sanskrit, de gauche à droite. Les lettres sont accrochées à une **barre horizontale** en haut.\n\nLes voyelles vont par paires : brève, puis longue (en népali parlé, la différence de durée est faible, mais l'écriture la note).",
        table: table(V1),
      }, {
        title: 'Prononciation',
        body: "- `अ` (a) se prononce comme un **« eu » bref** ou un « o » très ouvert, un peu comme dans « le ».\n- `आ` (ā) est un « a » franc.\n- `इ`/`ई` : « i » ; `उ`/`ऊ` : « ou ».",
      }], V1, V1),
      lesson('v2', 'Voyelles (2)', [{
        title: 'Les autres voyelles',
        body: "- `ए` (e) : « é » ; `ऐ` (ai) : « aï ».\n- `ओ` (o) : « o » ; `औ` (au) : « aou ».\n- `ऋ` (ri) : vient du sanskrit, prononcé « ri ».\n- `अं` : voyelle suivie d'une nasale ; `अः` : suivie d'un léger souffle.",
        table: table(V2),
      }], V2, [...V1, ...V2]),
    ],
  },
  {
    id: 'car2', title: 'Consonnes (1)', summary: 'Gutturales, palatales et rétroflexes.',
    lessons: [
      lesson('c1', 'क ख ग घ ङ', [{
        title: 'Chaque consonne porte un « a »',
        body: "Une consonne seule se lit avec un **a bref inhérent** : `क` = ka.\n\nLes consonnes sont rangées par **point d'articulation**. Dans chaque rangée : sourde, sourde **aspirée** (avec un souffle, noté h), sonore, sonore aspirée, nasale.\n\nCette rangée-ci se prononce au fond de la gorge.",
        table: table(C1),
      }], C1, C1),
      lesson('c2', 'च छ ज झ ञ', [{
        title: 'Les palatales',
        body: "Langue contre le palais. `च` (ca) se prononce entre « ts » et « tch » ; `छ` (cha) est sa version aspirée.\n\nRomanisation : beaucoup de Népalais écrivent « ch » pour `च` et « chh » pour `छ` ; l'application accepte les deux.",
        table: table(C2),
      }], C2, [...C1, ...C2]),
      lesson('c3', 'ट ठ ड ढ ण', [{
        title: 'Les rétroflexes',
        body: "La **pointe de la langue se recourbe** vers le palais. On les note avec un point dessous : ṭ, ḍ, ṇ.\n\nÀ l'oreille d'un francophone, `ट` sonne comme un « t » un peu sourd. Ne pas confondre avec les dentales de l'étape suivante (त, द).",
        table: table(C3),
      }], C3, [...C3, ...C4]),
    ],
  },
  {
    id: 'car3', title: 'Consonnes (2)', summary: 'Dentales, labiales, semi-voyelles, sifflantes et lettres composées.',
    lessons: [
      lesson('c4', 'त थ द ध न', [{
        title: 'Les dentales',
        body: "La langue touche **les dents** : `त` est un « t » français, plus doux que `ट`.\n\n`थ` (tha) est un t aspiré, pas le « th » anglais.",
        table: table(C4),
      }], C4, [...C3, ...C4]),
      lesson('c5', 'प फ ब भ म', [{
        title: 'Les labiales',
        body: "Avec les lèvres. `फ` (pha) est un p aspiré, souvent prononcé presque comme « f ».",
        table: table(C5),
      }], C5, C5),
      lesson('c6', 'य र ल व श ष स ह', [{
        title: 'Semi-voyelles et sifflantes',
        body: "- `व` se prononce « b » ou « w » selon les mots et les régions.\n- `श`, `ष` et `स` se prononcent tous **« s »** en népali courant ; l'écriture garde la différence.\n- `ह` : « h » soufflé.",
        table: table(C6),
      }], C6, C6, { max: 10 }),
      lesson('c7', 'क्ष त्र ज्ञ', [{
        title: 'Trois lettres composées',
        body: "Elles comptent souvent comme des lettres de l'alphabet, mais sont formées de deux consonnes :\n- `क्ष` = क् + ष (« ch » aspiré, souvent « kch ») ;\n- `त्र` = त् + र ;\n- `ज्ञ` = ज् + ञ, prononcé **« gya »** en népali.",
        table: table(C7),
      }], C7, [...C7, ...C4.slice(0, 2), ...C2.slice(2, 4)], { max: 6 }),
    ],
  },
  {
    id: 'car4', title: 'Signes vocaliques', summary: 'Les matras : comment une voyelle s\'accroche à une consonne.',
    lessons: [
      lesson('m1', 'ा ि ी ु ू', [{
        title: 'Les matras',
        body: "Après une consonne, une voyelle ne s'écrit pas avec sa forme indépendante mais avec un **signe (matra)** accroché à la consonne : क + ा = `का` (kā).\n\nAttention : le signe `ि` (i bref) s'écrit **avant** la consonne, mais se prononce **après** : `कि` = ki.",
        table: table(M1),
      }], M1, M1),
      lesson('m2', 'े ै ो ौ ृ', [{
        title: 'Les autres matras',
        body: "`के` (ke), `कै` (kai), `को` (ko), `कौ` (kau), `कृ` (kri). Les signes de « e » et « ai » se placent au-dessus, ceux de « o » et « au » combinent une barre et un trait au-dessus.",
        table: table(M2),
      }], M2, [...M1, ...M2]),
      lesson('m3', 'Nasales, souffle et halanta', [{
        title: 'Quatre petits signes',
        body: "- `ं` (anusvara) : une **nasale** devant la consonne suivante (संसार, sansār).\n- `ँ` (chandrabindu) : la voyelle est **nasalisée** (आँखा, ā̃khā).\n- `ः` (visarga) : un léger souffle (दुःख).\n- `्` (halanta) : **supprime le a inhérent** : `क्` = k.",
        table: table(M3),
      }], M3, M3, { max: 8 }),
    ],
  },
  {
    id: 'car5', title: 'Conjointes et chiffres', summary: 'Les consonnes qui se collent, et les chiffres népalais.',
    lessons: [
      lesson('j1', 'Consonnes conjointes', [{
        title: 'Deux consonnes sans voyelle',
        body: "Quand deux consonnes se suivent sans voyelle, elles se **soudent** : la première perd sa barre verticale. स् + त = `स्त` (dans नमस्ते).\n\nCas particuliers :\n- र avant une consonne devient un petit crochet au-dessus (`र्म`, dans धर्म) ;\n- र après une consonne devient un petit trait oblique (`प्र`).",
        table: table(J1),
      }], J1, J1),
      lesson('n1', 'Chiffres', [{
        title: 'Les chiffres népalais',
        body: "Ils s'écrivent dans le même ordre que nos chiffres : `२०८३` = 2083. On les voit sur les prix, les bus et les dates du calendrier népalais.",
        table: table(N1),
      }], N1, N1),
    ],
  },
  {
    id: 'car6', title: 'Lire des mots', summary: 'Mettre tout ensemble : lire des mots courants.',
    lessons: [
      lesson('w1', 'Mots simples', [{
        title: 'Le a final ne se prononce pas',
        body: "En fin de mot, le **a inhérent disparaît** à l'oral : `घर` se lit **ghar** (et non ghara), `नेपाल` se lit **nepāl**.\n\nLis syllabe par syllabe : ने-पा-ल.",
        table: table(W1),
      }], W1, W1, { typing: true }),
      lesson('w2', 'Mots plus longs', [{
        title: 'Lire avec les conjointes',
        body: "Repère d'abord les conjointes, puis lis syllabe par syllabe : न-म-स्ते, ध-न्य-वा-द, वि-द्या-र्थी.",
        table: table(W2),
      }], W2, W2, { typing: true }),
    ],
  },
];

for (const c of chapters) {
  const json = { id: c.id, title: c.title, summary: c.summary, section: 'caracteres', lessons: c.lessons, test: { size: 10 } };
  writeFileSync(join(out, `${c.id}.json`), JSON.stringify(json, null, 2) + '\n');
}
console.log(`${chapters.length} fichiers de caractères écrits dans public/content/nepali/`);
