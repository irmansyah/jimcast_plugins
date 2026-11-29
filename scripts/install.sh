#!/usr/bin/env bash
# jimcast-plugins/scripts/install.sh <plugin> [--no-build]      (also: --all)
#
# Builds a plugin and copies it to ~/.jimcast/plugins/<package name>/.
# Seeds the plugin's config directory (package.json "jimcast.config", e.g. "config")
# to ~/.jimcast/plugin-data/<package name>/<config dir>/ without overwriting existing files.
# <plugin> is a folder name (pomodoro), or a path (plugins/pomodoro, examples/hello, ./my-plugin).
# It looks in plugins/ and examples/ of this repo.
#
# Plugin flavors are auto-detected:
#   - react:   has vite.config.ts (webview UI)   -> dist/ (+ optional dist-backend/)
#   - native:  has tsdown.config.ts, no webview  -> dist/ only
#   - unknown: neither found; builds anyway and copies whatever dist/ appears
#
# Config directory: when package.json has "jimcast": { "config": "config" }, every file under
# <plugin>/config/ is copied to <plugin-data>/<package name>/config/ (same relative paths).
# Files that already exist there are kept, so user edits survive reinstalls; new files are added.
#
# App config: when package.json has "jimcast": { "app_config": "app_config.json" }, that file
# (a fragment for ~/.jimcast/config.json, e.g. the widget alias) is copied next to package.json
# in the installed folder, and the installer prints the reminder to merge it.
#
# Env:
#   JIMCAST_PLUGINS_DIR     overrides plugin install root (default: ~/.jimcast/plugins)
#   JIMCAST_PLUGIN_DATA_DIR overrides plugin data root    (default: ~/.jimcast/plugin-data)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
dest_root="${JIMCAST_PLUGINS_DIR:-$HOME/.jimcast/plugins}"
data_root="${JIMCAST_PLUGIN_DATA_DIR:-$HOME/.jimcast/plugin-data}"

usage() { echo "usage: install.sh <plugin|path> [--no-build]   |   install.sh --all" >&2; exit 1; }

# --- args ----------------------------------------------------------------------
build=1; target=""; all=0
for a in "$@"; do
  case "$a" in
    --no-build) build=0 ;;
    --all)      all=1 ;;
    -h|--help)  usage ;;
    -*)         echo "unknown flag: $a" >&2; usage ;;
    *)          [ -z "$target" ] && target="$a" || usage ;;
  esac
done

if [ "$all" = 1 ]; then
  extra=()
  [ "$build" = 0 ] && extra+=(--no-build)
  for d in "$root"/plugins/*/; do
    "$0" "$d" ${extra[@]+"${extra[@]}"}
  done
  exit 0
fi
[ -n "$target" ] || usage

# --- resolve the plugin folder ---------------------------------------------------
resolve() {
  local a="${1%/}"
  if [ -d "$a" ]; then (cd "$a" && pwd); return 0; fi
  if [ -d "$root/$a" ]; then (cd "$root/$a" && pwd); return 0; fi
  for base in plugins examples; do
    if [ -d "$root/$base/$a" ]; then (cd "$root/$base/$a" && pwd); return 0; fi
  done
  return 1
}
src="$(resolve "$target")" || { echo "error: plugin '$target' not found (looked in plugins/ and examples/)" >&2; exit 1; }
[ -f "$src/package.json" ] || { echo "error: $src has no package.json" >&2; exit 1; }

# The installed folder must equal the package name: core routes widget ids on it.
name="$(node -p "require('$src/package.json').name")"
dst="$dest_root/$name"
data_dst="$data_root/$name"

# File named by package.json "jimcast.app_config" (empty when not declared).
app_cfg="$(node -p "require('$src/package.json').jimcast?.app_config ?? ''")"
if [ -n "$app_cfg" ]; then
  case "$app_cfg" in
    */*|*..*) echo "error: jimcast.app_config must be a plain file name in the plugin folder, got '$app_cfg'" >&2; exit 1 ;;
  esac
  [ -f "$src/$app_cfg" ] || { echo "error: package.json declares app_config '$app_cfg' but $src/$app_cfg does not exist" >&2; exit 1; }
  node -e "JSON.parse(require('fs').readFileSync('$src/$app_cfg','utf8'))" 2>/dev/null \
    || { echo "error: $app_cfg is not valid JSON" >&2; exit 1; }
fi

# Directory named by package.json "jimcast.config" (empty when not declared).
cfg_dir="$(node -p "require('$src/package.json').jimcast?.config ?? ''")"
if [ -n "$cfg_dir" ]; then
  case "$cfg_dir" in
    .|*/*|*..*) echo "error: jimcast.config must be a plain directory name in the plugin folder, got '$cfg_dir'" >&2; exit 1 ;;
  esac
  [ -d "$src/$cfg_dir" ] || { echo "error: package.json declares config dir '$cfg_dir' but $src/$cfg_dir does not exist" >&2; exit 1; }
fi

# --- detect plugin type ----------------------------------------------------------
if   [ -f "$src/vite.config.ts" ];   then kind="react"
elif [ -f "$src/tsdown.config.ts" ]; then kind="native"
else
  echo "warning: could not detect plugin type for '$name' (no vite.config.ts or tsdown.config.ts), building anyway" >&2
  kind="unknown"
fi
echo "==> $name (detected: $kind)"

# --- build -------------------------------------------------------------------------
if [ "$build" = 1 ]; then
  pnpm --dir "$src" build
fi

mkdir -p "$dst"
mkdir -p "$data_dst"

# Mirror a directory (deletes files that no longer exist in the source).
# rsync when available, plain cp otherwise.
sync_dir() {
  if command -v rsync >/dev/null 2>&1; then
    rsync -a --delete "$1/" "$2/"
  else
    rm -rf "$2"; mkdir -p "$2"; cp -R "$1/." "$2/"
  fi
}

# --- frontend / build output -------------------------------------------------------
if [ -d "$src/dist" ]; then
  sync_dir "$src/dist" "$dst/dist"
else
  echo "warning: no dist/ produced for '$name'" >&2
fi

# --- metadata files (copy whichever exist) -----------------------------------------
cp "$src/package.json" "$dst/package.json"
for f in manifest.json; do
  if [ -f "$src/$f" ]; then cp "$src/$f" "$dst/$f"; fi
done

# --- plugin config dir (seed file by file, never overwrite existing files) ---------
# Copies <src>/<cfg_dir>/** to <data>/<name>/<cfg_dir>/**, keeping the user's edited files.
seeded_files=0; kept_files=0
cfg_dst=""
if [ -n "$cfg_dir" ]; then
  cfg_src="$src/$cfg_dir"
  cfg_dst="$data_dst/$cfg_dir"
  mkdir -p "$cfg_dst"
  while IFS= read -r -d '' f; do
    rel="${f#"$cfg_src"/}"
    if [ -e "$cfg_dst/$rel" ]; then
      kept_files=$((kept_files + 1))
    else
      mkdir -p "$(dirname "$cfg_dst/$rel")"
      cp "$f" "$cfg_dst/$rel"
      seeded_files=$((seeded_files + 1))
    fi
  done < <(find "$cfg_src" -type f ! -name '.DS_Store' -print0)
fi

# app config declared in package.json (a stale copy is removed when it is no longer declared)
if [ -n "$app_cfg" ]; then
  cp "$src/$app_cfg" "$dst/$app_cfg"
else
  rm -f "$dst/app_config.json"
fi

# --- backend process entry (react plugins, if present) -----------------------------
# Webview-only plugins with no host-communication needs may not have one, but a stub
# backend can still exist with an empty handler map (see jimcast-react-rest).
if [ -d "$src/dist-backend" ]; then
  sync_dir "$src/dist-backend" "$dst/dist-backend"
fi

echo "==> installed '$name' ($kind) -> $dst  (reload jimcast-core)"
if [ -n "$cfg_dir" ]; then
  echo "    config: $cfg_dst  (seeded $seeded_files, kept $kept_files existing)"
fi
if [ -n "$app_cfg" ]; then
  echo "    app config: $dst/$app_cfg  (merge it into ~/.jimcast/config.json if it is not applied automatically)"
fi
