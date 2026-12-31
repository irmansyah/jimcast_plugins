import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";

const tmp = mkdtempSync(join(tmpdir(), "finder-progress-"));
process.env.JIMCAST_PLUGIN_NAME = "com.example.finder-test";
process.env.JIMCAST_HOME = join(tmp, "home");
const bin = join(tmp, "bin");
mkdirSync(bin);
// Fake cp: 2 of 8 MB, a pause, then 6 of 8 MB.
writeFileSync(join(bin, "cp"), `#!/bin/sh
head -c 2097152 "$2" > "$3"
sleep 3
head -c 6291456 "$2" > "$3"
exec sleep 20
`, { mode: 0o755 });
const ctx = {
  exec: async (cmd: string) => ({
    stdout: execSync(cmd, { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } }).toString(),
    stderr: "", exitCode: 0, timedOut: false,
  }),
} as any;

it("raises the percentage as data is copied", async () => {
  const jobs = await import("../src/jobs.js");
  const src = join(tmp, "big.bin");
  writeFileSync(src, randomBytes(8 * 1024 * 1024));
  mkdirSync(join(tmp, "dest"));
  const percent = () => Number(jobs.runningStatus()?.match(/(\d+)%/)?.[1] ?? -1);
  const reaches = (min: number) => vi.waitFor(
    () => expect(percent()).toBeGreaterThanOrEqual(min), { timeout: 8000, interval: 100 });
  try {
    expect(await jobs.startJob(ctx, "copy", join(tmp, "dest"), [src])).toBe("running");
    await reaches(20);
    expect(percent()).toBeLessThan(50);
    await reaches(70);
  } finally {
    jobs.cancelJobs();
    await vi.waitFor(() => expect(jobs.runningStatus()).toBeNull(), { timeout: 5000 });
  }
}, 30_000);
