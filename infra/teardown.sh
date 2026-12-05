#!/usr/bin/env bash
set -euo pipefail

if [[ -d "${HOME}/google-cloud-sdk/bin" ]]; then
  export PATH="${HOME}/google-cloud-sdk/bin:${PATH}"
fi
if [[ -z "${CLOUDSDK_PYTHON:-}" && -x "${HOME}/.local/bin/python3.11" ]]; then
  export CLOUDSDK_PYTHON="${HOME}/.local/bin/python3.11"
fi

PROJECT_ID="${1:-$(gcloud config get-value project 2>/dev/null)}"
REGION="${2:-asia-southeast1}"
SERVICE_NAME="${3:-roamreel-studio}"

if [[ -z "${PROJECT_ID}" ]]; then
  echo "Usage: ./infra/teardown.sh <GCP_PROJECT_ID> [REGION] [SERVICE_NAME]"
  exit 1
fi

echo "Deleting Cloud Run service '${SERVICE_NAME}' in ${REGION} (project: ${PROJECT_ID})..."
gcloud run services delete "${SERVICE_NAME}" \
  --project="${PROJECT_ID}" \
  --region="${REGION}" \
  --quiet

echo "Teardown complete."
