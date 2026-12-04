#!/usr/bin/env bash
# Installe le petit modèle de langue local du copilote « Le Conservateur ».
# À lancer UNE fois sur le serveur (le Raspberry Pi), puis à oublier :   bash scripts/ia-locale.sh
# Aucune clé d'API : tout tourne sur la machine, avec Ollama (https://ollama.com).
set -e
MODELE="${COPILOTE_MODEL:-qwen2.5:1.5b}"   # environ 1 Go. Plus léger et plus rapide, mais moins fiable : qwen2.5:0.5b

if ! command -v ollama >/dev/null 2>&1; then
  echo "Installation d'Ollama (programme officiel d'installation)…"
  curl -fsSL https://ollama.com/install.sh | sh
fi
echo "Téléchargement du modèle $MODELE…"
ollama pull "$MODELE"

echo "Essai…"
ollama run "$MODELE" "Réponds en un mot : bonjour" || true
echo
echo "C'est prêt. Le serveur du musée (npm start) détecte le modèle tout seul, en une minute au plus."
echo "Vérification :  curl -s http://localhost:\${PORT:-3000}/api/copilote   doit afficher \"ia\":true"
