#!/usr/bin/env bash
# Prépare une copie des Edge Functions où l'accès Supabase est remplacé par une base simulée en mémoire.
# Usage (depuis la racine du projet) :
#   bash tests/prepare.sh
#   cd tests && npx tsx run2.ts ../main.js          # tests du backend historique
#   cd tests && npx tsx marketplace.ts ../main.js   # tests marketplace v9 (RPC, paiements, suivi)
# Test navigateur complet (client + vendeur + admin) :
#   1. copier le site dans un dossier temporaire et y mettre API_URL = "http://localhost:9000/functions/v1"
#      dans main.js, vendeur.html et admin.html
#   2. (cd tests && MAINJS=../main.js SERVE=1 npx tsx server.ts) &
#   3. (cd <copie du site> && python3 -m http.server 8765) &
#   4. SHOT_A=/tmp/a.png SHOT_V=/tmp/v.png node tests/e2e.cjs      (nécessite playwright)
set -e
cd "$(dirname "$0")"
rm -rf functions && cp -r ../supabase/functions functions
find functions -name "*.ts" -exec sed -i 's#https://esm.sh/@supabase/supabase-js@2.45.4#MOCKPATH#' {} \;
sed -i 's#MOCKPATH#../../mock.ts#' functions/_shared/db.ts
echo "Copie des fonctions prête dans tests/functions"
