#!/bin/zsh
# Creators on a percentage, Stripe and Apple sales (supabase/growth-3.sql). Run once, on either Mac, BEFORE deploying the webhooks:
#   ./tools/growth-3-setup.sh        (any folder works, it finds its own way)
# Needs growth-2-setup.sh and hardening-setup.sh to have been run. The SQL goes on your clipboard and Supabase's SQL editor opens:
# click in, Cmd+A, Cmd+V, Run. The script checks it went in. It changes nothing by itself.
set -e
cd "$(dirname "$0")/.."
# Signed out, the new function refuses (401 or 403). Before it exists the answer is 404.
probe() { curl -s -o /dev/null -w "%{http_code}" -X POST "https://htdmdthyrehhvzflajuk.supabase.co/rest/v1/rpc/owner_commissions" \
  -H "apikey: sb_publishable_ghYVovG_UYVNy6fxnUFd8w_Au3Tryvm" -H "Content-Type: application/json" -d '{}'; }
is_in() { case "$(probe)" in 401|403) return 0 ;; *) return 1 ;; esac; }
pbcopy < supabase/growth-3.sql
echo ""
is_in && echo "It is already in. Running it again is safe, and needed if growth.sql has been run since."
echo "growth-3.sql is on your clipboard. Supabase is opening in your browser."
echo "  Click into the editor, press Cmd+A then Cmd+V, then press Run. It should say: Success. No rows returned."
open "https://supabase.com/dashboard/project/htdmdthyrehhvzflajuk/sql/new"
read "?  Press Enter here once it says Success… "
until is_in; do
  echo "  Not in yet. Look for a red error under the editor. It's back on your clipboard: Cmd+A, Cmd+V, Run."
  pbcopy < supabase/growth-3.sql
  read "?  Press Enter once it says Success… "
done
echo "Done: new creators earn 20% of what is paid. Next: deploy the payment webhook (README, \"Website subscriptions\")."
