#!/usr/bin/env bash
# Usage : PSQL="psql -h 127.0.0.1 -p 5433 -U postgres" DENO=deno bash supabase/tests/paiements/lancer.sh [dossier des fonctions]
# Base locale jetable. Ne jamais viser une base en ligne.
set -euo pipefail
ici="$(cd "$(dirname "$0")" && pwd)"; fonctions="${1:-$ici/../../functions}"
PSQL="${PSQL:-psql -h 127.0.0.1 -U postgres}"; DENO="${DENO:-deno}"
BASE="${ESSAI_BASE:-postgres://postgres@127.0.0.1:5433/essai_paiements}"
case "$BASE" in *127.0.0.1*|*localhost*) ;; *) echo "base locale seulement" >&2; exit 2;; esac
$PSQL -q -v ON_ERROR_STOP=1 -c "drop database if exists essai_paiements" -c "create database essai_paiements" 2>/dev/null
$PSQL -q -v ON_ERROR_STOP=1 -d essai_paiements -f "$ici/base.sql" 2>/dev/null
d="$(mktemp -d)"
mkdir "$d/functions"; echo '{}' > "$d/deno.json"; cp "$ici/essai.ts" "$d/"
cp -r "$fonctions/_shared" "$d/functions/"
for f in paystack_webhook paystack_verify paystack_initialize paystack_reconcile_pending jobradar_payment_reminder_send; do cp -r "$fonctions/$f" "$d/functions/"; done
# Seuls les imports changent : paquets lus sur npm, et l'écoute réseau remplacée par une capture.
find "$d/functions" -name index.ts -exec sed -i -E 's#https://esm.sh/@supabase/supabase-js@2.45.4#npm:@supabase/supabase-js@2.45.4#; s#npm:@supabase/supabase-js@2"#npm:@supabase/supabase-js@2.45.4"#; /edge-runtime.d.ts/d; s#^import \{ serve \} from .*#const serve = (globalThis as unknown as { __serve: (f: unknown) => void }).__serve;#' {} +
cd "$d" && ESSAI_BASE="$BASE" "$DENO" run -A --no-check essai.ts
