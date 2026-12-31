import { execSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";

const tmp = mkdtempSync(join(tmpdir(), "finder-nav-"));
const home = join(tmp, "user");
process.env.HOME = home;
process.env.JIMCAST_PLUGIN_NAME = "com.example.finder-nav-test";
process.env.JIMCAST_HOME = join(tmp, "jimcast");
const bin = join(tmp, "bin");
mkdirSync(bin);
writeFileSync(join(bin, "cp"), "#!/bin/sh\nexec sleep 20\n", { mode: 0o755 }); // a copy that never ends

const store = new Map<string, string>();
const ctx = {
  exec: async (cmd: string) => ({
    stdout: execSync(cmd, { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } }).toString(),
    stderr: "", exitCode: 0, timedOut: false,
  }),
  storage: {
    get: async (k: string) => store.get(k) ?? null,
    set: async (k: string, v: string) => { store.set(k, v); },
  },
} as any;

it("Right goes into a folder, Left goes back, never above home", async () => {
  const shell = await import("../src/shell.js");
  const folder = join(home, "a");
  mkdirSync(join(folder, "sub"), { recursive: true });
  writeFileSync(join(folder, "file.txt"), "x");
  const selected = async () => (await shell.loadState(ctx)).selected;

  await shell.runCmd(ctx, shell.rightCmd(folder));
  expect(await selected()).toBe(join(folder, "sub"));

  await shell.runCmd(ctx, shell.leftCmd(join(folder, "sub")));
  expect(await selected()).toBe(folder);

  await shell.runCmd(ctx, shell.leftCmd(home));
  expect(await selected()).toBe(folder); // unchanged
});

it("cancelling a copy removes the staging folder and keeps the source", async () => {
  const jobs = await import("../src/jobs.js");
  const src = join(tmp, "folder");
  const dest = join(tmp, "dest");
  mkdirSync(src);
  mkdirSync(dest);
  const parts = () => readdirSync(dest).filter((n) => n.startsWith(".jimcast-part."));

  expect(await jobs.startJob(ctx, "copy", dest, [src])).toBe("running");
  await vi.waitFor(() => expect(parts()).toHaveLength(1), { timeout: 3000 });
  expect(jobs.cancelJobs()).toBe(1);
  await vi.waitFor(() => {
    jobs.settle();
    expect(jobs.lastResult()?.text).toBe("Copy cancelled: folder");
  }, { timeout: 5000 });
  expect(readdirSync(dest)).toEqual([]);
  expect(existsSync(src)).toBe(true);
}, 15_000);
