import { build } from "esbuild";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required for cloud storage PostgreSQL integration tests.");
  process.exit(2);
}
const directory = await mkdtemp(join(tmpdir(), "dallyletter-cloud-quota-tests-"));
try {
  const outfile = join(directory, "cloud-storage-postgres.test.cjs");
  await build({
    entryPoints: ["scripts/cloud-storage-postgres.test.ts"],
    outfile,
    bundle: true,
    platform: "node",
    format: "cjs",
    sourcemap: "inline",
  });
  const result = spawnSync(process.execPath, ["--test", outfile], {
    stdio: "inherit",
    env: { ...process.env, NODE_ENV: "production" },
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  await rm(directory, { recursive: true, force: true });
}
