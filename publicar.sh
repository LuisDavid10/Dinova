#!/usr/bin/env bash
# Publica desde Google Cloud Shell (sirve en el celular).
# Uso: bash publicar.sh tu@gmail.com [otro@gmail.com otro@gmail.com otro@gmail.com]
set -e
cd "$(dirname "$0")"
huecos=(tu-correo novia mama papa)
i=0
for correo in "$@"; do
  [ $i -lt 4 ] || break
  sed -i "s|'${huecos[$i]}@gmail.com'|'${correo,,}'|" firestore.rules
  i=$((i+1))
done
if grep -q "tu-correo@gmail.com" firestore.rules; then
  echo "Falta tu correo: bash publicar.sh tu@gmail.com"; exit 1
fi
npm run build
firebase projects:list >/dev/null 2>&1 || firebase login --no-localhost
[ -f .firebaserc ] || firebase use --add
firebase deploy --only hosting,firestore:rules
