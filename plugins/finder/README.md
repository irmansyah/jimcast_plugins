<!-- README.md -->
# jim-finder

macOS Finder-style column view (up to 2 columns: current folder, then the selected folder's contents or a file preview) with
multi-select marks, copy/cut/paste, zip, Trash (two-step confirm), hidden-file toggle and image thumbnails.
macOS only (`stat -f`, `sips`, `md5 -q`, `open`).

## Install

```bash
jimcast plugin install finder
# or by package id:
jimcast plugin install com.jimcast.plugins.finder
```

This downloads the plugin from the plugin registry, installs its dependencies,
builds it (the SDK is bundled in), copies the result to
`~/.jimcast/plugins/<plugin id>/`, adds a `finder` alias to the `widgets`
map in `~/.jimcast/config.json` (if it isn't there yet), and asks the running
jimcast-core to reload. It needs `git`, `node`, `pnpm` and `bash`.

The plugin id is the `name` in `package.json`. The alias that gets added is:

```json
"widgets": { "finder": { "use": "com.jimcast.plugins.finder" } }
```

The alias only declares the widget. To show it, place `finder` in a
section of your layout (`profiles.json`).

Plugin processes outlive reloads, so if you reinstall over a running copy,
fully quit and relaunch jimcast-core.

### Install from a local checkout (plugin development)

```bash
./scripts/install.sh finder
```

This does the same build and copy from your working tree, without cloning. It
does not touch `config.json` or reload the app, so add the alias above by hand
and relaunch jimcast-core.

## Panel entry
```json
{ "widget": "com.jimcast.plugins.finder" }
```

## CLI
```
jimcast panel command com.jimcast.plugins.finder status [--json]
jimcast panel command com.jimcast.plugins.finder select ~/Documents
jimcast panel command com.jimcast.plugins.finder enter | up
jimcast panel command com.jimcast.plugins.finder mark a.txt b.txt
jimcast panel command com.jimcast.plugins.finder select-all
jimcast panel command com.jimcast.plugins.finder zip
jimcast panel command com.jimcast.plugins.finder trash --yes
jimcast panel command com.jimcast.plugins.finder open ~/Pictures
```
Other commands: `cancel`, `path`, `marked`, `cd`, `unmark`, `toggle`, `clear`, `hidden`, `sort`, `launch`, `reveal`.

## Keys
`space` mark · `shift+v` mark all · `v` preview · `shift+h` hidden · `s` sort · `g` defined directories ·
`y` copy · `x` cut · `p` paste · `d` trash · `shift+y` confirm · `n` cancel (Trash prompt, else running
copy/move/zip) · `z` zip · `u` unmark.

## Background jobs
Copy, move, zip and Trash started from the panel run as detached jobs, with job files in `jobs/` in the
plugin data dir. CLI `zip` and `trash --yes` wait for the result instead.

- Copy, zip and cross-volume move are built in a `.jimcast-part.*` folder inside the destination, then
  renamed. A crash can leave that folder behind.
- A move within one volume is a plain rename. A cross-volume move removes each source only after its
  copy succeeds.
- Cancel with the footer row, the `cancel` command or `n`. Trash jobs can't be cancelled.

The island shows progress: bytes for copy and move (`Copying <name> · 1.2 GB of 3.4 GB`), items for Trash,
and files and folders for zip. A finished job shows `✓ Copied <name>` briefly; a failure sends a toast.
Both need the island to be enabled. The panel footer shows the running status and the last result, and
redraws every second once a key has been pressed. Panel refresh is not yet
confirmed in the running app.

## Opening files
Files open through `ctx.openFile`, so `open_with` in `config.json` decides the app or editor. The cursor
starts on the current entry.

## Tests
Run `pnpm test` in `plugins/finder` (vitest, files in `test/`).

## Differences from the built-in
- Ids: widget `com.jimcast.plugins.finder`, CLI/keys spec `com.jimcast.plugins.finder`, item prefix `extfm`.
- State (selection, marks, hidden, sort, clipboard, Trash prompt, directory picker) is kept in
  `ctx.storage`. The plugin data dir holds `thumbs/`, `jobs/` and `last-result.json`. Marks and
  clipboard are not shared with the built-in.
- Finder calls `ctx.exec` without options, so the built-in's `ignore_exit_code`, `trim_output` and
  `timeout_secs` are not carried over. Read scripts end in `exit 0` and output is trimmed by hand.
- Left / Right are registered in the plugin's nav spec but are not confirmed to work. Enter on a folder
  row selects it.
- Fonts (`xs/sm/lg` = 11/12/15) and fallback colors are local constants.
