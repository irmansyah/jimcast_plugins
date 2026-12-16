# plugin-creator

Copy a plugin name, press Enter on **Name**, then **Create**. The plugin is scaffolded in your
workspace with the `jimcast` CLI. Afterwards: copy docs for an LLM, open an agent, install a `-dev`
copy or a real copy, check the data-path rules, or reveal the folder.

Needs only the `jimcast` CLI, no plugins repo checkout.

Config (`config/config.json` in the plugin data dir):
- `workspace`: where plugins are created (default `~/jimcast-workspace`; keep unfinished work here, not in `/tmp`)
- `agent_command`: default `claude`
- `jimcast_bin`: path to the CLI. Empty means: `jimcast` on `PATH`, then the app bundle
  (`/Applications/Jimcast.app/Contents/MacOS/jimcast`), `~/.cargo/bin`, Homebrew, `/usr/local/bin`.
  A dev app has no bundled CLI: point this at your own build.

CLI: `jimcast panel command plugin-creator <status|new|copy-docs|agent|install-dev|install|check> [name]`
