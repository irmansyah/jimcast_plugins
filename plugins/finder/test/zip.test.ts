import { execSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

const tmp = mkdtempSync(join(tmpdir(), "finder-zip-"));
process.env.JIMCAST_PLUGIN_NAME = "com.example.finder-test";
process.env.JIMCAST_HOME = join(tmp, "home");
const ctx = {
  exec: async (cmd: string) => ({ stdout: execSync(cmd).toString(), stderr: "", exitCode: 0, timedOut: false }),
  showToast: async () => {},
} as any;

it("zips in the background and reports it on the island", async () => {
  const jobs = await import("../src/jobs.js");
  mkdirSync(join(tmp, "folder"));
  writeFileSync(join(tmp, "folder", "a.txt"), "hello");
  expect(await jobs.startJob(ctx, "zip", tmp, [join(tmp, "folder")])).toBe("ok");
  expect(existsSync(join(tmp, "folder.zip"))).toBe(true);
  const [row] = await jobs.islandRows(ctx);
  expect(row.title).toBe("✓ Zipped folder");
  expect(row.progress).toBe(100);
});
