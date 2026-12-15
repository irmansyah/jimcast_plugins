# AGENTS.md

Monorepo of **jimcast plugins** (TypeScript, `@jimcast/sdk`). Read this first, then the skill.

## Skill (read before writing any plugin code)

`skills/jimcast-plugin/SKILL.md`  → rules, mental model, fast path.
References in `skills/jimcast-plugin/references/` (widget API, content types, shell patterns, CLI/keys, core quirks).

## Repo map

```
plugins/<name>/        real plugins (package name: jim-<name>)
  src/index.ts           createWidget + definePlugin + bootstrapPlugin
  src/render.ts          the view (WidgetContent tree)
  src/shell.ts           shell scripts + state reads (pluginDataFile() -> ~/.jimcast/plugin-data/<plugin id>/)
  src/commands.ts        CLI commands (+ key actions)
plugins/widget-gallery    complete plugin to copy: tabs, tiles, timer, layout, CLI, keys
skills/jimcast-plugin/references/   API, content types, recipes, quirks, checklist
(jimcast-sdk) templates/plugin_starter   scaffold source (tokens __NAME__ / __SHORT__)
scripts/                 new-plugin.sh, install.sh, install-all.sh, import-plugin.sh
docs/                    getting-started, architecture, plugin-catalog, core-changes
skills/jimcast-plugin/   the AI skill
```

## Commands

```bash
./scripts/link-skills.sh                # once, for Claude Code: .claude/skills -> ../skills
pnpm install                          # needs ../jimcast-sdk checked out next to this repo
pnpm typecheck                        # all plugins
pnpm build                            # all plugins -> plugins/*/dist/index.mjs
./scripts/new-plugin.sh <name>        # scaffold plugins/<name>
./scripts/install.sh <name|path>      # build + copy to ~/.jimcast/plugins/ (native or react, auto-detected)
./scripts/install.sh --all            # every plugin in plugins/   (flags: --no-build)
# env JIMCAST_PLUGINS_DIR overrides the destination; scripts/sync-plugin.sh is an alias
```

## Dev and prod

Each app has its own **home**: `~/.jimcast` (prod) or any other directory (a test app, e.g. `jimcast-core/.jimcast.dev`). The SDK paths (`pluginDataDir()`, `pluginDataFile()`, `pluginConfigFile()`) follow the home of the app that runs the plugin, so a plugin under test never touches prod data. Never hardcode `~/.jimcast` in plugin code.

```bash
./scripts/install.sh --dev  <name|path>   # into <jimcast-core>/.jimcast.dev (the test app)
./scripts/install.sh --prod <name|path>   # into ~/.jimcast (the real app)
./scripts/install.sh --home <dir> <name>  # into any other home
```

Drive the test app from the CLI with `JIMCAST_HOME=<that home> jimcast ...` (see `jimcast doctor`). Do not export `JIMCAST_HOME` globally.

## Conventions

- One folder = one plugin. Keep plugins self-contained; no cross-plugin imports.
- Item ids start with `ext…`; CLI spec ids start with `x`. Never reuse core's names.
- State only via `pluginDataFile()` / `pluginDataDir()` (~/.jimcast/plugin-data/<plugin id>/) or `ctx.storage`. Shell values go through `shq()`.
- Colors from `ctx.host.theme.colors` with fallbacks.
- Every plugin README has: install, panel entry JSON, CLI examples.
- Adding a plugin = new folder + a row in `README.md` and `docs/plugin-catalog.md`.

## Do not

- Do not use browser APIs or React: widgets return data trees, not DOM.
- Do not keep state in memory between renders.
- Do not `rm` user files; move to Trash.
- Do not claim something works without running `pnpm typecheck`; say what is unverified.
