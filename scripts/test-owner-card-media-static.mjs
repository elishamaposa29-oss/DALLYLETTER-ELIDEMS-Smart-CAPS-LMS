import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root=path.resolve("..","..");
const route=fs.readFileSync(path.join(root,"artifacts/api-server/src/routes/landingCardMedia.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"artifacts/api-server/src/routes/index.ts"),"utf8");
const enhancer=fs.readFileSync(path.join(root,"scripts/add-owner-card-media.mjs"),"utf8");
const packageJson=JSON.parse(fs.readFileSync(path.join(root,"artifacts/dallyletter/package.json"),"utf8"));

assert.match(route,/router\.put\("\/landing-card-media\/:cardKey",\s*requireAuth,\s*requireOwner/,"card media writes must require an authenticated owner");
assert.match(route,/router\.get\("\/landing-card-media\/manage",\s*requireAuth,\s*requireOwner/,"owner UI gate must be server-authorized");
assert.match(route,/CREATE TABLE IF NOT EXISTS landing_card_media/,"card media metadata must persist in PostgreSQL");
assert.match(route,/MAX_IMAGE_BYTES = 10 \* 1024 \* 1024/,"uploads must have a bounded 10 MiB size");
assert.match(route,/image\/jpeg.*image\/png.*image\/webp/,"only supported image formats are accepted");
assert.match(route,/parsed\.protocol !== "https:"/,"links must reject non-HTTPS schemes");
assert.match(route,/persistUploadedMedia/,"images must use the existing durable media provider/fallback");
assert.match(route,/streamStoredMedia/,"public images must be served through stored-media handling");
assert.match(routes,/landingCardMediaRouter/,"landing card media routes must be registered");
assert.match(enhancer,/localStorage\.getItem\("dallyletter_token"\)/,"owner editor must use the authenticated Dallyletter session");
assert.match(enhancer,/\/api\/landing-card-media\/manage/,"owner controls must require server confirmation");
assert.match(enhancer,/accept:"image\/jpeg,image\/png,image\/webp"/,"owner must be able to choose an image from the device gallery");
assert.match(enhancer,/dl-owner-media-image/,"uploaded images must render as a contained visual layer");
assert.match(enhancer,/target:"_blank",rel:"noopener noreferrer"/,"card links must open safely");
assert.match(enhancer,/dl-feature.*dl-role.*dl-audience-card/,"all existing public card families must be eligible");
assert.ok(packageJson.scripts.build.includes("add-owner-card-media.mjs"),"the public build must inject the owner media editor");
console.log("Owner landing-card media static contract: PASS");
