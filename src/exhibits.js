// Données du musée : chaque entrée décrit une pièce exposée.
// side : 'L' (mur gauche, x<0), 'R' (mur droit, x>0), 'C' (centre), 'END' (fond de la galerie)
export const EXHIBITS = [
  {
    id: 'brumisateur', model: 'brumisateur', year: 2029, side: 'L', z: 6,
    name: 'Le Brumisateur Urbain',
    tagline: 'Le lampadaire qui rafraîchit les villes',
    text: "Installé dans les rues dès 2029, ce lampadaire capte le CO₂ de l'air grâce à ses cartouches filtrantes et diffuse une brume fraîche pendant les canicules. Dans les quartiers équipés, la température ressentie a baissé de 4 °C en été.",
    height: 3.7, plinth: { w: 1.5, h: 0.18, d: 1.5 }, yaw: 0,
  },
  {
    id: 'cryo', model: 'cryo-ondes', year: 2031, side: 'C', z: -2,
    name: 'Le Cryo-Ondes',
    tagline: 'Le micro-ondes inversé',
    text: "Apparu en 2031, le Cryo-Ondes est un objet révolutionnaire : une sorte de micro-ondes inversé. Ses pistolets à vapeur d'azote congèlent n'importe quel plat en quelques secondes. Il a bouleversé le marché de la glace et réduit le gaspillage alimentaire dans les foyers.",
    height: 1.05, plinth: { round: true, r: 0.85, h: 0.9 }, yaw: 0, vapor: true,
  },
  {
    id: 'batterie', model: 'batterie', year: 2032, side: 'R', z: 6,
    name: 'La Batterie Sel-Sodium',
    tagline: "L'énergie de la maison, sans lithium",
    text: "Ce cube domestique stocke l'électricité solaire de la journée dans de simples cristaux de sel. Sans lithium ni métaux rares, il se recycle presque entièrement. En 2040, une maison sur trois en Europe en était équipée.",
    height: 1.15, plinth: { w: 1.5, h: 0.6, d: 1.5 }, yaw: 0,
  },
  {
    id: 'traducteur', model: 'traducteur', year: 2033, side: 'L', z: -2,
    name: "Le Traducteur d'Oreille",
    tagline: 'Toutes les langues, en temps réel',
    text: "Cette oreillette traduit instantanément plus de 300 langues. Sa mini-caméra comprend aussi les langues des signes et les restitue à voix haute. Elle est exposée ici en maquette agrandie dix fois.",
    height: 0.6, plinth: { w: 1.0, h: 1.05, d: 1.0 }, yaw: 0, glass: true,
  },
  {
    id: 'potager', model: 'potager', year: 2035, side: 'R', z: -2,
    name: 'Le Potager de Poche',
    tagline: 'Des légumes en sept jours',
    text: "Grâce à ses LED de croissance et à l'aéroponie, ce mini-jardin autonome fait pousser salades, tomates et radis en une semaine, avec dix fois moins d'eau qu'en pleine terre. Il a trouvé sa place dans les cuisines, les écoles et les hôpitaux.",
    height: 1.0, plinth: { w: 1.3, h: 0.85, d: 1.3 }, yaw: 0,
  },
  {
    id: 'miroir', model: 'miroir', year: 2038, side: 'L', z: -10,
    name: 'Le Miroir Médical Familial',
    tagline: 'Un bilan de santé en 30 secondes',
    text: "Chaque matin, ce miroir de salle de bain mesure le rythme cardiaque, la respiration et une vingtaine d'autres indicateurs, sans contact. Il ne pose pas de diagnostic : il prévient le médecin traitant quand quelque chose change.",
    height: 1.9, plinth: { w: 1.4, h: 0.22, d: 1.4 }, yaw: 0,
  },
  {
    id: 'drone', model: 'drone', year: 2041, side: 'R', z: -10,
    name: 'Le Drone Pollinisateur',
    tagline: "L'abeille mécanique des vergers",
    text: "Pas plus gros qu'une abeille, ce micro-drone transporte le pollen de fleur en fleur avec les brosses de ses pattes. Il épaule les insectes pollinisateurs là où ils se font rares. Il est présenté ici en maquette agrandie vingt fois.",
    height: 0.62, plinth: { w: 1.2, h: 1.05, d: 1.2 }, yaw: 0, glass: true,
  },
  {
    id: 'machine', model: 'machine-temps', year: 2046, side: 'END', z: -18.6,
    name: 'La Machine à remonter le temps',
    tagline: 'Celle qui vous a ramenés en 2026',
    text: "Personne ne sait vraiment qui l'a construite. C'est par elle que les souvenirs de 2046 sont revenus jusqu'à nous. Elle clôt la visite : tout ce que vous venez de voir reste à inventer.",
    height: 3.6, plinth: { round: true, r: 2.7, h: 0.3 }, yaw: 0, glow: true,
  },
];

export const MUSEUM = {
  title: "Musée des Réussites de l'Humanité",
  subtitle: '2006 — 2046',
};
