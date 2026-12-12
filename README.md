# jimcast-plugins

**Extend your command bar in ~100 lines of TypeScript. Or ask your AI to do it.**

A monorepo of plugins for [jimcast](https://github.com/<your-org>/jimcast-core), the keyboard-first
launcher for macOS, plus a **skill** and a ready-to-paste **LLM bundle** that teach Claude Code, Cursor, Codex and friends
how to write new plugins correctly on the first try.

| Plugin | What it does | Plugin id |
|---|---|---|
| [`aiagents`](./plugins/aiagents) | AI agents feed with tabs | `com.jimcast.plugins.aiagents` |
| [`calculator`](./plugins/calculator) | Calculator | `com.jimcast.plugins.calculator` |
| [`calendar`](./plugins/calendar) | Five-day calendar strip with today's tasks, with CLI | `com.jimcast.plugins.calendar` |
| [`clipboard-history`](./plugins/clipboard-history) | Clipboard history | `com.jimcast.plugins.clipboard-history` |
| [`color-picker`](./plugins/color-picker) | Generated spectrum, built-in schemes and saved profiles, click to copy hex, with CLI | `com.jimcast.plugins.color-picker` |
| [`emoji-picker`](./plugins/emoji-picker) | Category tabs, Recent, click to copy, with CLI | `com.jimcast.plugins.emoji-picker` |
| [`finder`](./plugins/finder) | Keyboard file browser: marks, copy/cut/paste, zip, trash | `com.jimcast.plugins.finder` |
| [`git-branches`](./plugins/git-branches) | Git branches | `com.jimcast.plugins.git-branches` |
| [`git-log`](./plugins/git-log) | Git log | `com.jimcast.plugins.git-log` |
| [`jtop`](./plugins/jtop) | jtop | `com.jimcast.plugins.jtop` |
| [`notes`](./plugins/notes) | Markdown notes: configurable folders as tabs, new note, clipboard capture | `com.jimcast.plugins.notes` |
| [`pomodoro`](./plugins/pomodoro) | Focus / break countdown, progress bar, notifications, with CLI | `com.jimcast.plugins.pomodoro` |
| [`restapi`](./plugins/restapi) | Run REST requests from JSON configs | `com.jimcast.plugins.restapi` |
| [`team-presence`](./plugins/team-presence) | Team presence | `com.jimcast.plugins.team-presence` |
| [`widget-gallery`](./plugins/widget-gallery) | Every common widget pattern in one plugin: tabs, tiles, timer, layout, CLI and keys | `com.jimcast.plugins.widget-gallery` |

<!-- TODO: add a GIF per plugin: docs/media/pomodoro.gif etc. -->

## Install in 30 seconds

```bash
git clone https://github.com/<your-org>/jimcast-sdk.git       # sibling checkout, until the SDK is on npm
git clone https://github.com/<your-org>/jimcast-plugins.git
cd jimcast-plugins
chmod +x scripts/*.sh                  # only needed if your unzip dropped the exec bits
pnpm install
./scripts/install.sh pomodoro          # folder name under plugins/; or: ./scripts/install.sh --all
```

Fully quit and relaunch jimcast-core, then give the plugin an alias in `config.json`:

```json
"widgets": {
  "pomodoro": { "use": "com.jimcast.plugins.pomodoro" }
}
```

and add it as a panel in `config_section.json`:

```json
{ "id": "pomodoro", "label": "Pomodoro", "kind": "external-component" }
```

Drive it from the terminal with the alias (or the full plugin id):

```bash
jimcast widget command pomodoro toggle
jimcast widget command calendar add "ship it"
```

`install.sh` options: `--dev` (install into `<jimcast-core>/.jimcast.dev`), `--no-build`, `--debug`, `--all`,
`--community` / `--internal` / `--repo <name|path>` (other plugin repos), `community:<name>` (one plugin from one repo).
A plugin's `config/` folder is seeded into `<home>/plugin-data/<plugin id>/config/` and never overwrites existing files.

## Write your own with AI

This repo ships a skill at [`skills/jimcast-plugin`](skills/jimcast-plugin/SKILL.md) and builds a single-file bundle of all the docs plus a complete example plugin:

```bash
./scripts/link-skills.sh                          # once: lets Claude Code find the skill (.claude/skills -> ../skills)
./scripts/build-llm-bundle.sh llm-bundle.md       # one file to paste into any chat LLM
```

Other agents (Cursor, Codex, Copilot…): point them at [`AGENTS.md`](AGENTS.md) or [`llms.txt`](llms.txt). Then ask, using the
template in [`references/new-plugin-prompt.md`](skills/jimcast-plugin/references/new-plugin-prompt.md):

> Make a jimcast plugin called `docker` that lists running containers, with a button to stop each one
> and a CLI `docker stop <name>`.

The skill gives the agent the mental model, the sharp edges we already hit, and complete plugins to copy.

## Write your own by hand

```bash
./scripts/new-plugin.sh my-timer     # scaffolds a folder under plugins/
./scripts/install.sh my-timer
```

Set the `package.json` `name` to a reverse-DNS id (`com.jimcast.plugins.my-timer`). You never write an id for the main widget;
item ids just start with an `ext…` prefix of your own (never `fm`, `cp`, `em`, `cal-`, `pomodoro`, which core owns).

The smallest possible plugin (needs `"jimcast": { "capabilities": ["shell"] }` in `package.json` because it calls `ctx.exec`):

```ts
import { createWidget, definePlugin } from "@jimcast/sdk";
import { bootstrapPlugin } from "@jimcast/sdk/runtime";

export const hello = createWidget({
  section: { title: "Hello" },
  render: async (ctx) => ({
    type: "list",
    datas: [{
      id: "exthello-say", pinned: true,
      attribute: { label1: "Say hello 👋" },
      action: {
        run: async () => { await ctx.exec(`osascript -e 'display notification "Hi" with title "jimcast"'`); },
        then: "dismiss",
      },
    }],
  }),
});

export const plugin = definePlugin({ description: "Hello", widgets: [hello] });
export default plugin;
bootstrapPlugin(plugin);
```

## How it works

```
 jimcast-core ──render_widget──▶ your plugin (Node) ──▶ returns a data tree (list / grid / progress …)
      ▲                                   │
      └── click / Enter ── action id ─────┘  runs your shell script, then re-renders
```

- **Widgets are data, not HTML.** No framework, no DOM, native look and keyboard navigation for free.
- **One id.** The plugin id (`package.json` `name`) is the id of the main widget, the CLI and the keys. Extra widgets are `<plugin id>.<local id>`. The CLI is addressed by the plugin id or a catalog alias.
- **Stateless.** State lives in plain files under `~/.jimcast/plugin-data/<plugin id>/`, built only with `pluginDataDir()` / `pluginDataFile(name)` from the SDK (or in `ctx.storage` for pure UI state), so it is inspectable and scriptable.
- **Every widget gets a CLI.** `jimcast widget command <alias> …` drives the same actions as a click.

## Reference

Everything an author (or an LLM) needs, in [`skills/jimcast-plugin/references`](skills/jimcast-plugin/references):
`widget-api` (SDK, manifest, install, project files) · `content-types` (what each widget type renders) · `widget-examples` (recipes) ·
`shell-patterns` · `cli-and-keys` · `advanced-patterns` · `core-quirks` · `porting-from-core` · `checklist` · `new-plugin-prompt`.
More: [docs/getting-started.md](docs/getting-started.md), [docs/architecture.md](docs/architecture.md), [docs/plugin-catalog.md](docs/plugin-catalog.md).

## Plugin ideas (good first PRs)

clipboard history · weather · docker containers · git branches · now-playing + media keys · port killer ·
kubectl contexts · world clock · unit/currency converter · password-store picker · Homebrew updates · GitHub notifications

## Status

`repeat` (auto-refresh, used by `pomodoro`, `aiagents`, `calendar` and `notes`) needs a small core change: see
[docs/core-changes.md](docs/core-changes.md). `pnpm typecheck` is the source of truth.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). New plugin = one folder under `plugins/`, one row in this table and in `docs/plugin-catalog.md`.

MIT
