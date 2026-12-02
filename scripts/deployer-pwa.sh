#!/usr/bin/env bash
# Publie Calbasse en PWA (site web installable) sur Expo Hosting.
#
#   EXPO_TOKEN=… scripts/deployer-pwa.sh            → adresse de test (preview)
#   EXPO_TOKEN=… scripts/deployer-pwa.sh --prod     → adresse définitive (https://calbasse.expo.app)
#
# Les réglages de l'app (adresse Supabase, clé publique, contact) viennent d'eas.json, profil
# « testeurs », comme pour l'APK : la PWA parle au même serveur Supabase.
set -euo pipefail
cd "$(dirname "$0")/.."
eval "$(node -e '
  const env = require("./eas.json").build.testeurs.env;
  for (const [k, v] of Object.entries(env)) if (!process.env[k]) console.log(`export ${k}=${JSON.stringify(v)}`);
')"
EAS_BUILD_PROFILE=testeurs node scripts/verifier-production.mjs

rm -rf dist
npx expo export --platform web

# Les APK construits localement partent avec le site : les testeurs les téléchargent
# depuis https://calbasse.expo.app/apk/… , sans qu'on ait à leur envoyer un fichier.
if [ -f apk/calbasse-*-arm64.apk ] 2>/dev/null || ls apk/*.apk >/dev/null 2>&1; then
  mkdir -p dist/apk
  for f in apk/*-arm64.apk; do [ -e "$f" ] && cp "$f" dist/apk/calbasse.apk; done
  for f in apk/*-arm32.apk; do [ -e "$f" ] && cp "$f" dist/apk/calbasse-vieux-telephone.apk; done
  ls -la dist/apk
fi

npx --yes eas-cli@latest deploy --non-interactive "$@"
