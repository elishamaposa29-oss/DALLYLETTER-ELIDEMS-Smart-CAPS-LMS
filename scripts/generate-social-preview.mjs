import fs from "node:fs";
import path from "node:path";

const projectRoot = process.cwd();
const source = path.join(projectRoot, "public", "social", "dallyletter-og-v2.png");
const output = path.join(projectRoot, "dist", "public", "social", "dallyletter-og-v2.png");
if (!fs.existsSync(source)) {
  throw new Error("Upload the approved Dallyletter social preview to public/social/dallyletter-og-v2.png");
}
const signature = fs.readFileSync(source).subarray(0, 8);
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
if (!signature.equals(pngSignature)) throw new Error("Social preview source must be a PNG");
if (fs.statSync(source).size < 10000) throw new Error("Social preview PNG is unexpectedly small");
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.copyFileSync(source, output);
console.log("Installed approved Dallyletter social preview:", output, fs.statSync(output).size, "bytes");
