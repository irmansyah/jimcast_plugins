import { execSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, expect, it, vi } from "vitest";

const tmp = mkdtempSync(join(tmpdir(), "finder-test-"));
process.env.JIMCAST_PLUGIN_NAME = "com.example.finder-test";
process.env.JIMCAST_HOME = join(tmp, "home");

// A fake `cp` that hangs when SLOW is set, so a job can be caught while running.
const bin = join(tmp, "bin");
mkdirSync(bin);
writeFileSync(join(bin, "cp"), '#!/bin/sh\n[ -n "$SLOW" ] && exec sleep 20\nexec /bin/cp "$@"\n', { mode: 0o755 });

let slow = "";
const toast = vi.fn();
const ctx = {
  exec: async (cmd: string) => ({
    stdout: execSync(cmd, { env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, SLOW: slow } }).toString(),
    stderr: "", exitCode: 0, timedOut: false,
  }),
  showToast: toast,
} as any;

let jobs: typeof import("../src/jobs.js");
beforeAll(async () => { jobs = await import("../src/jobs.js"); });

let n = 0;
function fixture() {
  const dir = join(tmp, `case${n++}`), src = join(dir, "src"), dest = join(dir, "dest");
  mkdirSync(join(src, "folder"), { recursive: true });
  mkdirSync(dest);
  writeFileSync(join(src, "folder", "a.txt"), "hello");
  return { item: join(src, "folder"), dest };
}
const text = (p: string) => readFileSync(join(p, "a.txt"), "utf8");

it("copies, and numbers a clashing name", async () => {
  const { item, dest } = fixture();
  expect(await jobs.startJob(ctx, "copy", dest, [item])).toBe("ok");
  expect(await jobs.startJob(ctx, "copy", dest, [item])).toBe("ok");
  expect(readdirSync(dest).sort()).toEqual(["folder", "folder 2"]);
  expect(text(join(dest, "folder 2"))).toBe("hello");
  expect((await jobs.islandRows(ctx)).every((r) => r.progress === 100)).toBe(true);
});

it("moves within one volume", async () => {
  const { item, dest } = fixture();
  expect(await jobs.startJob(ctx, "cut", dest, [item])).toBe("ok");
  expect(existsSync(item)).toBe(false);
  expect(text(join(dest, "folder"))).toBe("hello");
});

it("keeps the source and shows a toast when the copy fails", async () => {
  const { item, dest } = fixture();
  chmodSync(dest, 0o555);
  expect(await jobs.startJob(ctx, "copy", dest, [item])).toBe("failed");
  chmodSync(dest, 0o755);
  await jobs.islandRows(ctx);
  expect(toast).toHaveBeenCalledOnce();
  expect(text(item)).toBe("hello");
});

it("shows a progress row, and cancel leaves no partial copy", async () => {
  const { item, dest } = fixture();
  slow = "1";
  expect(await jobs.startJob(ctx, "copy", dest, [item])).toBe("running");
  slow = "";
  const row = (await jobs.islandRows(ctx)).find((r) => r.busy)!;
  expect(row.title).toMatch(/^Copying folder/);
  expect(row.progress).toBeTypeOf("number");
  expect(jobs.cancelJobs()).toBe(1);
  await vi.waitFor(() => expect(readdirSync(dest)).toEqual([]), { timeout: 5000 });
  expect(text(item)).toBe("hello");
});
