// Page « Comment marche notre copilote ? » : état du service en direct et liens de test.
import { CATALOGUE, EXEMPLES } from './copilote-core.js';
import { initCrt } from './crt.js';

initCrt();

document.getElementById('n-total').textContent = CATALOGUE.length;
EXEMPLES.forEach((ex, i) => { const a = document.getElementById(`t${i + 1}`); if (a) a.href = `./index.html?q=${encodeURIComponent(ex.texte)}#copilote`; });

const live = document.getElementById('live');
fetch('./api/copilote', { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((s) => {
  if (s?.ia) live.textContent = `En ce moment : IA active, modèle local « ${s.modele} » sur notre serveur. ${s.appels_du_jour} appel${s.appels_du_jour > 1 ? 's' : ''} aujourd'hui sur un plafond de ${s.plafond_par_jour}.`;
  else if (s) live.textContent = 'En ce moment : le modèle local n\'est pas installé ou pas démarré sur ce serveur. Le copilote fonctionne en mode sans IA (recherche dans les cartels).';
  else live.textContent = 'En ce moment : le serveur du copilote ne répond pas (site servi en statique). Le copilote fonctionne en mode sans IA, directement dans votre navigateur.';
});
