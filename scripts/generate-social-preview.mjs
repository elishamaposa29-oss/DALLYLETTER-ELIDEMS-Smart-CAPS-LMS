import fs from "node:fs";
import path from "node:path";

const projectRoot = process.cwd();
// The uploaded artwork lives in the app's public directory. Keep its real filename
// so the Open Graph URL and deployed asset cannot drift apart.
const filename = "dallyletter-user-social-preview.png";
const source = path.join(projectRoot, "public", "social", filename);
const output = path.join(projectRoot, "dist", "public", "social", filename);
if (!fs.existsSync(source)) {
  throw new Error(`Missing uploaded Dallyletter social preview: public/social/${filename}`);
}
const signature = fs.readFileSync(source).subarray(0, 8);
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
if (!signature.equals(pngSignature)) throw new Error("Social preview source must be a PNG");
if (fs.statSync(source).size < 10000) throw new Error("Social preview PNG is unexpectedly small");
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.copyFileSync(source, output);
console.log("Installed uploaded Dallyletter social preview:", output, fs.statSync(output).size, "bytes");
