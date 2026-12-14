#!/bin/bash
# Xcode Cloud runs this right after cloning, before it resolves Swift packages and builds.
#
# The iOS project is the web app inside a native shell: its Capacitor plugins are Swift packages inside
# node_modules (CapApp-SPM/Package.swift points there), and the web app itself is copied into
# App/App/public by `cap sync`. Neither is in git, so a clean clone has to install and build them first,
# the same as `pnpm native:sync` does on a Mac.
#
# The production settings live in .env.production.local on the Mac that builds by hand, which git
# ignores. Here they come from the workflow's environment variables instead (App Store Connect → Xcode
# Cloud → Manage Workflows → the workflow → Environment → Environment Variables): VITE_SUPABASE_URL,
# VITE_SUPABASE_PUBLISHABLE_KEY, VITE_APP_URL and VITE_REVIEW_EMAIL. Vite reads VITE_* variables from the
# environment as well as from .env files.
set -euo pipefail

REPO="${CI_PRIMARY_REPOSITORY_PATH:-$(cd "$(dirname "$0")/../../.." && pwd)}"
cd "$REPO"

missing=()
for name in VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY VITE_APP_URL VITE_REVIEW_EMAIL; do
  [ -n "${!name:-}" ] || missing+=("$name")
done
if [ ${#missing[@]} -gt 0 ]; then
  echo "error: set these in the Xcode Cloud workflow's environment variables: ${missing[*]}" >&2
  echo "       (the same values as .env.production.local; see ios/App/ci_scripts/ci_post_clone.sh)" >&2
  exit 1
fi

# Xcode Cloud's machines have Homebrew but no Node.
export HOMEBREW_NO_INSTALL_CLEANUP=1 HOMEBREW_NO_AUTO_UPDATE=1
command -v node >/dev/null || brew install node
# The version that wrote pnpm-lock.yaml.
command -v pnpm >/dev/null || npm install --global pnpm@10.6.2

pnpm install --frozen-lockfile
NATIVE_BUILD=1 pnpm build
pnpm exec cap sync ios
