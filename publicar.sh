#!/usr/bin/env bash
# Publica desde Google Cloud Shell (sirve en el celular).
# Uso: bash publicar.sh
set -e
cd "$(dirname "$0")"
npm run build
firebase projects:list >/dev/null 2>&1 || firebase login --no-localhost
[ -f .firebaserc ] || firebase use --add
firebase deploy --only hosting,firestore:rules
