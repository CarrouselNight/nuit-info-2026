// Interface du copilote « Le Conservateur » sur la page d'accueil.
// Aucune clé d'API nulle part : l'IA est un petit modèle de langue qui tourne sur notre propre serveur.
// Le navigateur appelle /api/copilote ; si ce serveur ou son modèle ne répond pas, la même question est traitée ici, sans IA.
import { CATALOGUE, EXEMPLES, MAX_QUESTION, byId, cleanQuestion, localAnswer } from './copilote-core.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const CONF = {
  haute: ['Confiance haute', 'la réponse est écrite dans un cartel'],
  moyenne: ['Confiance moyenne', 'la réponse recoupe plusieurs cartels'],
  faible: ['Confiance faible', 'le Conservateur n\'est pas sûr d\'avoir compris'],
  'hors-sujet': ['Hors du musée', 'la question sort de ce que le Conservateur sait faire'],
};

export async function ask(question) {
  const q = cleanQuestion(question);
  try {
    const r = await fetch('./api/copilote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q }), signal: AbortSignal.timeout(75000) }); // un petit serveur peut mettre jusqu'à une minute
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    if (typeof j?.reponse !== 'string') throw new Error('réponse illisible');
    return j;
  } catch {
    // continuité de service : le copilote reste utilisable sans serveur ni IA
    return { mode: 'sans-ia', raison: 'serveur du copilote injoignable', ...localAnswer(q), appels_ia: 0, local: true };
  }
}

export function initCopilote({ onAnswer, onError, showCard } = {}) {
  const form = $('copi-form'), input = $('copi-q'), status = $('copi-status'), out = $('copi-answer'), send = $('copi-send'), error = $('copi-error');
  let busy = false, hasAI = false;

  for (const ex of EXEMPLES.slice(0, 3)) {
    const b = el('button', `chip${ex.piege ? ' chip-trap' : ''}`);
    b.type = 'button'; b.append(el('small', '', `${ex.role} · `), document.createTextNode(ex.texte));
    b.addEventListener('click', () => { input.value = ex.texte; submit(); });
    $('copi-examples').append(b);
  }
  // état du service, affiché avant toute question
  fetch('./api/copilote', { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((s) => {
    if (status.textContent) return;
    hasAI = !!s?.ia;
    status.textContent = s?.ia ? `IA disponible : modèle local « ${s.modele} », hébergé sur notre serveur. Aucune clé, aucun service extérieur.` : 'Mode sans IA : le Conservateur cherche dans les cartels du musée. Toutes les fonctions restent utilisables.';
  });

  function render(q, a) {
    out.textContent = '';
    const head = el('p', 'copi-badges');
    head.append(el('span', `badge ${a.mode === 'ia' ? 'badge-ia' : 'badge-local'}`, a.mode === 'ia' ? `Réponse IA locale · ${a.modele || 'modèle'}` : 'Mode sans IA'));
    const [label, why] = CONF[a.confiance] || CONF.moyenne;
    const c = el('span', `badge badge-${a.confiance}`, label); c.title = why; head.append(c);
    head.append(el('span', 'badge badge-calls', a.cache ? '0 appel IA (réponse déjà en mémoire)' : `${a.appels_ia || 0} appel IA${a.duree_ms ? ` · ${(a.duree_ms / 1000).toFixed(1)} s` : ''}`));
    out.append(el('p', 'copi-asked', `« ${q} »`), head);
    out.append(el('p', 'copi-text', a.reponse));
    if (a.mode === 'ia' && a.verifie?.length) { // ce que le code sait avec certitude, à côté de ce que le modèle a rédigé
      const box = el('div', 'copi-verified'); box.append(el('p', 'copi-sub', 'Vérifié par le musée, sans IA'));
      const ul = el('ul'); for (const line of a.verifie) ul.append(el('li', '', line)); box.append(ul); out.append(box);
    }
    if (a.mode !== 'ia') out.append(el('p', 'copi-note', `Réponse obtenue sans intelligence artificielle${a.raison ? ` (${a.raison})` : ''} : je repère des mots-clés dans les cartels, je ne comprends pas la question comme le ferait un modèle.`));
    const ids = [...new Set([...(a.sources || []), ...(a.parcours || [])])].filter(byId);
    if (ids.length) {
      out.append(el('p', 'copi-sub', 'Sources : les cartels utilisés'));
      const ul = el('ul', 'copi-sources');
      for (const id of ids) {
        const w = byId(id), li = el('li'), b = el('button', 'copi-source');
        b.type = 'button'; b.append(el('strong', '', w.nom), document.createTextNode(` · ${w.annee} · ${w.nom_salle} · `), el('span', w.reelle ? 'is-real' : 'is-future', w.reelle ? 'invention réelle' : 'souvenir du futur'));
        b.setAttribute('aria-label', `Voir la fiche : ${w.nom}, ${w.annee}, ${w.reelle ? 'invention réelle' : 'souvenir du futur'}`);
        b.addEventListener('click', () => showCard?.(id));
        li.append(b); ul.append(li);
      }
      out.append(ul);
    }
    const go = el('p', 'copi-go');
    if (a.parcours?.length) { const l = el('a', 'btn btn-gold', `Suivre ce parcours dans le musée 3D (${a.parcours.length} étapes)`); l.href = `./musee.html?parcours=${a.parcours.join(',')}`; go.append(l); }
    else if (a.sources?.length) { const l = el('a', 'btn btn-ghost', 'Voir cette œuvre dans le musée 3D'); l.href = `./musee.html?oeuvre=${a.sources[0]}`; go.append(l); }
    if (go.children.length) out.append(go);
    out.append(el('p', 'copi-limits', 'Le Conservateur peut se tromper. Les cartels des inventions réelles ont été rédigés de mémoire : vérifiez une date ou un chiffre avant de le citer.'));
    out.hidden = false;
  }

  async function submit() {
    if (busy) return;
    const q = cleanQuestion(input.value);
    error.textContent = '';
    if (!q) { error.textContent = 'Écrivez une question, ou choisissez un des exemples ci-dessous.'; input.setAttribute('aria-invalid', 'true'); input.focus(); onError?.('vide'); return; }
    input.removeAttribute('aria-invalid');
    busy = true; send.disabled = true; form.setAttribute('aria-busy', 'true');
    status.textContent = hasAI ? 'Le modèle local du musée rédige sa réponse. Sur notre petit serveur, cela peut prendre jusqu\'à une minute…' : 'Le Conservateur consulte les cartels…';
    const a = await ask(q);
    render(q, a);
    status.textContent = a.mode === 'ia' ? `Réponse affichée (IA locale, modèle ${a.modele}).` : `Réponse affichée (mode sans IA${hasAI && a.raison ? ` : ${a.raison}` : ''}).`;
    busy = false; send.disabled = false; form.removeAttribute('aria-busy');
    onAnswer?.(q, a);
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  input.maxLength = MAX_QUESTION;

  // lien direct depuis la page de documentation : index.html?q=...#copilote
  const preset = new URLSearchParams(location.search).get('q');
  if (preset) { input.value = cleanQuestion(preset); setTimeout(() => { $('copilote').scrollIntoView(); submit(); }, 300); }
  return { ask: (text) => { input.value = text; $('copilote').scrollIntoView({ behavior: 'smooth' }); return submit(); }, focus: () => { $('copilote').scrollIntoView({ behavior: 'smooth' }); input.focus({ preventScroll: true }); }, total: CATALOGUE.length };
}
