# Shell patterns (macOS)

## skills/jimcast-plugin/references/shell-patterns.md

All shell goes through `ctx.exec(cmd)` → `{ stdout, stderr, exitCode, timedOut }` (needs `shell`). The tool shell may be `sh`: write POSIX only (no brace expansion, `[[ ]]`, arrays, `<<<`, `source`). macOS ships BSD tools: `stat -f`, `sed -i ''`, `date -r <epoch>` (not `stat -c`, `sed -i`, `date -d`).

## Rules of thumb

- `render()` may run every second with `repeat`: ONE `ctx.exec` per render that reads all state; no network, nothing slow.
- A plugin process keeps nothing between renders: files (or `ctx.storage`) are the only state.
- Never build data paths yourself; never put raw user text into a script without `shq`.
- `exec` never rejects: non-zero exit / timeout (default 30 s, RPC hard limit 30 s) resolve normally. Use `|| true` when failure is fine, `execSucceeded(res)` when it is not. `{ env }` adds variables, `{ captureStderr: false }` drops stderr.

## State in files

```ts
import { pluginDataFile } from "@jimcast/sdk";
const COUNT = `"${pluginDataFile("count")}"`;     // absolute, quoted at use; the SDK creates the dir
`echo 1 > ${COUNT}`
```

`pluginDataFile(name)`: relative `[A-Za-z0-9._/-]`, no `..`, parent dirs created. A folder that scripts fill with user-named files:
```ts
const PROFILES = pluginDataFile("profiles");                  // folder path (unquoted)
const PRE = `mkdir -p "${PROFILES}"`;                          // scripts still create it
const profilePath = (name: string) => `"${PROFILES}/"${shq(name)}`;   // adjacent quoted strings = one shell word
```
Forbidden in plugin code: `~/.jimcast/...`, `$HOME`, `homedir()`, `/tmp`, `ext-` paths (`./scripts/check-data-paths.sh` enforces; mark a user-chosen path such as a file browser with a `data-path-ok` comment on that line). Missing or empty files mean defaults. Prefer one value per file, or one record per line.

## Read everything in one exec (key=value lines)

```ts
const READ_STATE = `
echo "view=$(cat ${VIEW} 2>/dev/null)"
echo "mode=$(cat ${MODE} 2>/dev/null)"
echo "now=$(date +%s)"
ls -1 "${PROFILES}" | sed 's/^/profile=/'                       # lists: one key repeated
if [ -f ${SAVED} ]; then sed 's/^/saved=/' ${SAVED}; fi
t=$(cat ${TARGET} 2>/dev/null); [ -n "$t" ] && [ -f "${PROFILES}/$t" ] && echo "count=$(grep -c . "${PROFILES}/$t")"
`;
for (const line of (await ctx.exec(READ_STATE)).stdout.trim().split("\n")) {
  const i = line.indexOf("="); if (i < 0) continue;
  const k = line.slice(0, i), v = line.slice(i + 1).trim();           // switch on k; push repeated keys into arrays
}
```
Key=value parsing survives empty values and missing files; validate every parsed value (known enum, number, hex) and fall back to defaults. Drop a stored reference that no longer exists (e.g. target not in the list).

## Quoting

```ts
export const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
```
Never interpolate raw user text, file names or emoji without `shq`. Multi-line content: `printf %s ${shq(body)} > "$f"`. Use `printf` instead of `echo` for anything not literal. Sanitize names you use as file names: `s.replace(/[^A-Za-z0-9 _.-]/g, "").replace(/^[.\s]+/, "").trim().slice(0, 32)`. Normalize input: `/^#?([0-9a-f]{6})$/i` → `#rrggbb` lowercase.
Inside a TS template literal write `\\n` for a shell `\n` (`printf '%s\\n' …`) and escape `\${…}` if you need a literal `${}`.

## Idempotent edits and lists

```sh
grep -Fxq -- "$v" "$f" || printf '%s\n' "$v" >> "$f"                            # add once
grep -Fxv  -- "$v" "$f" > "$f.tmp"; mv "$f.tmp" "$f"                            # remove
printf '%s\n' "$new" | cat - "$f" 2>/dev/null | awk '!s[$0]++' | head -24 > "$f.tmp"; mv "$f.tmp" "$f"   # recent list: newest first, deduped, capped
touch "$f"                                                                     # ensure exists
```

## Atomic write, counters, toggles

```sh
printf %s "$v" > "$f.tmp" && mv "$f.tmp" "$f"
c=$(cat "$f" 2>/dev/null || echo 0); echo $((c + 1)) > "$f"
if [ "$(cat "$f" 2>/dev/null)" = 1 ]; then echo 0 > "$f"; else echo 1 > "$f"; fi
```

## Timestamps, not ticks

Store an end (or start) epoch; compute `remaining = end - now` at render, with `now=$(date +%s)` from the same exec. Correct even if the bar was hidden for minutes.
State line example: `<running|paused> <phase> <end-epoch> <total-secs> <remaining-secs>`; `read st ph end total rem < "$f"`.

## Destructive actions

Move, don't delete: `mkdir -p "$TRASH"; mv "$f" "$TRASH/"${shq(name)}".$(date +%s)"` (recoverable); then reset any pointer (target / view) that referenced it. `/usr/bin/trash` on macOS 14+, else `osascript` Finder `delete`, for user files.
Two-step for risky actions: step 1 writes a timestamp file; step 2 refuses if older than N seconds and consumes it. CLI: require `--yes`.

## Background work

```sh
( sleep $secs; osascript -e 'display notification "done" with title "t"' ) >/dev/null 2>&1 </dev/null &
echo $! > "$f.pid"                       # cancel later: [ -s "$f.pid" ] && kill $(cat "$f.pid") 2>/dev/null; rm -f "$f.pid"
```
Redirect stdin/stdout/stderr or the host may wait on the child. If it never fires, try `nohup`. Nothing renders while the bar is hidden, so deferred notifications must be scheduled this way. Anything longer than 30 s must run like this.

## Handy macOS tools

| Task | Command |
|---|---|
| clipboard | `printf %s "$x" \| pbcopy` / `pbpaste` (or `ctx.copyToClipboard`) |
| toast | `ctx.showToast(title, { style })` |
| system notification | `osascript -e 'display notification "m" with title "t"'` |
| open / reveal / app | `open path`, `open -R path`, `open -a "App" path`, `open 'https://…'` |
| thumbnail | `sips -Z 480 -s format jpeg in --out out` |
| size / type | `stat -f%z f`, `file -b f` |
| epoch / md5 / uuid | `date +%s`, `md5 -q f`, `uuidgen` |
| zip | `zip -rq out.zip -@ < list.txt` |
| frontmost app | `osascript -e 'tell application "System Events" to name of first process whose frontmost is true'` |

## User-configured paths

A path the user types in a config (`~/Notes`) is a user-chosen path, not plugin data (mark the line `data-path-ok`):
```ts
const shPath = (p: string) => p === "~" ? '"$HOME"' : p.startsWith("~/") ? `"$HOME"${shq(p.slice(1))}` : shq(p);
const rootVar = `r=${shPath(cfg.root)}`;            // in the script: r=…; then use "$r"'/sub/dir' (adjacent quoted strings)
const rp = (rel: string) => `"$r"${shq("/" + rel)}`;
```
Validate relative dirs from config: no `..`, strip leading/trailing `/`, key names `/^[A-Za-z0-9_-]+$/`.

## Folder scans (BSD tools)

```sh
find "$d" -maxdepth 1 -type f -name '*.md' ! -name '.*' ! -name README.md          # one level; drop -maxdepth for recursive
find … -mtime +7                                                                  # older than 7 days (modified time)
find … -print0 | xargs -0 ls -t | head -6                                         # newest 6, safe for spaces
find … -print0 | xargs -0 grep -L '\[\['                                          # files without a [[link]]
find … | wc -l | tr -d ' '                                                        # BSD wc pads with spaces: always tr -d ' '
grep -m1 '^# ' "$f" | cut -c3-                                                    # first heading as title
f="$d/$name.md"; [ -e "$f" ] && f="$d/$name-$(date +%H%M%S).md"                   # never overwrite: suffix on collision
pbpaste | head -1 | cut -c1-60 | tr -cs 'A-Za-z0-9' '-' | sed 's/^-//;s/-$//'       # slug from clipboard text
mv "$src" "$dest_dir/"                                                            # trailing slash = move into the folder
```
Emit one `printf '%s|%s\n' "$path" "$title"` per row and split on the first `|` (paths may contain anything else).
One exec can capture several tabs' state: one `echo "count:<key>=$(…)"` line per tab and per check.
