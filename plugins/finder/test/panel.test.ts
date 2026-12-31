import { execSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";

const tmp = mkdtempSync(join(tmpdir(), "finder-panel-"));
process.env.JIMCAST_PLUGIN_NAME = "com.example.finder-test";
process.env.JIMCAST_HOME = join(tmp, "home");
const bin = join(tmp, "bin");
mkdirSync(bin);
writeFileSync(join(bin, "cp"), "#!/bin/sh\nexec sleep 20\n", { mode: 0o755 });
const ctx = {
  exec: async (cmd: string) => ({
    stdout: execSync(cmd, { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } }).toString(),
    stderr: "", exitCode: 0, timedOut: false,
  }),
} as any;

it("redraws the panel while a job runs and keeps its result", async () => {
  const jobs = await import("../src/jobs.js");
  const dispatch = vi.fn(async () => {});
  jobs.usePanel(dispatch);
  mkdirSync(join(tmp, "folder"));
  mkdirSync(join(tmp, "dest"));
  expect(await jobs.startJob(ctx, "copy", join(tmp, "dest"), [join(tmp, "folder")])).toBe("running");
  expect(jobs.runningStatus()).toMatch(/^Copying folder · \d+%$/);
  await vi.waitFor(() => expect(dispatch).toHaveBeenCalled(), { timeout: 3000 });
  jobs.cancelJobs();
  await vi.waitFor(() => expect(jobs.lastResult()?.text).toBe("Copy cancelled: folder"), { timeout: 5000 });
  expect(jobs.runningStatus()).toBeNull();
}, 15_000);
