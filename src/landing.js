// Page d'accueil : catalogue des inventions, plan des salles et départ vers le musée 3D.
import { EXHIBITS } from './exhibits.js';
import { WINGS } from './wings-data.js';
import { startWarp } from './warp.js';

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
  card.dataset.room = it.room.id; card.dataset.kind = it.real ? 'real' : 'future'; card.dataset.model = it.model;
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

const state = { room: 'all', kind: 'all' };
const chipsRoom = $('chips-room');
const chip = (label, room, color) => {
  const b = el('button', 'chip', label); b.dataset.room = room; b.setAttribute('aria-pressed', String(room === 'all'));
  if (color) b.style.setProperty('--accent', color);
  chipsRoom.append(b);
};
chip('Toutes les salles', 'all');
for (const r of ROOMS) chip(r.name, r.id, r.css);
function applyFilters() {
  let n = 0;
  for (const c of grid.children) {
    const show = (state.room === 'all' || c.dataset.room === state.room) && (state.kind === 'all' || c.dataset.kind === state.kind);
    c.hidden = !show; if (show) n++;
  }
  $('count').textContent = `${n} invention${n > 1 ? 's' : ''} affichée${n > 1 ? 's' : ''}`;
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
$('btn-smash').addEventListener('click', () => import('./casse-site.js').then((m) => m.startCasseSite()));
// si l'on revient avec le bouton « précédent », la page doit être de nouveau utilisable
addEventListener('pageshow', () => { leaving = false; $('warp').hidden = true; $('warp').className = 'warp'; document.body.classList.remove('leaving'); });
