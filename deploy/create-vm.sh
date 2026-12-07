#!/usr/bin/env bash
# Creates the test VM and the backup bucket. Run once, in Google Cloud Shell (already signed in):
#   bash deploy/create-vm.sh
# Then: gcloud compute ssh league-desk-test --zone us-central1-a, and on the VM:
#   cd league-desk-deploy && sudo bash setup-vm.sh
set -euo pipefail
cd "$(dirname "$0")"
source ./config.sh

gcloud config set project "$PROJECT"
gcloud services enable compute.googleapis.com storage.googleapis.com

# The VM's own identity, allowed to write backups to the bucket and nothing else.
SA="league-desk-vm@${PROJECT}.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || gcloud iam service-accounts create league-desk-vm --display-name "League Desk VM"

if ! gcloud storage buckets describe "gs://$BUCKET" >/dev/null 2>&1; then
  gcloud storage buckets create "gs://$BUCKET" --location=us-central1 --uniform-bucket-level-access --public-access-prevention
  # Keep 30 days of nightly backups.
  cat > /tmp/ld-lifecycle.json <<'JSON'
{"rule":[{"action":{"type":"Delete"},"condition":{"age":30}}]}
JSON
  gcloud storage buckets update "gs://$BUCKET" --lifecycle-file=/tmp/ld-lifecycle.json
fi
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member="serviceAccount:$SA" --role=roles/storage.objectAdmin >/dev/null

if ! gcloud compute instances describe "$VM" --zone "$ZONE" >/dev/null 2>&1; then
  # No public web port: the site is reached only through a Cloudflare Tunnel (behind Cloudflare Access).
  gcloud compute instances create "$VM" --zone "$ZONE" --machine-type "$MACHINE" \
    --image-family debian-12 --image-project debian-cloud --boot-disk-size 20GB \
    --service-account "$SA" --scopes cloud-platform --shielded-secure-boot --tags league-desk
fi
gcloud compute scp --zone "$ZONE" --recurse . "$VM":~/league-desk-deploy
echo
echo "VM ready. Next:"
echo "  gcloud compute ssh $VM --zone $ZONE"
echo "  cd league-desk-deploy && sudo bash setup-vm.sh"
