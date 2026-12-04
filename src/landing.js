// Page d'accueil : catalogue des inventions, plan des salles et départ vers le musée 3D.
import { EXHIBITS } from './exhibits.js';
import { WINGS } from './wings-data.js';
import { startWarp } from './warp.js';
import { initMascotte, distance } from './mascotte.js';
import { initCopilote } from './copilote.js';
import { norm } from './copilote-core.js';
import './renard.js'; // Espace : un renard vient jouer sur l'écran

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);

// ───────────── Données ─────────────
const ROOMS = [
  { id: 'galerie', name: 'Galerie principale', theme: 'Souvenirs du futur', css: '#d2ab60',
    intro: "La nef de verre : huit inventions rapportées de 2046, jusqu'à la machine qui nous a ramenés.",
    exhibits: EXHIBITS.map((e) => ({ ...e, real: false })) },
  ...WINGS,
];
const items = ROOMS.flatMap((r) => r.exhibits.map((e) => ({ ...e, room: r }))).sort((a, b) => a.year - b.year || a.name.localeCompare(b.name));
$('stat-count').textContent = items.length;

// ───────────── Catalogue ─────────────
const grid = $('grid');
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
for (const it of items) {
  const card = el('article', 'card reveal');
  card.style.setProperty('--accent', it.room.css);
  card.dataset.room = it.room.id; card.dataset.kind = it.real ? 'real' : 'future'; card.dataset.model = it.model; card.id = `oeuvre-${it.model}`; card.tabIndex = -1;
  card.dataset.search = norm(`${it.name} ${it.tagline} ${it.text} ${it.room.name} ${it.year}`);
  const fig = el('div', 'card-art');
  const img = new Image(); img.src = `./thumbs/${it.model}.webp`; img.alt = `Rendu 3D : ${it.name}`; img.loading = 'lazy'; img.width = 640; img.height = 640;
  fig.append(img, el('span', 'card-year', String(it.year)));
  const body = el('div', 'card-body');
  const tags = el('p', 'card-tags');
  tags.append(el('span', 'tag tag-room', it.room.name), el('span', `tag ${it.real ? 'tag-real' : 'tag-future'}`, it.real ? 'Invention réelle' : 'Souvenir du futur'));
  body.append(tags, el('h3', '', it.name), el('p', 'card-tagline', it.tagline), el('p', 'card-text', it.text));
  card.append(fig, body);
  grid.append(card);
}

// ── souvenirs sauvés pendant la visite 3D (partagés avec le musée par le stockage du navigateur)
let seen = [];
try { seen = JSON.parse(localStorage.getItem('mrh-seen') || '[]'); } catch { seen = []; }
const seenSet = new Set(seen);
for (const card of grid.children) {
  if (!seenSet.has(card.dataset.model)) continue;
  card.classList.add('seen');
  card.querySelector('.card-tags').append(el('span', 'tag tag-seen', 'Souvenir sauvé'));
}
const savedCount = items.filter((it) => seenSet.has(it.model)).length;
$('saved').textContent = savedCount ? `Souvenirs sauvés pendant votre visite : ${savedCount} / ${items.length}` : 'Visitez le musée pour sauver ces souvenirs : chaque œuvre approchée est marquée ici.';
if (new URLSearchParams(location.search).has('retour')) {
  $('retour').hidden = false;
  $('retour-title').textContent = savedCount >= items.length ? 'Tous les souvenirs sont sauvés' : `${savedCount} souvenir${savedCount > 1 ? 's' : ''} sauvé${savedCount > 1 ? 's' : ''} sur ${items.length}`;
  $('retour-text').textContent = savedCount >= items.length
    ? 'La machine vous a ramenés en 2026 avec la mémoire intacte. Tout ce que vous avez vu reste à inventer : à vous de jouer.'
    : 'La machine vous a ramenés en 2026. Les œuvres que vous avez approchées sont marquées dans le catalogue ; les autres s\'effacent encore. Vous pouvez y retourner.';
}

const state = { room: 'all', kind: 'all', search: '' };
const chipsRoom = $('chips-room');
const chip = (label, room, color) => {
  const b = el('button', 'chip', label); b.dataset.room = room; b.setAttribute('aria-pressed', String(room === 'all'));
  if (color) b.style.setProperty('--accent', color);
  chipsRoom.append(b);
};
chip('Toutes les salles', 'all');
for (const r of ROOMS) chip(r.name, r.id, r.css);
function applyFilters() {
  let n = 0; const words = norm(state.search).split(' ').filter(Boolean);
  for (const c of grid.children) {
    const show = (state.room === 'all' || c.dataset.room === state.room) && (state.kind === 'all' || c.dataset.kind === state.kind) && words.every((w) => c.dataset.search.includes(w));
    c.hidden = !show; if (show) n++;
  }
  $('count').textContent = `${n} invention${n > 1 ? 's' : ''} affichée${n > 1 ? 's' : ''}`;
  if (n !== shown) { shown = n; onFilter?.(n); }
}
let shown = -1, onFilter = null;
function setFilters(room, kind, search) {
  state.room = room; state.kind = kind; state.search = search; $('search').value = search;
  for (const c of chipsRoom.children) c.setAttribute('aria-pressed', String(c.dataset.room === room));
  for (const c of $('chips-kind').children) c.setAttribute('aria-pressed', String(c.dataset.kind === kind));
  applyFilters();
}
let searchTimer = 0;
$('search').addEventListener('input', (e) => { state.search = e.target.value; clearTimeout(searchTimer); searchTimer = setTimeout(applyFilters, 350); });
function showCard(id) {
  setFilters('all', 'all', '');
  const card = $(`oeuvre-${id}`); if (!card) return;
  card.classList.add('in', 'flash'); card.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); card.focus({ preventScroll: true });
  setTimeout(() => card.classList.remove('flash'), 2400);
}
function bindChips(root, key) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    state[key] = b.dataset[key];
    for (const c of root.children) c.setAttribute('aria-pressed', String(c === b));
    applyFilters();
  });
}
bindChips(chipsRoom, 'room'); bindChips($('chips-kind'), 'kind');
applyFilters();

// ───────────── Salles ─────────────
const rooms = $('rooms');
for (const r of ROOMS) {
  const a = el('article', 'room reveal');
  a.style.setProperty('--accent', r.css);
  const strip = el('div', 'room-strip');
  for (const e of r.exhibits.slice(0, 4)) { const i = new Image(); i.src = `./thumbs/${e.model}.webp`; i.alt = ''; i.loading = 'lazy'; i.width = 640; i.height = 640; strip.append(i); }
  const real = r.exhibits.filter((e) => e.real).length;
  a.append(strip, el('p', 'room-theme', r.theme), el('h3', '', r.name), el('p', 'room-intro', r.intro),
    el('p', 'room-count', `${r.exhibits.length} œuvres · ${real} réelle${real > 1 ? 's' : ''}, ${r.exhibits.length - real} du futur`));
  const b = el('button', 'room-btn', 'Voir ses inventions');
  b.addEventListener('click', () => { chipsRoom.querySelector(`[data-room="${r.id}"]`).click(); $('inventions').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); });
  a.append(b);
  rooms.append(a);
}

// ───────────── Apparitions au défilement ─────────────
if ('IntersectionObserver' in window && !reduced) {
  const io = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }, { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.reveal').forEach((n) => io.observe(n));
} else document.querySelectorAll('.reveal').forEach((n) => n.classList.add('in'));
addEventListener('scroll', () => $('nav').classList.toggle('scrolled', scrollY > 40), { passive: true });

// ───────────── Départ : on entre dans la machine, puis le tunnel ─────────────
let leaving = false;
function visit() {
  if (leaving) return; leaving = true;
  const go = () => { location.href = './musee.html?arrive=1'; };
  if (reduced) return go();
  const w = $('warp'); w.hidden = false;
  document.body.classList.add('leaving');
  const warp = startWarp($('warp-canvas'));
  requestAnimationFrame(() => w.classList.add('s1'));                       // la machine s'allume, le visiteur avance
  setTimeout(() => { w.classList.add('s2'); warp.setSpeed(1.2); $('warp-text').textContent = 'Le visiteur entre dans le portail…'; }, 1500);
  setTimeout(() => { w.classList.add('s3'); warp.setSpeed(5); $('warp-text').textContent = 'Direction 2046'; }, 2700);
  setTimeout(() => { w.classList.add('s4'); warp.setSpeed(11); }, 3900);
  setTimeout(go, 4500);
}
document.querySelectorAll('[data-visit]').forEach((b) => b.addEventListener('click', visit));
const smash = () => { mascot.hide(true); import('./casse-site.js').then((m) => m.startCasseSite()); };
$('btn-smash').addEventListener('click', smash);
document.querySelectorAll('[data-smash]').forEach((b) => b.addEventListener('click', smash));

// ───────────── Disquette, la mascotte : elle réagit à ce qui se passe réellement sur la page ─────────────
const mascot = initMascotte({ page: 'accueil' });
const copilote = initCopilote({
  showCard,
  onError: () => mascot.say('Le champ est vide. Le plus simple : cliquez sur un des trois exemples, la question part toute seule.', { prio: 3, mood: 'worry', actions: [{ label: 'Essayer le premier exemple', primary: true, run: () => $('copi-examples').querySelector('button').click() }] }),
  onAnswer: (q, a) => {
    if (a.confiance === 'hors-sujet') mascot.say('Le Conservateur ne répond que sur les œuvres du musée. Donnez-lui un nom d\'invention, un thème ou un temps de visite.', { prio: 3, mood: 'worry' });
    else if (a.parcours?.length) mascot.say(`Parcours prêt : ${a.parcours.length} œuvres. Le bouton doré sous la réponse vous y emmène, et je vous guiderai d'étape en étape dans le musée.`, { prio: 2, mood: 'happy' });
    else mascot.say(a.mode === 'ia' ? 'Réponse de l\'IA, avec ses sources juste en dessous. Un clic sur une source ouvre sa fiche.' : 'Réponse sans IA : le Conservateur a cherché dans les cartels. Les sources sont listées dessous.', { prio: 1 });
  },
});
const missing = () => items.filter((it) => !seenSet.has(it.model));
const sectionNow = () => ['defis', 'jeux', 'salles', 'inventions', 'recit', 'copilote'].find((id) => $(id).getBoundingClientRect().top < innerHeight * 0.6) || 'top';
// 1. arrivée sur la page (ou retour de visite : réussite)
setTimeout(() => {
  if (new URLSearchParams(location.search).has('retour')) {
    const m = missing();
    if (!m.length) mascot.say(`Sauvegarde terminée : les ${items.length} souvenirs sont dans ma mémoire. Bravo !`, { prio: 2, mood: 'happy' });
    else mascot.say(`Bon retour en 2026 ! ${savedCount} souvenir${savedCount > 1 ? 's' : ''} sauvegardé${savedCount > 1 ? 's' : ''} sur ${items.length}. Il manque par exemple « ${m[0].name} » (${m[0].room.name}).`, { prio: 2, mood: 'happy', actions: [{ label: 'M\'y emmener', primary: true, run: () => { location.href = `./musee.html?oeuvre=${m[0].model}`; } }] });
  } else {
    mascot.say('Bonjour ! Je suis Disquette, 1,44 Mo de mémoire et la sauvegarde du musée. Par où commencer ?', { prio: 2, once: 'accueil', actions: [{ label: 'Commencer la visite', primary: true, run: visit }, { label: 'Demander un parcours', run: () => copilote.focus() }] });
  }
}, 1200);
// 2. erreur ou blocage : une recherche ou un filtre qui ne donne rien, avec la correction en un clic
const vocab = [...new Set(items.flatMap((it) => norm(`${it.name} ${it.tagline}`).split(' ')).filter((w) => w.length > 3))];
onFilter = (n) => {
  if (n > 0) { if (state.search && n <= 3) mascot.say(`${n} résultat${n > 1 ? 's' : ''} pour « ${state.search} ».`, { prio: 1 }); return; }
  const words = norm(state.search).split(' ').filter(Boolean);
  if (words.length) {
    const common = (x, y) => { let i = 0; while (i < x.length && x[i] === y[i]) i++; return i; }; // à distance égale, le mot qui commence pareil
    const fixes = words.map((w) => vocab.map((v) => [distance(w, v), v, common(w, v)]).sort((a, b) => a[0] - b[0] || b[2] - a[2])[0]).filter((f) => f && f[0] > 0 && f[0] <= 2);
    if (fixes.length) { const fixed = fixes[0][1]; return mascot.say(`Aucune invention pour « ${state.search} ». Vous vouliez dire « ${fixed} » ?`, { prio: 3, mood: 'worry', actions: [{ label: `Chercher « ${fixed} »`, primary: true, run: () => setFilters('all', 'all', fixed) }, { label: 'Tout réafficher', run: () => setFilters('all', 'all', '') }] }); }
    return mascot.say(`Aucune invention pour « ${state.search} »${state.room !== 'all' || state.kind !== 'all' ? ' avec ces filtres' : ''}. Le Conservateur comprend mieux les phrases que moi.`, { prio: 3, mood: 'worry', actions: [{ label: 'Tout réafficher', primary: true, run: () => setFilters('all', 'all', '') }, { label: 'Demander au Conservateur', run: () => copilote.ask(state.search) }] });
  }
  const room = ROOMS.find((r) => r.id === state.room);
  mascot.say(`Ce filtre ne laisse rien passer : ${room ? `« ${room.name} » n'expose aucune ${state.kind === 'real' ? 'invention réelle' : 'invention du futur'}` : 'aucune œuvre ne correspond'}.`, { prio: 3, mood: 'worry', actions: [{ label: room ? `Voir toute la salle` : 'Tout réafficher', primary: true, run: () => setFilters(room ? state.room : 'all', 'all', '') }, { label: 'Tout réafficher', run: () => setFilters('all', 'all', '') }] });
};
// 3. inactivité : la suggestion dépend de ce que l'on a sous les yeux
mascot.setIdle(() => {
  const s = sectionNow(), m = missing();
  if (s === 'inventions') return { text: 'Vous regardez le catalogue depuis un moment. Astuce : le filtre « Inventions réelles » ne garde que ce qui existe déjà.', actions: [{ label: 'Filtrer les réelles', primary: true, run: () => setFilters(state.room, 'real', state.search) }] };
  if (s === 'copilote') return { text: 'Pas d\'idée de question ? Je peux poser la première pour vous.', actions: [{ label: 'Poser l\'exemple', primary: true, run: () => $('copi-examples').querySelector('button').click() }] };
  if (s === 'jeux' || s === 'defis') return { text: 'Le Casse-site démolit cette page pour de bon (elle se répare d\'un clic). On essaie ?', actions: [{ label: 'Casser cette page', primary: true, run: smash }] };
  return { text: m.length < items.length && m.length ? `Il vous reste ${m.length} souvenirs à sauver dans le musée. Je vous dépose devant le prochain ?` : 'On y va ? La visite 3D démarre en un clic, et le Conservateur peut vous préparer un parcours.', actions: m.length < items.length && m.length ? [{ label: `Voir « ${m[0].name} »`, primary: true, run: () => { location.href = `./musee.html?oeuvre=${m[0].model}`; } }] : [{ label: 'Commencer la visite', primary: true, run: visit }, { label: 'Demander un parcours', run: () => copilote.focus() }] };
});
// 4. aide à la demande (clic sur Disquette) : selon la section affichée
mascot.setHelp(() => {
  const s = sectionNow();
  if (s === 'inventions') return { text: `Le catalogue liste ${items.length} inventions. Étiquette verte : elle existe déjà. Étiquette dorée : souvenir du futur. La recherche tolère les fautes de frappe, je corrige.`, actions: [{ label: 'Seulement les réelles', run: () => setFilters('all', 'real', '') }, { label: 'Tout afficher', run: () => setFilters('all', 'all', '') }] };
  if (s === 'copilote') return { text: 'Le Conservateur compose un parcours (donnez un temps et un goût) ou vous dit si une invention est réelle. Une question = un appel IA au plus.', actions: [{ label: 'Poser un exemple', primary: true, run: () => $('copi-examples').querySelector('button').click() }, { label: 'Comment ça marche ?', run: () => { location.href = './copilote.html'; } }] };
  if (s === 'defis') return { text: 'Cette section résume les cinq défis pour le jury. Le mien : cherchez « baterie » dans le catalogue, restez immobile 30 secondes, puis jouez avec ma roue crantée.', actions: [{ label: 'Aller au catalogue', run: () => $('inventions').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }) }] };
  return { text: 'Trois chemins : visiter le musée en 3D, demander un parcours au Conservateur, ou jouer. Mes réglages sont sous la roue crantée ; Alt + M me réduit.', actions: [{ label: 'Commencer la visite', primary: true, run: visit }, { label: 'Demander un parcours', run: () => copilote.focus() }, { label: 'Jouer au Dédale', run: () => { location.href = './dedale.html'; } }] };
});
document.querySelectorAll('[data-mascotte]').forEach((b) => b.addEventListener('click', () => document.getElementById('mq-avatar').click()));
// bavardage (niveau « bavarde » seulement) : un mot à l'arrivée sur chaque section
if ('IntersectionObserver' in window) {
  const lines = { recit: 'Ce récit, je l\'ai sauvegardé en premier. Il tient en trois cartes.', inventions: `${items.length} inventions, dont ${items.filter((i) => i.real).length} bien réelles. Les autres, il reste à les inventer.`, salles: 'Cinq salles reliées par des passerelles : on les traverse à pied dans le musée 3D.', jeux: 'Trois jeux. Mon préféré casse cette page. Je ne suis pas rancunière.' };
  const io2 = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) mascot.say(lines[e.target.id], { prio: 1, once: `section-${e.target.id}` }); }, { threshold: 0.3 });
  for (const id of Object.keys(lines)) io2.observe($(id));
}
addEventListener('mrh:casse-fini', () => { mascot.hide(false); mascot.say('Page réparée. Vous voyez, je sauvegarde tout.', { prio: 2, mood: 'happy' }); });
// si l'on revient avec le bouton « précédent », la page doit être de nouveau utilisable
addEventListener('pageshow', () => { leaving = false; $('warp').hidden = true; $('warp').className = 'warp'; document.body.classList.remove('leaving'); });
