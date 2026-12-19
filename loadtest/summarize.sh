#!/usr/bin/env bash
# Turns k6's --summary-export JSON into a short Markdown table.
#   ./loadtest/summarize.sh k6-summary.json <target> <vus>
set -euo pipefail
file="$1"; target="${2:-local}"; vus="${3:-?}"
[ -f "$file" ] || { echo "No k6 summary was written."; exit 0; }
num() { jq -r "$1 // empty" "$file" | awk '{ printf "%.0f", $1 }'; }
pct() { jq -r "$1 // empty" "$file" | awk '{ printf "%.2f%%", $1 * 100 }'; }
echo "### Load test: $target, peak $vus virtual users"
echo
echo "| Measure | Result |"
echo "|---|---|"
echo "| Requests served | $(num '.metrics.http_reqs.count') |"
echo "| Requests per second | $(jq -r '.metrics.http_reqs.rate' "$file" | awk '{ printf "%.1f", $1 }') |"
echo "| Failed requests | $(pct '.metrics.http_req_failed.value') |"
echo "| Median response | $(num '.metrics.http_req_duration.med') ms |"
echo "| 95th percentile response | $(num '.metrics.http_req_duration["p(95)"]') ms |"
echo "| Slowest response | $(num '.metrics.http_req_duration.max') ms |"
echo "| Month report, 95th percentile | $(num '.metrics.kyf_report_ms["p(95)"]') ms |"
echo "| Trends, 95th percentile | $(num '.metrics.kyf_trends_ms["p(95)"]') ms |"
echo "| Transaction list, 95th percentile | $(num '.metrics.kyf_transactions_ms["p(95)"]') ms |"
