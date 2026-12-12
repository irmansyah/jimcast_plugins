# CLI commands and keys

## skills/jimcast-plugin/references/cli-and-keys.md

## CLI: `jimcast widget command <plugin id | alias> <command> [args]`

The target is the plugin id (main widget) or a catalog alias from `config.json`; there is no other CLI name.

Needs `"widget-cli"` in `jimcast.capabilities`.

```ts
cli: { owns: OWNS, commands: CLI_COMMANDS }       // id defaults to the full widget id (plugin id for the main widget): omit it

export const CLI_COMMANDS: WidgetCliCommand[] = [{
  id: "add", args: ["text..."], title: "Add a task", description: "optional longer help",
  async run(ctx) {                                   // ctx: WidgetCliContext = ExecutionContext + args, cwd, dispatch, showBar
    const text = positional(ctx).join(" ");
    await ctx.dispatch(cliItem(ctx, "add", ADD_CMD(text)));   // re-renders like a click
    return `Added: ${text}`;                                   // printed
  },
}];
const positional = (ctx: WidgetCliContext) => ctx.args.filter((a) => !a.startsWith("--"));
```

`cliItem` / `act` are local helpers (definitions in widget-api.md).

- `run` returns: string → printed; `null`/`undefined` → nothing; anything else → JSON. Throw `new Error("...")` for user errors (shown as the CLI error). Validate arguments first.
- `ctx.args` includes flags (`--json`, `--yes`); `--show` is consumed by core. Relative paths resolve against `ctx.cwd`.
- `ctx.showBar()` asks core to show the command bar after the command.
- Read-only commands (`list`, `search`, `status`) need no `dispatch`. Mutating commands `dispatch` an item whose action has `then: "refresh"`; the call resolves after the re-render. Several mutations = several awaited dispatches.
- `ctx.args` for a multi-word value: `positional(ctx).join(" ")`.
- List commands: `jimcast widget commands <plugin id>`. A short name: `"<alias>": { "use": "<plugin id>" }` under `widgets` in `config.json`.
- Convention: `status` (`--json` → return an object) plus verbs. Destructive verbs require `--yes`: `if (!ctx.args.includes("--yes")) throw new Error("… Re-run with --yes.")`.
- Read state with the same `readState(ctx)` the render uses.
- A widget that re-renders on `repeat` shows changes without `dispatch`; otherwise dispatch.
- In CLI / key / nav handlers `ctx.env` is empty and `ctx.host.theme` is the default theme: do not read colours there.
- At start the SDK logs problems to stderr: duplicate spec ids, empty `owns`, duplicate command ids, unparseable key defaults.

## Keys

Needs `"widget-keys"`. **Active only while the widget is the open expandable**, not while it merely sits in a slot.

```ts
keys: { owns: OWNS, actions: KEY_ACTIONS }

export const KEY_ACTIONS: WidgetKeyAction[] = [{
  id: "mark", title: "Mark the row", default: "space",   // string or string[]
  async run(ctx) {                                        // ctx: WidgetKeyContext
    const id = ctx.focusedItemId;                         // cursor row, or null
    if (!id) return;
    await ctx.dispatch(cliItem(ctx, "mark", MARK_CMD), { focus: { id } });
  },
}];
// shortcut: const key = (id, title, def, cmd): WidgetKeyAction => ({ id, title, default: def, run: (ctx) => ctx.dispatch(cliItem(ctx, id, cmd)) });
```

- Users remap in the `widgets` section of `~/.jimcast/keybindings.json`: `"widgets": { "<plugin id>": { "<action id>": "space" } }`; `""` / `null` / `false` unbinds. `ctx.getConfig("key_bindings")` is what `keyLabels` reads.
- `default` strings: `"space"`, `"shift+h"`, `"ctrl+x"`, `"left"`, `"y"`. Modifiers are matched exactly. Avoid plain arrows / Enter / Escape (navigation owns them). Unparseable defaults are logged at start.
- Key hints: `const labels = await ctx.keyLabels(pluginId());` then `labels["next"] || "shift+l"` (async; `{}` if unknown; `""` if unbound).
- A cursor-follow live preview exists only for core's own widgets; plugins get plain key actions.
- Core reads CLI / key / nav specs once per plugin start: after adding or renaming one, fully quit and relaunch core.

## Argument patterns

- Resolve a name by key or display name, case-insensitive, and list the valid choices in the error:
  `const t = tabs.find(x => x.key.toLowerCase() === q || x.name.toLowerCase() === q); if (!t) throw new Error("tab must be one of: " + tabs.map(x => x.key).join(", "));`
- Find a thing by part of its name: run one `find … -iname '*part*'`, accept exactly one hit; for zero or several, throw with the candidates listed (`"3 notes match, be more specific:\n  path…"`). Strip shell metacharacters from the search part before quoting.
- Optional positional values: shift them off a copy of the args (`if (rest[0] && valid.includes(rest[0])) sub = rest.shift()`), default to the first valid one.
- Flags: `ctx.args.includes("--open")`, `--json`, `--yes`; keep them out of the positional list.
- After a mutating dispatch you may read the result back with `ctx.exec` and return it (`Created inbox/2026-01-09_x.md`).
- `setup`-style commands create missing folders from the config (`mkdir -p` only, never touch user files).
