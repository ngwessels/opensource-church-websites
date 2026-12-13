#!/usr/bin/env bash
# Remaining Firebase steps for vcs-knights-site.
# App Hosting backend `knights` already exists — do not create another.
# Does not target visitation-fg-site, st-edward-np-site, sfa-roy-parish-site, or st-mary-vernonia-site.
set -euo pipefail

PROJECT_ID="vcs-knights-site"
BACKEND_ID="knights"
REGION="us-central1"
REPO="ngwessels/opensource-church-websites"
PUBLIC_URL="https://knights--vcs-knights-site.us-central1.hosted.app"

BLOCKED="visitation-fg-site st-edward-np-site sfa-roy-parish-site st-mary-vernonia-site"
for blocked in $BLOCKED; do
  if [[ "${1:-}" == "$blocked" || "${FIREBASE_PROJECT:-}" == "$blocked" ]]; then
    echo "Refusing to run against $blocked"
    exit 1
  fi
done

if [[ "${1:-}" == "create" ]]; then
  echo "Refusing to create a backend. $BACKEND_ID already exists on $PROJECT_ID."
  exit 1
fi

echo "Project:     $PROJECT_ID"
echo "Backend:     $BACKEND_ID  (already created; GitHub $REPO)"
echo "Region:      $REGION"
echo "Public URL:  $PUBLIC_URL"
echo
echo "Do not run apphosting:backends:create."
echo
echo "After the main rollout is live, and after merging PR 14:"
echo "  1. firebase deploy --only firestore:rules,firestore:indexes,storage,auth --project $PROJECT_ID"
echo "  2. Register a Web app if needed: firebase apps:create web \"VCS Knights\" --project $PROJECT_ID"
echo "  3. Fill apiKey/appId in scripts/generate-parish-env-files.mjs and scripts/setup-apphosting-secrets.mjs"
echo "  4. node scripts/generate-parish-env-files.mjs"
echo "  5. Uncomment the vcs-knights-site block in scripts/setup-apphosting-secrets.sh (backend $BACKEND_ID) and run it"
echo "  6. firebase apphosting:secrets:set siteUrl --project $PROJECT_ID   # $PUBLIC_URL until DNS cutover"
echo "     firebase apphosting:secrets:set appUrl --project $PROJECT_ID"
echo "  7. node scripts/seed-vcsknights.mjs --apply"
echo "  8. firebase apphosting:rollouts:create $BACKEND_ID --git-branch main --project $PROJECT_ID"
echo "  9. First /signup on $PUBLIC_URL becomes admin"
echo
echo "Optional: firebase apphosting:backends:get $BACKEND_ID --project $PROJECT_ID"
