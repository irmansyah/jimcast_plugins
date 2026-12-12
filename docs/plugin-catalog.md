# Plugin catalog

The plugin id is the `package.json` `name`, the install folder under `~/.jimcast/plugins/`, the id of the plugin's main widget and its CLI/keys id. Extra widgets are `<plugin id>.<local id>`. Plugin state lives in `~/.jimcast/plugin-data/<plugin id>/`.

| Plugin | Folder | Plugin id | State | Refresh |
|---|---|---|---|---|
| pomodoro | `plugins/pomodoro` | `com.jimcast.plugins.pomodoro` | `plugin-data/<plugin id>/state` (+ `state.pid`) | 1 s |
| aiagents | `plugins/aiagents` | `com.jimcast.plugins.aiagents` | `plugin-data/<plugin id>/` (`tab`, `feed.json`) | 3 s |
| finder | `plugins/finder` | `com.jimcast.plugins.finder` | SDK storage (`~/.jimcast/system/storage/<plugin id>.json`) | none |
| calendar | `plugins/calendar` | `com.jimcast.plugins.calendar` | `plugin-data/<plugin id>/` | 60 s |
| color picker | `plugins/color-picker` | `com.jimcast.plugins.color-picker` | `plugin-data/<plugin id>/` | none |
| emoji picker | `plugins/emoji-picker` | `com.jimcast.plugins.emoji-picker` | `plugin-data/<plugin id>/` | none |
| restapi | `plugins/restapi` | `com.jimcast.plugins.restapi` | `plugin-data/<plugin id>/` (+ seeded `config/`) | none |
| notes | `plugins/notes` | `com.jimcast.plugins.notes` | `plugin-data/<plugin id>/` (`config.json`, `tab`, `sub`) | 30 s |
| widget-gallery | `plugins/widget-gallery` | `com.jimcast.plugins.widget-gallery` | `plugin-data/<plugin id>/` | 1 s |
| calculator | `plugins/calculator` | `com.jimcast.plugins.calculator` | none | none |
| clipboard-history | `plugins/clipboard-history` | `com.jimcast.plugins.clipboard-history` | `plugin-data/<plugin id>/` | 2 s |
| git-branches | `plugins/git-branches` | `com.jimcast.plugins.git-branches` | `plugin-data/<plugin id>/` | none |
| git-log | `plugins/git-log` | `com.jimcast.plugins.git-log` | none | none |
| jtop | `plugins/jtop` | `com.jimcast.plugins.jtop` | `plugin-data/<plugin id>/` (`net`, `sort`, `sel`, `cpu`) | 2 s |
| team-presence | `plugins/team-presence` | `com.jimcast.plugins.team-presence` | `plugin-data/<plugin id>/` | 30 s |

## Install

```bash
./scripts/install.sh pomodoro      # one plugin (folder name)
./scripts/install.sh --all             # everything under plugins/
```

This builds the plugin and copies `dist/` and `package.json` to `~/.jimcast/plugins/<plugin id>/`. Fully quit and relaunch jimcast-core afterwards: plugin processes outlive reloads.

## Config

Place a plugin with a catalog alias in `config.json`, then use the alias in `config_section.json` or on the CLI:

```json
"widgets": {
  "pomodoro": { "use": "com.jimcast.plugins.pomodoro" }
}
```

```bash
jimcast widget command pomodoro toggle
```

## Adding a plugin from another folder

```bash
./scripts/import-plugin.sh ~/path/to/plugin [folder-name]
```

Then rename its `package.json` `name` to a reverse-DNS id (`com.jimcast.plugins.<x>`), follow the conversion checklist, and add its row here and in the root README.
