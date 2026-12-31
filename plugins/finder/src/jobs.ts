// Background copy / move / trash jobs and their island rows.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { pluginDataFile, type ExecutionContext, type IslandRow } from "@jimcast/sdk";
import type { WidgetKeyContext } from "@jimcast/sdk";
import { shq, baseName, type Exec, type Cmd } from "./shell.js";

export type Kind = "copy" | "cut" | "trash" | "zip";
interface Job { id: string; kind: Kind; dest: string; label: string; pid: number }

const WORKER = String.raw`
prog=$1; out=$2; stop=$3; mode=$4; d=$5; shift 5
stage=; err=; done_b=0; total=0
finish() { printf '%s' "$1" > "$out.tmp" && mv -f "$out.tmp" "$out"; }
report() { printf '%s %s' $((done_b + $1)) $total > "$prog.tmp" && mv -f "$prog.tmp" "$prog"; }
size() { du -sk "$1" 2>/dev/null | awk '{printf "%.0f", $1*1024}'; }
dev() { stat -f %d "$1" 2>/dev/null; }
drop() {
  [ -n "$stage" ] || return 0
  chflags -R nouchg "$stage" 2>/dev/null; chmod -R u+w "$stage" 2>/dev/null
  rm -rf "$stage"; stage=
}
if [ "$mode" = trash ]; then
  total=$#; report 0
  for s in "$@"; do
    if [ -x /usr/bin/trash ]; then e=$(/usr/bin/trash "$s" 2>&1); rc=$?
    else e=$(osascript -e 'on run argv' -e 'tell application "Finder" to delete (POSIX file (item 1 of argv))' -e 'end run' "$s" 2>&1); rc=$?
    fi
    if [ $rc != 0 ]; then [ -n "$e" ] || e="could not trash $(basename "$s")"; err=$e; fi
    done_b=$((done_b + 1)); report 0
  done
  if [ -n "$err" ]; then finish "fail $err"; else finish ok; fi
  exit 0
fi
[ -d "$d" ] || { finish "fail the destination folder is missing"; exit 0; }
if [ "$mode" = zip ]; then
  name=$(basename "$1"); [ $# -gt 1 ] && name=Archive
  first=$(dirname "$1"); same=1
  for s in "$@"; do [ "$(dirname "$s")" = "$first" ] || same=; done
  total=$(find "$@" | wc -l | tr -d ' '); report 0
  stage=$(mktemp -d "$d/.jimcast-part.XXXXXX" 2>&1) || { finish "fail $stage"; exit 0; } # data-path-ok: user-chosen destination
  if [ -n "$same" ]; then
    cd "$first" || { drop; finish "fail cannot open the folder"; exit 0; }
    for s in "$@"; do basename "$s"; done >"$stage/list"
  else printf '%s\n' "$@" >"$stage/list"
  fi
  zip -r "$stage/out.zip" -@ <"$stage/list" >"$stage/log" 2>&1 &
  child=$!
  while kill -0 $child 2>/dev/null; do
    if [ -e "$stop" ]; then kill $child 2>/dev/null; break; fi
    report $(grep -c 'adding:' "$stage/log"); sleep 0.5
  done
  wait $child; rc=$?
  if [ -e "$stop" ]; then drop; finish cancel
  elif [ $rc = 0 ]; then
    t="$d/$name.zip"; i=2
    while [ -e "$t" ]; do t="$d/$name $i.zip"; i=$((i+1)); done
    if mv -n "$stage/out.zip" "$t"; then drop; finish ok; else drop; finish "fail could not save the zip"; fi
  else e=$(grep -E 'zip (error|warning)' "$stage/log" | head -n 1); drop; finish "fail $e"
  fi
  exit 0
fi
dd=$(dev "$d")
skip() {
  [ -e "$1" ] || return 0
  case "$d/" in "$1"/*) return 0;; esac
  [ "$mode" = cut ] && [ "$(dirname "$1")" = "$d" ]
}
renames() { [ "$mode" = cut ] && [ "$(dev "$1")" = "$dd" ]; }
target() {
  n=$(basename "$1")
  ext=$(printf %s "$n" | sed -n 's/^..*\(\.[^.]*\)$/\1/p')
  base=$(printf %s "$n" | sed 's/^\(..*\)\.[^.]*$/\1/')
  t="$d/$n"; i=2
  while [ -e "$t" ]; do t="$d/$base $i$ext"; i=$((i+1)); done
}
for s in "$@"; do
  skip "$s" && continue
  renames "$s" && continue
  total=$((total + $(size "$s")))
done
report 0
for s in "$@"; do
  [ -e "$stop" ] && break
  skip "$s" && continue
  if renames "$s"; then
    target "$s"; e=$(mv -n "$s" "$t" 2>&1) || err=$e
    continue
  fi
  stage=$(mktemp -d "$d/.jimcast-part.XXXXXX" 2>&1) || { err=$stage; stage=; continue; } # data-path-ok: user-chosen destination
  n=$(basename "$s"); this=$(size "$s")
  flags=-R; [ "$mode" = cut ] && flags=-PRp
  cp $flags "$s" "$stage/$n" 2>"$prog.err" &
  child=$!
  tick=0
  while kill -0 $child 2>/dev/null; do
    if [ -e "$stop" ]; then kill $child 2>/dev/null; break; fi
    [ $((tick % 5)) = 0 ] && report $(size "$stage")
    tick=$((tick+1)); sleep 0.2
  done
  wait $child; rc=$?
  if [ $rc = 0 ]; then
    target "$s"
    ro=
    if [ -d "$stage/$n" ] && [ ! -L "$stage/$n" ] && [ ! -w "$stage/$n" ]; then ro=1; chmod u+w "$stage/$n"; fi
    mv -n "$stage/$n" "$t" 2>"$prog.err"
    if [ -e "$stage/$n" ] || [ -L "$stage/$n" ]; then rc=1
    elif [ -n "$ro" ]; then chmod u-w "$t"
    fi
  fi
  if [ $rc = 0 ]; then
    done_b=$((done_b + this)); report 0
    if [ "$mode" = cut ]; then e=$(rm -rf "$s" 2>&1) || err="copied, but could not remove the original: $e"; fi
  elif [ ! -e "$stop" ]; then
    err=$(head -n 1 "$prog.err"); [ -n "$err" ] || err="could not copy $n"
  fi
  drop
done
if [ -n "$err" ]; then finish "fail $err"; elif [ -e "$stop" ]; then finish cancel; else finish ok; fi
`;

mkdirSync(pluginDataFile("jobs"), { recursive: true });
const file = (id: string, ext: string) => pluginDataFile(`jobs/${id}.${ext}`);
const read = (p: string) => { try { return readFileSync(p, "utf8"); } catch { return ""; } };
const EXTS = ["json", "progress", "progress.tmp", "progress.err", "exit", "exit.tmp", "cancel", "shown", "log", "noted"];
const forget = (id: string) => { for (const e of EXTS) rmSync(file(id, e), { force: true }); };

function allJobs(): Job[] {
  return readdirSync(pluginDataFile("jobs"))
    .filter((n) => n.endsWith(".json"))
    .sort()
    .flatMap((n) => {
      try { return [JSON.parse(read(pluginDataFile(`jobs/${n}`))) as Job]; } catch { return []; }
    });
}

function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; }
  catch (e) { return (e as NodeJS.ErrnoException).code === "EPERM"; }
}

/** Running copy / move jobs that can still be cancelled. */
export const activeJobs = () => allJobs().filter((j) =>
  j.kind !== "trash" && !existsSync(file(j.id, "exit")) && !existsSync(file(j.id, "cancel")) && alive(j.pid));

export function cancelJobs(): number {
  const jobs = activeJobs();
  for (const j of jobs) writeFileSync(file(j.id, "cancel"), "");
  return jobs.length;
}
export const CANCEL_JOBS_CMD: Cmd = async () => { cancelJobs(); };

/** Starts a detached job and waits briefly, so quick ones still refresh the panel. */
export async function startJob(
  ctx: Exec, kind: Kind, dest: string, sources: string[],
): Promise<"ok" | "failed" | "running"> {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const args = [file(id, "progress"), file(id, "exit"), file(id, "cancel"), kind, dest, ...sources];
  const r = await ctx.exec(
    `nohup /bin/bash -c ${shq(WORKER)} worker ${args.map(shq).join(" ")} >${shq(file(id, "log"))} 2>&1 </dev/null & echo $!`,
  );
  const pid = Number(r.stdout.trim());
  if (!(pid > 0)) throw new Error("could not start the background job");
  const label = sources.length === 1 ? baseName(sources[0]) : `${sources.length} items`;
  writeFileSync(file(id, "json"), JSON.stringify({ id, kind, dest, label, pid }));

  for (let i = 0; i < 15; i++) {
    const exit = read(file(id, "exit"));
    if (exit) { settle(); return exit === "ok" ? "ok" : "failed"; }
    await new Promise((res) => setTimeout(res, 100));
  }
  startWatch();
  return "running";
}

const TEXT: Record<Kind, [string, string, string]> = {
  copy: ["Copying", "Copied", "Copy"], cut: ["Moving", "Moved", "Move"],
  trash: ["Trashing", "Trashed", "Trash"], zip: ["Zipping", "Zipped", "Zip"],
};
const bytes = (b: number) => b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`;

export async function islandRows(ctx: ExecutionContext): Promise<IslandRow[]> {
  settle();   // keep each result for the panel before the job files go
  const rows: IslandRow[] = [];
  for (const job of allJobs()) {
    const [doing, did, noun] = TEXT[job.kind];
    const row = { id: job.id, name: `${noun} ${job.label}` };
    const cancel = file(job.id, "cancel");
    const stuck = existsSync(cancel) && Date.now() - statSync(cancel).mtimeMs > 60_000;
    let exit = read(file(job.id, "exit"));
    if (!exit && (stuck || !alive(job.pid))) {
      exit = read(file(job.id, "exit")) || (existsSync(cancel) ? "cancel" : "fail the background job stopped unexpectedly");
    }

    if (!exit) {
      const [done, total] = read(file(job.id, "progress")).split(" ").map(Number);
      const known = total > 0;
      const detail = !known ? "preparing"
        : job.kind === "copy" || job.kind === "cut" ? `${bytes(done)} of ${bytes(total)}`
        : `${Math.min(done, total)} of ${total}`;
      rows.push({
        ...row, busy: true, title: `${doing} ${job.label} · ${detail}`,
        progress: known ? Math.min(99, (done / total) * 100) : 0,
      });
      continue;
    }
    if (exit === "ok" && Date.now() - statSync(file(job.id, "exit")).mtimeMs < 60_000) {
      let since = Number(read(file(job.id, "shown")));
      if (!since) writeFileSync(file(job.id, "shown"), String((since = Date.now())));
      if (Date.now() - since < 4000) {
        rows.push({ ...row, busy: false, title: `✓ ${did} ${job.label}`, progress: 100 });
        continue;
      }
    }
    if (exit.startsWith("fail")) {
      await ctx.showToast(`${noun} failed: ${job.label}`, { style: "failure", message: exit.slice(5, 300) });
    }
    forget(job.id);
  }
  return rows;
}

// ── panel: last result, running status, self-refresh ────────────────────────
const RESULT = pluginDataFile("last-result.json");
export const lastResult = (): { text: string; failed: boolean } | null => {
  try { return JSON.parse(read(RESULT)); } catch { return null; }
};
export const clearResult = () => rmSync(RESULT, { force: true });

/** "" while the job is still running. */
function exitOf(job: Job): string {
  const exit = read(file(job.id, "exit"));
  if (exit || alive(job.pid)) return exit;
  return read(file(job.id, "exit")) ||
    (existsSync(file(job.id, "cancel")) ? "cancel" : "fail the background job stopped unexpectedly");
}

/** Records each finished job once, and drops old job files if the island never did. */
export function settle(): void {
  for (const job of allJobs()) {
    const exit = exitOf(job);
    if (!exit) continue;
    const noted = file(job.id, "noted");
    if (!existsSync(noted)) {
      const [, did, noun] = TEXT[job.kind];
      const failed = exit.startsWith("fail");
      const text = exit === "ok" ? `✓ ${did} ${job.label}`
        : failed ? `✗ ${noun} failed: ${exit.slice(5, 85)}`
        : `${noun} cancelled: ${job.label}`;
      writeFileSync(RESULT, JSON.stringify({ text, failed }));
      writeFileSync(noted, "");
    } else if (Date.now() - statSync(noted).mtimeMs > 600_000) {
      forget(job.id);
    }
  }
}

export function runningStatus(): string | null {
  const running = allJobs().filter((j) => !exitOf(j));
  if (!running.length) return null;
  const [job] = running;
  const [done, total] = read(file(job.id, "progress")).split(" ").map(Number);
  const percent = total > 0 ? Math.floor(Math.min(99, (done / total) * 100)) : 0;
  const more = running.length > 1 ? ` +${running.length - 1}` : "";
  return `${TEXT[job.kind][0]} ${job.label} · ${percent}%${more}`;
}

let dispatch: WidgetKeyContext["dispatch"] | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
export const usePanel = (d: WidgetKeyContext["dispatch"]) => { dispatch = d; };

/** Redraws the panel every second until no job is running. */
function startWatch(): void {
  if (!dispatch || timer) return;
  let busy = false;
  timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    settle();
    if (allJobs().every((j) => exitOf(j))) { clearInterval(timer); timer = undefined; }
    try {
      await dispatch!({ id: "extfm-cli:jobs-tick", action: { run: async () => {}, then: "refresh" } });
    } catch (e) {
      console.error("[finder] refresh failed", e);
    }
    busy = false;
  }, 1000);
}
