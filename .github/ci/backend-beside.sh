#!/usr/bin/env bash
#
# Puts the backend's source beside this checkout, at ../backend, where a laptop has it: the two repositories
# are cloned side by side, as backend/ and frontend/ (README.md, Setup).
#
# Several specs read it there, so that the two halves cannot drift (invariant §7): the OpenAPI document the
# API client is checked against, and the backend's constants the screens mirror — the office time zone, the
# activation code, the product catalog, template names, the production template, the permission catalog. A
# CI checkout of this repository alone has none of it, and its first run of Phase 18.4 failed six spec files
# on ENOENT (2026-10-23).
#
# Read-only, over SSH, with a deploy key of the backend repository: GITHUB_TOKEN reads this repository and
# nothing else. github.com's host keys come from api.github.com/meta, over TLS, rather than from a first
# connection's say-so. The key is written to a file only for the clone and removed with it.
#
# Which branch: a pull request's own branch where the backend has one — a release PR's development, or a
# branch of the same name opened beside this one — and otherwise the branch it merges into; a push, the
# branch it was pushed to.
#
#   BACKEND_DEPLOY_KEY   the deploy key's private half (a repository secret, and a Dependabot one)
#   BACKEND_REPOSITORY   owner/name of the backend repository
#   HEAD_REF             a pull request's branch; empty for a push
#   BASE_REF             the branch a pull request merges into, or the branch pushed to
#
#   .github/ci/backend-beside.sh
set -euo pipefail

# On a laptop ../backend is the developer's own clone, and this would put another in its way.
if [ "${GITHUB_ACTIONS:-}" != true ]; then
  echo "backend-beside.sh runs in GitHub Actions only: here ../backend is already your clone." >&2
  exit 1
fi
: "${BACKEND_REPOSITORY:?owner/name of the backend repository}"
: "${BASE_REF:?the branch this run is for}"
if [ -z "${BACKEND_DEPLOY_KEY:-}" ]; then
  echo "::error::BACKEND_DEPLOY_KEY is not set. Specs read the backend's OpenAPI document and constants," \
    "and this key is how CI reads them: README.md, CI, says how to make one."
  exit 1
fi

work=${RUNNER_TEMP:-$(mktemp -d)}/backend-access
rm -rf "$work"
mkdir -m 700 "$work"
trap 'rm -rf "$work"' EXIT

printf '%s\n' "$BACKEND_DEPLOY_KEY" >"$work/key"
chmod 600 "$work/key"
# github.com's SSH host keys, **asked with this job's own token** (2026-11-17): an anonymous call to api.github.com is
# limited per address, a hosted runner shares its address with other repositories' jobs, and a spent limit answers 403,
# which `curl --retry` alone does not retry — the backend's coverage job failed so, on a JSON decode of nothing. With the
# token the limit is this repository's own; 403 and 429 are retried as well, should a limit be met anyway.
auth=()
if [ -n "${GITHUB_TOKEN:-}" ]; then auth=(-H "Authorization: Bearer $GITHUB_TOKEN"); fi
if ! meta=$(curl -fsS --retry 5 --retry-all-errors --retry-delay 10 ${auth[@]+"${auth[@]}"} https://api.github.com/meta); then
  echo "::error::Could not read github.com's SSH host keys from api.github.com/meta (a rate limit or an outage). Re-run the job."
  exit 1
fi
python3 -c 'import json, sys; [print("github.com", k) for k in json.load(sys.stdin)["ssh_keys"]]' <<<"$meta" >"$work/known_hosts"
export GIT_SSH_COMMAND="ssh -i $work/key -o IdentitiesOnly=yes -o UserKnownHostsFile=$work/known_hosts -o StrictHostKeyChecking=yes"

url="git@github.com:${BACKEND_REPOSITORY}.git"
ref=$BASE_REF
if [ -n "${HEAD_REF:-}" ] && git ls-remote --exit-code --heads "$url" "$HEAD_REF" >/dev/null; then
  ref=$HEAD_REF
fi

# The top level (openapi.json among it) and src/; nothing the specs do not read.
checkout=$(cd .. && pwd)/backend
rm -rf "$checkout"
git clone --quiet --depth 1 --filter=blob:none --sparse --branch "$ref" "$url" "$checkout"
git -C "$checkout" sparse-checkout set src
echo "../backend: ${BACKEND_REPOSITORY}@${ref} ($(git -C "$checkout" rev-parse --short HEAD))"
