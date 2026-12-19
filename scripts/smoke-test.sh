#!/usr/bin/env bash
# Smoke test for a running KnowYourFinance site.
#
#   ./scripts/smoke-test.sh https://your-live-address [commit]
#   ./scripts/smoke-test.sh http://localhost:3000
#
# It checks that the page loads with its security headers, that the API
# answers through the same address, that the database is reachable, and
# that private data is locked behind sign in. It creates no accounts and
# saves nothing, so it is safe to run against the live site.
#
# With a commit, it first waits until both the page and the API report
# that commit, so a deploy is only called good once the new version is
# the one actually being served. SMOKE_WAIT_SECONDS sets how long to
# wait (default 900, because a sleeping free instance is slow to wake).
set -euo pipefail

base="${1:?Usage: smoke-test.sh BASE_URL [COMMIT]}"
base="${base%/}"
want="${2:-}"
wait_seconds="${SMOKE_WAIT_SECONDS:-900}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1" >&2; exit 1; }

# 1. Wait for the site to come up (and, with a commit, for the new version).
deadline=$(( $(date +%s) + wait_seconds ))
while :; do
  health="$(curl -fsS --max-time 90 "$base/api/health" 2>/dev/null || true)"
  page_version="$(curl -fsS --max-time 30 "$base/version.txt" 2>/dev/null | tr -d '[:space:]' || true)"
  api_version="$(printf '%s' "$health" | jq -r '.version // empty' 2>/dev/null || true)"
  status="$(printf '%s' "$health" | jq -r '.status // empty' 2>/dev/null || true)"
  if [ "$status" = "ok" ] && { [ -z "$want" ] || { [ "$api_version" = "$want" ] && [ "$page_version" = "$want" ]; }; }; then
    break
  fi
  if [ "$(date +%s)" -ge "$deadline" ]; then
    echo "Last health answer: ${health:-none}" >&2
    echo "Page version: ${page_version:-none}, API version: ${api_version:-none}" >&2
    fail "the site did not report status ok${want:+ on commit $want} within ${wait_seconds}s"
  fi
  echo "waiting: status=${status:-none} page=${page_version:-none} api=${api_version:-none}"
  sleep 15
done
pass "API health check answers through the web address (version ${api_version:-unknown})"

# Readiness: the backend can reach its database (SELECT 1), not just run.
ready="$(curl -sS "$base/api/health/ready" || true)"
[ "$(printf '%s' "$ready" | jq -r '.status // empty' 2>/dev/null)" = "ready" ] \
  || fail "readiness check did not report ready: ${ready:-no answer}"
pass "readiness check: database up ($(printf '%s' "$ready" | jq -r '.databaseMillis')ms)"

# 2. The page loads, deep links fall back to the app, and headers are set.
curl -fsS "$base/" -D "$work/headers" -o "$work/page.html"
grep -q '<div id="root">' "$work/page.html" || fail "the page is not the app"
pass "home page loads"
for name in Content-Security-Policy X-Frame-Options X-Content-Type-Options Referrer-Policy Permissions-Policy; do
  grep -qi "^$name:" "$work/headers" || fail "security header $name is missing"
done
pass "security headers are sent"
code="$(curl -sS -o /dev/null -w '%{http_code}' "$base/reports/some/deep/link")"
[ "$code" = "200" ] || fail "a deep link returned $code instead of the app"
pass "deep links load the app"

# 3. Plain HTTP is sent to HTTPS (only checked for an https address).
case "$base" in
  https://*)
    code="$(curl -sS -o /dev/null -w '%{http_code}' "http://${base#https://}/")"
    case "$code" in 301|302|307|308) pass "http redirects to https ($code)";;
      *) fail "http answered $code instead of redirecting to https";; esac
    ;;
esac

# 4. Private data needs a session.
code="$(curl -sS -o /dev/null -w '%{http_code}' "$base/api/transactions")"
[ "$code" = "401" ] || [ "$code" = "403" ] || fail "transactions answered $code without signing in"
pass "transactions are refused without signing in ($code)"

# 5. The database answers. Signing in looks the email up in the database,
#    so a made up address must get a clean 401, not a server error.
jar="$work/cookies"
csrf="$(curl -fsS -c "$jar" "$base/api/auth/csrf" | jq -er .token)"
email="smoke-$(date +%s)-$RANDOM@example.test"
password="$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"
code="$(curl -sS -o "$work/signin.json" -w '%{http_code}' -b "$jar" -c "$jar" \
  -H "X-CSRF-TOKEN: $csrf" -H 'Content-Type: application/json' \
  -d "$(jq -cn --arg e "$email" --arg p "$password" '{email:$e,password:$p}')" \
  "$base/api/auth/signin")"
[ "$code" = "401" ] || { cat "$work/signin.json" >&2; fail "sign in with an unknown account answered $code instead of 401"; }
pass "database answers (unknown account refused with 401)"

echo "All smoke checks passed for $base"
