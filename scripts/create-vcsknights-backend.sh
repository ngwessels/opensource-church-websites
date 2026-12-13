#!/usr/bin/env bash
# Create the App Hosting backend for vcs-knights-site only.
# Does not target visitation-fg-site, st-edward-np-site, sfa-roy-parish-site, or st-mary-vernonia-site.
set -euo pipefail

PROJECT_ID="vcs-knights-site"
BACKEND_ID="vcsknights"
REGION="us-central1"
REPO="ngwessels/opensource-church-websites"

BLOCKED="visitation-fg-site st-edward-np-site sfa-roy-parish-site st-mary-vernonia-site"
for blocked in $BLOCKED; do
  if [[ "${1:-}" == "$blocked" || "${FIREBASE_PROJECT:-}" == "$blocked" ]]; then
    echo "Refusing to run against $blocked"
    exit 1
  fi
done

echo "Project:  $PROJECT_ID"
echo "Backend:  $BACKEND_ID"
echo "Region:   $REGION"
echo "GitHub:   $REPO"
echo
echo "This script is interactive so Firebase can connect GitHub."
echo "Select $REPO and the branch that contains this site add (or main after merge)."
echo

npx -y firebase-tools@latest use "$PROJECT_ID" --alias vcsknights
npx -y firebase-tools@latest apphosting:backends:create \
  --project "$PROJECT_ID" \
  --backend "$BACKEND_ID" \
  --primary-region "$REGION"

echo
echo "Next:"
echo "  1. Register a Web app in the Firebase console (or: firebase apps:create web \"VCS Knights\" --project $PROJECT_ID)"
echo "  2. firebase deploy --only firestore:rules,firestore:indexes,storage,auth --project $PROJECT_ID"
echo "  3. Fill web app apiKey/appId in scripts/generate-parish-env-files.mjs and scripts/setup-apphosting-secrets.mjs"
echo "  4. node scripts/generate-parish-env-files.mjs"
echo "  5. bash scripts/setup-apphosting-secrets.sh  (uncomment the vcs-knights-site block first)"
echo "  6. node scripts/seed-vcsknights.mjs --apply"
echo "  7. firebase apphosting:rollouts:create $BACKEND_ID --git-branch <branch> --project $PROJECT_ID"
echo "  8. firebase apphosting:backends:get $BACKEND_ID --project $PROJECT_ID"
echo
echo "Expected public URL: https://$BACKEND_ID--$PROJECT_ID.$REGION.hosted.app"
