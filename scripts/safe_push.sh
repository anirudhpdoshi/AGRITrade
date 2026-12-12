#!/usr/bin/env bash
# safe_push.sh "<commit message>" FILE...  — commit the listed data files and push them to the current branch,
# surviving another run that pushed in the meantime (Dec 11 2026: two desk refreshes overlapped, the second hit a
# rebase conflict in data.json and its whole refresh was lost).
#   · re-fetches and rebases up to 5 times; a JSON file that conflicts is merged key by key (scripts/json_merge3.py:
#     a value only one run changed is kept, a value both changed takes this run's newer reading)
#   · any other conflict aborts cleanly and fails the step, so nothing half-merged is ever pushed
# Exit 0 = pushed (or nothing to commit); non-zero = not pushed.
set -uo pipefail
msg="$1"; shift
here="$(cd "$(dirname "$0")" && pwd)"
br="${GITHUB_REF_NAME:-$(git rev-parse --abbrev-ref HEAD)}"
for f in "$@"; do [ -e "$f" ] && git add -- "$f"; done   # one missing file must not stop the others
if git diff --cached --quiet; then echo "No data changes."; exit 0; fi
git commit -q -m "$msg" || exit 1
for attempt in 1 2 3 4 5; do
  git fetch -q origin "$br" || { sleep $((attempt * 5)); continue; }
  if ! git rebase -q --autostash "origin/$br" >/dev/null 2>&1; then
    ok=1
    for f in $(git diff --name-only --diff-filter=U); do
      case "$f" in
        *.json)
          tmp=$(mktemp -d)
          git show ":1:$f" > "$tmp/base" && git show ":2:$f" > "$tmp/theirs" && git show ":3:$f" > "$tmp/mine" \
            && python3 "$here/json_merge3.py" "$tmp/base" "$tmp/theirs" "$tmp/mine" > "$tmp/out" \
            && cp "$tmp/out" "$f" && git add -- "$f" && echo "merged concurrent changes in $f" || ok=0
          rm -rf "$tmp" ;;
        *) echo "::warning::conflict in $f is not a JSON data file — not merging"; ok=0 ;;
      esac
    done
    if [ "$ok" = 1 ] && GIT_EDITOR=true git rebase --continue >/dev/null 2>&1; then :; else
      git rebase --abort >/dev/null 2>&1 || true
      echo "::error::could not merge with the newer commit on $br"; exit 1
    fi
  fi
  if git push -q origin "HEAD:$br"; then echo "pushed $(git rev-parse --short HEAD) to $br (attempt $attempt)"; exit 0; fi
  echo "push rejected (another run pushed first) — retrying"; sleep $((attempt * 3))
done
echo "::error::push to $br failed after 5 attempts"; exit 1
