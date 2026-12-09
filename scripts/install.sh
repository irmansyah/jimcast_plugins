#!/usr/bin/env bash
# jimcast-plugins/scripts/install.sh [repo flags] [target flags] [build flags] <plugin>... | --all
#
# Builds a plugin and copies it to <home>/plugins/<package name>/, and seeds its config
# directory to <home>/plugin-data/<package name>/<config dir>/ (existing files are kept).
#
# <plugin> is one of:
#   pomodoro               folder name, looked up in plugins/ and examples/ of the selected repos
#   community:pomodoro     folder name, looked up only in that repo (main|community|internal)
#   plugins/pomodoro       path relative to a selected repo root
#   ./my-plugin, /abs/dir  any directory containing a package.json
#
# Repo (where to look for plugins; repeatable, results are searched in the order given):
#   --main                 jimcast-plugins                (default when no repo flag is given)
#   --community            jimcast-plugins-community
#   --internal             jimcast-plugins-internal
#   --repo <name|path>     main | community | internal | all | <path to a repo root>
#   Sibling repos are expected next to this one (../jimcast-plugins-community, ...).
#   Override the parent directory with JIMCAST_REPOS_DIR.
#
# Target (where to install):
#   --prod           install into ~/.jimcast                      (default)
#   --dev            install into <jimcast-core>/.jimcast.dev
#   --home <path>    install into an arbitrary jimcast home
#
# Build:
#   --release        run `pnpm build`                              (default)
#   --debug          run `pnpm build:dev` if the plugin defines it, otherwise
#                    `pnpm build` with NODE_ENV=development
#   --no-build       skip the build, copy the existing dist/
#
# Other:
#   --all            install every plugin in plugins/ of the selected repos
#   -h, --help       show this help
#
# Home resolution (first match wins):
#   1. --home <path>
#   2. --dev  -> $JIMCAST_CORE_HOME/.jimcast.dev   (JIMCAST_CORE_HOME defaults to ../jimcast-core)
#      --prod -> ~/.jimcast
#   3. no target flag -> $JIMCAST_HOME if set and non-empty, else ~/.jimcast
# Then these override single roots:
#   JIMCAST_PLUGINS_DIR      plugin install root (default: <home>/plugins)
#   JIMCAST_PLUGIN_DATA_DIR  plugin data root    (default: <home>/plugin-data)
#
# Plugin flavors are auto-detected:
#   - react:   has vite.config.ts (webview UI)   -> dist/ (+ optional dist-backend/)
#   - native:  has tsdown.config.ts, no webview  -> dist/ only
#   - unknown: neither found; builds anyway and copies whatever dist/ appears
#
# package.json "jimcast" fields:
#   "config": "config"                 directory seeded into plugin-data (never overwrites)
#   "app_config": "app_config.json"    fragment for <home>/config.json, copied into the install
#
# Examples:
#   ./scripts/install.sh pomodoro                          # main repo, prod, release
#   ./scripts/install.sh --internal --dev --debug foo      # internal repo, dev app, debug build
#   ./scripts/install.sh community:bar --dev               # one plugin from community, dev app
#   ./scripts/install.sh --repo all --dev --no-build --all # every plugin of every repo, dev app
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
repos_base="${JIMCAST_REPOS_DIR:-$root/..}"

usage() { sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' >&2; exit "${1:-1}"; }
die()   { echo "error: $*" >&2; exit 1; }

# --- repos ------------------------------------------------------------------------------
repo_dirs=()    # absolute repo roots, in search order
repo_names=()   # matching labels (main|community|internal|<basename>)

add_repo() { # <name|path>
  local spec="$1" label dir
  case "$spec" in
    main|plugins)  label=main;      dir="$root" ;;
    community)     label=community; dir="$repos_base/jimcast-plugins-community" ;;
    internal)      label=internal;  dir="$repos_base/jimcast-plugins-internal" ;;
    all)           add_repo main; add_repo community; add_repo internal; return 0 ;;
    *)             label="$(basename "$spec")"; dir="$spec" ;;
  esac
  [ -d "$dir" ] || die "repo '$spec' not found at '$dir' (set JIMCAST_REPOS_DIR or pass a path)"
  dir="$(cd "$dir" && pwd)"
  local d
  for d in ${repo_dirs[@]+"${repo_dirs[@]}"}; do
    [ "$d" = "$dir" ] && return 0     # already added
  done
  repo_dirs+=("$dir")
  repo_names+=("$label")
}

# --- args -------------------------------------------------------------------------------
mode=""            # dev | prod | "" (unset)
home_arg=""
build=1
debug=0
all=0
targets=()

while [ $# -gt 0 ]; do
  case "$1" in
    --main)       add_repo main ;;
    --community)  add_repo community ;;
    --internal)   add_repo internal ;;
    --repo)       [ $# -ge 2 ] || die "--repo needs a name or path"; add_repo "$2"; shift ;;
    --repo=*)     add_repo "${1#--repo=}" ;;
    --dev)        mode=dev ;;
    --prod)       mode=prod ;;
    --home)       [ $# -ge 2 ] || die "--home needs a path"; home_arg="$2"; shift ;;
    --home=*)     home_arg="${1#--home=}" ;;
    --debug)      debug=1 ;;
    --release)    debug=0 ;;
    --no-build)   build=0 ;;
    --all)        all=1 ;;
    -h|--help)    usage 0 ;;
    -*)           echo "unknown flag: $1" >&2; usage 1 ;;
    *)            targets+=("$1") ;;
  esac
  shift
done

# default repo: the one this script lives in
[ ${#repo_dirs[@]} -gt 0 ] || add_repo main

if [ "$all" = 1 ]; then
  [ ${#targets[@]} -eq 0 ] || die "--all cannot be combined with plugin names"
elif [ ${#targets[@]} -eq 0 ]; then
  usage 1
fi

# --- resolve the jimcast home -----------------------------------------------------------
if [ -n "$home_arg" ]; then
  jimcast_home="$home_arg"
  mode_label="custom"
elif [ "$mode" = dev ]; then
  core_home="${JIMCAST_CORE_HOME:-$repos_base/jimcast-core}"
  [ -d "$core_home" ] || die "jimcast-core not found at '$core_home' (set JIMCAST_CORE_HOME)"
  core_home="$(cd "$core_home" && pwd)"
  jimcast_home="$core_home/.jimcast.dev"
  mode_label="dev"
elif [ "$mode" = prod ]; then
  jimcast_home="$HOME/.jimcast"
  mode_label="prod"
else
  jimcast_home="${JIMCAST_HOME:-$HOME/.jimcast}"   # empty counts as unset, like the app
  mode_label="env"
fi

dest_root="${JIMCAST_PLUGINS_DIR:-$jimcast_home/plugins}"
data_root="${JIMCAST_PLUGIN_DATA_DIR:-$jimcast_home/plugin-data}"

# --- helpers ----------------------------------------------------------------------------
# Read a value from a package.json without interpolating paths into code.
pkg_get() { # <package.json> <js expression on p>
  node -e 'const p=require(process.argv[1]); const v=('"$2"'); process.stdout.write(v==null?"":String(v))' "$1"
}

# Echo the absolute plugin folder for <name|repo:name|path>, or fail.
# Also sets resolved_repo (label of the repo it came from, "" for a direct path).
resolved_repo=""
resolve() {
  local a="${1%/}" only="" i base
  resolved_repo=""

  case "$a" in
    main:*|community:*|internal:*) only="${a%%:*}"; a="${a#*:}" ;;
  esac

  # direct directory path (only when no repo prefix was given)
  if [ -z "$only" ] && [ -d "$a" ]; then (cd "$a" && pwd); return 0; fi

  for i in "${!repo_dirs[@]}"; do
    [ -z "$only" ] || [ "${repo_names[$i]}" = "$only" ] || continue
    if [ -d "${repo_dirs[$i]}/$a" ] && [ -f "${repo_dirs[$i]}/$a/package.json" ]; then
      resolved_repo="${repo_names[$i]}"; (cd "${repo_dirs[$i]}/$a" && pwd); return 0
    fi
    for base in plugins examples; do
      if [ -d "${repo_dirs[$i]}/$base/$a" ]; then
        resolved_repo="${repo_names[$i]}"; (cd "${repo_dirs[$i]}/$base/$a" && pwd); return 0
      fi
    done
  done

  if [ -n "$only" ]; then
    # prefix given but the repo was not selected: try it anyway if it is a known repo
    local tmp_dir
    case "$only" in
      main)      tmp_dir="$root" ;;
      community) tmp_dir="$repos_base/jimcast-plugins-community" ;;
      internal)  tmp_dir="$repos_base/jimcast-plugins-internal" ;;
    esac
    for base in plugins examples; do
      if [ -d "$tmp_dir/$base/$a" ]; then
        resolved_repo="$only"; (cd "$tmp_dir/$base/$a" && pwd); return 0
      fi
    done
  fi
  return 1
}

# Mirror a directory (deletes files that no longer exist in the source).
sync_dir() {
  if command -v rsync >/dev/null 2>&1; then
    rsync -a --delete "$1/" "$2/"
  else
    rm -rf "$2"; mkdir -p "$2"; cp -R "$1/." "$2/"
  fi
}

# --- install one plugin ------------------------------------------------------------------
install_plugin() {
  local target="$1" src name dst data_dst app_cfg cfg_dir kind
  src="$(resolve "$target")" || die "plugin '$target' not found in: ${repo_names[*]} (looked in plugins/ and examples/)"
  [ -f "$src/package.json" ] || die "$src has no package.json"

  # The installed folder must equal the package name: core routes widget ids on it.
  name="$(pkg_get "$src/package.json" 'p.name')"
  [ -n "$name" ] || die "$src/package.json has no name"
  dst="$dest_root/$name"
  data_dst="$data_root/$name"

  # package.json "jimcast.app_config"
  app_cfg="$(pkg_get "$src/package.json" 'p.jimcast && p.jimcast.app_config')"
  if [ -n "$app_cfg" ]; then
    case "$app_cfg" in
      */*|*..*) die "jimcast.app_config must be a plain file name in the plugin folder, got '$app_cfg'" ;;
    esac
    [ -f "$src/$app_cfg" ] || die "package.json declares app_config '$app_cfg' but $src/$app_cfg does not exist"
    node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$src/$app_cfg" 2>/dev/null \
      || die "$app_cfg is not valid JSON"
  fi

  # package.json "jimcast.config"
  cfg_dir="$(pkg_get "$src/package.json" 'p.jimcast && p.jimcast.config')"
  if [ -n "$cfg_dir" ]; then
    case "$cfg_dir" in
      .|*/*|*..*) die "jimcast.config must be a plain directory name in the plugin folder, got '$cfg_dir'" ;;
    esac
    [ -d "$src/$cfg_dir" ] || die "package.json declares config dir '$cfg_dir' but $src/$cfg_dir does not exist"
  fi

  # detect plugin type
  if   [ -f "$src/vite.config.ts" ];   then kind="react"
  elif [ -f "$src/tsdown.config.ts" ]; then kind="native"
  else
    echo "warning: could not detect plugin type for '$name' (no vite.config.ts or tsdown.config.ts), building anyway" >&2
    kind="unknown"
  fi
  echo "==> $name (detected: $kind${resolved_repo:+, repo: $resolved_repo})"

  # build
  if [ "$build" = 1 ]; then
    if [ "$debug" = 1 ]; then
      if [ -n "$(pkg_get "$src/package.json" 'p.scripts && p.scripts["build:dev"]')" ]; then
        echo "    build: pnpm build:dev"
        pnpm --dir "$src" build:dev
      else
        echo "    build: pnpm build (NODE_ENV=development; no build:dev script)"
        NODE_ENV=development pnpm --dir "$src" build
      fi
    else
      echo "    build: pnpm build"
      pnpm --dir "$src" build
    fi
  else
    echo "    build: skipped"
  fi

  mkdir -p "$dst" "$data_dst"

  # frontend / build output
  if [ -d "$src/dist" ]; then
    sync_dir "$src/dist" "$dst/dist"
  else
    echo "warning: no dist/ produced for '$name'" >&2
  fi

  # backend process entry (react plugins, if present)
  if [ -d "$src/dist-backend" ]; then
    sync_dir "$src/dist-backend" "$dst/dist-backend"
  else
    rm -rf "$dst/dist-backend"
  fi

  # metadata files
  cp "$src/package.json" "$dst/package.json"
  if [ -f "$src/manifest.json" ]; then cp "$src/manifest.json" "$dst/manifest.json"; fi

  # app config (a stale copy is removed when it is no longer declared)
  if [ -n "$app_cfg" ]; then
    cp "$src/$app_cfg" "$dst/$app_cfg"
  else
    rm -f "$dst/app_config.json"
  fi

  # plugin config dir: seed file by file, never overwrite existing files
  local seeded=0 kept=0 cfg_src cfg_dst="" f rel
  if [ -n "$cfg_dir" ]; then
    cfg_src="$src/$cfg_dir"
    cfg_dst="$data_dst/$cfg_dir"
    mkdir -p "$cfg_dst"
    while IFS= read -r -d '' f; do
      rel="${f#"$cfg_src"/}"
      if [ -e "$cfg_dst/$rel" ]; then
        kept=$((kept + 1))
      else
        mkdir -p "$(dirname "$cfg_dst/$rel")"
        cp "$f" "$cfg_dst/$rel"
        seeded=$((seeded + 1))
      fi
    done < <(find "$cfg_src" -type f ! -name '.DS_Store' -print0)
  fi

  echo "==> installed '$name' ($kind) -> $dst  (reload jimcast-core)"
  if [ -n "$cfg_dir" ]; then
    echo "    config: $cfg_dst  (seeded $seeded, kept $kept existing)"
  fi
  if [ -n "$app_cfg" ]; then
    echo "    app config: $dst/$app_cfg  (merge it into $jimcast_home/config.json if it is not applied automatically)"
  fi
}

# --- run ----------------------------------------------------------------------------------
if [ "$all" = 1 ]; then
  for r in "${repo_dirs[@]}"; do
    for d in "$r"/plugins/*/; do
      [ -f "$d/package.json" ] && targets+=("$d")
    done
  done
  [ ${#targets[@]} -gt 0 ] || die "no plugins found in: ${repo_dirs[*]}"
fi

build_label="release"; [ "$debug" = 1 ] && build_label="debug"
[ "$build" = 0 ] && build_label="no build"
echo "==> target: $mode_label  home: $jimcast_home  ($build_label)"
echo "    repos:   ${repo_names[*]}"
echo "    plugins: $dest_root"
echo "    data:    $data_root"

failed=()
for t in "${targets[@]}"; do
  # subshell so a failure (die/exit/set -e) in one plugin doesn't kill the whole --all run
  if ! (install_plugin "$t"); then
    failed+=("$t")
  fi
done

if [ ${#failed[@]} -gt 0 ]; then
  echo "==> failed: ${failed[*]}" >&2
  exit 1
fi
