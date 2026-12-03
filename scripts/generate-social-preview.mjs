import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const projectRoot = process.cwd();
const source = path.join(projectRoot, "public", "social", "dallyletter-og.svg");
const output = path.join(projectRoot, "dist", "public", "social", "dallyletter-og-v2.png");
if (!fs.existsSync(source)) throw new Error("Social preview source artwork is missing: " + source);
fs.mkdirSync(path.dirname(output), { recursive: true });
execFileSync("pnpm", [
  "dlx", "sharp-cli@6.1.0",
  "--input", source,
  "--output", output,
  "--format", "png"
], { stdio: "inherit" });
if (!fs.existsSync(output) || fs.statSync(output).size < 10000) {
  throw new Error("High-resolution social preview PNG was not generated correctly");
}
console.log("Generated Dallyletter social preview:", output, fs.statSync(output).size, "bytes");
