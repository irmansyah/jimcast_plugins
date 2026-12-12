#!/bin/sh
# Concatenate the plugin reference docs + the widget-gallery source into ONE file to paste into an LLM.
# Usage: ./scripts/build-llm-bundle.sh [out.md] [extra-plugin-dir ...]   (default out: ./llm-bundle.md)
# Extra plugin dirs are appended as additional complete sources.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=${1:-"$ROOT/llm-bundle.md"}
[ $# -gt 0 ] && shift
EXTRAS="$*"
REF="$ROOT/skills/jimcast-plugin/references"
PLUGIN="$ROOT/plugins/widget-gallery"

emit_src() {  # emit_src <dir> <label>
  d=$1; label=$2
  echo "# Plugin source: $label"; echo
  for f in package.json tsconfig.json tsdown.config.ts src/*.ts README.md; do
    [ -f "$d/$f" ] || continue
    case "$f" in *.json) lang=json ;; *.ts) lang=ts ;; *) lang=md ;; esac
    printf '### %s/%s\n\n```%s\n' "$label" "$f" "$lang"
    cat "$d/$f"
    printf '```\n\n'
  done
}

{
  echo "# Jimcast plugin authoring bundle"
  echo
  echo "Rules and mental model, API and content-type reference, recipes, quirks, one complete plugin source, then the task template."
  echo
  # SKILL.md without its front matter
  awk 'BEGIN{c=0} /^---$/ && c<2 {c++; next} c>=2' "$ROOT/skills/jimcast-plugin/SKILL.md"
  printf '\n---\n\n'
  for f in widget-api content-types widget-examples shell-patterns cli-and-keys advanced-patterns core-quirks porting-from-core checklist; do
    cat "$REF/$f.md"; printf '\n\n---\n\n'
  done
  emit_src "$PLUGIN" "widget-gallery"
  for d in $EXTRAS; do emit_src "$d" "$(basename "$d")"; done
  echo "---"; echo
  cat "$REF/new-plugin-prompt.md"
} > "$OUT"
echo "wrote $OUT ($(wc -c < "$OUT" | tr -d ' ') bytes)"
