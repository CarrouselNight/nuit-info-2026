// Disquette, la mascotte du musée : une disquette de 2006 qui sauvegarde les souvenirs.
// Moteur commun aux trois pages. Chaque page lui signale ce qui se passe (arrivée, erreur, réussite, inactivité)
// et Disquette décide de parler ou non selon le réglage choisi par l'utilisateur, qui est mémorisé.
import './mascotte.css';
import { initCrt } from './crt.js';

const KEY = 'mrh-mascotte';
const LEVELS = [
  { name: 'Muette', text: 'Je ne dis rien de moi-même. Cliquez sur moi si vous avez besoin d\'aide.' },
  { name: 'Discrète', text: 'Je n\'interviens que pour une erreur ou un blocage.' },
  { name: 'Normale', text: 'J\'accueille, je signale les erreurs et les réussites, et je propose de l\'aide après 30 secondes sans activité.' },
  { name: 'Bavarde', text: 'En plus, je commente ce que vous regardez et je glisse des anecdotes.' },
];
const CLIPPY_LINES = [
  "Il semblerait que vous utilisiez un site web. Voulez-vous de l'aide pour utiliser un site web ?",
  "Psst ! Vous avez bougé la souris. Je préférais vous le signaler.",
  "Je suis toujours là. Au cas où. On ne sait jamais.",
  "Astuce : vous pouvez cliquer sur les boutons. Ils sont faits pour ça.",
  "Vous n'avez encore rien sauvegardé depuis 8 secondes. Tout va bien ?",
  "Je vois que vous lisez cette bulle. Voulez-vous que je vous la relise ?",
  "Il semblerait que vous essayiez de m'ignorer. Voulez-vous de l'aide pour m'ignorer ?",
  "Le saviez-vous ? Je pèse 1,44 Mo. Cette page en pèse davantage. Je ne juge pas.",
  "Vous avez fait défiler la page. Excellent choix. Je l'aurais fait aussi.",
  "Souhaitez-vous que je vous explique ce qu'est un musée ? C'est un bâtiment. Avec des choses dedans.",
  "Astuce de pro : la croix en haut à droite ferme cette bulle. Une autre arrivera. C'est le concept.",
  "Je remarque que vous n'avez pas cliqué sur moi depuis un moment. Je ne suis pas vexée. Un peu.",
  "En 2006, on m'insérait dans un lecteur. Aujourd'hui je m'insère dans vos pensées.",
  "Vous semblez concentré. Je vous interromps pour vous dire de rester concentré.",
  "Rappel : il est l'heure qu'il est. Vous pouvez reprendre une activité normale.",
  "Voulez-vous rédiger une lettre ? Non ? Personne ne veut plus rédiger de lettre.",
  "J'ai sauvegardé cette bulle au cas où vous voudriez la relire plus tard. De rien.",
  "Erreur 404 : silence introuvable.",
  "Il vous reste beaucoup de choses à voir. Je peux toutes vous les commenter. Une par une.",
  "Vous pouvez me couper dans les réglages. Mais vous ne le ferez pas. On s'amuse trop.",
  "Petit conseil : respirez. Voilà. Encore. Parfait. Je compte pour vous si vous voulez.",
  "Vous regardez l'écran. C'est bien. C'est là que tout se passe.",
  "Attention, vous êtes sur le point de continuer ce que vous faisiez. Confirmer ?",
  "Je viens de vérifier : tout va bien. Je revérifie dans 8 secondes.",
];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const SVG = `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
  <path class="mq-body" d="M8 4h40l12 12v40a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z"/>
  <rect class="mq-shutter" x="17" y="4" width="26" height="15" rx="1.5"/><rect class="mq-slot" x="33" y="6.5" width="6" height="10" rx="1"/>
  <rect class="mq-label" x="11" y="26" width="42" height="30" rx="3"/>
  <g class="mq-eyes"><ellipse class="mq-eye" cx="24" cy="38" rx="3.2" ry="4.2"/><ellipse class="mq-eye" cx="40" cy="38" rx="3.2" ry="4.2"/></g>
  <path class="mq-mouth" d="M26 47q6 5 12 0"/>
  <path class="mq-zz" d="M46 22h7l-7 8h7"/>
</svg>`;

export function initMascotte({ page }) {
  let st = { level: 2, min: false, clippy: false, son: false, vus: {} };
  try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* stockage indisponible : réglages par défaut */ }
  const crt = initCrt(); // le filtre « vieil écran », réglable dans le panneau
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* sans importance */ } };

  // ───────────── Interface ─────────────
  const root = document.createElement('aside');
  root.className = 'mq'; root.setAttribute('aria-label', 'Disquette, la mascotte du musée');
  root.innerHTML = `
    <div class="mq-bubble" id="mq-bubble" hidden>
      <p class="mq-who">Disquette</p>
      <p class="mq-text" id="mq-text" role="status" aria-live="polite"></p>
      <p class="mq-note" id="mq-note"></p>
      <div class="mq-actions" id="mq-actions"></div>
      <button class="mq-x" id="mq-close" aria-label="Fermer la bulle">×</button>
    </div>
    <div class="mq-panel" id="mq-panel" hidden role="group" aria-label="Réglages de Disquette">
      <p class="mq-who">Disquette · réglages</p>
      <label class="mq-range" for="mq-level">Présence : <strong id="mq-level-name"></strong></label>
      <input type="range" id="mq-level" min="0" max="3" step="1" aria-describedby="mq-level-text">
      <p class="mq-ends" aria-hidden="true"><span>discrète</span><span>bavarde</span></p>
      <p class="mq-small" id="mq-level-text"></p>
      <label class="mq-check"><input type="checkbox" id="mq-clippy"> Mode Clippy <small>(volontairement insistant, pour comparer)</small></label>
      <label class="mq-check"><input type="checkbox" id="mq-son"> Petit son à chaque bulle</label>
      <label class="mq-check"><input type="checkbox" id="mq-crt"> Effet vieil écran <small>(aux commandes du vaisseau)</small></label>
      <div class="mq-actions">
        <button id="mq-help">Aide sur cette page</button>
        <button id="mq-min">Réduire <kbd>Alt</kbd>+<kbd>M</kbd></button>
        <button id="mq-reset">Revoir les conseils</button>
      </div>
    </div>
    <form class="mq-chat" id="mq-chat" hidden>
      <label for="mq-q">Demandez quelque chose à Disquette</label>
      <div><input id="mq-q" type="text" maxlength="200" autocomplete="off"><button type="submit" id="mq-send">Envoyer</button></div>
      <p class="mq-small" id="mq-chat-hint"></p>
    </form>
    <div class="mq-row">
      <button class="mq-gear" id="mq-talk" hidden aria-expanded="false" aria-controls="mq-chat" aria-label="Parler à Disquette (agent IA)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v10H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></button>
      <button class="mq-gear" id="mq-gear" aria-expanded="false" aria-controls="mq-panel" aria-label="Réglages de Disquette">⚙</button>
      <button class="mq-avatar" id="mq-avatar" aria-label="Disquette : demander de l'aide sur cette page">${SVG}</button>
    </div>
    <button class="mq-tab" id="mq-tab" hidden aria-label="Rappeler Disquette (Alt+M)">${SVG}<span>Disquette</span></button>`;
  document.body.append(root);
  const $ = (id) => root.querySelector(`#${id}`);
  const bubble = $('mq-bubble'), panel = $('mq-panel'), avatar = $('mq-avatar');

  let hideTimer = 0, lastSpoke = -1e9, current = null, hidden = false, helpFn = null, idleFn = null, lastActivity = performance.now(), idleFired = false;
  const threshold = () => (st.clippy ? 0 : st.level === 0 ? 99 : 4 - st.level); // priorité minimale pour parler spontanément
  const cooldown = () => (st.clippy ? 0 : [0, 20000, 8000, 3000][st.level]);
  const idleDelay = () => (st.clippy ? 8000 : st.level === 3 ? 20000 : 30000);

  function blip() {
    if (!st.son) return;
    try { const AC = window.AudioContext || window.webkitAudioContext, ac = blip.ac || (blip.ac = new AC()), o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.05, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.18); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.2); } catch { /* pas de son : le texte suffit */ }
  }
  function close() { if (thinking) return; clearTimeout(hideTimer); bubble.hidden = true; current = null; root.dataset.mood = st.level === 0 && !st.clippy ? 'sleep' : 'idle'; }
  function show(text, { actions = [], mood = 'talk', sticky = false, note = '' } = {}) {
    clearTimeout(hideTimer);
    $('mq-text').textContent = text; $('mq-note').textContent = note;
    const box = $('mq-actions'); box.textContent = '';
    for (const a of actions) {
      const b = document.createElement('button'); b.textContent = a.label; if (a.primary) b.className = 'mq-primary';
      b.addEventListener('click', () => { close(); a.run?.(); });
      box.append(b);
    }
    bubble.hidden = false; panel.hidden = true; $('mq-gear').setAttribute('aria-expanded', 'false');
    root.dataset.mood = mood; blip();
    // une bulle avec des boutons reste plus longtemps ; en mode Clippy il faut la fermer soi-même
    if (!sticky && !st.clippy) hideTimer = setTimeout(close, Math.min(22000, 6000 + text.length * 55 + actions.length * 4000));
  }
  bubble.addEventListener('pointerenter', () => clearTimeout(hideTimer));
  bubble.addEventListener('focusin', () => clearTimeout(hideTimer));

  /** Disquette veut dire quelque chose. Retourne true si la bulle s'est affichée.
   *  prio : 3 = erreur ou aide décisive, 2 = accueil, réussite, inactivité, 1 = bavardage.
   *  once : identifiant mémorisé, la phrase n'est dite qu'une fois (sauf en mode bavard ou Clippy). */
  function say(text, o = {}) {
    const prio = o.prio ?? 2;
    if (hidden || st.min) return false;
    if (!o.force) {
      if (prio < threshold()) return false;
      if (o.once && st.vus[o.once] && st.level < 3 && !st.clippy) return false;
      if (prio < 3 && performance.now() - lastSpoke < cooldown()) return false;
      if (current && current.prio > prio && !bubble.hidden) return false; // on ne coupe pas un message plus important
    }
    if (o.once) { st.vus[o.once] = 1; persist(); }
    lastSpoke = performance.now(); current = { prio };
    show(st.clippy && !o.force && !o.clippy && prio < 3 ? `Hé ! ${text}` : text, o);
    return true;
  }

  // ───────────── Réglages ─────────────
  function refresh() {
    $('mq-level').value = st.level; $('mq-level').setAttribute('aria-valuetext', LEVELS[st.level].name);
    $('mq-level-name').textContent = st.clippy ? 'Clippy !' : LEVELS[st.level].name;
    $('mq-level-text').textContent = st.clippy ? 'Mode Clippy : je parle tout le temps, pour tout, et mes bulles ne partent pas toutes seules. Décochez la case pour retrouver votre réglage.' : LEVELS[st.level].text;
    $('mq-clippy').checked = st.clippy; $('mq-son').checked = st.son; $('mq-crt').checked = crt.isOn();
    root.classList.toggle('min', st.min); root.classList.toggle('clippy', st.clippy);
    $('mq-tab').hidden = !st.min;
    root.dataset.mood = st.level === 0 && !st.clippy ? 'sleep' : (bubble.hidden ? 'idle' : root.dataset.mood || 'idle');
  }
  $('mq-level').addEventListener('input', (e) => {
    st.level = Number(e.target.value); persist(); refresh();
    show(st.level === 0 ? 'Compris, je me tais. Cliquez sur moi quand vous voulez.' : `Réglage « ${LEVELS[st.level].name} » mémorisé. ${LEVELS[st.level].text}`, { mood: st.level === 0 ? 'sleep' : 'happy' });
    panel.hidden = false;
  });
  $('mq-clippy').addEventListener('change', (e) => { st.clippy = e.target.checked; persist(); refresh(); if (st.clippy) show(CLIPPY_LINES[0], { sticky: true, actions: [{ label: 'Non merci', run: () => {} }, { label: 'Arrêter le mode Clippy', run: () => { st.clippy = false; persist(); refresh(); } }] }); else close(); });
  $('mq-son').addEventListener('change', (e) => { st.son = e.target.checked; persist(); blip(); });
  $('mq-crt').addEventListener('change', (e) => crt.set(e.target.checked));
  $('mq-gear').addEventListener('click', () => { panel.hidden = !panel.hidden; $('mq-gear').setAttribute('aria-expanded', String(!panel.hidden)); if (!panel.hidden) { bubble.hidden = true; $('mq-level').focus(); } });
  function minimize(on) { st.min = on; persist(); close(); panel.hidden = true; refresh(); (on ? $('mq-tab') : avatar).focus(); if (!on) say('Me revoilà. Je garde le même réglage qu\'avant.', { force: true, mood: 'happy' }); }
  $('mq-min').addEventListener('click', () => minimize(true));
  $('mq-tab').addEventListener('click', () => minimize(false));
  $('mq-reset').addEventListener('click', () => { st.vus = {}; persist(); show('C\'est noté : je vous redirai les conseils déjà donnés.', { mood: 'happy' }); });
  $('mq-close').addEventListener('click', () => { close(); avatar.focus(); });
  const help = () => { const h = helpFn?.(); if (h) say(h.text, { ...h, force: true, sticky: true }); else say('Je n\'ai rien de particulier à signaler ici.', { force: true }); };
  avatar.addEventListener('click', help); $('mq-help').addEventListener('click', help);
  root.addEventListener('keydown', (e) => { if (e.target.matches('input')) e.stopPropagation(); if (e.key === 'Escape') { if (!panel.hidden) { panel.hidden = true; $('mq-gear').setAttribute('aria-expanded', 'false'); $('mq-gear').focus(); } else if (!bubble.hidden) { close(); avatar.focus(); } e.stopPropagation(); } });
  addEventListener('keydown', (e) => { if (e.altKey && !e.ctrlKey && e.key.toLowerCase() === 'm') { e.preventDefault(); minimize(!st.min); } });

  // ───────────── Agent : on parle à Disquette, elle agit ─────────────
  let agentFn = null, thinking = false;
  const chat = $('mq-chat'), talk = $('mq-talk');
  const openChat = (on) => { chat.hidden = !on; talk.setAttribute('aria-expanded', String(on)); if (on) { panel.hidden = true; $('mq-gear').setAttribute('aria-expanded', 'false'); $('mq-q').focus(); } };
  talk.addEventListener('click', () => openChat(chat.hidden));
  chat.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('mq-q').value.trim();
    if (!text || thinking || !agentFn) return;
    thinking = true; $('mq-send').disabled = true; $('mq-q').value = '';
    lastSpoke = performance.now(); current = { prio: 9 };
    show('Je réfléchis avec mon petit cerveau local… Cela peut prendre jusqu\'à une minute.', { mood: 'think', sticky: true, note: `Votre demande : « ${text} »` });
    let r; try { r = await agentFn(text); } catch { r = null; }
    thinking = false; $('mq-send').disabled = false;
    lastSpoke = performance.now(); current = { prio: 3 };
    show(r?.text || 'Je n\'ai pas réussi à traiter cette demande.', { mood: r?.mood || 'worry', sticky: true, actions: r?.actions || [], note: r?.note || '' });
  });

  // ───────────── Inactivité ─────────────
  const active = () => { lastActivity = performance.now(); idleFired = false; };
  for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchstart']) addEventListener(ev, active, { passive: true, capture: true });
  let clippyN = 1;
  setInterval(() => {
    if (document.hidden || hidden || st.min) return;
    const idle = performance.now() - lastActivity;
    if (st.clippy && bubble.hidden && performance.now() - lastSpoke > 7000) { let n = clippyN; while (n === clippyN) n = 1 + Math.floor(Math.random() * (CLIPPY_LINES.length - 1)); clippyN = n; say(CLIPPY_LINES[n], { prio: 1, sticky: true, clippy: true }); return; }
    if (!idleFired && idle > idleDelay()) {
      idleFired = true;
      const m = idleFn?.(); if (m) say(m.text, { prio: 2, mood: 'think', ...m });
    }
  }, 1000);

  refresh();
  return {
    page, say, close,
    /** fonction appelée quand on clique sur Disquette : retourne { text, actions } adapté à l'état de la page */
    setHelp(fn) { helpFn = fn; },
    /** fonction appelée après 30 s sans activité */
    setIdle(fn) { idleFn = fn; },
    /** rend Disquette interrogeable : fn(texte) retourne { text, note, actions, mood } */
    setAgent(fn, { placeholder = '', hint = '' } = {}) { agentFn = fn; talk.hidden = false; $('mq-q').placeholder = placeholder; $('mq-chat-hint').textContent = hint; },
    /** affiche une réponse d'agent hors du champ de saisie (par exemple après une confirmation) */
    answer(r) { lastSpoke = performance.now(); current = { prio: 3 }; show(r.text, { mood: r.mood || 'happy', sticky: true, actions: r.actions || [], note: r.note || '' }); },
    /** masque Disquette pendant un jeu ou une cinématique, sans toucher aux réglages */
    hide(on) { if (hidden === on) return; hidden = on; root.classList.toggle('away', on); if (on) close(); },
    level: () => (st.clippy ? 4 : st.level),
    reduced,
  };
}

/** Distance d'édition, pour proposer une correction quand une recherche ne donne rien. */
export function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
